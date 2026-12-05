// app/api/auth/delete-account/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { users, vehicles, vehicleMembers } from '@/db/schema';
import { eq, sql } from 'drizzle-orm';
import { getSession } from '@/lib/auth';

export async function DELETE(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const [user] = await db
      .select({ id: users.id, email: users.email })
      .from(users)
      .where(eq(users.id, session.userId))
      .limit(1);

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    // 1. Remove any shared driver entries linked to this user's email
    if (user.email) {
      const normalizedEmail = user.email.trim().toLowerCase();
      await db
        .delete(vehicleMembers)
        .where(sql`LOWER(${vehicleMembers.memberEmail}) = ${normalizedEmail}`);
    }

    // 2. Delete owned vehicles (cascades to qrTags, alertLogs, callSessions, vehicleMembers)
    await db.delete(vehicles).where(eq(vehicles.userId, session.userId));

    // 3. Delete the user row (cascades to pushSubscriptions / remaining user-scoped data)
    await db.delete(users).where(eq(users.id, session.userId));

    // 4. Clear session cookie
    const res = NextResponse.json({
      success: true,
      message: 'Your account and all associated vehicle data have been permanently deleted.',
    });

    res.cookies.set('whopark_session', '', {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
      maxAge: 0,
    });

    return res;
  } catch (error: any) {
    console.error('[DELETE ACCOUNT ERROR]', error);
    return NextResponse.json(
      { error: error?.message || 'Failed to delete account' },
      { status: 500 }
    );
  }
}