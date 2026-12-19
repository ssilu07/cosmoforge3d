// ============================================================================
// CosmoForge: Centralized Monetization Configuration (AdMob & Google Play IAP)
// Replace TEST IDs below with your real AdMob & Play Console IDs before release.
// ============================================================================

import { BodyType } from '../types';

export const MONETIZATION_CONFIG = {
  /** Set to false only when you have replaced every ID with real production IDs. */
  isTestMode: false,

  /**
   * Google AdMob Production IDs
   * Also mirrored in: android/app/src/main/res/values/strings.xml
   */
  admob: {
    appId: 'ca-app-pub-1811294933992844~4835105149',
    bannerId: 'ca-app-pub-1811294933992844/5657232221',
    interstitialId: 'ca-app-pub-1811294933992844/9163719622',
    rewardedId: 'ca-app-pub-1811294933992844/4643533453',
  },

  /** Minimum time between interstitial ads (in milliseconds). */
  interstitialCooldownMs: 3 * 60 * 1000, // 3 minutes

  /** How many mode switches / puzzle resets happen before the first interstitial. */
  interstitialGraceActions: 3,

  /**
   * Google Play Billing Product IDs
   * - One-time (inapp): Create under Monetize > One-time products
   * - Subscription (subs): Create under Monetize > Subscriptions
   */
  products: {
    proUnlock: {
      id: 'cosmoforge_pro_unlock',
      type: 'inapp' as const,
      title: 'CosmoForge Pro (Lifetime)',
      subtitle: 'Unlock everything forever + Remove all ads',
      fallbackPrice: '₹149',
      badge: 'BEST VALUE',
    },
    proMonthly: {
      id: 'cosmoforge_pro_monthly',
      type: 'subs' as const,
      title: 'CosmoForge Pro (Monthly)',
      subtitle: 'All features & ad-free • Cancel anytime',
      fallbackPrice: '₹49/mo',
      badge: 'MONTHLY',
    },
  },

  /** How long a rewarded ad temporarily unlocks a single feature (in ms). */
  rewardedUnlockDurationMs: 24 * 60 * 60 * 1000, // 24 hours
} as const;

export type ProductId =
  | typeof MONETIZATION_CONFIG.products.proUnlock.id
  | typeof MONETIZATION_CONFIG.products.proMonthly.id;

export type BillingProductType = 'inapp' | 'subs';

export type FeatureKey =
  | `body:${BodyType}`
  | `lab:${number}`
  | `mission:${number}`
  | `puzzle:${number}`
  | 'director_mode';

/** Exotic celestial bodies that require Pro or a Rewarded Ad unlock. */
export const PREMIUM_BODY_TYPES: ReadonlySet<BodyType> = new Set<BodyType>([
  'hypergiant',
  'pulsar',
  'black_hole',
]);

/** Zero-based lab indices that require Pro or a Rewarded Ad unlock (Lab 1 is free). */
export const PREMIUM_LAB_INDICES: ReadonlySet<number> = new Set<number>([1, 2]);

/** Zero-based real mission indices that require Pro or a Rewarded Ad unlock (Chandrayaan-3 is free). */
export const PREMIUM_MISSION_INDICES: ReadonlySet<number> = new Set<number>([1, 2]);

/** Zero-based puzzle indices that require Pro or a Rewarded Ad unlock (Puzzles 1 & 2 are free). */
export const PREMIUM_PUZZLE_INDICES: ReadonlySet<number> = new Set<number>([2, 3, 4]);

export function isFeaturePremiumByDefault(key: FeatureKey): boolean {
  if (key === 'director_mode') return true;
  if (key.startsWith('body:')) {
    const bodyType = key.slice(5) as BodyType;
    return PREMIUM_BODY_TYPES.has(bodyType);
  }
  if (key.startsWith('lab:')) {
    return PREMIUM_LAB_INDICES.has(Number(key.slice(4)));
  }
  if (key.startsWith('mission:')) {
    return PREMIUM_MISSION_INDICES.has(Number(key.slice(8)));
  }
  if (key.startsWith('puzzle:')) {
    return PREMIUM_PUZZLE_INDICES.has(Number(key.slice(7)));
  }
  return false;
}
