// ============================================================================
// CosmoForge: Web-Only Simulated AdMob Preview (Banner, Interstitial, Rewarded)
// On Android, real Google Mobile Ads SDK renders native ads automatically.
// ============================================================================

import React, { useEffect, useState } from 'react';
import { Crown, Megaphone, PlayCircle, X } from 'lucide-react';
import { MONETIZATION_CONFIG } from '../monetization/config';
import { useMonetization } from '../monetization/MonetizationContext';

export const SimulatedAdModal: React.FC = () => {
  const { isNative, bannerActive, simulatedAd, completeSimulatedAd, openPaywall } =
    useMonetization();
  const [countdown, setCountdown] = useState<number>(0);

  useEffect(() => {
    if (!simulatedAd) return;
    const total = simulatedAd.type === 'rewarded' ? 5 : 3;
    setCountdown(total);
    const id = window.setInterval(() => {
      setCountdown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [simulatedAd]);

  // Real Android app uses native AdMob SDK views — never show web mock ads on device.
  if (isNative) return null;

  return (
    <>
      {/* Web Test Banner Preview (matches Android bottom banner placement) */}
      {bannerActive && !simulatedAd && (
        <div
          className="fixed bottom-1 left-1/2 -translate-x-1/2 z-10 flex items-center gap-2 px-3 py-1 rounded-full bg-slate-950/95 lg:bg-slate-950/90 border border-slate-700/80 text-[10px] font-mono text-slate-300 shadow-lg lg:backdrop-blur-md pointer-events-auto"
          onMouseDown={(e) => e.stopPropagation()}
          onPointerDown={(e) => e.stopPropagation()}
        >
          <span className="px-1 py-0.2 rounded bg-amber-500/20 text-amber-300 font-bold">
            TEST AD
          </span>
          <span className="hidden sm:inline text-slate-400">
            AdMob Banner ({MONETIZATION_CONFIG.admob.bannerId.slice(-10)})
          </span>
          <span className="sm:hidden text-slate-400">AdMob Banner</span>
          <button
            type="button"
            onClick={() => openPaywall()}
            className="flex items-center gap-1 text-amber-300 hover:text-amber-200 font-bold ml-1"
          >
            <Crown className="w-3 h-3" />
            <span>Remove</span>
          </button>
        </div>
      )}

      {/* Web Test Interstitial / Rewarded Modal */}
      {simulatedAd && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-black/90 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-3xl border border-slate-700 bg-slate-900 p-6 text-center shadow-2xl space-y-4">
            <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
              <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-400/40 font-bold">
                TEST {simulatedAd.type.toUpperCase()} AD
              </span>
              {simulatedAd.type === 'interstitial' ? (
                <button
                  type="button"
                  disabled={countdown > 0}
                  onClick={() => completeSimulatedAd(false)}
                  className="flex items-center gap-1 text-slate-200 hover:text-white disabled:opacity-40"
                >
                  {countdown > 0 ? `Close in ${countdown}s` : 'Close'}
                  <X className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => completeSimulatedAd(false)}
                  className="text-slate-400 hover:text-rose-300"
                >
                  Skip
                </button>
              )}
            </div>

            <div className="w-16 h-16 mx-auto rounded-2xl bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center">
              {simulatedAd.type === 'rewarded' ? (
                <PlayCircle className="w-9 h-9 text-cyan-300" />
              ) : (
                <Megaphone className="w-8 h-8 text-amber-300" />
              )}
            </div>

            <div>
              <h3 className="text-base font-bold text-slate-100">
                {simulatedAd.type === 'rewarded'
                  ? `Rewarded Ad Preview`
                  : `Interstitial Ad Preview`}
              </h3>
              <p className="text-xs text-slate-400 mt-1">
                {simulatedAd.type === 'rewarded'
                  ? `On Android, your real Google AdMob Rewarded Ad plays here to unlock ${
                      simulatedAd.label || 'this feature'
                    } for 24h.`
                  : 'On Android, your real Google AdMob Interstitial Ad displays here between sessions.'}
              </p>
            </div>

            {simulatedAd.type === 'rewarded' ? (
              <button
                type="button"
                disabled={countdown > 0}
                onClick={() => completeSimulatedAd(true)}
                className="w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 to-cyan-400 text-slate-950 font-bold text-sm transition disabled:opacity-50"
              >
                {countdown > 0
                  ? `Claim Reward in ${countdown}s...`
                  : 'Claim Reward & Unlock'}
              </button>
            ) : (
              <button
                type="button"
                disabled={countdown > 0}
                onClick={() => completeSimulatedAd(false)}
                className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-100 font-bold text-sm transition disabled:opacity-50"
              >
                {countdown > 0 ? `Continue in ${countdown}s...` : 'Continue to CosmoForge'}
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
};
