// app/api/admin/login/route.ts
import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { db } from '@/db';
import { adminLoginAttempts } from '@/db/schema';
import { eq } from 'drizzle-orm';
import { createAdminToken } from '@/lib/adminAuth';

const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 24 * 60 * 60 * 1000; // 24 hours

function safeEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim().slice(0, 64);
  }
  return req.headers.get('x-real-ip')?.trim().slice(0, 64) || 'unknown';
}

function formatRemainingWait(ms: number): string {
  const totalMinutes = Math.ceil(ms / 60000);
  const hours = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  if (hours > 0) {
    return `${hours}h ${mins}m`;
  }
  return `${mins} minute(s)`;
}

export async function POST(req: NextRequest) {
  const clientIp = getClientIp(req);
  const now = new Date();

  try {
    // 1. Check if this IP is currently locked out for 24 hours
    const [existing] = await db
      .select()
      .from(adminLoginAttempts)
      .where(eq(adminLoginAttempts.ipAddress, clientIp))
      .limit(1);

    if (existing?.lockedUntil && existing.lockedUntil > now) {
      const waitText = formatRemainingWait(existing.lockedUntil.getTime() - now.getTime());
      return NextResponse.json(
        {
          error: `Too many failed login attempts. Access locked for ${waitText}.`,
        },
        { status: 429 }
      );
    }

    // Reset expired lockout counter if 24 hours have passed
    const currentFailures =
      existing?.lockedUntil && existing.lockedUntil <= now
        ? 0
        : existing?.failedCount || 0;

    // 2. Validate credentials using timing-safe comparison
    const { adminId, password } = await req.json();
    const validId = process.env.ADMIN_ID;
    const validPassword = process.env.ADMIN_PASSWORD;

    if (!validId || !validPassword) {
      return NextResponse.json(
        { error: 'Admin credentials not configured on server.' },
        { status: 500 }
      );
    }

    const idMatches = safeEquals(String(adminId || ''), validId);
    const passMatches = safeEquals(String(password || ''), validPassword);

    if (!idMatches || !passMatches) {
      const nextFailures = currentFailures + 1;
      const isNowLocked = nextFailures >= MAX_ATTEMPTS;
      const lockedUntil = isNowLocked ? new Date(now.getTime() + LOCKOUT_MS) : null;

      await db
        .insert(adminLoginAttempts)
        .values({
          ipAddress: clientIp,
          failedCount: nextFailures,
          lockedUntil,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: adminLoginAttempts.ipAddress,
          set: {
            failedCount: nextFailures,
            lockedUntil,
            updatedAt: now,
          },
        });

      if (isNowLocked) {
        return NextResponse.json(
          {
            error: 'Maximum 5 login attempts exceeded. Try again after 24 hours.',
          },
          { status: 429 }
        );
      }

      const attemptsLeft = MAX_ATTEMPTS - nextFailures;
      return NextResponse.json(
        {
          error: `Invalid Admin ID or Password. ${attemptsLeft} attempt(s) remaining before 24-hour lockout.`,
        },
        { status: 401 }
      );
    }

    // 3. Successful login: clear failed attempts and issue 8-hour admin session cookie
    await db
      .delete(adminLoginAttempts)
      .where(eq(adminLoginAttempts.ipAddress, clientIp));

    const token = await createAdminToken(adminId);
    const response = NextResponse.json({ success: true });

    response.cookies.set('admin_session', token, {
      httpOnly: true,
      secure: true,
      sameSite: 'strict',
      path: '/',
      maxAge: 8 * 60 * 60, // 8 hours
    });

    return response;
  } catch (err: unknown) {
    console.error('[ADMIN LOGIN ERROR]', err);
    return NextResponse.json({ error: 'Login failed.' }, { status: 400 });
  }
}