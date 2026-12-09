// app/api/calls/[id]/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/db';
import { callSessions, qrTags, vehicles, vehicleMembers, users } from '@/db/schema';
import { and, eq, or, sql } from 'drizzle-orm';
import { getSession } from '@/lib/auth';

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ALLOWED_CALL_STATUSES = new Set(['RINGING', 'CONNECTED', 'ENDED', 'DECLINED']);
const MAX_SDP_BYTES = 16_384; // 16 KB max SDP payload

async function canAnswerCall(callId: string, userId: string): Promise<boolean> {
  const [userRow] = await db
    .select({ email: users.email })
    .from(users)
    .where(eq(users.id, userId))
    .limit(1);

  const normalizedEmail = (userRow?.email || '').trim().toLowerCase();

  const [authorizedCall] = await db
    .select({ id: callSessions.id })
    .from(callSessions)
    .innerJoin(qrTags, eq(qrTags.id, callSessions.tagId))
    .innerJoin(vehicles, eq(vehicles.id, qrTags.vehicleId))
    .leftJoin(vehicleMembers, eq(vehicleMembers.vehicleId, vehicles.id))
    .where(
      and(
        eq(callSessions.id, callId),
        or(
          eq(vehicles.userId, userId),
          eq(vehicleMembers.memberUserId, userId),
          normalizedEmail
            ? sql`LOWER(${vehicleMembers.memberEmail}) = ${normalizedEmail}`
            : sql`false`
        )
      )
    )
    .limit(1);

  return Boolean(authorizedCall);
}

// GET: Scanner or Owner polls call status & SDP answer
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json({ error: 'Invalid call ID' }, { status: 400 });
    }

    const [call] = await db
      .select({
        id: callSessions.id,
        status: callSessions.status,
        answerSdp: callSessions.answerSdp,
      })
      .from(callSessions)
      .where(eq(callSessions.id, id))
      .limit(1);

    if (!call) {
      return NextResponse.json({ error: 'Call not found' }, { status: 404 });
    }

    return NextResponse.json(
      {
        success: true,
        status: call.status,
        answerSdp: call.answerSdp ? JSON.parse(call.answerSdp) : null,
      },
      {
        headers: {
          'Cache-Control': 'no-store, no-cache, must-revalidate',
        },
      }
    );
  } catch (error: unknown) {
    console.error('[CALL GET ERROR]', error);
    return NextResponse.json({ error: 'Failed to fetch call status' }, { status: 500 });
  }
}

// PATCH: Owner answers (saves answerSdp + CONNECTED) or either side ends call (ENDED)
export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json({ error: 'Invalid call ID' }, { status: 400 });
    }

    const { status, answerSdp } = await req.json();

    if (status && !ALLOWED_CALL_STATUSES.has(status)) {
      return NextResponse.json({ error: 'Invalid call status' }, { status: 400 });
    }

    // Answering a call (setting CONNECTED or attaching answerSdp) requires authenticated owner/delegate
    if (answerSdp || status === 'CONNECTED' || status === 'DECLINED') {
      const session = await getSession();
      if (!session) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
      }

      const permitted = await canAnswerCall(id, session.userId);
      if (!permitted) {
        return NextResponse.json({ error: 'Not authorized for this call' }, { status: 403 });
      }
    }

    const updatePayload: { status?: string; answerSdp?: string } = {};
    if (status) {
      updatePayload.status = status;
    }
    if (answerSdp) {
      const serializedSdp = JSON.stringify(answerSdp);
      if (serializedSdp.length > MAX_SDP_BYTES) {
        return NextResponse.json({ error: 'SDP payload too large' }, { status: 413 });
      }
      updatePayload.answerSdp = serializedSdp;
    }

    if (Object.keys(updatePayload).length === 0) {
      return NextResponse.json({ error: 'No valid fields to update' }, { status: 400 });
    }

    await db
      .update(callSessions)
      .set(updatePayload)
      .where(eq(callSessions.id, id));

    return NextResponse.json({ success: true });
  } catch (error: unknown) {
    console.error('[CALL PATCH ERROR]', error);
    return NextResponse.json({ error: 'Failed to update call' }, { status: 500 });
  }
}