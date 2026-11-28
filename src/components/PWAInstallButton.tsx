import React, { useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'card';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'compact' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleAction = async () => {
    if (isInstallable) {
      await install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      {variant === 'card' ? (
        <div className="p-4 rounded-xl bg-[#050711] border border-cyan-500/25 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-0.5">
            <div className="flex items-center gap-2 text-sm font-medium text-white">
              <Smartphone className="w-4 h-4 text-cyan-400" />
              Install PAWAN AI BOSS on Mobile
            </div>
            <p className="text-xs text-slate-400">
              {isInstallable
                ? 'Tap Install App to add PAWAN AI BOSS to your phone home screen.'
                : 'Add to your Android or iPhone home screen for fullscreen standalone voice access.'}
            </p>
          </div>
          <button
            type="button"
            onClick={handleAction}
            className="min-h-[44px] px-4 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
          >
            <Download className="w-4 h-4" />
            {isInstallable ? 'Install App' : 'Mobile Guide'}
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={handleAction}
          className="min-h-[48px] px-4 py-3 rounded-2xl bg-[#0B1022] hover:bg-white/[0.08] border border-cyan-400/35 text-cyan-200 text-xs font-medium flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
        >
          <Download className="w-4 h-4 text-cyan-400" />
          {isInstallable ? 'Install on Phone' : 'Mobile App'}
        </button>
      )}

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
        >
          <div className="w-full max-w-md rounded-2xl bg-[#0B1022] border border-white/15 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 id="pwa-guide-title" className="text-base font-semibold text-white">
                {isIOS ? 'Install on iPhone / iPad' : 'Install PAWAN AI BOSS on Android'}
              </h3>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close mobile install guide"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl text-slate-400 hover:text-white hover:bg-white/5"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="text-sm text-slate-300 space-y-2 list-decimal pl-5">
                <li>Open this link in Safari on your iPhone or iPad.</li>
                <li>Tap the Share button in the Safari toolbar.</li>
                <li>Select Add to Home Screen and tap Add.</li>
              </ol>
            ) : (
              <ol className="text-sm text-slate-300 space-y-2 list-decimal pl-5">
                <li>Open the Shared App URL in Google Chrome on your Android phone.</li>
                <li>Tap the Chrome menu (three dots) in the top right corner.</li>
                <li>Tap Install app or Add to Home screen to launch PAWAN AI BOSS fullscreen.</li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="w-full min-h-[44px] rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold transition-colors"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
};
