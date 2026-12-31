import { useEffect, useState } from 'react';
import {
  Check,
  Compass,
  Copy,
  Download,
  ExternalLink,
  MoreVertical,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import {
  copyTextToClipboard,
  getAndroidChromeIntentUrl,
  type BrowserEnv,
} from '../utils/browserEnv';

interface InstallGuideModalProps {
  isOpen: boolean;
  env: BrowserEnv;
  onClose: () => void;
}

interface GuideStep {
  number: number;
  content: React.ReactNode;
}

export function InstallGuideModal({
  isOpen,
  env,
  onClose,
}: InstallGuideModalProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  if (!isOpen) return null;

  const currentUrl =
    typeof window !== 'undefined' ? window.location.href : 'https://filespace.local';
  const intentUrl = getAndroidChromeIntentUrl(currentUrl);

  const isAndroidInApp = Boolean(env.inAppBrowser) && env.platform === 'android';
  const isIosInApp = Boolean(env.inAppBrowser) && env.platform === 'ios';
  const isIosSafari = !env.inAppBrowser && env.isIosSafari;

  const handleCopy = async () => {
    const ok = await copyTextToClipboard(currentUrl);
    if (ok) setCopied(true);
  };

  let title = 'Install FileSpace Offline';
  let subtitle = 'Run FileSpace like a native app with zero uploads.';
  let steps: GuideStep[] = [];

  if (isAndroidInApp) {
    title = `Open from ${env.inAppBrowser} in Chrome`;
    subtitle =
      'In-app webviews block offline PWA installation. Switch to Chrome for the best experience.';
    steps = [
      {
        number: 1,
        content: (
          <>
            Tap the menu (
            <span className="inline-flex items-center rounded border border-zinc-300 bg-zinc-100 px-1 py-0.5 font-mono text-[11px] dark:border-zinc-700 dark:bg-zinc-800">
              ⋮
            </span>{' '}
            or{' '}
            <span className="inline-flex items-center rounded border border-zinc-300 bg-zinc-100 px-1 py-0.5 font-mono text-[11px] dark:border-zinc-700 dark:bg-zinc-800">
              •••
            </span>
            ) at the top-right.
          </>
        ),
      },
      {
        number: 2,
        content: (
          <>
            Tap <strong className="font-semibold text-zinc-900 dark:text-zinc-100">Open in Chrome / External Browser</strong>.
          </>
        ),
      },
      {
        number: 3,
        content: (
          <>
            Tap <strong className="font-semibold text-zinc-900 dark:text-zinc-100">Install App</strong> in FileSpace to use offline anytime.
          </>
        ),
      },
    ];
  } else if (isIosInApp) {
    title = `Open from ${env.inAppBrowser} in Safari`;
    subtitle =
      'iOS in-app browsers cannot add apps to your Home Screen. Open in Safari to install offline.';
    steps = [
      {
        number: 1,
        content: (
          <>
            Tap{' '}
            <span className="inline-flex items-center rounded border border-zinc-300 bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] dark:border-zinc-700 dark:bg-zinc-800">
              •••
            </span>{' '}
            (or the Share / Compass icon{' '}
            <Compass className="inline h-3.5 w-3.5 align-text-bottom text-indigo-500 dark:text-indigo-400" />
            ).
          </>
        ),
      },
      {
        number: 2,
        content: (
          <>
            Tap <strong className="font-semibold text-zinc-900 dark:text-zinc-100">Open in Safari</strong>.
          </>
        ),
      },
      {
        number: 3,
        content: (
          <>
            In Safari, tap <strong className="font-semibold text-zinc-900 dark:text-zinc-100">Share → Add to Home Screen</strong>.
          </>
        ),
      },
    ];
  } else if (isIosSafari) {
    title = 'Install FileSpace on iPhone / iPad';
    subtitle = 'Add FileSpace to your Home Screen for instant offline access.';
    steps = [
      {
        number: 1,
        content: (
          <>
            Tap the <strong className="font-semibold text-zinc-900 dark:text-zinc-100">Share</strong> icon{' '}
            <Share className="inline h-3.5 w-3.5 align-text-bottom text-indigo-500 dark:text-indigo-400" />{' '}
            at the bottom of Safari.
          </>
        ),
      },
      {
        number: 2,
        content: (
          <>
            Scroll down and tap <strong className="font-semibold text-zinc-900 dark:text-zinc-100">Add to Home Screen</strong>.
          </>
        ),
      },
    ];
  } else {
    title = 'Install FileSpace as an App';
    subtitle = env.inAppBrowser
      ? `Opened in ${env.inAppBrowser}? Open this link in a desktop or mobile browser to install.`
      : 'One-click offline installation works best in Chromium browsers.';
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-zinc-950/70 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-md overflow-hidden rounded-2xl border border-zinc-200 bg-white shadow-2xl shadow-zinc-950/20 dark:border-zinc-800 dark:bg-zinc-900 dark:shadow-black/60">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-zinc-200 px-5 py-4 dark:border-zinc-800">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-indigo-500/25 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              {isAndroidInApp || isIosInApp || isIosSafari ? (
                <Smartphone className="h-4.5 w-4.5" />
              ) : (
                <Download className="h-4.5 w-4.5" />
              )}
            </div>
            <div>
              <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
                {title}
              </h2>
              <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
                {subtitle}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close install guide"
            className="cursor-pointer rounded-md p-1 text-zinc-400 transition-colors hover:bg-zinc-100 hover:text-zinc-700 dark:hover:bg-zinc-800 dark:hover:text-zinc-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="space-y-4 p-5">
          {isAndroidInApp && (
            <a
              href={intentUrl}
              className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400"
            >
              <ExternalLink className="h-4 w-4" />
              Open in Chrome
            </a>
          )}

          {steps.length > 0 ? (
            <div className="space-y-2">
              {isAndroidInApp && (
                <p className="flex items-center gap-1.5 text-[11px] font-medium tracking-wider text-zinc-400 uppercase dark:text-zinc-500">
                  <MoreVertical className="h-3.5 w-3.5" />
                  Manual Fallback Steps
                </p>
              )}
              <ol className="space-y-2.5 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/60">
                {steps.map((step) => (
                  <li
                    key={step.number}
                    className="flex items-start gap-3 text-xs leading-relaxed text-zinc-600 dark:text-zinc-300"
                  >
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-indigo-500/30 bg-indigo-500/12 font-mono text-[11px] font-semibold tabular-nums text-indigo-600 dark:text-indigo-300">
                      {step.number}
                    </span>
                    <span>{step.content}</span>
                  </li>
                ))}
              </ol>
            </div>
          ) : (
            <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 text-xs leading-relaxed text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-300">
              <p>
                <strong className="font-semibold text-zinc-900 dark:text-zinc-100">
                  Chrome, Brave, and Edge
                </strong>{' '}
                support 1-click desktop and mobile installation so FileSpace
                launches in its own window and works completely offline.
              </p>
              <p className="text-zinc-500 dark:text-zinc-400">
                Copy the link below and paste it into a supported browser to
                install, or keep using FileSpace right here with full local
                privacy.
              </p>
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5" />
                    Copied!
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    Copy App Link
                  </>
                )}
              </button>
            </div>
          )}

          {(isAndroidInApp || isIosInApp) && (
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-2 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-500" />
                  Copied!
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  Copy Link
                </>
              )}
            </button>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-zinc-200 bg-zinc-50/70 px-5 py-3 dark:border-zinc-800 dark:bg-zinc-950/60">
          <button
            type="button"
            onClick={onClose}
            className="w-full cursor-pointer rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            Continue in Browser Anyway
          </button>
        </div>
      </div>
    </div>
  );
}
