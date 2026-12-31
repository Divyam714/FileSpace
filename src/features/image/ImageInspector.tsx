import { useEffect, useState } from 'react';
import {
  Check,
  ChevronDown,
  Copy,
  Download,
  Lock,
  SlidersHorizontal,
  Unlock,
} from 'lucide-react';
import type {
  CompressionMode,
  ImageOutputFormat,
  ImageProcessingSettings,
  JpegDpiOption,
  ProcessedImageResult,
} from '../../types/filespace';
import { cn } from '../../utils/cn';
import { formatBytes } from '../../utils/formatBytes';

interface ImageInspectorProps {
  fileName: string;
  settings: ImageProcessingSettings;
  onChange: (patch: Partial<ImageProcessingSettings>) => void;
  result: ProcessedImageResult | null;
  isProcessing: boolean;
  baseWidth: number;
  baseHeight: number;
}

const FORMAT_OPTIONS: { value: ImageOutputFormat; label: string; ext: string }[] = [
  { value: 'image/jpeg', label: 'JPG', ext: 'jpg' },
  { value: 'image/webp', label: 'WebP', ext: 'webp' },
  { value: 'image/png', label: 'PNG', ext: 'png' },
];

const TARGET_KB_PRESETS = [20, 50, 100, 200, 500];

const DPI_OPTIONS: { value: JpegDpiOption; label: string }[] = [
  { value: null, label: 'Off' },
  { value: 200, label: '200 DPI' },
  { value: 300, label: '300 DPI' },
];

const MATTE_SWATCHES = [
  { value: '#ffffff', label: 'White' },
  { value: '#09090b', label: 'Black' },
  { value: '#e5e7eb', label: 'Light Gray' },
];

function buildOutputFilename(originalName: string, ext: string): string {
  const dotIdx = originalName.lastIndexOf('.');
  const stem = dotIdx > 0 ? originalName.slice(0, dotIdx) : originalName;
  return `${stem}-filespace.${ext}`;
}

async function convertBlobToPng(blob: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(blob);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.drawImage(bitmap, 0, 0);
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (png) => (png ? resolve(png) : reject(new Error('PNG conversion failed'))),
        'image/png'
      );
    });
  } finally {
    bitmap.close();
  }
}

export function ImageInspector({
  fileName,
  settings,
  onChange,
  result,
  isProcessing,
  baseWidth,
  baseHeight,
}: ImageInspectorProps) {
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [targetInput, setTargetInput] = useState(String(settings.targetKB));
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'error'>('idle');

  useEffect(() => {
    setTargetInput(String(settings.targetKB));
  }, [settings.targetKB]);

  useEffect(() => {
    if (copyState === 'idle') return;
    const timer = window.setTimeout(() => setCopyState('idle'), 2000);
    return () => window.clearTimeout(timer);
  }, [copyState]);

  const formatMeta =
    FORMAT_OPTIONS.find((item) => item.value === settings.format) ?? FORMAT_OPTIONS[0];
  const isJpeg = settings.format === 'image/jpeg';
  const isPng = settings.format === 'image/png';
  const aspectRatio = baseWidth > 0 && baseHeight > 0 ? baseWidth / baseHeight : 1;

  const activeAdvancedCount = [
    settings.resizeWidth !== null || settings.resizeHeight !== null,
    isJpeg && settings.dpi !== null,
    isJpeg && settings.backgroundColor.toLowerCase() !== '#ffffff',
  ].filter(Boolean).length;

  const handleTargetInputChange = (raw: string) => {
    setTargetInput(raw);
    const parsed = Number(raw);
    if (raw.trim() !== '' && Number.isFinite(parsed) && parsed >= 1) {
      onChange({ targetKB: Math.min(25000, Math.round(parsed)) });
    }
  };

  const handleTargetInputBlur = () => {
    const parsed = Number(targetInput);
    if (!Number.isFinite(parsed) || parsed < 1) {
      setTargetInput(String(settings.targetKB));
    }
  };

  const handleResizeWidthChange = (raw: string) => {
    if (raw.trim() === '') {
      onChange(
        settings.lockAspectRatio
          ? { resizeWidth: null, resizeHeight: null }
          : { resizeWidth: null }
      );
      return;
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    const width = Math.min(12000, Math.round(parsed));
    if (settings.lockAspectRatio && aspectRatio > 0) {
      onChange({
        resizeWidth: width,
        resizeHeight: Math.max(1, Math.round(width / aspectRatio)),
      });
    } else {
      onChange({ resizeWidth: width });
    }
  };

  const handleResizeHeightChange = (raw: string) => {
    if (raw.trim() === '') {
      onChange(
        settings.lockAspectRatio
          ? { resizeWidth: null, resizeHeight: null }
          : { resizeHeight: null }
      );
      return;
    }
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    const height = Math.min(12000, Math.round(parsed));
    if (settings.lockAspectRatio && aspectRatio > 0) {
      onChange({
        resizeHeight: height,
        resizeWidth: Math.max(1, Math.round(height * aspectRatio)),
      });
    } else {
      onChange({ resizeHeight: height });
    }
  };

  const handleDownload = () => {
    if (!result) return;
    const url = URL.createObjectURL(result.blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = buildOutputFilename(fileName, formatMeta.ext);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleCopy = async () => {
    if (!result || typeof ClipboardItem === 'undefined' || !navigator.clipboard?.write) {
      setCopyState('error');
      return;
    }
    try {
      const mimeType = result.blob.type || settings.format;
      try {
        await navigator.clipboard.write([new ClipboardItem({ [mimeType]: result.blob })]);
      } catch {
        const pngBlob = await convertBlobToPng(result.blob);
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': pngBlob })]);
      }
      setCopyState('copied');
    } catch {
      setCopyState('error');
    }
  };

  return (
    <aside className="flex w-full shrink-0 flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white lg:w-[340px] dark:border-zinc-800 dark:bg-zinc-900">
      <div className="flex-1 space-y-5 p-4">
        {/* Format selector */}
        <div>
          <span className="mb-2 block text-[11px] font-semibold tracking-wider text-zinc-400 uppercase dark:text-zinc-500">
            Output Format
          </span>
          <div
            role="group"
            aria-label="Output format"
            className="grid grid-cols-3 gap-1 rounded-lg border border-zinc-200 bg-zinc-100 p-1 dark:border-zinc-800 dark:bg-zinc-950"
          >
            {FORMAT_OPTIONS.map((option) => {
              const isActive = settings.format === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => onChange({ format: option.value })}
                  className={cn(
                    'cursor-pointer rounded-md py-1.5 text-xs font-semibold transition-all',
                    isActive
                      ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100'
                      : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Compression mode */}
        <div>
          <span className="mb-2 block text-[11px] font-semibold tracking-wider text-zinc-400 uppercase dark:text-zinc-500">
            Compression Mode
          </span>
          <div
            role="group"
            aria-label="Compression mode"
            className="grid grid-cols-2 gap-1 rounded-lg border border-zinc-200 bg-zinc-100 p-1 dark:border-zinc-800 dark:bg-zinc-950"
          >
            {(
              [
                { value: 'targetKB', label: 'Target KB' },
                { value: 'manual', label: 'Manual Quality' },
              ] as { value: CompressionMode; label: string }[]
            ).map((option) => {
              const isActive = settings.mode === option.value;
              return (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => onChange({ mode: option.value })}
                  className={cn(
                    'cursor-pointer rounded-md py-1.5 text-xs font-medium transition-all',
                    isActive
                      ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100'
                      : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          {settings.mode === 'targetKB' ? (
            <div className="mt-3.5 space-y-3">
              <div className="flex items-center justify-between gap-3">
                <label
                  htmlFor="target-kb-input"
                  className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Max file size
                </label>
                <div className="relative flex w-28 items-center">
                  <input
                    id="target-kb-input"
                    type="number"
                    min={1}
                    max={25000}
                    step={1}
                    value={targetInput}
                    onChange={(event) => handleTargetInputChange(event.target.value)}
                    onBlur={handleTargetInputBlur}
                    className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-1.5 pr-9 pl-2.5 text-right font-mono text-xs font-semibold tabular-nums text-zinc-900 transition-colors focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100 dark:focus:border-indigo-400"
                  />
                  <span className="pointer-events-none absolute right-2.5 text-[11px] font-medium text-zinc-400">
                    KB
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {TARGET_KB_PRESETS.map((kb) => {
                  const isActive = settings.targetKB === kb;
                  return (
                    <button
                      key={kb}
                      type="button"
                      onClick={() => onChange({ targetKB: kb })}
                      className={cn(
                        'cursor-pointer rounded-md border px-2 py-1 font-mono text-[11px] font-medium tabular-nums transition-colors',
                        isActive
                          ? 'border-indigo-500/40 bg-indigo-500/12 text-indigo-600 dark:border-indigo-400/40 dark:bg-indigo-500/20 dark:text-indigo-300'
                          : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:border-zinc-300 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-zinc-200'
                      )}
                    >
                      {kb} KB
                    </button>
                  );
                })}
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-zinc-200/80 bg-zinc-50/70 p-2.5 text-xs text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950/50 dark:text-zinc-300">
                <input
                  type="checkbox"
                  checked={settings.allowAutoDownscale}
                  onChange={(event) =>
                    onChange({ allowAutoDownscale: event.target.checked })
                  }
                  className="mt-0.5 h-3.5 w-3.5 cursor-pointer rounded accent-indigo-600 dark:accent-indigo-400"
                />
                <span className="leading-snug">
                  Auto-resize if quality limit reached
                </span>
              </label>

              {isPng && (
                <p className="text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
                  PNG is lossless, so FileSpace scales dimensions down to meet the target size.
                </p>
              )}
            </div>
          ) : (
            <div className="mt-3.5 space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <label
                  htmlFor="manual-quality-slider"
                  className="font-medium text-zinc-700 dark:text-zinc-300"
                >
                  Quality
                </label>
                <span className="rounded border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-zinc-800 dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-200">
                  {isPng ? 'Lossless' : `${Math.round(settings.quality * 100)}%`}
                </span>
              </div>
              <input
                id="manual-quality-slider"
                type="range"
                min={0.1}
                max={1}
                step={0.01}
                value={settings.quality}
                disabled={isPng}
                onChange={(event) =>
                  onChange({ quality: Number(event.target.value) })
                }
                className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-zinc-200 accent-indigo-600 disabled:cursor-not-allowed disabled:opacity-45 dark:bg-zinc-700 dark:accent-indigo-400"
              />
              <div className="flex justify-between font-mono text-[10px] tabular-nums text-zinc-400">
                <span>10%</span>
                <span>55%</span>
                <span>100%</span>
              </div>
            </div>
          )}
        </div>

        {/* Collapsible Resize & Portal Options */}
        <div className="overflow-hidden rounded-xl border border-zinc-200 dark:border-zinc-800">
          <button
            type="button"
            onClick={() => setOptionsOpen((open) => !open)}
            aria-expanded={optionsOpen}
            className="flex w-full cursor-pointer items-center justify-between gap-2 bg-zinc-50/70 px-3 py-2.5 text-left transition-colors hover:bg-zinc-100/80 dark:bg-zinc-950/50 dark:hover:bg-zinc-800/60"
          >
            <div className="flex items-center gap-2 text-xs font-medium text-zinc-700 dark:text-zinc-200">
              <SlidersHorizontal className="h-3.5 w-3.5 text-zinc-400" />
              <span>Resize &amp; Portal Options</span>
              {activeAdvancedCount > 0 && (
                <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-indigo-500/15 px-1 font-mono text-[10px] font-semibold tabular-nums text-indigo-600 dark:text-indigo-300">
                  {activeAdvancedCount}
                </span>
              )}
            </div>
            <ChevronDown
              className={cn(
                'h-4 w-4 text-zinc-400 transition-transform duration-150',
                optionsOpen && 'rotate-180'
              )}
            />
          </button>

          {optionsOpen && (
            <div className="space-y-4 border-t border-zinc-200 p-3 dark:border-zinc-800">
              {/* Width / Height */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    Dimensions (px)
                  </span>
                  {(settings.resizeWidth !== null || settings.resizeHeight !== null) && (
                    <button
                      type="button"
                      onClick={() => onChange({ resizeWidth: null, resizeHeight: null })}
                      className="cursor-pointer text-[11px] font-medium text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1">
                    <input
                      type="number"
                      min={1}
                      max={12000}
                      placeholder={String(Math.round(baseWidth))}
                      value={settings.resizeWidth ?? ''}
                      onChange={(event) => handleResizeWidthChange(event.target.value)}
                      aria-label="Output width in pixels"
                      className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-1.5 pr-6 pl-2 font-mono text-xs tabular-nums text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                    />
                    <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-[10px] text-zinc-400">
                      W
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() =>
                      onChange({ lockAspectRatio: !settings.lockAspectRatio })
                    }
                    title={
                      settings.lockAspectRatio
                        ? 'Unlock aspect ratio'
                        : 'Lock aspect ratio'
                    }
                    aria-label={
                      settings.lockAspectRatio
                        ? 'Unlock aspect ratio'
                        : 'Lock aspect ratio'
                    }
                    className={cn(
                      'inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition-colors',
                      settings.lockAspectRatio
                        ? 'border-indigo-500/35 bg-indigo-500/10 text-indigo-600 dark:text-indigo-300'
                        : 'border-zinc-200 bg-zinc-50 text-zinc-400 hover:text-zinc-700 dark:border-zinc-700 dark:bg-zinc-950 dark:hover:text-zinc-200'
                    )}
                  >
                    {settings.lockAspectRatio ? (
                      <Lock className="h-3.5 w-3.5" />
                    ) : (
                      <Unlock className="h-3.5 w-3.5" />
                    )}
                  </button>

                  <div className="relative flex-1">
                    <input
                      type="number"
                      min={1}
                      max={12000}
                      placeholder={String(Math.round(baseHeight))}
                      value={settings.resizeHeight ?? ''}
                      onChange={(event) => handleResizeHeightChange(event.target.value)}
                      aria-label="Output height in pixels"
                      className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-1.5 pr-6 pl-2 font-mono text-xs tabular-nums text-zinc-900 placeholder:text-zinc-400 focus:border-indigo-500 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                    />
                    <span className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2 text-[10px] text-zinc-400">
                      H
                    </span>
                  </div>
                </div>
              </div>

              {/* DPI Stamp */}
              <div>
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    DPI Metadata Stamp
                  </span>
                  {!isJpeg && (
                    <span className="text-[10px] text-zinc-400">JPG only</span>
                  )}
                </div>
                <div
                  role="group"
                  aria-label="DPI metadata stamp"
                  className={cn(
                    'grid grid-cols-3 gap-1 rounded-lg border border-zinc-200 bg-zinc-100 p-0.5 dark:border-zinc-800 dark:bg-zinc-950',
                    !isJpeg && 'opacity-50'
                  )}
                >
                  {DPI_OPTIONS.map((opt) => {
                    const isActive = settings.dpi === opt.value;
                    return (
                      <button
                        key={String(opt.value)}
                        type="button"
                        disabled={!isJpeg}
                        onClick={() => onChange({ dpi: opt.value })}
                        className={cn(
                          'cursor-pointer rounded-md py-1 text-[11px] font-medium transition-colors disabled:cursor-not-allowed',
                          isActive
                            ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100'
                            : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
                        )}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Matte Background Color (JPG only) */}
              {isJpeg && (
                <div>
                  <span className="mb-1.5 block text-[11px] font-medium text-zinc-500 dark:text-zinc-400">
                    JPG Matte Background
                  </span>
                  <div className="flex items-center gap-2">
                    {MATTE_SWATCHES.map((swatch) => {
                      const isActive =
                        settings.backgroundColor.toLowerCase() === swatch.value;
                      return (
                        <button
                          key={swatch.value}
                          type="button"
                          onClick={() => onChange({ backgroundColor: swatch.value })}
                          title={swatch.label}
                          aria-label={`Set matte background to ${swatch.label}`}
                          aria-pressed={isActive}
                          className={cn(
                            'flex h-7 w-7 cursor-pointer items-center justify-center rounded-full border transition-transform hover:scale-105',
                            isActive
                              ? 'border-indigo-500 ring-2 ring-indigo-500/35'
                              : 'border-zinc-300 dark:border-zinc-700'
                          )}
                          style={{ backgroundColor: swatch.value }}
                        >
                          {isActive && (
                            <Check
                              className={cn(
                                'h-3.5 w-3.5',
                                swatch.value === '#09090b'
                                  ? 'text-white'
                                  : 'text-zinc-900'
                              )}
                            />
                          )}
                        </button>
                      );
                    })}
                    <span className="ml-1 text-[11px] text-zinc-500 dark:text-zinc-400">
                      {MATTE_SWATCHES.find(
                        (s) => s.value === settings.backgroundColor.toLowerCase()
                      )?.label ?? settings.backgroundColor}
                    </span>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Action footer */}
      <div className="space-y-2 border-t border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
        <button
          type="button"
          onClick={handleDownload}
          disabled={!result || isProcessing}
          className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-indigo-500 dark:hover:bg-indigo-400"
        >
          <Download className="h-4 w-4" />
          <span className="tabular-nums">
            Download {formatMeta.label}
            {result ? ` • ${formatBytes(result.sizeBytes)}` : ''}
          </span>
        </button>

        <button
          type="button"
          onClick={handleCopy}
          disabled={!result || isProcessing}
          className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-50 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-zinc-600 dark:hover:bg-zinc-800"
        >
          {copyState === 'copied' ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-500" />
              Copied!
            </>
          ) : copyState === 'error' ? (
            <>
              <Copy className="h-3.5 w-3.5 text-red-500" />
              Copy unavailable
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5" />
              Copy Image
            </>
          )}
        </button>

        {result && (
          <p className="pt-0.5 text-center font-mono text-[10px] tabular-nums text-zinc-400 dark:text-zinc-500">
            {result.iterations} {result.iterations === 1 ? 'pass' : 'passes'} •{' '}
            {result.durationMs} ms
            {isJpeg && settings.dpi ? ` • JFIF ${settings.dpi} DPI` : ''}
          </p>
        )}
      </div>
    </aside>
  );
}
