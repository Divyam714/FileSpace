import {
  useCallback,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { Columns2, Eye, Loader2, MoveHorizontal } from 'lucide-react';
import { cn } from '../../utils/cn';
import { formatBytes } from '../../utils/formatBytes';

interface CompareSliderProps {
  originalUrl: string;
  originalAlt: string;
  resultUrl: string | null;
  originalSizeBytes: number;
  resultSizeBytes: number | null;
  isProcessing: boolean;
  geometryChanged: boolean;
  error: string | null;
}

type ViewMode = 'split' | 'result';

export function CompareSlider({
  originalUrl,
  originalAlt,
  resultUrl,
  originalSizeBytes,
  resultSizeBytes,
  isProcessing,
  geometryChanged,
  error,
}: CompareSliderProps) {
  const [viewMode, setViewMode] = useState<ViewMode>('split');
  const [splitPercent, setSplitPercent] = useState(50);
  const containerRef = useRef<HTMLDivElement>(null);
  const isDraggingRef = useRef(false);

  const updateSplitFromClientX = useCallback((clientX: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const raw = ((clientX - rect.left) / rect.width) * 100;
    setSplitPercent(Math.max(0, Math.min(100, raw)));
  }, []);

  const handlePointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (viewMode !== 'split' || !resultUrl) return;
    isDraggingRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    updateSplitFromClientX(event.clientX);
  };

  const handlePointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current || viewMode !== 'split') return;
    updateSplitFromClientX(event.clientX);
  };

  const handlePointerUp = (event: PointerEvent<HTMLDivElement>) => {
    if (!isDraggingRef.current) return;
    isDraggingRef.current = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const handleSliderKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (viewMode !== 'split') return;
    const step = event.shiftKey ? 10 : 2;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setSplitPercent((prev) => Math.max(0, prev - step));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      setSplitPercent((prev) => Math.min(100, prev + step));
    } else if (event.key === 'Home') {
      event.preventDefault();
      setSplitPercent(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      setSplitPercent(100);
    }
  };

  return (
    <div className="flex min-h-[440px] flex-1 flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 px-3.5 py-2.5 dark:border-zinc-800">
        <div
          role="group"
          aria-label="Preview mode"
          className="inline-flex items-center rounded-lg border border-zinc-200 bg-zinc-100 p-0.5 dark:border-zinc-800 dark:bg-zinc-950"
        >
          <button
            type="button"
            onClick={() => setViewMode('split')}
            className={cn(
              'inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
              viewMode === 'split'
                ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100'
                : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
            )}
          >
            <Columns2 className="h-3.5 w-3.5" />
            Split Compare
          </button>
          <button
            type="button"
            onClick={() => setViewMode('result')}
            className={cn(
              'inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
              viewMode === 'result'
                ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100'
                : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
            )}
          >
            <Eye className="h-3.5 w-3.5" />
            Result Only
          </button>
        </div>

        <div className="flex items-center gap-2">
          {geometryChanged && viewMode === 'split' && (
            <span className="hidden rounded-md border border-indigo-500/20 bg-indigo-500/10 px-2 py-0.5 text-[11px] font-medium text-indigo-600 dark:text-indigo-300 sm:inline-block">
              Source uncropped on left
            </span>
          )}
          {isProcessing && (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/25 bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-medium text-indigo-600 dark:text-indigo-300">
              <Loader2 className="h-3 w-3 animate-spin" />
              Optimizing…
            </span>
          )}
        </div>
      </div>

      {/* Stage */}
      <div className="checkerboard relative flex flex-1 items-center justify-center overflow-hidden p-4 sm:p-6">
        {error ? (
          <div className="max-w-sm rounded-xl border border-red-500/30 bg-white/95 p-4 text-center shadow-sm dark:bg-zinc-900/95">
            <p className="text-xs font-semibold text-red-600 dark:text-red-400">
              Processing failed
            </p>
            <p className="mt-1 text-xs text-zinc-600 dark:text-zinc-300">
              {error}
            </p>
          </div>
        ) : (
          <div
            ref={containerRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className={cn(
              'relative flex h-[380px] w-full max-w-3xl select-none items-center justify-center overflow-hidden rounded-xl border border-zinc-200/80 shadow-md sm:h-[440px] dark:border-zinc-700/70 dark:shadow-black/40',
              viewMode === 'split' && resultUrl && 'cursor-ew-resize touch-none'
            )}
          >
            {/* Base layer: Optimized (or original while first pass loads) */}
            <img
              src={resultUrl ?? originalUrl}
              alt={resultUrl ? `Optimized ${originalAlt}` : originalAlt}
              draggable={false}
              className="pointer-events-none h-full w-full object-contain"
            />

            {/* Clipped top layer: Original on the left */}
            {viewMode === 'split' && resultUrl && (
              <div
                className={cn(
                  'pointer-events-none absolute inset-0 overflow-hidden',
                  geometryChanged && 'checkerboard'
                )}
                style={{
                  clipPath: `inset(0 ${100 - splitPercent}% 0 0)`,
                }}
              >
                <img
                  src={originalUrl}
                  alt={`Original ${originalAlt}`}
                  draggable={false}
                  className="h-full w-full object-contain"
                />
              </div>
            )}

            {/* Split handle */}
            {viewMode === 'split' && resultUrl && (
              <div
                role="slider"
                tabIndex={0}
                aria-label="Before and after comparison position"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(splitPercent)}
                onKeyDown={handleSliderKeyDown}
                style={{ left: `${splitPercent}%` }}
                className="group absolute inset-y-0 z-10 w-px -translate-x-1/2 bg-white shadow-[0_0_0_1px_rgba(9,9,11,0.45)] focus-visible:outline-none"
              >
                <div className="absolute top-1/2 left-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-zinc-200 bg-white/95 text-zinc-700 shadow-lg transition-transform group-hover:scale-105 group-focus-visible:ring-2 group-focus-visible:ring-indigo-500 dark:border-zinc-700 dark:bg-zinc-900/95 dark:text-zinc-200">
                  <MoveHorizontal className="h-4 w-4" />
                </div>
              </div>
            )}

            {/* Corner pills */}
            {viewMode === 'split' && (
              <div className="pointer-events-none absolute top-3 left-3 z-10 inline-flex items-center gap-1.5 rounded-full border border-zinc-800/50 bg-zinc-950/75 px-2.5 py-1 text-[11px] font-medium text-zinc-100 backdrop-blur-sm">
                <span>Original</span>
                <span className="font-mono tabular-nums text-zinc-300">
                  {formatBytes(originalSizeBytes)}
                </span>
              </div>
            )}

            <div className="pointer-events-none absolute top-3 right-3 z-10 inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-zinc-950/75 px-2.5 py-1 text-[11px] font-medium text-zinc-100 backdrop-blur-sm">
              <span className="text-emerald-400">Optimized</span>
              {resultSizeBytes !== null && (
                <span className="font-mono tabular-nums text-zinc-200">
                  {formatBytes(resultSizeBytes)}
                </span>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
