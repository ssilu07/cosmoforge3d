// ============================================================================
// CosmoForge: Native Capacitor Plugin Bridges (AdMob & Google Play Billing)
// Falls back cleanly on web/desktop browsers for local preview & testing.
// ============================================================================

import { Capacitor, registerPlugin } from '@capacitor/core';

export interface NativeAdMobPlugin {
  initialize(options: { testMode: boolean }): Promise<{ initialized: boolean }>;
  showBanner(options: { adUnitId: string; position?: 'top' | 'bottom' }): Promise<{ shown: boolean }>;
  hideBanner(): Promise<{ hidden: boolean }>;
  showInterstitial(options: { adUnitId: string }): Promise<{ shown: boolean }>;
  showRewarded(options: { adUnitId: string }): Promise<{ rewarded: boolean; shown: boolean }>;
}

export interface BillingProductDetails {
  productId: string;
  productType?: 'inapp' | 'subs';
  title: string;
  description: string;
  formattedPrice: string;
}

export interface NativeBillingPlugin {
  /** `verified` is true only when Google Play answered every purchase query, so the list is complete. */
  initialize(): Promise<{ ready: boolean; verified?: boolean; ownedProductIds: string[] }>;
  queryProducts(options: {
    productIds: string[];
    subsProductIds?: string[];
  }): Promise<{ products: BillingProductDetails[] }>;
  purchase(options: {
    productId: string;
    productType?: 'inapp' | 'subs';
  }): Promise<{
    success: boolean;
    cancelled?: boolean;
    pending?: boolean;
    productId?: string;
    message?: string;
  }>;
  restorePurchases(): Promise<{ verified?: boolean; ownedProductIds: string[]; message?: string }>;
}

export const NativeAdMob = registerPlugin<NativeAdMobPlugin>('AdMobPlugin');
export const NativeBilling = registerPlugin<NativeBillingPlugin>('BillingPlugin');

export function isNativeAndroid(): boolean {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}
