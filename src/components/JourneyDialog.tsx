// ============================================================================
// CosmoForge: "My Journey" - today's challenge, space rank and badges
// ============================================================================

import React from 'react';
import { CalendarCheck, Check, Play, Star } from 'lucide-react';
import { useT } from '../i18n';
import { BADGES, earnedBadges, JourneySnapshot, rankFor } from '../journey';
import { Modal } from './Modal';

interface JourneyDialogProps {
  snapshot: JourneySnapshot;
  challengeTitle: string;
  isTodayDone: boolean;
  onPlayToday: () => void;
  onClose: () => void;
}

export const JourneyDialog: React.FC<JourneyDialogProps> = ({
  snapshot,
  challengeTitle,
  isTodayDone,
  onPlayToday,
  onClose,
}) => {
  const t = useT();
  const earned = earnedBadges(snapshot).length;
  const rank = rankFor(earned);
  const { daily } = snapshot;

  return (
    <Modal labelledBy="journey-title" onClose={onClose}>
      <h2 id="journey-title" className="text-lg font-bold pr-10">
        {t('My Journey')}
      </h2>

      <div className="mt-3 rounded-2xl border border-fuchsia-500/40 bg-fuchsia-950/40 p-3 flex items-center gap-3">
        <CalendarCheck className="w-6 h-6 text-fuchsia-300 shrink-0" aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <div className="text-[11px] text-fuchsia-200">{t("Today's challenge")}</div>
          <div className="text-sm font-bold">{t(challengeTitle)}</div>
          {daily.total > 0 && (
            <div className="text-[11px] text-slate-300">
              {t('Days finished: {total} · In a row: {streak}', { total: daily.total, streak: daily.streak })}
            </div>
          )}
        </div>
        {isTodayDone ? (
          <span className="flex items-center gap-1 text-xs font-bold text-emerald-300 shrink-0">
            <Check className="w-4 h-4" aria-hidden="true" /> {t('Done')} {daily.stars}
            <Star className="w-3 h-3 fill-amber-300 text-amber-300" aria-hidden="true" />
          </span>
        ) : (
          <button
            type="button"
            onClick={onPlayToday}
            className="min-h-[40px] px-4 rounded-xl bg-fuchsia-600 hover:bg-fuchsia-500 text-sm font-bold flex items-center gap-1.5 shrink-0 transition"
          >
            <Play className="w-4 h-4" aria-hidden="true" /> {t('Play')}
          </button>
        )}
      </div>

      <div className="mt-4">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-sm">
            {t('Rank:')} <b className="text-amber-300">{t(rank.name)}</b>
          </span>
          <span className="text-xs text-slate-400">
            {t('{n} of {total} badges', { n: earned, total: BADGES.length })}
          </span>
        </div>
        <div className="mt-1.5 h-2 rounded-full bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-amber-400 to-orange-500"
            style={{ width: `${(earned / BADGES.length) * 100}%` }}
          />
        </div>
        {rank.next && (
          <p className="mt-1 text-[11px] text-slate-400">
            {t('Badges to reach {rank}: {n}', { rank: t(rank.next.name), n: rank.next.from - earned })}
          </p>
        )}
      </div>

      <ul className="mt-3 grid grid-cols-2 gap-2">
        {BADGES.map((badge) => {
          const progress = Math.min(badge.goal, badge.progress(snapshot));
          const isEarned = progress >= badge.goal;
          return (
            <li
              key={badge.id}
              className={`rounded-xl border p-2.5 ${
                isEarned ? 'border-amber-400/50 bg-amber-500/10' : 'border-slate-800 bg-slate-900/60'
              }`}
            >
              <div className="flex items-center gap-2">
                <span className={`text-xl ${isEarned ? '' : 'grayscale opacity-50'}`} aria-hidden="true">
                  {badge.icon}
                </span>
                <span className="text-xs font-bold leading-tight">{t(badge.title)}</span>
                {isEarned && <Check className="w-4 h-4 ml-auto text-emerald-400 shrink-0" aria-label={t('Earned')} />}
              </div>
              <p className="mt-1 text-[11px] text-slate-400 leading-snug">
                {t(badge.hint)}
                {!isEarned && badge.goal > 1 && ` (${progress}/${badge.goal})`}
              </p>
            </li>
          );
        })}
      </ul>
    </Modal>
  );
};
