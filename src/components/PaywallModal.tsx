// ============================================================================
// CosmoForge: Pro Upgrade & Remove Ads Paywall Modal
// Supports Google Play Billing IAP + Optional Rewarded Ad 24h Unlock
// ============================================================================

import React, { useEffect } from 'react';
import {
  Check,
  Crown,
  Loader2,
  PlayCircle,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { MONETIZATION_CONFIG } from '../monetization/config';
import { useT } from '../i18n';
import { useMonetization } from '../monetization/MonetizationContext';

const PRO_BENEFITS = [
  'Remove all Banner & Interstitial ads forever',
  'Unlock Hypergiant, Pulsar & Black Hole in Sandbox',
  'All 3 Guided Physics Labs (Vis-Viva, Kepler, Roche)',
  'All Real Space Missions (Chandrayaan-3, Apollo 8, JWST)',
  'All 5 Orbital Puzzles & Director Video Mode',
];

export const PaywallModal: React.FC = () => {
  const t = useT();
  const {
    paywallRequest,
    closePaywall,
    isPro,
    isTestMode,
    isBusy,
    statusMessage,
    productDetails,
    purchaseProduct,
    restorePurchases,
    watchRewardedToUnlock,
    adPrivacyOptionsRequired,
    openAdPrivacyOptions,
  } = useMonetization();

  useEffect(() => {
    if (!paywallRequest) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isBusy) closePaywall();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [paywallRequest, isBusy, closePaywall]);

  if (!paywallRequest) return null;

  const proCfg = MONETIZATION_CONFIG.products.proUnlock;
  const monthlyCfg = MONETIZATION_CONFIG.products.proMonthly;
  const proPrice = productDetails[proCfg.id]?.formattedPrice || proCfg.fallbackPrice;
  const monthlyPrice = productDetails[monthlyCfg.id]?.formattedPrice
    ? `${productDetails[monthlyCfg.id].formattedPrice}${t('/mo')}`
    : monthlyCfg.fallbackPrice;

  const canWatchRewarded = Boolean(paywallRequest.featureKey);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-slate-950/80 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-labelledby="paywall-title"
      onClick={() => {
        if (!isBusy) closePaywall();
      }}
    >
      <div
        className="relative w-full max-w-md max-h-[92dvh] overflow-y-auto rounded-3xl border border-amber-400/35 bg-gradient-to-b from-slate-900 via-slate-950 to-slate-950 shadow-[0_0_60px_rgba(245,158,11,0.2)] p-5 sm:p-6 text-slate-100"
        onClick={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={closePaywall}
          disabled={isBusy}
          aria-label={t('Close Upgrade Dialog')}
          className="absolute top-3.5 right-3.5 min-w-[34px] min-h-[34px] flex items-center justify-center rounded-xl bg-slate-900/90 border border-slate-800 text-slate-400 hover:text-white hover:bg-slate-800 transition disabled:opacity-50"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Header */}
        <div className="flex flex-col items-center text-center mb-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-400 via-orange-500 to-fuchsia-600 flex items-center justify-center shadow-lg shadow-amber-500/30 mb-3 ring-2 ring-amber-300/40">
            <Crown className="w-7 h-7 text-slate-950" />
          </div>
          <div className="flex items-center gap-2">
            <h2
              id="paywall-title"
              className="text-xl font-extrabold tracking-tight bg-gradient-to-r from-amber-200 via-yellow-300 to-cyan-300 bg-clip-text text-transparent"
            >
              CosmoForge Pro
            </h2>
            {isTestMode && (
              <span className="px-1.5 py-0.5 rounded-md text-[9px] font-mono font-bold bg-amber-500/20 text-amber-300 border border-amber-400/40">
                TEST
              </span>
            )}
          </div>
          <p className="text-xs text-slate-300 mt-1 max-w-xs">
            {paywallRequest.featureLabel
              ? t('Unlock {feature} and the full universe simulation.', {
                  feature: t(paywallRequest.featureLabel),
                })
              : t('Go ad-free and unlock every simulation, mission, and cosmic tool.')}
          </p>
        </div>

        {/* Rewarded Ad Free Option (when triggered from a locked item) */}
        {canWatchRewarded && !isPro && (
          <button
            type="button"
            disabled={isBusy}
            onClick={() =>
              watchRewardedToUnlock(paywallRequest.featureKey, paywallRequest.featureLabel)
            }
            className="w-full mb-3.5 py-2.5 px-4 rounded-2xl bg-gradient-to-r from-cyan-500/20 to-emerald-500/20 hover:from-cyan-500/30 hover:to-emerald-500/30 border border-cyan-400/50 text-cyan-200 font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition active:scale-[0.98] disabled:opacity-60"
          >
            {isBusy ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <PlayCircle className="w-4 h-4 text-cyan-300" />
            )}
            <span>{t('Watch 1 Ad to Unlock Free (24h)')}</span>
          </button>
        )}

        {/* Benefits List */}
        <div className="rounded-2xl bg-slate-900/70 border border-slate-800/80 p-3.5 mb-4 space-y-2">
          {PRO_BENEFITS.map((benefit) => (
            <div key={benefit} className="flex items-start gap-2.5 text-xs text-slate-200">
              <span className="mt-0.5 w-4 h-4 rounded-full bg-emerald-500/20 text-emerald-400 flex items-center justify-center shrink-0">
                <Check className="w-3 h-3" />
              </span>
              <span>{t(benefit)}</span>
            </div>
          ))}
        </div>

        {/* Status Message */}
        {statusMessage && (
          <div className="mb-3 px-3 py-2 rounded-xl bg-cyan-500/10 border border-cyan-400/40 text-cyan-200 text-xs text-center">
            {t(statusMessage)}
          </div>
        )}

        {/* Product Purchase Buttons */}
        <div className="space-y-2.5">
          {/* Pro Lifetime Unlock (One-Time) */}
          <button
            type="button"
            disabled={isBusy || isPro}
            onClick={() => purchaseProduct(proCfg.id, 'inapp')}
            className="w-full relative rounded-2xl p-3.5 bg-gradient-to-r from-amber-400 via-orange-400 to-amber-500 hover:from-amber-300 hover:to-orange-400 text-slate-950 font-bold shadow-lg shadow-amber-500/25 flex items-center justify-between transition active:scale-[0.98] disabled:opacity-60"
          >
            <div className="text-left">
              <div className="flex items-center gap-1.5 text-sm font-extrabold">
                <Sparkles className="w-4 h-4" />
                <span>{isPro ? t('CosmoForge Pro Owned') : t(proCfg.title)}</span>
              </div>
              <div className="text-[11px] font-medium text-slate-900/80">
                {t(proCfg.subtitle)}
              </div>
            </div>
            <div className="text-right shrink-0 ml-2">
              <span className="block text-[9px] font-mono uppercase font-extrabold bg-slate-950/15 px-1.5 py-0.5 rounded-full mb-0.5">
                {t(proCfg.badge)}
              </span>
              <span className="text-base font-black font-mono">
                {isPro ? '✓' : proPrice}
              </span>
            </div>
          </button>

          {/* Pro Monthly Subscription */}
          {!isPro && (
            <button
              type="button"
              disabled={isBusy}
              onClick={() => purchaseProduct(monthlyCfg.id, 'subs')}
              className="w-full rounded-2xl p-3 bg-slate-900/90 hover:bg-slate-800/90 border border-cyan-500/40 text-slate-100 flex items-center justify-between transition active:scale-[0.98] disabled:opacity-60"
            >
              <div className="text-left">
                <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold">
                  <ShieldCheck className="w-4 h-4 text-cyan-400" />
                  <span>{t(monthlyCfg.title)}</span>
                </div>
                <div className="text-[11px] text-slate-400">{t(monthlyCfg.subtitle)}</div>
              </div>
              <div className="text-right shrink-0 ml-2">
                <span className="block text-[9px] font-mono uppercase font-bold text-cyan-300/90 mb-0.5">
                  {t(monthlyCfg.badge)}
                </span>
                <span className="text-sm font-bold font-mono text-cyan-300">
                  {monthlyPrice}
                </span>
              </div>
            </button>
          )}
        </div>

        {/* Footer: Restore Purchases + Billing Note */}
        <div className="mt-4 pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2 text-[11px] text-slate-400">
          <button
            type="button"
            disabled={isBusy}
            onClick={restorePurchases}
            className="flex items-center gap-1 text-slate-300 hover:text-cyan-300 transition disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t('Restore Purchases')}</span>
          </button>
          <span className="text-[10px] font-mono text-slate-500">
            {t('Lifetime or cancel monthly anytime')}
          </span>
        </div>
        {adPrivacyOptionsRequired && !isPro && (
          <button
            type="button"
            disabled={isBusy}
            onClick={() => void openAdPrivacyOptions()}
            className="mt-1 text-[11px] text-slate-400 underline hover:text-cyan-300 transition disabled:opacity-50"
          >
            {t('Ad privacy choices')}
          </button>
        )}
      </div>
    </div>
  );
};
