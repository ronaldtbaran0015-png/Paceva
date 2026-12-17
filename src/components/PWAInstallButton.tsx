import React, { useState } from 'react';
import { ChevronRight, Download, Share, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'card' | 'sidebar' | 'compact';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'compact',
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [guideOpen, setGuideOpen] = useState(false);

  // Suppress install UI when already running as an installed standalone PWA
  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (isInstallable) {
      await install();
      return;
    }
    setGuideOpen(true);
  };

  // In compact header mode, render only when natively installable or on iOS to avoid visual clutter
  if (variant === 'compact' && !isInstallable && !isIOS) {
    return null;
  }

  return (
    <>
      {variant === 'card' ? (
        <button
          type="button"
          onClick={() => void handleClick()}
          className="w-full text-left bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 p-4 sm:p-5 flex items-center justify-between gap-4 hover:border-[#FC4C02]/50 transition-colors"
        >
          <div className="flex items-center gap-3.5 min-w-0">
            <span className="w-10 h-10 rounded-xl bg-orange-50 dark:bg-orange-950/40 text-[#FC4C02] flex items-center justify-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-zinc-950 dark:text-zinc-100">
                Add PULSERA to Home Screen
              </p>
              <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                {isInstallable
                  ? 'Install the app for one-tap launch and standalone full-screen GPS tracking.'
                  : isIOS
                  ? 'Install on iPhone or iPad directly from Safari Share menu.'
                  : 'Install as an app shortcut on your phone or desktop.'}
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-zinc-400 shrink-0" />
        </button>
      ) : variant === 'sidebar' ? (
        <button
          type="button"
          onClick={() => void handleClick()}
          className="w-full min-h-[42px] px-3.5 rounded-xl border border-zinc-200 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-800/70 text-xs font-semibold text-zinc-800 dark:text-zinc-100 hover:border-[#FC4C02] hover:text-[#FC4C02] flex items-center justify-center gap-2 transition-colors"
        >
          <Download className="w-4 h-4 text-[#FC4C02] shrink-0" />
          <span>Install App</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={() => void handleClick()}
          className="min-h-[36px] px-3 rounded-xl bg-[#FC4C02] text-white text-xs font-semibold hover:bg-[#E04402] inline-flex items-center gap-1.5 transition-colors shrink-0"
          aria-label="Install PULSERA App"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Install</span>
        </button>
      )}

      {guideOpen && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center p-4 bg-zinc-950/60 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="Install PULSERA to Home Screen"
        >
          <div className="bg-white dark:bg-zinc-900 rounded-2xl border border-zinc-200 dark:border-zinc-800 max-w-sm w-full p-6 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#FC4C02] text-white flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display text-xl font-bold text-zinc-950 dark:text-zinc-50">
                    Install PULSERA
                  </h2>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400">
                    Launch directly from your home screen
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setGuideOpen(false)}
                aria-label="Close install instructions"
                className="min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-zinc-500 hover:bg-zinc-100 dark:hover:bg-zinc-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2.5 text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="font-mono-num font-bold text-[#FC4C02]">1.</span>
                  <span>
                    Open PULSERA in <strong>Safari</strong>, then tap the{' '}
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <Share className="w-3.5 h-3.5" /> Share
                    </span>{' '}
                    button in the toolbar.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono-num font-bold text-[#FC4C02]">2.</span>
                  <span>
                    Scroll down and tap <strong>Add to Home Screen</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono-num font-bold text-[#FC4C02]">3.</span>
                  <span>
                    Tap <strong>Add</strong> in the top-right corner to create your app shortcut.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-xs sm:text-sm text-zinc-700 dark:text-zinc-300 leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="font-mono-num font-bold text-[#FC4C02]">1.</span>
                  <span>
                    If viewing inside an embedded preview, open the app URL directly in its own Chrome, Edge, or Safari browser tab.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="font-mono-num font-bold text-[#FC4C02]">2.</span>
                  <span>
                    Open your browser menu (⋮ or address bar install icon) and select{' '}
                    <strong>Install app</strong> or <strong>Add to Home screen</strong>.
                  </span>
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setGuideOpen(false)}
              className="w-full min-h-[44px] rounded-xl bg-zinc-950 dark:bg-[#FC4C02] text-white text-xs font-semibold hover:bg-zinc-800 dark:hover:bg-[#E04402] transition-colors"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
