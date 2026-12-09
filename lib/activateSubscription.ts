// lib/activateSubscription.ts
import { db } from '@/db';
import { payments, stickerOrders, users } from '@/db/schema';
import { computeNewExpiryDate, ShippingAddressInput } from '@/lib/plans';
import { eq } from 'drizzle-orm';

const PHYSICAL_DELIVERY_PLANS = new Set(['SOLO_249', 'PLUS_399', 'PLUS_299']);

export async function activatePaidOrder(
  razorpayOrderId: string,
  razorpayPaymentId: string
) {
  const [record] = await db
    .select()
    .from(payments)
    .where(eq(payments.razorpayOrderId, razorpayOrderId))
    .limit(1);

  if (!record) {
    throw new Error('Order record not found.');
  }

  // Idempotency guard: if already marked PAID, return existing user expiry
  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, record.userId))
    .limit(1);

  if (record.status === 'PAID') {
    return {
      plan: user?.plan || record.planType,
      planExpiresAt: user?.planExpiresAt || null,
    };
  }

  // 1. Mark payment PAID
  await db
    .update(payments)
    .set({
      razorpayPaymentId,
      status: 'PAID',
    })
    .where(eq(payments.id, record.id));

  // 2. Extend plan validity by 1 year (preserving any remaining active days)
  const newExpiresAt = computeNewExpiryDate(user?.planExpiresAt);

  await db
    .update(users)
    .set({
      plan: record.planType,
      planExpiresAt: newExpiresAt,
    })
    .where(eq(users.id, record.userId));

  // 3. Queue physical sticker dispatch for Admin on SOLO_249 / PLUS_399 (and legacy PLUS_299)
  if (PHYSICAL_DELIVERY_PLANS.has(record.planType) && record.shippingSnapshot) {
    try {
      const addr = JSON.parse(record.shippingSnapshot) as ShippingAddressInput;
      const stickerQtyLabel =
        record.planType === 'PLUS_399' ? '3 STICKERS' : '1 STICKER';

      await db.insert(stickerOrders).values({
        userId: record.userId,
        paymentId: record.id,
        plateNumber: addr.plateNumber || stickerQtyLabel,
        recipientName: addr.recipientName,
        recipientPhone: addr.recipientPhone,
        addressLine: addr.addressLine,
        city: addr.city,
        state: addr.state,
        pincode: addr.pincode,
        dispatchStatus: 'PENDING_DISPATCH',
      });
    } catch (parseErr) {
      console.error('[STICKER ORDER INSERT ERROR]', parseErr);
    }
  }

  return {
    plan: record.planType,
    planExpiresAt: newExpiresAt,
  };
}