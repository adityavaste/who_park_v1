// src/app/api/payments/verify/route.ts
import { NextRequest, NextResponse } from 'next/server';
import crypto from 'node:crypto';
import { db } from '@/db';
import { payments } from '@/db/schema';
import { and, eq } from 'drizzle-orm';
import { getSession } from '@/lib/auth';
import { activatePaidOrder } from '@/lib/activateSubscription';

function safeHexEquals(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    const {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      planType,
      shipping,
    } = await req.json();

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return NextResponse.json(
        { error: 'Missing required payment verification fields.' },
        { status: 400 }
      );
    }

    const secret = process.env.RAZORPAY_KEY_SECRET || '';
    if (!secret) {
      return NextResponse.json(
        { error: 'Payment gateway not configured on server.' },
        { status: 500 }
      );
    }

    // 1. Verify the order belongs to the currently authenticated user
    const [ownedOrder] = await db
      .select({ id: payments.id })
      .from(payments)
      .where(
        and(
          eq(payments.razorpayOrderId, String(razorpay_order_id)),
          eq(payments.userId, session.userId)
        )
      )
      .limit(1);

    if (!ownedOrder) {
      return NextResponse.json(
        { error: 'Order not found for this account.' },
        { status: 403 }
      );
    }

    // 2. Timing-safe HMAC-SHA256 verification
    const expectedSignature = crypto
      .createHmac('sha256', secret)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest('hex');

    if (!safeHexEquals(expectedSignature, String(razorpay_signature))) {
      return NextResponse.json(
        { error: 'Payment signature verification failed.' },
        { status: 400 }
      );
    }

    const result = await activatePaidOrder(
      String(razorpay_order_id),
      String(razorpay_payment_id)
    );

    // 3. Sync physical sticker delivery details to Google Sheet for PLUS_299 orders (plate-free)
    const webhookUrl = process.env.GOOGLE_SHEETS_ORDER_WEBHOOK_URL;
    if (webhookUrl && (planType === 'PLUS_299' || result.plan === 'PLUS_299') && shipping) {
      try {
        await fetch(webhookUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            orderId: razorpay_order_id,
            paymentId: razorpay_payment_id,
            plan: 'WHO PARK Plus + Sticker',
            amount: 299,
            vehicleLabel: shipping.vehicleLabel || shipping.makeModel || 'Plate-Free QR Tag',
            receiverName: shipping.recipientName || '',
            mobileNumber: shipping.recipientPhone || '',
            pincode: shipping.pincode || '',
            address: shipping.addressLine || '',
            city: shipping.city || '',
            state: shipping.state || '',
          }),
        });
      } catch (sheetErr) {
        console.error('[GOOGLE SHEETS SYNC ERROR]', sheetErr);
      }
    }

    return NextResponse.json({
      success: true,
      plan: result.plan,
      planExpiresAt: result.planExpiresAt,
    });
  } catch (err: unknown) {
    console.error('[VERIFY PAYMENT ERROR]', err);
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Could not verify payment.' },
      { status: 500 }
    );
  }
}