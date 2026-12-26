// ============================================================================
// CosmoForge: Monetization Context (AdMob + Google Play Billing IAP)
// Handles entitlements, rewarded unlocks, interstitial cooldowns & paywall.
// ============================================================================

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import confetti from 'canvas-confetti';
import {
  FeatureKey,
  MONETIZATION_CONFIG,
  ProductId,
  isFeaturePremiumByDefault,
} from './config';
import {
  BillingProductDetails,
  NativeAdMob,
  NativeBilling,
  isNativeAndroid,
} from './nativePlugins';

const STORAGE_KEYS = {
  ownedProducts: 'cosmoforge_owned_products_v1',
  rewardedUnlocks: 'cosmoforge_rewarded_unlocks_v1',
} as const;

export interface PaywallRequest {
  featureKey?: FeatureKey;
  featureLabel?: string;
  onUnlocked?: () => void;
}

export interface SimulatedAdState {
  type: 'interstitial' | 'rewarded';
  label?: string;
  resolve: (rewarded: boolean) => void;
}

interface MonetizationContextValue {
  isNative: boolean;
  isTestMode: boolean;
  isPro: boolean;
  adsRemoved: boolean;
  bannerActive: boolean;
  productDetails: Record<string, BillingProductDetails>;
  isBusy: boolean;
  statusMessage: string | null;
  clearStatusMessage: () => void;

  /** True if the feature is free, owned via Pro, or has an active rewarded unlock. */
  isUnlocked: (key: FeatureKey) => boolean;
  /** Remaining ms for a rewarded temporary unlock, or 0 if not temp-unlocked. */
  getTempUnlockRemainingMs: (key: FeatureKey) => number;

  /** Opens one feature until `endTrial`, which returns whether it stays unlocked anyway. Not saved. */
  startTrial: (key: FeatureKey) => void;
  endTrial: () => boolean;

  /** Runs `action` immediately if unlocked, otherwise opens the Paywall modal. */
  requireAccess: (key: FeatureKey, label: string, action: () => void) => void;

  /** Paywall state & controls */
  paywallRequest: PaywallRequest | null;
  openPaywall: (request?: PaywallRequest) => void;
  closePaywall: () => void;

  /** Ad controls */
  setBannerSuppressed: (suppressed: boolean) => void;
  /** True where people must be able to revisit their ad consent choice. */
  adPrivacyOptionsRequired: boolean;
  openAdPrivacyOptions: () => Promise<void>;
  maybeShowInterstitial: (reason?: string) => Promise<void>;
  watchRewardedToUnlock: (key?: FeatureKey, label?: string) => Promise<boolean>;

  /** Purchase controls */
  purchaseProduct: (productId: ProductId, productType?: 'inapp' | 'subs') => Promise<boolean>;
  restorePurchases: () => Promise<void>;

  /** Web-only simulated ad preview modal state */
  simulatedAd: SimulatedAdState | null;
  completeSimulatedAd: (rewarded: boolean) => void;
}

const MonetizationContext = createContext<MonetizationContextValue | null>(null);

function readStoredStringArray(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

function readStoredRewardedMap(): Record<string, number> {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.rewardedUnlocks);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const now = Date.now();
    const cleaned: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'number' && v > now) {
        cleaned[k] = v;
      }
    }
    return cleaned;
  } catch {
    return {};
  }
}

export const MonetizationProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const isNative = useMemo(() => isNativeAndroid(), []);
  const [ownedProducts, setOwnedProducts] = useState<string[]>(() =>
    readStoredStringArray(STORAGE_KEYS.ownedProducts)
  );
  const [rewardedUnlocks, setRewardedUnlocks] = useState<Record<string, number>>(() =>
    readStoredRewardedMap()
  );
  const [productDetails, setProductDetails] = useState<Record<string, BillingProductDetails>>({});
  const [paywallRequest, setPaywallRequest] = useState<PaywallRequest | null>(null);
  const [bannerSuppressed, setBannerSuppressed] = useState<boolean>(false);
  const [isBusy, setIsBusy] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [simulatedAd, setSimulatedAd] = useState<SimulatedAdState | null>(null);

  const actionCountRef = useRef<number>(0);
  const lastInterstitialAtRef = useRef<number>(0);
  const initializedRef = useRef<boolean>(false);
  const adsInitializedRef = useRef<boolean>(false);
  const [billingChecked, setBillingChecked] = useState<boolean>(false);
  const [adPrivacyOptionsRequired, setAdPrivacyOptionsRequired] = useState<boolean>(false);
  /** Bumped when a purchase starts or ends, so an older ownership query cannot overwrite its result. */
  const purchaseEpochRef = useRef<number>(0);
  const purchaseInFlightRef = useRef<boolean>(false);

  const proMonthlyId = MONETIZATION_CONFIG.products.proMonthly.id;
  const proId = MONETIZATION_CONFIG.products.proUnlock.id;

  const isPro = ownedProducts.includes(proId) || ownedProducts.includes(proMonthlyId);
  const adsRemoved = isPro;
  const bannerActive = !adsRemoved && !bannerSuppressed;

  // Persist owned products
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.ownedProducts, JSON.stringify(ownedProducts));
    } catch {
      // ignore storage errors
    }
  }, [ownedProducts]);

  // Persist rewarded unlocks
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.rewardedUnlocks, JSON.stringify(rewardedUnlocks));
    } catch {
      // ignore storage errors
    }
  }, [rewardedUnlocks]);

  // Google Play is the source of truth: a verified answer replaces the local list, so refunded or
  // expired products lose access. Unverified answers (offline, Play error) never revoke anything.
  const applyOwnedProducts = useCallback((ids: string[], verified: boolean, epoch: number) => {
    if (verified && epoch === purchaseEpochRef.current && !purchaseInFlightRef.current) {
      setOwnedProducts(ids);
    } else if (ids.length > 0) {
      setOwnedProducts((prev) => Array.from(new Set([...prev, ...ids])));
    }
  }, []);

  // Re-check ownership whenever the app returns to the foreground
  useEffect(() => {
    if (!isNative) return;
    const onVisible = () => {
      if (document.visibilityState !== 'visible' || purchaseInFlightRef.current) return;
      const epoch = purchaseEpochRef.current;
      NativeBilling.initialize()
        .then((r) => applyOwnedProducts(r.ownedProductIds ?? [], Boolean(r.verified), epoch))
        .catch((err) => console.warn('[Billing] refresh failed:', err));
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [isNative, applyOwnedProducts]);

  // Initialize Google Play Billing on Android
  useEffect(() => {
    if (!isNative || initializedRef.current) return;
    initializedRef.current = true;

    (async () => {
      try {
        const epoch = purchaseEpochRef.current;
        const billingInit = await NativeBilling.initialize();
        applyOwnedProducts(billingInit.ownedProductIds ?? [], Boolean(billingInit.verified), epoch);
        setBillingChecked(true);
        const { products } = await NativeBilling.queryProducts({
          productIds: [proId],
          subsProductIds: [proMonthlyId],
        });
        if (products && products.length > 0) {
          const map: Record<string, BillingProductDetails> = {};
          for (const p of products) {
            map[p.productId] = p;
          }
          setProductDetails(map);
        }
      } catch (err) {
        console.warn('[Billing] init failed:', err);
      } finally {
        setBillingChecked(true);
      }
    })();
  }, [isNative, proId, proMonthlyId, applyOwnedProducts]);

  // Ask for ad consent and start ads, but only once we know this is not a Pro user
  useEffect(() => {
    if (!isNative || !billingChecked || adsRemoved || adsInitializedRef.current) return;
    adsInitializedRef.current = true;
    NativeAdMob.initialize()
      .then((status) => setAdPrivacyOptionsRequired(status.privacyOptionsRequired))
      .catch((err) => console.warn('[AdMob] init failed:', err));
  }, [isNative, billingChecked, adsRemoved]);

  const openAdPrivacyOptions = useCallback(async () => {
    try {
      const status = await NativeAdMob.showPrivacyOptions();
      setAdPrivacyOptionsRequired(status.privacyOptionsRequired);
    } catch (err) {
      console.warn('[AdMob] privacy options failed:', err);
      setStatusMessage('Ad privacy choices could not be opened. Please try again.');
    }
  }, []);

  // Sync Native Banner Visibility
  useEffect(() => {
    if (!isNative) return;
    if (bannerActive) {
      NativeAdMob.showBanner({
        adUnitId: MONETIZATION_CONFIG.admob.bannerId,
        position: 'bottom',
      }).catch((err) => console.warn('[AdMob] showBanner failed:', err));
    } else {
      NativeAdMob.hideBanner().catch((err) => console.warn('[AdMob] hideBanner failed:', err));
    }
  }, [isNative, bannerActive]);

  const clearStatusMessage = useCallback(() => setStatusMessage(null), []);

  const getTempUnlockRemainingMs = useCallback(
    (key: FeatureKey): number => {
      const expiresAt = rewardedUnlocks[key];
      if (!expiresAt) return 0;
      const diff = expiresAt - Date.now();
      return diff > 0 ? diff : 0;
    },
    [rewardedUnlocks]
  );

  const [trialKey, setTrialKey] = useState<FeatureKey | null>(null);
  const endTrial = useCallback((): boolean => {
    setTrialKey(null);
    return isPro || (trialKey !== null && getTempUnlockRemainingMs(trialKey) > 0);
  }, [isPro, trialKey, getTempUnlockRemainingMs]);

  const isUnlocked = useCallback(
    (key: FeatureKey): boolean => {
      if (isPro || key === trialKey) return true;
      if (!isFeaturePremiumByDefault(key)) return true;
      return getTempUnlockRemainingMs(key) > 0;
    },
    [isPro, trialKey, getTempUnlockRemainingMs]
  );

  const openPaywall = useCallback((request?: PaywallRequest) => {
    setStatusMessage(null);
    setPaywallRequest(request ?? {});
  }, []);

  const closePaywall = useCallback(() => {
    setPaywallRequest(null);
  }, []);

  const requireAccess = useCallback(
    (key: FeatureKey, label: string, action: () => void) => {
      if (isUnlocked(key)) {
        action();
        return;
      }
      openPaywall({
        featureKey: key,
        featureLabel: label,
        onUnlocked: action,
      });
    },
    [isUnlocked, openPaywall]
  );

  const completeSimulatedAd = useCallback(
    (rewarded: boolean) => {
      setSimulatedAd((current) => {
        if (current) {
          current.resolve(rewarded);
        }
        return null;
      });
    },
    []
  );

  const maybeShowInterstitial = useCallback(async () => {
    if (adsRemoved) return;
    actionCountRef.current += 1;
    if (actionCountRef.current < MONETIZATION_CONFIG.interstitialGraceActions) {
      return;
    }
    const now = Date.now();
    if (now - lastInterstitialAtRef.current < MONETIZATION_CONFIG.interstitialCooldownMs) {
      return;
    }

    lastInterstitialAtRef.current = now;
    if (isNative) {
      try {
        await NativeAdMob.showInterstitial({
          adUnitId: MONETIZATION_CONFIG.admob.interstitialId,
        });
      } catch (err) {
        console.warn('[AdMob] interstitial failed:', err);
      }
    } else {
      await new Promise<boolean>((resolve) => {
        setSimulatedAd({ type: 'interstitial', resolve });
      });
    }
  }, [adsRemoved, isNative]);

  const grantTempUnlock = useCallback((key: FeatureKey) => {
    const expiresAt = Date.now() + MONETIZATION_CONFIG.rewardedUnlockDurationMs;
    setRewardedUnlocks((prev) => ({ ...prev, [key]: expiresAt }));
  }, []);

  const watchRewardedToUnlock = useCallback(
    async (key?: FeatureKey, label?: string): Promise<boolean> => {
      setIsBusy(true);
      setStatusMessage(null);
      try {
        let earned = false;
        if (isNative) {
          const result = await NativeAdMob.showRewarded({
            adUnitId: MONETIZATION_CONFIG.admob.rewardedId,
          });
          earned = Boolean(result.rewarded);
          if (!result.shown && !earned) {
            setStatusMessage('Ad is loading, please try again in a moment.');
          }
        } else {
          earned = await new Promise<boolean>((resolve) => {
            setSimulatedAd({ type: 'rewarded', label, resolve });
          });
        }

        if (earned) {
          if (key) {
            grantTempUnlock(key);
          }
          const pendingCallback = paywallRequest?.onUnlocked;
          setPaywallRequest(null);
          confetti({ particleCount: 50, spread: 60, origin: { y: 0.65 } });
          if (pendingCallback) {
            pendingCallback();
          }
          return true;
        }
        return false;
      } catch (err) {
        console.warn('[AdMob] rewarded failed:', err);
        setStatusMessage('Could not load rewarded ad right now. Please try again.');
        return false;
      } finally {
        setIsBusy(false);
      }
    },
    [isNative, grantTempUnlock, paywallRequest]
  );

  const purchaseProduct = useCallback(
    async (productId: ProductId, productType: 'inapp' | 'subs' = 'inapp'): Promise<boolean> => {
      setIsBusy(true);
      setStatusMessage(null);
      try {
        if (isNative) {
          purchaseEpochRef.current += 1;
          purchaseInFlightRef.current = true;
          const result = await NativeBilling.purchase({ productId, productType }).finally(() => {
            purchaseInFlightRef.current = false;
            purchaseEpochRef.current += 1;
          });
          if (result.success) {
            setOwnedProducts((prev) => Array.from(new Set([...prev, productId])));
            const pendingCallback = paywallRequest?.onUnlocked;
            setPaywallRequest(null);
            confetti({ particleCount: 90, spread: 75, origin: { y: 0.6 } });
            if (pendingCallback) pendingCallback();
            return true;
          }
          if (result.pending) {
            setStatusMessage('Purchase pending approval. It will unlock automatically once complete.');
            return false;
          }
          if (!result.cancelled && result.message) {
            setStatusMessage(result.message);
          }
          return false;
        }

        // Web / dev preview simulation
        await new Promise((r) => setTimeout(r, 450));
        setOwnedProducts((prev) => Array.from(new Set([...prev, productId])));
        const pendingCallback = paywallRequest?.onUnlocked;
        setPaywallRequest(null);
        confetti({ particleCount: 90, spread: 75, origin: { y: 0.6 } });
        if (pendingCallback) pendingCallback();
        return true;
      } catch (err) {
        console.warn('[Billing] purchase failed:', err);
        setStatusMessage('Purchase could not be completed. Please try again.');
        return false;
      } finally {
        setIsBusy(false);
      }
    },
    [isNative, paywallRequest]
  );

  const restorePurchases = useCallback(async () => {
    setIsBusy(true);
    setStatusMessage(null);
    try {
      if (isNative) {
        const epoch = purchaseEpochRef.current;
        const result = await NativeBilling.restorePurchases();
        applyOwnedProducts(result.ownedProductIds ?? [], Boolean(result.verified), epoch);
        if (result.ownedProductIds && result.ownedProductIds.length > 0) {
          setStatusMessage('Purchases restored successfully!');
        } else {
          setStatusMessage(result.message || 'No previous purchases found for this account.');
        }
      } else {
        setStatusMessage(
          ownedProducts.length > 0
            ? 'Previous test purchases are active.'
            : 'No previous purchases found (Web Test Mode).'
        );
      }
    } catch (err) {
      console.warn('[Billing] restore failed:', err);
      setStatusMessage('Could not restore purchases right now.');
    } finally {
      setIsBusy(false);
    }
  }, [isNative, ownedProducts.length, applyOwnedProducts]);

  const value = useMemo<MonetizationContextValue>(
    () => ({
      isNative,
      isTestMode: MONETIZATION_CONFIG.isTestMode,
      isPro,
      adsRemoved,
      bannerActive,
      productDetails,
      isBusy,
      statusMessage,
      clearStatusMessage,
      isUnlocked,
      getTempUnlockRemainingMs,
      startTrial: setTrialKey,
      endTrial,
      requireAccess,
      paywallRequest,
      openPaywall,
      closePaywall,
      setBannerSuppressed,
      adPrivacyOptionsRequired,
      openAdPrivacyOptions,
      maybeShowInterstitial,
      watchRewardedToUnlock,
      purchaseProduct,
      restorePurchases,
      simulatedAd,
      completeSimulatedAd,
    }),
    [
      isNative,
      isPro,
      adsRemoved,
      bannerActive,
      productDetails,
      isBusy,
      statusMessage,
      clearStatusMessage,
      isUnlocked,
      getTempUnlockRemainingMs,
      endTrial,
      requireAccess,
      paywallRequest,
      openPaywall,
      closePaywall,
      adPrivacyOptionsRequired,
      openAdPrivacyOptions,
      maybeShowInterstitial,
      watchRewardedToUnlock,
      purchaseProduct,
      restorePurchases,
      simulatedAd,
      completeSimulatedAd,
    ]
  );

  return (
    <MonetizationContext.Provider value={value}>{children}</MonetizationContext.Provider>
  );
};

export function useMonetization(): MonetizationContextValue {
  const ctx = useContext(MonetizationContext);
  if (!ctx) {
    throw new Error('useMonetization must be used inside <MonetizationProvider>');
  }
  return ctx;
}
