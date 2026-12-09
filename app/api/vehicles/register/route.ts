// app/api/vehicles/register/route.ts
import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { db } from '@/db';
import { vehicles, qrTags, users, payments } from '@/db/schema';
import { eq, and, desc } from 'drizzle-orm';
import { getSession } from '@/lib/auth';
import { getAllowedVehicleLimit, PlanType } from '@/lib/plans';

async function resolveMaxAllowedVehicles(userId: string): Promise<number> {
  const [currentUser] = await db
    .select({
      plan: users.plan,
      planExpiresAt: users.planExpiresAt,
    })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  const normalizedPlan = (currentUser?.plan || 'NONE').trim().toUpperCase();
  let maxAllowed = getAllowedVehicleLimit({
    plan: normalizedPlan,
    planExpiresAt: currentUser?.planExpiresAt,
  });

  // Self-heal: if user row still shows NONE/BASIC_199, check latest PAID order in payments table
  if (maxAllowed <= 1) {
    const [latestPaid] = await db
      .select()
      .from(payments)
      .where(and(eq(payments.userId, userId), eq(payments.status, 'PAID')))
      .orderBy(desc(payments.createdAt))
      .limit(1);

    if (latestPaid) {
      const paidPlan = (latestPaid.planType || '').trim().toUpperCase() as PlanType;
      const paidLimit = getAllowedVehicleLimit({
        plan: paidPlan,
        planExpiresAt: new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      });
      if (paidLimit > maxAllowed) {
        maxAllowed = paidLimit;
      }
    }
  }

  return maxAllowed;
}

export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const label = String(body.makeModel || body.label || '').trim();
    const emergencyContact = body.emergencyContact
      ? String(body.emergencyContact).trim()
      : null;

    if (!label) {
      return NextResponse.json(
        { error: 'Please enter a vehicle nickname or label.' },
        { status: 400 }
      );
    }

    // 1. Verify active subscription plan & vehicle slot quota
    const maxAllowed = await resolveMaxAllowedVehicles(session.userId);

    const userVehicles = await db
      .select({ id: vehicles.id })
      .from(vehicles)
      .where(eq(vehicles.userId, session.userId));

    if (maxAllowed === 0) {
      return NextResponse.json(
        {
          error: 'Please activate a WHO PARK plan (starting at ₹199/year) to create a QR sticker.',
          upgradeRequired: true,
        },
        { status: 403 }
      );
    }

    if (userVehicles.length >= maxAllowed) {
      return NextResponse.json(
        {
          error: `Your current plan allows up to ${maxAllowed} sticker(s). Upgrade your plan to add more!`,
          upgradeRequired: true,
        },
        { status: 403 }
      );
    }

    // 2. Generate high-entropy public QR slug & non-PII tag identifier
    const publicSlug = crypto.randomBytes(4).toString('hex');
    const nonPiiTagRef = `TAG-${publicSlug.toUpperCase()}`;

    const [newVehicle] = await db
      .insert(vehicles)
      .values({
        userId: session.userId,
        plateNumber: nonPiiTagRef,
        makeModel: label,
        emergencyContact,
      })
      .returning();

    await db.insert(qrTags).values({
      vehicleId: newVehicle.id,
      publicSlug,
      isEnabled: true,
    });

    return NextResponse.json({
      success: true,
      vehicle: newVehicle,
      tagSlug: publicSlug,
    });
  } catch (error: unknown) {
    console.error('[REGISTER VEHICLE ERROR]', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to create sticker' },
      { status: 500 }
    );
  }
}