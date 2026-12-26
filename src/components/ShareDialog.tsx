// ============================================================================
// CosmoForge Web: Native Modal Share Dialog & Cosmic Snapshot Card
// Conforms to modern-web-guidance: native <dialog closedby="any">,
// Async Clipboard API + legacyCopy fallback, role="status" live announcements.
// ============================================================================

import React, { useEffect, useId, useRef, useState } from 'react';
import { Check, Copy, Download, Share2, Sparkles, X } from 'lucide-react';
import { isNativeAndroid } from '../monetization/nativePlugins';
import { useT } from '../i18n';
import { canShare, dataUrlToBlob, shareUniverse } from '../native/media';

const PLAY_STORE_URL = 'https://play.google.com/store/apps/details?id=com.royals.cosmoforge';

interface ShareDialogProps {
  isOpen: boolean;
  onClose: () => void;
  /** Link that opens this universe in a browser, or null when only the code can be shared. */
  shareUrl: string | null;
  shareCode: string;
  /** Opens a pasted link or code; resolves to false if it is not valid. */
  onOpenShared: (text: string) => Promise<boolean>;
  snapshotDataUrl: string | null;
  systemStats: {
    title: string;
    bodyCount: number;
    totalMass: string;
    dominantName: string;
  };
  onDownloadSnapshot: () => void;
}

function legacyCopy(text: string): boolean {
  const previousFocus = document.activeElement as HTMLElement | null;
  const field = Object.assign(document.createElement('textarea'), { value: text });
  field.setAttribute('readonly', '');
  field.style.cssText = 'position:fixed;inset-block-start:0;opacity:0';
  document.body.append(field);
  field.select();
  try {
    return document.execCommand('copy');
  } finally {
    field.remove();
    previousFocus?.focus({ preventScroll: true });
  }
}

export const ShareDialog: React.FC<ShareDialogProps> = ({
  isOpen,
  onClose,
  shareUrl,
  shareCode,
  onOpenShared,
  snapshotDataUrl,
  systemStats,
  onDownloadSnapshot,
}) => {
  const t = useT();
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const urlInputId = useId();
  const openInputId = useId();
  const shareValue = shareUrl ?? shareCode;
  const [pastedText, setPastedText] = useState<string>('');
  const [openFailed, setOpenFailed] = useState<boolean>(false);

  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [liveMessage, setLiveMessage] = useState<string>('');
  const lastAnnouncedRef = useRef<string>('');
  const timerRef = useRef<number | null>(null);

  // Sync open state with native showModal()
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen && !dialog.open) {
      dialog.showModal();
      setCopyStatus('idle');
      setLiveMessage('');
      setPastedText('');
      setOpenFailed(false);
    } else if (!isOpen && dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  // Handle native dialog close (Esc, backdrop light-dismiss, or form close) + Safari closedby fallback
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      dialog.returnValue = '';
      onClose();
    };
    dialog.addEventListener('close', handleClose);

    // Fallback for browsers lacking <dialog closedby="any">
    let cleanupFallback: (() => void) | undefined;
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const outside = (e: PointerEvent) => {
        const r = dialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      const onPointerDown = (e: PointerEvent) => {
        pressedOutside = outside(e);
      };
      const onPointerUp = (e: PointerEvent) => {
        if (pressedOutside && outside(e)) {
          dialog.close();
        }
        pressedOutside = false;
      };
      dialog.addEventListener('pointerdown', onPointerDown);
      dialog.addEventListener('pointerup', onPointerUp);
      cleanupFallback = () => {
        dialog.removeEventListener('pointerdown', onPointerDown);
        dialog.removeEventListener('pointerup', onPointerUp);
      };
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      cleanupFallback?.();
    };
  }, [onClose]);

  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearTimeout(timerRef.current);
    };
  }, []);

  const announceCopy = (ok: boolean) => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    let msg = ok ? t('Copied') : t('Copy failed');
    if (msg === lastAnnouncedRef.current) {
      msg += '\u00A0';
    }
    lastAnnouncedRef.current = msg;
    setCopyStatus(ok ? 'copied' : 'failed');
    setLiveMessage('');
    requestAnimationFrame(() => setLiveMessage(msg));

    timerRef.current = window.setTimeout(() => {
      setCopyStatus('idle');
      setLiveMessage('');
    }, 2200);
  };

  const handleCopyLink = async () => {
    if (!shareValue) return;
    try {
      await navigator.clipboard.writeText(shareValue);
      announceCopy(true);
    } catch {
      const ok = legacyCopy(shareValue);
      announceCopy(ok);
    }
  };

  const handleNativeShare = async () => {
    const intro = t(
      'Explore this live N-body spacetime simulation ({count} bodies, {mass}) in CosmoForge!',
      { count: systemStats.bodyCount, mass: systemStats.totalMass }
    );
    const text = shareUrl
      ? isNativeAndroid()
        ? `${intro}\n${shareUrl}`
        : intro
      : `${intro}\n\n${t('Get the app:')} ${PLAY_STORE_URL}\n${t('Then tap Share and paste this message to open my universe:')}\n${shareCode}`;
    try {
      await shareUniverse({
        title: `CosmoForge — ${systemStats.title}`,
        text,
        url: shareUrl,
        image: snapshotDataUrl ? dataUrlToBlob(snapshotDataUrl) : null,
      });
    } catch {
      // User cancelled share sheet
    }
  };

  const handleOpenPasted = async (e: React.FormEvent) => {
    e.preventDefault();
    setOpenFailed(!(await onOpenShared(pastedText)));
  };

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-labelledby={titleId}
      className="m-auto w-[540px] max-w-[94vw] rounded-2xl bg-slate-950/95 text-slate-100 border border-slate-700/80 shadow-[0_0_50px_rgba(0,240,255,0.2)] p-0 backdrop:bg-slate-950/75"
    >
      <div className="p-5 space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-cyan-500 to-violet-500 flex items-center justify-center shadow-lg shadow-cyan-500/20">
              <Sparkles className="w-4 h-4 text-slate-950" />
            </div>
            <div>
              <h1 id={titleId} className="text-base font-bold text-slate-100 leading-tight">
                {t('Share Universe & Cosmic Snapshot')}
              </h1>
              <p className="text-[11px] text-slate-400 font-mono">
                {shareUrl
                  ? t('Anyone with this link opens the exact orbital state')
                  : t('Anyone with this code opens the exact orbital state')}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label={t('Close Share Dialog')}
            className="min-w-[28px] min-h-[28px] p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Cosmic Snapshot Card Preview */}
        <div className="rounded-xl overflow-hidden border border-slate-800 bg-slate-900/80">
          {snapshotDataUrl ? (
            <img
              src={snapshotDataUrl}
              alt={t('CosmoForge 3D Simulation Snapshot Card')}
              className="w-full max-h-[250px] object-cover bg-[#02040a]"
            />
          ) : (
            <div className="h-44 flex items-center justify-center text-xs text-slate-500 font-mono">
              {t('Generating 3D Cosmic Snapshot...')}
            </div>
          )}

          {/* Telemetry Summary Bar */}
          <div className="px-3 sm:px-3.5 py-2.5 bg-slate-950/90 border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-slate-300 min-w-0">
              <span className="text-cyan-300 font-bold">{systemStats.title}</span>
              <span>• {t('{count} Bodies', { count: systemStats.bodyCount })}</span>
              <span>• {systemStats.totalMass}</span>
            </div>
            <button
              type="button"
              onClick={onDownloadSnapshot}
              className="shrink-0 flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-cyan-300 font-semibold transition"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t('Save PNG')}</span>
            </button>
          </div>
        </div>

        {/* Shareable URL Field + Copy Button */}
        <div className="space-y-1.5">
          <label htmlFor={urlInputId} className="block text-[11px] font-mono uppercase tracking-wider text-slate-400">
            {shareUrl ? t('Interactive Simulation Link') : t('Universe Code')}
          </label>
          <div className="flex items-center gap-2">
            <input
              id={urlInputId}
              type="text"
              readOnly
              value={shareValue}
              onFocus={(e) => e.currentTarget.select()}
              className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-xs font-mono text-cyan-200 focus:outline-none focus:border-cyan-400"
            />
            <span className="relative inline-flex items-center">
              <button
                type="button"
                onClick={handleCopyLink}
                data-copied={copyStatus === 'copied' ? '' : undefined}
                data-failed={copyStatus === 'failed' ? '' : undefined}
                className={`min-w-[24px] min-h-[24px] flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition ${
                  copyStatus === 'copied'
                    ? 'bg-emerald-500 text-slate-950'
                    : copyStatus === 'failed'
                    ? 'bg-rose-500 text-white'
                    : 'bg-gradient-to-r from-cyan-400 to-sky-500 hover:from-cyan-300 hover:to-sky-400 text-slate-950'
                }`}
              >
                {copyStatus === 'copied' ? (
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{copyStatus === 'copied' ? t('Copied') : copyStatus === 'failed' ? t('Failed') : shareUrl ? t('Copy Link') : t('Copy Code')}</span>
              </button>
              <span role="status" className="sr-only">
                {liveMessage}
              </span>
            </span>
          </div>
        </div>

        {/* Open a universe someone else shared */}
        <form onSubmit={handleOpenPasted} className="space-y-1.5">
          <label htmlFor={openInputId} className="block text-[11px] font-mono uppercase tracking-wider text-slate-400">
            {t('Open a Shared Universe')}
          </label>
          <div className="flex items-center gap-2">
            <input
              id={openInputId}
              type="text"
              value={pastedText}
              onChange={(e) => {
                setPastedText(e.target.value);
                setOpenFailed(false);
              }}
              placeholder={t('Paste a link, code or message')}
              autoComplete="off"
              aria-invalid={openFailed}
              className="flex-1 min-w-0 px-3 py-2 rounded-xl bg-slate-900 border border-slate-700/80 text-xs text-cyan-200 placeholder:text-slate-500 focus:outline-none focus:border-cyan-400"
            />
            <button
              type="submit"
              disabled={!pastedText.trim()}
              className="shrink-0 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-bold text-cyan-200 transition disabled:opacity-50"
            >
              {t('Open')}
            </button>
          </div>
          {openFailed && (
            <p role="alert" className="text-[11px] text-rose-300">
              {t('That does not contain a valid universe. Copy the whole message and try again.')}
            </p>
          )}
        </form>

        {/* Footer Actions */}
        <div className="flex items-center justify-between pt-2 border-t border-slate-800/80">
          {canShare() ? (
            <button
              type="button"
              onClick={handleNativeShare}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 border border-slate-700 text-xs font-semibold text-slate-200 transition"
            >
              <Share2 className="w-3.5 h-3.5 text-cyan-400" />
              <span>{t('Share via Device')}</span>
            </button>
          ) : (
            <span className="text-[11px] text-slate-500 font-mono">
              {t('Tip: Press Esc or click outside to close')}
            </span>
          )}

          <button
            type="button"
            autoFocus
            onClick={() => dialogRef.current?.close()}
            className="px-4 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200 transition"
          >
            {t('Done')}
          </button>
        </div>
      </div>
    </dialog>
  );
};
