// app/api/owner/claim-sticker/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { db } from '@/db';
import { qrTags, users, vehicles } from '@/db/schema';
import { and, eq, isNull } from 'drizzle-orm';
import { getAllowedVehicleLimit } from '@/lib/plans';

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'Please sign in first.' }, { status: 401 });
  }

  try {
    const body = await req.json();
    const tagSlug = String(body.tagSlug || '').trim();
    const label = String(body.makeModel || body.label || '').trim();
    const emergencyContact = body.emergencyContact
      ? String(body.emergencyContact).trim()
      : null;

    if (!tagSlug || !label) {
      return NextResponse.json(
        { error: 'Sticker ID and vehicle nickname are required.' },
        { status: 400 }
      );
    }

    // 1. Verify sticker exists and is still unclaimed
    const [tag] = await db
      .select()
      .from(qrTags)
      .where(and(eq(qrTags.publicSlug, tagSlug), isNull(qrTags.vehicleId)))
      .limit(1);

    if (!tag) {
      return NextResponse.json(
        { error: 'This sticker is invalid or has already been activated.' },
        { status: 409 }
      );
    }

    // 2. Check user's active plan & sticker quota
    const [currentUser] = await db
      .select({ plan: users.plan, planExpiresAt: users.planExpiresAt })
      .from(users)
      .where(eq(users.id, session.userId))
      .limit(1);

    const maxAllowed = getAllowedVehicleLimit(currentUser || {});
    if (maxAllowed === 0) {
      return NextResponse.json(
        {
          error: 'Please activate a WHO PARK plan (starting at ₹199/year) before activating a sticker.',
          upgradeRequired: true,
        },
        { status: 403 }
      );
    }

    const existingVehicles = await db
      .select({ id: vehicles.id })
      .from(vehicles)
      .where(eq(vehicles.userId, session.userId));

    if (existingVehicles.length >= maxAllowed) {
      return NextResponse.json(
        {
          error: `Your current plan allows up to ${maxAllowed} sticker(s). Upgrade your plan to add more!`,
          upgradeRequired: true,
        },
        { status: 403 }
      );
    }

    // 3. Create plate-free vehicle sticker record & bind to the pre-printed QR tag
    const nonPiiTagRef = `TAG-${tagSlug.toUpperCase()}`;

    const [vehicle] = await db
      .insert(vehicles)
      .values({
        userId: session.userId,
        plateNumber: nonPiiTagRef,
        makeModel: label,
        emergencyContact,
      })
      .returning();

    await db
      .update(qrTags)
      .set({
        vehicleId: vehicle.id,
        claimedAt: new Date(),
      })
      .where(eq(qrTags.id, tag.id));

    return NextResponse.json({
      success: true,
      vehicle,
      tagSlug,
    });
  } catch (err: unknown) {
    console.error('[CLAIM STICKER ERROR]', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Could not activate sticker.' },
      { status: 500 }
    );
  }
}