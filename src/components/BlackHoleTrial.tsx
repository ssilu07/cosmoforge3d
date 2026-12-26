// ============================================================================
// CosmoForge: One free minute with a black hole (offer, countdown and ending)
// ============================================================================

import React from 'react';
import { useT } from '../i18n';
import { Modal } from './Modal';

export const TRIAL_SECONDS = 60;

export type TrialState = { phase: 'offer' } | { phase: 'running'; left: number } | { phase: 'ended'; swallowed: number };

interface BlackHoleTrialProps {
  state: TrialState;
  onStart: () => void;
  onClose: () => void;
  onSeePro: () => void;
}

const primary =
  'w-full min-h-[44px] rounded-xl font-bold text-sm bg-gradient-to-r from-violet-500 to-fuchsia-500 text-white transition active:scale-[0.98]';
const secondary =
  'w-full min-h-[44px] rounded-xl font-semibold text-sm border border-slate-700 text-slate-200 hover:bg-slate-800 transition';

export const BlackHoleTrial: React.FC<BlackHoleTrialProps> = ({ state, onStart, onClose, onSeePro }) => {
  const t = useT();

  if (state.phase === 'running') {
    return (
      <div className="absolute top-[7.75rem] lg:top-20 left-1/2 -translate-x-1/2 z-20 pointer-events-none px-3.5 py-1.5 rounded-full bg-violet-950/95 border border-violet-400/60 text-violet-100 text-xs font-bold whitespace-nowrap tabular-nums">
        🕳️ {t('Free black hole: {n} s left', { n: state.left })}
      </div>
    );
  }

  const isOffer = state.phase === 'offer';
  return (
    <Modal labelledBy="trial-title" onClose={onClose}>
      <div className="text-center pt-2">
        <div
          className="mx-auto w-20 h-20 rounded-full bg-black ring-4 ring-amber-300/80 shadow-[0_0_45px_12px_rgba(251,146,60,0.55)]"
          aria-hidden="true"
        />
        <h2 id="trial-title" className="mt-6 text-lg font-bold">
          {isOffer ? t('Try a black hole for free') : t('Your free minute is over')}
        </h2>
        <p className="mt-2 text-sm text-slate-300 leading-relaxed">
          {isOffer
            ? t('For 60 seconds, watch a black hole swallow the Solar System. No ad and no payment. You can do this once.')
            : t('The black hole swallowed {n} worlds. With Pro you can launch black holes any time.', { n: state.swallowed })}
        </p>
      </div>
      <div className="mt-5 space-y-2">
        {isOffer ? (
          <>
            <button type="button" onClick={onStart} className={primary}>
              {t('Start')}
            </button>
            <button type="button" onClick={onClose} className={secondary}>
              {t('Not now')}
            </button>
          </>
        ) : (
          <>
            <button type="button" onClick={onClose} className={primary}>
              {t('Bring the planets back')}
            </button>
            <button type="button" onClick={onSeePro} className={secondary}>
              {t('See Pro')}
            </button>
          </>
        )}
      </div>
    </Modal>
  );
};
