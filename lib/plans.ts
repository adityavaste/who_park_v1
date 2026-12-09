// lib/plans.ts
export type PlanType = 'BASIC_199' | 'SOLO_249' | 'PLUS_399' | 'BUSINESS_999';
export type LegacyPlanType = PlanType | 'PLUS_299';



export interface PlanConfig {
  id: PlanType;
  name: string;
  badge: string;
  shortName: string;
  priceInr: number;
  amountPaise: number;
  maxVehicles: number;
  includesPhysicalSticker: boolean;
  physicalStickerCount: number;
  validityDays: number;
  features: string[];
}

export interface ShippingAddressInput {
  plateNumber?: string;
  vehicleLabel?: string;
  makeModel?: string;
  recipientName: string;
  recipientEmail: string;
  recipientPhone: string;
  addressLine: string;
  city: string;
  state: string;
  pincode: string;
}

export const PLANS: Record<PlanType, PlanConfig> = {
  BASIC_199: {
    id: 'BASIC_199',
    name: 'WHO PARK Essential (1 Year • 1 Vehicle)',
    badge: 'Digital Starter',
    shortName: 'WHO PARK Essential',
    priceInr: 199,
    amountPaise: 19900,
    maxVehicles: 1,
    includesPhysicalSticker: false,
    physicalStickerCount: 0,
    validityDays: 365,
    features: [
      'Register 1 vehicle (Car or Bike)',
      'Instant self-print QR windshield sticker (PDF/PNG)',
      'Unlimited anonymous push alerts & WebRTC calls',
      'Valid for 1 full year (365 days)',
    ],
  },
  SOLO_249: {
    id: 'SOLO_249',
    name: 'WHO PARK Solo + 1 Physical Sticker (1 Year • 1 Vehicle)',
    badge: '1 Sticker Delivered',
    shortName: 'WHO PARK Solo + 1 Sticker',
    priceInr: 249,
    amountPaise: 24900,
    maxVehicles: 1,
    includesPhysicalSticker: true,
    physicalStickerCount: 1,
    validityDays: 365,
    features: [
      'Register 1 vehicle (Car or Bike)',
      '1 weather-proof physical QR sticker delivered free',
      'Instant digital QR access while sticker ships',
      'Unlimited anonymous alerts & calls for 1 year',
    ],
  },
  PLUS_399: {
    id: 'PLUS_399',
    name: 'WHO PARK Family Trio + 3 Stickers (1 Year • 3 Vehicles)',
    badge: 'Most Popular',
    shortName: 'WHO PARK Trio + 3 Stickers',
    priceInr: 399,
    amountPaise: 39900,
    maxVehicles: 3,
    includesPhysicalSticker: true,
    physicalStickerCount: 3,
    validityDays: 365,
    features: [
      'Register up to 3 family vehicles (Cars & Bikes)',
      '3 weather-proof physical QR stickers delivered free',
      'Instant self-print QRs for all 3 vehicles',
      'Unlimited anonymous alerts & calls for 1 year',
    ],
  },
  BUSINESS_999: {
    id: 'BUSINESS_999',
    name: 'WHO PARK Business Fleet (1 Year • 10 Vehicles)',
    badge: 'Business / Fleet',
    shortName: 'WHO PARK Business (10 Vehicles)',
    priceInr: 999,
    amountPaise: 99900,
    maxVehicles: 10,
    includesPhysicalSticker: false,
    physicalStickerCount: 0,
    validityDays: 365,
    features: [
      'Register up to 10 fleet or society vehicles',
      'Self-print QR stickers for all 10 vehicles',
      'Centralized alert & call dashboard',
      'Valid for 1 full year (365 days)',
    ],
  },
};

export function isPlanActive(user: {
  plan?: string | null;
  planExpiresAt?: Date | string | null;
}): boolean {
  if (!user.plan || user.plan === 'NONE') return false;
  if (!user.planExpiresAt) return false;
  return new Date(user.planExpiresAt).getTime() > Date.now();
}

export function getAllowedVehicleLimit(user: {
  plan?: string | null;
  planExpiresAt?: Date | string | null;
}): number {
  if (!isPlanActive(user)) return 0;
  // Backward compatibility for existing ₹299 subscribers
  if (user.plan === 'PLUS_299') return 3;
  const planKey = user.plan as PlanType;
  return PLANS[planKey]?.maxVehicles ?? 0;
}

export function computeNewExpiryDate(
  currentExpiresAt?: Date | string | null,
  validityDays = 365
): Date {
  const now = Date.now();
  const existingTime = currentExpiresAt ? new Date(currentExpiresAt).getTime() : 0;
  const baseTime = existingTime > now ? existingTime : now;
  return new Date(baseTime + validityDays * 24 * 60 * 60 * 1000);
}

