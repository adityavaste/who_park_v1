// src/app/api/admin/stats/route.ts
import { NextResponse } from 'next/server';
import { getAdminSession } from '@/lib/adminAuth';
import { db } from '@/db';
import { users, vehicles, qrTags, alertLogs } from '@/db/schema';
import { desc, eq, sql } from 'drizzle-orm';

export async function GET() {
  const admin = await getAdminSession();
  if (!admin) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const [userCountRes] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(users);

    const [vehicleStatsRes] = await db
      .select({
        count: sql<number>`count(*)::int`,
        totalDownloads: sql<number>`coalesce(sum(${vehicles.qrDownloads}), 0)::int`,
      })
      .from(vehicles);

    const [qrCountRes] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(qrTags);

    const [alertCountRes] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(alertLogs);

    const recentUsers = await db
      .select({
        id: users.id,
        fullName: users.fullName,
        email: users.email,
        phone: users.phone,
        plan: users.plan,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt))
      .limit(50);

    const recentVehicles = await db
      .select({
        id: vehicles.id,
        plateNumber: vehicles.plateNumber,
        makeModel: vehicles.makeModel,
        qrDownloads: vehicles.qrDownloads,
        createdAt: vehicles.createdAt,
        tagSlug: qrTags.publicSlug,
      })
      .from(vehicles)
      .leftJoin(qrTags, eq(qrTags.vehicleId, vehicles.id))
      .orderBy(desc(vehicles.createdAt))
      .limit(50);

    const recentAlerts = await db
      .select({
        id: alertLogs.id,
        alertType: alertLogs.alertType,
        status: alertLogs.status,
        ownerReply: alertLogs.ownerReply,
        createdAt: alertLogs.createdAt,
        tagSlug: qrTags.publicSlug,
        plateNumber: vehicles.plateNumber,
        makeModel: vehicles.makeModel,
      })
      .from(alertLogs)
      .leftJoin(qrTags, eq(qrTags.id, alertLogs.tagId))
      .leftJoin(vehicles, eq(vehicles.id, qrTags.vehicleId))
      .orderBy(desc(alertLogs.createdAt))
      .limit(20);

    return NextResponse.json({
      success: true,
      stats: {
        totalUsers: userCountRes?.count || 0,
        totalVehicles: vehicleStatsRes?.count || 0,
        totalQrCreated: qrCountRes?.count || 0,
        totalQrDownloaded: vehicleStatsRes?.totalDownloads || 0,
        totalAlerts: alertCountRes?.count || 0,
      },
      recentUsers,
      recentVehicles,
      recentAlerts,
    });
  } catch (err: unknown) {
    console.error('[ADMIN STATS ERROR]', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to load admin analytics.' },
      { status: 500 }
    );
  }
}