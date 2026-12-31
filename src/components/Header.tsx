import { useEffect, useRef, useState } from 'react';
import {
  Cpu,
  Download,
  Lock,
  Moon,
  ShieldCheck,
  Sun,
  WifiOff,
  X,
} from 'lucide-react';
import { useFileStore } from '../store/useFileStore';
import { cn } from '../utils/cn';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

function isRunningStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    Boolean((navigator as Navigator & { standalone?: boolean }).standalone)
  );
}

export function Header() {
  const theme = useFileStore((state) => state.theme);
  const toggleTheme = useFileStore((state) => state.toggleTheme);
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(() => isRunningStandalone());
  const popoverRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  useEffect(() => {
    if (isStandalone) return;

    const handleBeforeInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };

    const handleAppInstalled = () => {
      setInstallPrompt(null);
      setIsStandalone(true);
    };

    const mediaQuery = window.matchMedia('(display-mode: standalone)');
    const handleDisplayModeChange = (event: MediaQueryListEvent) => {
      setIsStandalone(event.matches);
      if (event.matches) setInstallPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    mediaQuery.addEventListener('change', handleDisplayModeChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      mediaQuery.removeEventListener('change', handleDisplayModeChange);
    };
  }, [isStandalone]);

  useEffect(() => {
    if (!privacyOpen) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setPrivacyOpen(false);
      }
    };

    const handlePointerDown = (event: MouseEvent) => {
      if (
        popoverRef.current &&
        !popoverRef.current.contains(event.target as Node)
      ) {
        setPrivacyOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('mousedown', handlePointerDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('mousedown', handlePointerDown);
    };
  }, [privacyOpen]);

  const handleInstallClick = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === 'accepted') {
      setInstallPrompt(null);
    }
  };

  return (
    <header className="relative z-30 flex h-14 shrink-0 items-center justify-between border-b border-zinc-200 bg-white/85 px-4 backdrop-blur-md transition-colors dark:border-zinc-800 dark:bg-zinc-950/85 sm:px-5">
      {/* Brand */}
      <div className="flex items-center gap-2.5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-zinc-50 shadow-xs dark:border-zinc-800 dark:bg-zinc-900">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            className="h-4.5 w-4.5"
            aria-hidden="true"
          >
            <path
              d="M6.5 4.25A1.25 1.25 0 0 1 7.75 3h5.52a1.25 1.25 0 0 1 .884.366l3.48 3.48a1.25 1.25 0 0 1 .366.884v12.02A1.25 1.25 0 0 1 16.75 21h-9A1.25 1.25 0 0 1 6.5 19.75V4.25Z"
              className="stroke-indigo-600 dark:stroke-indigo-400"
              strokeWidth="1.7"
              strokeLinejoin="round"
            />
            <path
              d="M13.5 3.5V7a1 1 0 0 0 1 1H18"
              className="stroke-indigo-600 dark:stroke-indigo-400"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <circle cx="12.25" cy="14.5" r="2.25" className="fill-emerald-500" />
          </svg>
        </div>
        <div className="flex items-baseline gap-2">
          <span className="text-[15px] font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
            FileSpace
          </span>
          <span className="hidden rounded border border-zinc-200 bg-zinc-100 px-1.5 py-0.5 text-[10px] font-medium tracking-wide text-zinc-500 uppercase dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 sm:inline-block">
            Local Studio
          </span>
        </div>
      </div>

      {/* Right actions */}
      <div className="flex items-center gap-2 sm:gap-2.5">
        {installPrompt && !isStandalone && (
          <button
            type="button"
            onClick={() => void handleInstallClick()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-2.5 py-1 text-xs font-medium text-indigo-700 transition-colors hover:border-indigo-500/50 hover:bg-indigo-500/15 dark:border-indigo-400/30 dark:bg-indigo-500/15 dark:text-indigo-300 dark:hover:bg-indigo-500/25 sm:px-3"
          >
            <Download className="h-3.5 w-3.5 shrink-0" />
            <span className="hidden sm:inline">Install App</span>
            <span className="sm:hidden">Install</span>
          </button>
        )}

        <div className="relative" ref={popoverRef}>
          <button
            type="button"
            onClick={() => setPrivacyOpen((open) => !open)}
            aria-expanded={privacyOpen}
            aria-haspopup="dialog"
            className={cn(
              'group inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-all sm:px-3',
              'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 hover:border-emerald-500/40 hover:bg-emerald-500/15',
              'dark:border-emerald-500/25 dark:bg-emerald-500/10 dark:text-emerald-400 dark:hover:border-emerald-400/40 dark:hover:bg-emerald-500/15',
              privacyOpen && 'ring-2 ring-emerald-500/25'
            )}
          >
            <span className="relative flex h-2 w-2 shrink-0">
              {isOnline && (
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-500 opacity-50" />
              )}
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
            </span>
            {isOnline ? (
              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <WifiOff className="h-3.5 w-3.5 shrink-0" />
            )}
            <span className="hidden sm:inline">
              {isOnline
                ? '100% Local • Offline Ready'
                : 'Offline Mode • 100% Local'}
            </span>
            <span className="sm:hidden">
              {isOnline ? '100% Local' : 'Offline'}
            </span>
          </button>

          {privacyOpen && (
            <div
              role="dialog"
              aria-label="Local privacy guarantee"
              className="absolute top-[calc(100%+10px)] right-0 z-50 w-[min(22rem,calc(100vw-2rem))] rounded-xl border border-zinc-200 bg-white p-4 shadow-xl shadow-zinc-900/10 dark:border-zinc-800 dark:bg-zinc-900 dark:shadow-black/50"
            >
              <div className="mb-3 flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-emerald-500/20 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                    <ShieldCheck className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                      Zero Server Uploads
                    </h2>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400">
                      {isOnline
                        ? 'Your documents stay on this device'
                        : 'Running offline from local cache'}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPrivacyOpen(false)}
                  aria-label="Close privacy details"
                  className="cursor-pointer rounded-md p-1 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <p className="mb-3.5 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300">
                FileSpace runs strictly inside your browser sandbox. No image,
                signature, passport scan, or PDF ever leaves your computer or
                touches a remote API.
              </p>

              <ul className="space-y-2 border-t border-zinc-100 pt-3 dark:border-zinc-800">
                <li className="flex items-start gap-2.5 text-xs text-zinc-600 dark:text-zinc-300">
                  <Cpu className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-500 dark:text-indigo-400" />
                  <span>
                    <strong className="font-medium text-zinc-900 dark:text-zinc-100">
                      In-browser engine:
                    </strong>{' '}
                    Web Workers, Canvas, pdf-lib, and PDF.js execute locally in
                    browser memory.
                  </span>
                </li>
                <li className="flex items-start gap-2.5 text-xs text-zinc-600 dark:text-zinc-300">
                  <WifiOff className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    <strong className="font-medium text-zinc-900 dark:text-zinc-100">
                      Works offline:
                    </strong>{' '}
                    Service worker precaches all scripts and workers for offline
                    use on desktop and mobile.
                  </span>
                </li>
                <li className="flex items-start gap-2.5 text-xs text-zinc-600 dark:text-zinc-300">
                  <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-zinc-500 dark:text-zinc-400" />
                  <span>
                    <strong className="font-medium text-zinc-900 dark:text-zinc-100">
                      Automatic memory cleanup:
                    </strong>{' '}
                    Replacing or clearing files immediately revokes object URLs.
                  </span>
                </li>
              </ul>
            </div>
          )}
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={
            theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
          }
          title={
            theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
          }
          className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-600 transition-colors hover:border-zinc-300 hover:bg-zinc-100 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
        >
          {theme === 'dark' ? (
            <Sun className="h-4 w-4" />
          ) : (
            <Moon className="h-4 w-4" />
          )}
        </button>
      </div>
    </header>
  );
}
