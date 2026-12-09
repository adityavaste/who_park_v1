// app/api/alerts/trigger/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { alertLogs, qrTags, users, vehicles } from '@/db/schema';
import { eq, and, gt, desc } from 'drizzle-orm';
import { sendPushToOwner } from '@/lib/sendPush';
import { purgeExpiredRecords } from '@/lib/cleanupDb';
import { isPlanActive } from '@/lib/plans';

const ALERT_LABELS: Record<string, string> = {
  OBSTRUCTION: '🚗 Your car is blocking someone!',
  HEADLIGHTS: '💡 Headlights or window left open!',
  EMERGENCY: '🚨 Urgent tow / emergency alert!',
};

const ALLOWED_ALERT_TYPES = new Set(Object.keys(ALERT_LABELS));

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const cleanSlug = String(body.slug || '').trim();
    const normalizedAlertType = String(body.alertType || '').trim().toUpperCase();

    if (!cleanSlug || !ALLOWED_ALERT_TYPES.has(normalizedAlertType)) {
      return NextResponse.json(
        { error: 'Valid sticker slug and alertType are required.' },
        { status: 400 }
      );
    }

    // 1. Resolve tag + vehicle nickname + owner plan status
    const [record] = await db
      .select({
        tagId: qrTags.id,
        isEnabled: qrTags.isEnabled,
        makeModel: vehicles.makeModel,
        ownerUserId: vehicles.userId,
        ownerPlan: users.plan,
        ownerPlanExpiresAt: users.planExpiresAt,
      })
      .from(qrTags)
      .innerJoin(vehicles, eq(qrTags.vehicleId, vehicles.id))
      .innerJoin(users, eq(vehicles.userId, users.id))
      .where(eq(qrTags.publicSlug, cleanSlug))
      .limit(1);

    if (!record) {
      return NextResponse.json({ error: 'Vehicle sticker not found.' }, { status: 404 });
    }

    if (!record.isEnabled) {
      return NextResponse.json(
        { error: 'This QR sticker is currently paused by the owner.' },
        { status: 403 }
      );
    }

    // Pause alerts if owner's 1-year subscription has expired (keeps sticker & vehicle intact)
    if (!isPlanActive({ plan: record.ownerPlan, planExpiresAt: record.ownerPlanExpiresAt })) {
      return NextResponse.json(
        {
          error:
            'This vehicle’s WHO PARK subscription has expired. The owner needs to renew their plan to receive live alerts.',
          planExpired: true,
        },
        { status: 403 }
      );
    }

    const forwardedFor = req.headers.get('x-forwarded-for');
    const rawIp = forwardedFor
      ? forwardedFor.split(',')[0].trim()
      : req.headers.get('x-real-ip')?.trim() || 'unknown';
    const scannerIp = rawIp.slice(0, 45);

    // 2. Enforce 5-minute cooldown per scanner IP on this vehicle
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60 * 1000);
    const recentSameTag = await db
      .select({ createdAt: alertLogs.createdAt })
      .from(alertLogs)
      .where(
        and(
          eq(alertLogs.tagId, record.tagId),
          eq(alertLogs.scannerIp, scannerIp),
          gt(alertLogs.createdAt, fiveMinutesAgo)
        )
      )
      .orderBy(desc(alertLogs.createdAt))
      .limit(1);

    if (recentSameTag.length > 0 && recentSameTag[0].createdAt) {
      const elapsedSeconds = Math.floor(
        (Date.now() - new Date(recentSameTag[0].createdAt).getTime()) / 1000
      );
      const retryAfterSeconds = Math.max(300 - elapsedSeconds, 1);
      return NextResponse.json(
        {
          error: 'Please wait before sending another alert to this car.',
          retryAfterSeconds,
        },
        { status: 429 }
      );
    }

    // 3. Enforce max 10 alerts per 24 hours per scanner IP
    const twentyFourHoursAgo = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const dailyLogs = await db
      .select({ id: alertLogs.id })
      .from(alertLogs)
      .where(
        and(
          eq(alertLogs.scannerIp, scannerIp),
          gt(alertLogs.createdAt, twentyFourHoursAgo)
        )
      );

    if (dailyLogs.length >= 10) {
      return NextResponse.json(
        {
          error: 'Daily limit of 10 alerts reached.',
          dailyLimitReached: true,
        },
        { status: 429 }
      );
    }

    // 4. Insert validated alert log into Neon PostgreSQL
    const [insertedAlert] = await db
      .insert(alertLogs)
      .values({
        tagId: record.tagId,
        alertType: normalizedAlertType,
        scannerIp,
        status: 'SENT',
      })
      .returning({ id: alertLogs.id });

    // Purge alert_logs > 24h and call_sessions > 1h in background
    purgeExpiredRecords().catch((err) => console.error('[DB CLEANUP]', err));

    // 5. Wake up owner's phone via Background Push with vehicle nickname (plate-free)
    const vehicleLabel = record.makeModel?.trim() || 'Your Vehicle';
    const readableMessage = ALERT_LABELS[normalizedAlertType];
    await sendPushToOwner(record.ownerUserId, {
      title: `🚨 ${vehicleLabel} — WHO PARK ALERT`,
      body: `${readableMessage} Tap to send a quick reply.`,
      url: '/dashboard',
    });

    return NextResponse.json({
      success: true,
      alertId: insertedAlert.id,
      cooldownSeconds: 300,
      remainingDailyPings: Math.max(10 - (dailyLogs.length + 1), 0),
    });
  } catch (error: unknown) {
    console.error('Trigger alert error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to send alert.' },
      { status: 500 }
    );
  }
}