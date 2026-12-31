export type BrowserPlatform = 'ios' | 'android' | 'desktop';

export interface BrowserEnv {
  isStandalone: boolean;
  platform: BrowserPlatform;
  inAppBrowser: string | null;
  isIosSafari: boolean;
  isFirefox: boolean;
}

const IN_APP_PATTERNS: readonly { pattern: RegExp; name: string }[] = [
  { pattern: /Instagram/i, name: 'Instagram' },
  { pattern: /FBAN|FBAV/i, name: 'Facebook' },
  { pattern: /LinkedInApp/i, name: 'LinkedIn' },
  { pattern: /WhatsApp/i, name: 'WhatsApp' },
  { pattern: /Snapchat/i, name: 'Snapchat' },
  { pattern: /TikTok|BytedanceWebview/i, name: 'TikTok' },
  { pattern: /Line\//i, name: 'LINE' },
  { pattern: /Twitter/i, name: 'X / Twitter' },
  { pattern: /; wv\b/i, name: 'In-App Browser' },
];

export function detectInAppBrowser(ua: string): string | null {
  for (const entry of IN_APP_PATTERNS) {
    if (entry.pattern.test(ua)) {
      return entry.name;
    }
  }
  return null;
}

export function getBrowserEnv(userAgentOverride?: string): BrowserEnv {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') {
    return {
      isStandalone: false,
      platform: 'desktop',
      inAppBrowser: null,
      isIosSafari: false,
      isFirefox: false,
    };
  }

  const ua = userAgentOverride ?? navigator.userAgent ?? '';
  const isStandalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;

  const isIosDevice =
    /iPad|iPhone|iPod/i.test(ua) ||
    (/Macintosh/i.test(ua) && navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(ua);

  const platform: BrowserPlatform = isIosDevice
    ? 'ios'
    : isAndroid
      ? 'android'
      : 'desktop';

  const inAppBrowser = detectInAppBrowser(ua);
  const isIosSafari =
    platform === 'ios' &&
    !inAppBrowser &&
    /Safari/i.test(ua) &&
    !/CriOS|FxiOS|EdgiOS/i.test(ua);
  const isFirefox = /Firefox|FxiOS/i.test(ua);

  return {
    isStandalone,
    platform,
    inAppBrowser,
    isIosSafari,
    isFirefox,
  };
}

export function getAndroidChromeIntentUrl(currentUrl: string): string {
  const hostAndPath = currentUrl.replace(/^https?:\/\//i, '');
  return `intent://${hostAndPath}#Intent;scheme=https;package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(currentUrl)};end`;
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback for restrictive in-app webviews
    }
  }
  if (typeof document === 'undefined') return false;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    textarea.remove();
    return ok;
  } catch {
    return false;
  }
}
