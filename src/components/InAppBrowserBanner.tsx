import { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  ExternalLink,
  Info,
  X,
} from 'lucide-react';
import {
  copyTextToClipboard,
  getAndroidChromeIntentUrl,
  type BrowserEnv,
} from '../utils/browserEnv';

const DISMISS_KEY = 'filespace_inapp_dismissed';

interface InAppBrowserBannerProps {
  env: BrowserEnv;
  onOpenGuide: () => void;
}

export function InAppBrowserBanner({
  env,
  onOpenGuide,
}: InAppBrowserBannerProps) {
  const [dismissed, setDismissed] = useState(() => {
    if (typeof window === 'undefined') return false;
    try {
      return window.sessionStorage.getItem(DISMISS_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timer);
  }, [copied]);

  if (env.isStandalone || !env.inAppBrowser || dismissed) {
    return null;
  }

  const currentUrl =
    typeof window !== 'undefined' ? window.location.href : '';
  const intentUrl = getAndroidChromeIntentUrl(currentUrl);

  const handleDismiss = () => {
    setDismissed(true);
    try {
      window.sessionStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // Ignore storage errors in restricted webviews
    }
  };

  const handleCopyLink = async () => {
    const ok = await copyTextToClipboard(currentUrl);
    if (ok) setCopied(true);
  };

  return (
    <div
      role="region"
      aria-label="Open in external browser"
      className="relative z-40 shrink-0 border-b border-indigo-500/25 bg-indigo-500/10 px-3 py-2 text-xs text-zinc-800 dark:border-indigo-400/25 dark:bg-indigo-950/70 dark:text-zinc-100 sm:px-5"
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <Info className="h-3.5 w-3.5 shrink-0 text-indigo-600 dark:text-indigo-400" />
          <p className="truncate font-medium sm:whitespace-normal">
            Opened in{' '}
            <strong className="font-semibold text-indigo-700 dark:text-indigo-300">
              {env.inAppBrowser}
            </strong>
            ? Open in your browser to install FileSpace offline.
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {env.platform === 'android' && (
            <>
              <a
                href={intentUrl}
                className="inline-flex items-center gap-1 rounded-md bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400"
              >
                <ExternalLink className="h-3 w-3" />
                Open in Chrome
              </a>
              <button
                type="button"
                onClick={onOpenGuide}
                className="cursor-pointer rounded-md border border-indigo-500/30 bg-white/80 px-2 py-1 text-[11px] font-medium text-indigo-700 transition-colors hover:bg-white dark:border-indigo-400/30 dark:bg-zinc-900/80 dark:text-indigo-300 dark:hover:bg-zinc-900"
              >
                Steps
              </button>
            </>
          )}

          {env.platform === 'ios' && (
            <button
              type="button"
              onClick={onOpenGuide}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-indigo-600 px-2.5 py-1 text-[11px] font-semibold text-white transition-colors hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400"
            >
              <ExternalLink className="h-3 w-3" />
              Open in Safari
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-zinc-300/80 bg-white/80 px-2 py-1 text-[11px] font-medium text-zinc-700 transition-colors hover:bg-white dark:border-zinc-700 dark:bg-zinc-900/80 dark:text-zinc-200 dark:hover:bg-zinc-900"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3 text-emerald-500" />
                Copied!
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                Copy Link
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Dismiss browser handoff banner"
            className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-md text-zinc-500 transition-colors hover:bg-zinc-900/10 hover:text-zinc-800 dark:text-zinc-400 dark:hover:bg-white/10 dark:hover:text-zinc-100"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
