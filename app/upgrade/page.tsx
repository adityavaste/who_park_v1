// src/app/upgrade/page.tsx
'use client';

import { useEffect, useState, type SyntheticEvent } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import Script from 'next/script';
import { PLANS, PlanType } from '@/lib/plans';

interface RazorpayResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

interface RazorpayOptions {
  key: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  order_id: string;
  prefill: {
    name: string;
    email: string;
    contact: string;
  };
  method?: {
    upi?: boolean;
    card?: boolean;
    netbanking?: boolean;
    wallet?: boolean;
  };
  upi?: {
    flow?: 'intent' | 'collect';
  };
  theme: { color: string };
  handler: (response: RazorpayResponse) => Promise<void>;
  modal: { ondismiss: () => void };
}

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => { open: () => void };
  }
}

interface ExistingVehicleOption {
  id: string;
  makeModel?: string | null;
  tagSlug?: string | null;
}

const ORDERED_PLANS: PlanType[] = [
  'BASIC_199',
  'SOLO_249',
  'PLUS_399',
  'BUSINESS_999',
];

function getAuthHeaders(): Record<string, string> {
  if (globalThis.window === undefined) return {};
  const token = localStorage.getItem('whopark_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export default function UpgradePage() {
  const router = useRouter();
  const [selectedPlan, setSelectedPlan] = useState<PlanType>('PLUS_399');
  const [existingVehicles, setExistingVehicles] = useState<ExistingVehicleOption[]>([]);
  const [loadingPay, setLoadingPay] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Delivery Address State (Shown for SOLO_249 & PLUS_399)
  const [vehicleLabel, setVehicleLabel] = useState('');
  const [recipientName, setRecipientName] = useState('');
  const [recipientEmail, setRecipientEmail] = useState('');
  const [recipientPhone, setRecipientPhone] = useState('');
  const [addressLine, setAddressLine] = useState('');
  const [city, setCity] = useState('');
  const [stateName, setStateName] = useState('Maharashtra');
  const [pincode, setPincode] = useState('');

  useEffect(() => {
    fetch('/api/owner/vehicles', {
      credentials: 'include',
      cache: 'no-store',
      headers: getAuthHeaders(),
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (data?.user?.email) {
          setRecipientEmail(data.user.email);
        }
        if (data?.user?.fullName) {
          setRecipientName(data.user.fullName);
        }
        if (data?.vehicles?.length) {
          setExistingVehicles(data.vehicles);
          const first = data.vehicles[0];
          setVehicleLabel(first.makeModel || '');
        }
      })
      .catch(() => {});
  }, []);

  const activePlanObj = PLANS[selectedPlan];

  function buildShippingPayload() {
    if (!activePlanObj.includesPhysicalSticker) return null;
    return {
      vehicleLabel: vehicleLabel.trim(),
      recipientName: recipientName.trim(),
      recipientEmail: recipientEmail.trim().toLowerCase(),
      recipientPhone: recipientPhone.trim(),
      addressLine: addressLine.trim(),
      city: city.trim(),
      state: stateName.trim(),
      pincode: pincode.trim(),
    };
  }

  async function handleProceedToPay(e: SyntheticEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoadingPay(true);

    try {
      const RazorpayCheckout = globalThis.window?.Razorpay;
      if (!RazorpayCheckout) {
        throw new Error('Payment gateway is still loading. Please wait 2 seconds and tap Pay again.');
      }

      const shippingPayload = buildShippingPayload();

      const res = await fetch('/api/payments/create-order', {
        method: 'POST',
        credentials: 'include',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        body: JSON.stringify({
          planType: selectedPlan,
          shipping: shippingPayload,
        }),
      });

      if (res.status === 401) {
        router.push('/login?redirect=/upgrade');
        return;
      }

      const orderData = await res.json();
      if (!res.ok || !orderData.success) {
        throw new Error(orderData.error || 'Could not start payment.');
      }

      const options: RazorpayOptions = {
        key: orderData.keyId,
        amount: orderData.amount,
        currency: orderData.currency,
        name: 'WHO PARK',
        description: orderData.planName,
        order_id: orderData.orderId,
        prefill: {
          name: recipientName || orderData.user.name,
          email: recipientEmail || orderData.user.email,
          contact: recipientPhone || orderData.user.phone,
        },
        method: {
          upi: true,
          card: true,
          netbanking: true,
          wallet: true,
        },
        upi: {
          flow: 'intent',
        },
        theme: { color: '#FACC15' },
        handler: async (response: RazorpayResponse) => {
          const verifyRes = await fetch('/api/payments/verify', {
            method: 'POST',
            credentials: 'include',
            headers: {
              'Content-Type': 'application/json',
              ...getAuthHeaders(),
            },
            body: JSON.stringify({
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
              planType: selectedPlan,
              shipping: shippingPayload,
            }),
          });

          const verifyJson = await verifyRes.json();
          if (verifyRes.ok && verifyJson.success) {
            router.replace('/dashboard?upgraded=1');
          } else {
            setError(verifyJson.error || 'Payment verification failed.');
            setLoadingPay(false);
          }
        },
        modal: {
          ondismiss: () => {
            setLoadingPay(false);
          },
        },
      };

      const rzp = new RazorpayCheckout(options);
      rzp.open();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Payment failed.');
      setLoadingPay(false);
    }
  }

  return (
    <main className="min-h-screen bg-[#FFFDF0] py-8 px-4 text-black selection:bg-yellow-300">
      <Script src="https://checkout.razorpay.com/v1/checkout.js" strategy="afterInteractive" />

      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/dashboard"
            className="bg-white hover:bg-yellow-100 border-2 border-black font-black text-xs px-4 py-2.5 rounded-xl shadow-[3px_3px_0px_#000]"
          >
            ← Back to Garage
          </Link>
          <span className="bg-yellow-300 border-2 border-black px-3 py-1 rounded-full text-xs font-black">
            🛡️ 1-Year Validity • Same Sticker Works on Renewal
          </span>
        </div>

        <div className="text-center">
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight">
            CHOOSE YOUR WHO PARK PLAN
          </h1>
          <p className="text-sm font-bold text-stone-600 mt-1.5">
            Instant UPI activation. Print at home or get waterproof stickers delivered to your door.
          </p>
        </div>

        {/* 4 Plan Selection Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {ORDERED_PLANS.map((planKey) => {
            const plan = PLANS[planKey];
            const isSelected = selectedPlan === plan.id;
            const isPopular = plan.id === 'PLUS_399';

            return (
              <button
                key={plan.id}
                type="button"
                onClick={() => setSelectedPlan(plan.id)}
                className={`text-left cursor-pointer border-4 border-black rounded-3xl p-5 flex flex-col justify-between transition relative ${
                  isSelected
                    ? 'bg-yellow-400 shadow-[7px_7px_0px_#000] -translate-y-1'
                    : 'bg-white hover:bg-yellow-50 shadow-[4px_4px_0px_#000]'
                }`}
              >
                {isPopular && (
                  <span className="absolute -top-3.5 right-4 bg-black text-yellow-400 text-[10px] font-black px-3 py-1 rounded-full uppercase tracking-wider">
                    BEST VALUE • 3 STICKERS
                  </span>
                )}

                <div>
                  <span
                    className={`inline-block border-2 border-black px-3 py-0.5 rounded-full text-[11px] font-black uppercase ${
                      isSelected ? 'bg-white' : 'bg-yellow-200'
                    }`}
                  >
                    {plan.badge}
                  </span>

                  <h2 className="text-base font-black mt-3">{plan.shortName}</h2>

                  <div className="text-3xl sm:text-4xl font-black mt-2">
                    ₹{plan.priceInr}{' '}
                    <span className="text-xs font-bold text-neutral-700">/ 1 year</span>
                  </div>

                  <div className="mt-3 inline-block bg-black text-yellow-400 font-mono font-black text-[11px] px-2.5 py-1 rounded-lg">
                    UP TO {plan.maxVehicles} {plan.maxVehicles === 1 ? 'VEHICLE' : 'VEHICLES'}
                  </div>

                  <ul className="mt-4 space-y-2 text-xs font-bold text-neutral-900">
                    {plan.features.map((feat) => (
                      <li key={feat}>✅ {feat}</li>
                    ))}
                  </ul>
                </div>

                <div className="mt-5 pt-3 border-t-2 border-black/15 text-xs font-black text-center w-full">
                  {isSelected ? '✓ SELECTED PLAN' : 'Tap to Select'}
                </div>
              </button>
            );
          })}
        </div>

        {/* Checkout Box */}
        <form
          onSubmit={handleProceedToPay}
          className="bg-white border-4 border-black rounded-3xl p-6 shadow-[7px_7px_0px_#000] max-w-2xl mx-auto space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b-2 border-neutral-200 pb-3">
            <div>
              <h3 className="text-lg font-black">
                Selected: {activePlanObj.shortName}
              </h3>
              <p className="text-xs font-bold text-neutral-600">
                {activePlanObj.includesPhysicalSticker
                  ? `📦 Includes ${activePlanObj.physicalStickerCount} weather-proof physical ${
                      activePlanObj.physicalStickerCount === 1 ? 'sticker' : 'stickers'
                    } delivered free + instant digital access for ${activePlanObj.maxVehicles} ${
                      activePlanObj.maxVehicles === 1 ? 'vehicle' : 'vehicles'
                    }.`
                  : `🖨️ Instant digital activation for up to ${activePlanObj.maxVehicles} ${
                      activePlanObj.maxVehicles === 1 ? 'vehicle' : 'vehicles'
                    } — download & print your QR stickers immediately after payment.`}
              </p>
            </div>
            <div className="text-2xl font-black font-mono bg-yellow-300 border-2 border-black px-3 py-1 rounded-xl">
              ₹{activePlanObj.priceInr}
            </div>
          </div>

          {error && (
            <div className="bg-rose-100 border-2 border-black text-rose-900 font-black text-xs p-3 rounded-xl">
              💥 {error}
            </div>
          )}

          {/* Delivery Address Fields (Shown for SOLO_249 & PLUS_399) */}
          {activePlanObj.includesPhysicalSticker && (
            <div className="space-y-3 bg-amber-50/70 border-2 border-black rounded-2xl p-4">
              <div className="text-xs font-black uppercase tracking-wider">
                🚚 Physical Sticker Delivery Details ({activePlanObj.physicalStickerCount}{' '}
                {activePlanObj.physicalStickerCount === 1 ? 'Sticker' : 'Stickers'})
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="upgrade-vehicle-label"
                    className="block text-[11px] font-black mb-1"
                  >
                    Vehicle Nickname / Note (Optional)
                  </label>
                  {existingVehicles.length > 0 ? (
                    <select
                      id="upgrade-vehicle-label"
                      value={vehicleLabel}
                      onChange={(e) => setVehicleLabel(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white border-2 border-black text-xs font-bold"
                    >
                      {existingVehicles.map((v) => {
                        const label =
                          v.makeModel?.trim() ||
                          (v.tagSlug ? `Sticker #${v.tagSlug.toUpperCase()}` : 'My Sticker');
                        return (
                          <option key={v.id} value={label}>
                            {label}
                          </option>
                        );
                      })}
                      <option value="">Blank / Pre-printed QR stickers</option>
                    </select>
                  ) : (
                    <input
                      id="upgrade-vehicle-label"
                      type="text"
                      placeholder="e.g. White Swift, Family Vehicles"
                      value={vehicleLabel}
                      onChange={(e) => setVehicleLabel(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl bg-white border-2 border-black text-xs font-bold"
                    />
                  )}
                </div>

                <div>
                  <label
                    htmlFor="upgrade-recipient-name"
                    className="block text-[11px] font-black mb-1"
                  >
                    Receiver Full Name *
                  </label>
                  <input
                    id="upgrade-recipient-name"
                    type="text"
                    required
                    value={recipientName}
                    onChange={(e) => setRecipientName(e.target.value)}
                    placeholder="Full Name"
                    className="w-full px-3 py-2 rounded-xl bg-white border-2 border-black text-xs font-bold"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label
                    htmlFor="upgrade-recipient-email"
                    className="block text-[11px] font-black mb-1"
                  >
                    Email ID (For Tracking) *
                  </label>
                  <input
                    id="upgrade-recipient-email"
                    type="email"
                    required
                    value={recipientEmail}
                    onChange={(e) => setRecipientEmail(e.target.value)}
                    placeholder="you@gmail.com"
                    className="w-full px-3 py-2 rounded-xl bg-white border-2 border-black text-xs font-bold"
                  />
                </div>

                <div>
                  <label
                    htmlFor="upgrade-recipient-phone"
                    className="block text-[11px] font-black mb-1"
                  >
                    Delivery Mobile Number *
                  </label>
                  <input
                    id="upgrade-recipient-phone"
                    type="tel"
                    required
                    maxLength={10}
                    value={recipientPhone}
                    onChange={(e) => setRecipientPhone(e.target.value.replaceAll(/\D/g, ''))}
                    placeholder="10-digit mobile"
                    className="w-full px-3 py-2 rounded-xl bg-white border-2 border-black text-xs font-mono font-bold"
                  />
                </div>

                <div>
                  <label
                    htmlFor="upgrade-pincode"
                    className="block text-[11px] font-black mb-1"
                  >
                    6-Digit Pincode *
                  </label>
                  <input
                    id="upgrade-pincode"
                    type="text"
                    required
                    maxLength={6}
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value.replaceAll(/\D/g, ''))}
                    placeholder="e.g. 411028"
                    className="w-full px-3 py-2 rounded-xl bg-white border-2 border-black text-xs font-mono font-bold"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="upgrade-address-line"
                  className="block text-[11px] font-black mb-1"
                >
                  Flat / House No., Building, Street, Landmark *
                </label>
                <input
                  id="upgrade-address-line"
                  type="text"
                  required
                  value={addressLine}
                  onChange={(e) => setAddressLine(e.target.value)}
                  placeholder="Complete street address"
                  className="w-full px-3 py-2 rounded-xl bg-white border-2 border-black text-xs font-bold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="upgrade-city"
                    className="block text-[11px] font-black mb-1"
                  >
                    City *
                  </label>
                  <input
                    id="upgrade-city"
                    type="text"
                    required
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="e.g. Pune"
                    className="w-full px-3 py-2 rounded-xl bg-white border-2 border-black text-xs font-bold"
                  />
                </div>
                <div>
                  <label
                    htmlFor="upgrade-state"
                    className="block text-[11px] font-black mb-1"
                  >
                    State *
                  </label>
                  <input
                    id="upgrade-state"
                    type="text"
                    required
                    value={stateName}
                    onChange={(e) => setStateName(e.target.value)}
                    placeholder="Maharashtra"
                    className="w-full px-3 py-2 rounded-xl bg-white border-2 border-black text-xs font-bold"
                  />
                </div>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={loadingPay}
            className="w-full py-4 rounded-2xl bg-yellow-400 hover:bg-yellow-300 active:translate-y-0.5 border-3 border-black font-black text-base shadow-[4px_4px_0px_#000] transition disabled:opacity-50"
          >
            {loadingPay
              ? 'Opening Razorpay UPI...'
              : `Pay ₹${activePlanObj.priceInr} & Activate 1-Year Plan →`}
          </button>
        </form>
      </div>
    </main>
  );
}