import { AlertTriangle, CheckCircle2, Sparkles, X } from 'lucide-react';
import { formatPresetRuleSummary } from '../presets';
import type { PortalPreset } from '../types/filespace';
import { cn } from '../utils/cn';
import { formatBytes } from '../utils/formatBytes';

interface ActivePresetBannerProps {
  preset: PortalPreset;
  sizeBytes: number | null;
  onClear: () => void;
}

export function ActivePresetBanner({
  preset,
  sizeBytes,
  onClear,
}: ActivePresetBannerProps) {
  const maxBytes = Math.floor(preset.maxSizeKB * 1000);
  const minBytes =
    preset.minSizeKB && preset.minSizeKB > 0
      ? Math.floor(preset.minSizeKB * 1000)
      : 0;

  let status: 'idle' | 'ready' | 'over' | 'under' = 'idle';
  if (sizeBytes !== null) {
    if (sizeBytes > maxBytes) {
      status = 'over';
    } else if (minBytes > 0 && sizeBytes < minBytes) {
      status = 'under';
    } else {
      status = 'ready';
    }
  }

  const isPdf = preset.fileType === 'pdf';

  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2.5 text-xs',
        isPdf
          ? 'border-emerald-500/25 bg-emerald-500/8 dark:border-emerald-500/30 dark:bg-emerald-500/10'
          : 'border-indigo-500/25 bg-indigo-500/8 dark:border-indigo-500/30 dark:bg-indigo-500/10'
      )}
    >
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <span
          className={cn(
            'inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold tracking-wide uppercase',
            isPdf
              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
              : 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300'
          )}
        >
          <Sparkles className="h-3 w-3" />
          Preset
        </span>
        <span className="font-semibold text-zinc-900 dark:text-zinc-100">
          {preset.name}
        </span>
        <span className="hidden h-3 w-px bg-zinc-300 dark:bg-zinc-700 sm:inline-block" />
        <span className="font-mono text-[11px] tabular-nums text-zinc-600 dark:text-zinc-300">
          {formatPresetRuleSummary(preset)}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {status === 'ready' && (
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Portal Ready
            {sizeBytes !== null && (
              <span className="font-mono tabular-nums opacity-85">
                ({formatBytes(sizeBytes)})
              </span>
            )}
          </span>
        )}

        {status === 'over' && (
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-300">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            Over {preset.maxSizeKB} KB —{' '}
            {isPdf ? 'try grayscale or lower target' : 'enable auto-resize or crop tighter'}
          </span>
        )}

        {status === 'under' && (
          <span className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-300">
            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
            Below {preset.minSizeKB} KB — try a higher-res photo or larger quality
          </span>
        )}

        <button
          type="button"
          onClick={onClear}
          className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-zinc-200 bg-white px-2 py-1 text-[11px] font-medium text-zinc-600 transition-colors hover:border-zinc-300 hover:text-zinc-900 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:border-zinc-600 dark:hover:text-zinc-100"
        >
          <X className="h-3 w-3" />
          Clear
        </button>
      </div>
    </div>
  );
}
