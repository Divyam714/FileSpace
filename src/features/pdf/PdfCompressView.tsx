import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FilePlus2,
  FileText,
  Loader2,
  Minimize2,
  TrendingDown,
  XCircle,
} from 'lucide-react';
import { ActivePresetBanner } from '../../components/ActivePresetBanner';
import { useFileStore } from '../../store/useFileStore';
import type {
  LoadedFile,
  PdfCompressMode,
  PdfCompressPreset,
  PdfCompressResult,
} from '../../types/filespace';
import { cn } from '../../utils/cn';
import { formatBytes } from '../../utils/formatBytes';
import { getFileStem, triggerBlobDownload } from '../../utils/pageRanges';
import {
  compressPdfToTargetKB,
  isAbortError,
  renderPdfPagePreview,
} from '../../utils/pdfEngine';

interface PdfCompressViewProps {
  onPickPdfs: () => void;
}

const TARGET_CHIPS: { label: string; kb: number }[] = [
  { label: '100 KB', kb: 100 },
  { label: '200 KB', kb: 200 },
  { label: '300 KB', kb: 300 },
  { label: '500 KB', kb: 500 },
  { label: '1 MB', kb: 1000 },
];

const PRESET_OPTIONS: {
  id: PdfCompressPreset;
  label: string;
  hint: string;
}[] = [
  { id: 'extreme', label: 'Extreme', hint: '~68 DPI' },
  { id: 'balanced', label: 'Balanced', hint: '~86 DPI' },
  { id: 'high', label: 'High', hint: '~108 DPI' },
];

export function PdfCompressView({ onPickPdfs }: PdfCompressViewProps) {
  const pdfFiles = useFileStore((state) => state.pdfFiles);
  const activePdfId = useFileStore((state) => state.activePdfId);
  const setActivePdfId = useFileStore((state) => state.setActivePdfId);
  const activePreset = useFileStore((state) => state.activePreset);
  const presetAppliedNonce = useFileStore((state) => state.presetAppliedNonce);
  const clearActivePreset = useFileStore((state) => state.clearActivePreset);

  const pdfPreset = activePreset?.fileType === 'pdf' ? activePreset : null;

  const activeFile: LoadedFile | null =
    pdfFiles.find((item) => item.id === activePdfId) ?? pdfFiles[0] ?? null;

  const [mode, setMode] = useState<PdfCompressMode>('targetKB');
  const [targetKB, setTargetKB] = useState(200);
  const [targetInput, setTargetInput] = useState('200');
  const [preset, setPreset] = useState<PdfCompressPreset>('balanced');
  const [grayscale, setGrayscale] = useState(false);

  const [pageNumber, setPageNumber] = useState(1);
  const [pageCount, setPageCount] = useState(1);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewMode, setPreviewMode] = useState<'compressed' | 'original'>('compressed');

  const [isCompressing, setIsCompressing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState('');
  const [result, setResult] = useState<PdfCompressResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const resultUrlRef = useRef<string | null>(null);
  const previewUrlRef = useRef<string | null>(null);

  const revokeResult = () => {
    if (resultUrlRef.current) {
      URL.revokeObjectURL(resultUrlRef.current);
      resultUrlRef.current = null;
    }
  };

  const revokePreview = () => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = null;
    }
  };

  // Apply selected PDF preset settings cleanly when invoked.
  useEffect(() => {
    if (!pdfPreset) return;
    setMode('targetKB');
    setTargetKB(pdfPreset.maxSizeKB);
    setTargetInput(String(pdfPreset.maxSizeKB));
    setGrayscale(pdfPreset.grayscale ?? false);
  }, [pdfPreset, presetAppliedNonce]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      revokeResult();
      revokePreview();
    };
  }, []);

  // Reset result & page stepper when active PDF changes
  const activeId = activeFile?.id ?? null;
  useEffect(() => {
    abortRef.current?.abort();
    setIsCompressing(false);
    setProgress(0);
    setProgressLabel('');
    setError(null);
    setPageNumber(1);
    setPreviewMode('compressed');
    revokeResult();
    setResult(null);
  }, [activeId]);

  // Render live page preview whenever active file, result, preview mode, or page changes
  useEffect(() => {
    if (!activeFile) {
      revokePreview();
      setPreviewUrl(null);
      setPageCount(1);
      return;
    }

    const source: File | Blob =
      result && previewMode === 'compressed' ? result.blob : activeFile.file;
    let cancelled = false;
    setPreviewLoading(true);

    renderPdfPagePreview(source, pageNumber, 1.35)
      .then((rendered) => {
        if (cancelled) {
          URL.revokeObjectURL(rendered.url);
          return;
        }
        revokePreview();
        previewUrlRef.current = rendered.url;
        setPreviewUrl(rendered.url);
        setPageCount(rendered.pageCount);
        setPreviewLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setPreviewLoading(false);
        setError(err instanceof Error ? err.message : 'Could not render PDF preview.');
      });

    return () => {
      cancelled = true;
    };
  }, [activeFile, result, previewMode, pageNumber]);

  const handleTargetInputChange = (raw: string) => {
    setTargetInput(raw);
    const parsed = Number(raw);
    if (raw.trim() !== '' && Number.isFinite(parsed) && parsed >= 10) {
      setTargetKB(Math.min(50000, Math.round(parsed)));
    }
  };

  const handleTargetInputBlur = () => {
    const parsed = Number(targetInput);
    if (!Number.isFinite(parsed) || parsed < 10) {
      setTargetInput(String(targetKB));
    }
  };

  const handleCompress = async (forceCompress = false) => {
    if (!activeFile) return;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsCompressing(true);
    setError(null);
    setProgress(2);
    setProgressLabel('Loading PDF document…');

    try {
      const compressed = await compressPdfToTargetKB(
        activeFile.file,
        { mode, targetKB, preset, grayscale, forceCompress },
        (pct, label) => {
          if (!controller.signal.aborted) {
            setProgress(pct);
            setProgressLabel(label);
          }
        },
        controller.signal
      );

      if (controller.signal.aborted) {
        URL.revokeObjectURL(compressed.previewUrl);
        return;
      }

      revokeResult();
      resultUrlRef.current = compressed.previewUrl;
      setResult(compressed);
      setPreviewMode('compressed');
      setPageCount(compressed.pageCount);
      setPageNumber((prev) => Math.min(prev, compressed.pageCount));
    } catch (err) {
      if (isAbortError(err)) {
        setProgressLabel('Cancelled');
      } else {
        setError(err instanceof Error ? err.message : 'PDF compression failed.');
      }
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
        setIsCompressing(false);
      }
    }
  };

  const handleCancel = () => {
    abortRef.current?.abort();
  };

  const handleDownload = () => {
    if (!result || !activeFile) return;
    const stem = getFileStem(activeFile.file.name);
    triggerBlobDownload(result.blob, `${stem}-compressed.pdf`);
  };

  if (!activeFile) {
    return (
      <div className="flex flex-col gap-4">
        {pdfPreset && (
          <ActivePresetBanner
            preset={pdfPreset}
            sizeBytes={null}
            onClear={clearActivePreset}
          />
        )}
        <div
          role="button"
          tabIndex={0}
          onClick={onPickPdfs}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              onPickPdfs();
            }
          }}
          className="studio-grid group flex min-h-[380px] cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-300 bg-white p-8 text-center transition-all hover:border-emerald-400 hover:bg-emerald-50/20 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:outline-none dark:border-zinc-800 dark:bg-zinc-900/50 dark:hover:border-emerald-500/60 dark:hover:bg-emerald-950/15"
        >
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-zinc-200 bg-zinc-50 text-zinc-500 shadow-xs transition-all group-hover:scale-105 group-hover:border-emerald-500/30 group-hover:bg-emerald-500/10 group-hover:text-emerald-600 dark:border-zinc-700/80 dark:bg-zinc-900 dark:text-zinc-400 dark:group-hover:text-emerald-400">
            <Minimize2 className="h-6 w-6" />
          </div>
          <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
            Upload a PDF to compress locally
          </h2>
          <p className="mt-1.5 max-w-md text-sm text-zinc-500 dark:text-zinc-400">
            Target an exact portal KB cap with automatic scale + JPEG binary search and optional grayscale scan mode.
          </p>
          <button
            type="button"
            onClick={(event) => {
              event.stopPropagation();
              onPickPdfs();
            }}
            className="mt-6 inline-flex cursor-pointer items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-emerald-500 dark:bg-emerald-500 dark:text-zinc-950 dark:hover:bg-emerald-400"
          >
            <FilePlus2 className="h-4 w-4" />
            Select PDF file
          </button>
        </div>
      </div>
    );
  }

  const deltaPct =
    result && result.originalSizeBytes > 0
      ? ((result.sizeBytes - result.originalSizeBytes) / result.originalSizeBytes) * 100
      : null;

  return (
    <div className="flex flex-1 flex-col gap-4">
      {pdfPreset && (
        <ActivePresetBanner
          preset={pdfPreset}
          sizeBytes={result?.sizeBytes ?? null}
          onClear={clearActivePreset}
        />
      )}
      <div className="flex flex-1 flex-col gap-4 lg:flex-row lg:items-start">
      {/* Main preview column */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
        {/* Top selector / switcher bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 px-3.5 py-2.5 dark:border-zinc-800">
          <div className="flex min-w-0 items-center gap-2">
            <FileText className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            {pdfFiles.length > 1 ? (
              <select
                value={activeFile.id}
                onChange={(event) => setActivePdfId(event.target.value)}
                aria-label="Choose active PDF to compress"
                className="max-w-[260px] truncate rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 text-xs font-medium text-zinc-800 focus:border-emerald-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              >
                {pdfFiles.map((pdf) => (
                  <option key={pdf.id} value={pdf.id}>
                    {pdf.file.name} ({formatBytes(pdf.sizeBytes)})
                  </option>
                ))}
              </select>
            ) : (
              <span className="truncate text-xs font-medium text-zinc-800 dark:text-zinc-100">
                {activeFile.file.name}
              </span>
            )}
            <span className="shrink-0 rounded-md border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[11px] tabular-nums text-zinc-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
              {formatBytes(activeFile.sizeBytes)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            {result && (
              <div className="inline-flex rounded-lg border border-zinc-200 bg-zinc-100 p-0.5 dark:border-zinc-800 dark:bg-zinc-950">
                <button
                  type="button"
                  onClick={() => setPreviewMode('original')}
                  className={cn(
                    'cursor-pointer rounded-md px-2 py-1 text-[11px] font-medium transition-colors',
                    previewMode === 'original'
                      ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100'
                      : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400'
                  )}
                >
                  Original
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode('compressed')}
                  className={cn(
                    'cursor-pointer rounded-md px-2 py-1 text-[11px] font-medium transition-colors',
                    previewMode === 'compressed'
                      ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100'
                      : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400'
                  )}
                >
                  Compressed
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onPickPdfs}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              Add PDF
            </button>
          </div>
        </div>

        {/* Live page stage */}
        <div className="studio-grid relative flex min-h-[430px] flex-1 items-center justify-center p-6">
          {previewLoading && !previewUrl ? (
            <div className="flex flex-col items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400">
              <Loader2 className="h-5 w-5 animate-spin text-emerald-500" />
              Rendering page preview…
            </div>
          ) : previewUrl ? (
            <div className="relative flex items-center justify-center">
              <img
                src={previewUrl}
                alt={`Page ${pageNumber} preview`}
                className={cn(
                  'max-h-[460px] w-auto max-w-full rounded-lg border border-zinc-200 bg-white object-contain shadow-lg transition-opacity dark:border-zinc-700 dark:shadow-black/50',
                  previewLoading && 'opacity-65'
                )}
              />
              {previewLoading && (
                <div className="absolute inset-0 flex items-center justify-center">
                  <Loader2 className="h-6 w-6 animate-spin text-emerald-500" />
                </div>
              )}
            </div>
          ) : null}
        </div>

        {/* Page stepper footer */}
        <div className="flex items-center justify-between border-t border-zinc-200 bg-zinc-50/70 px-4 py-2.5 text-xs dark:border-zinc-800 dark:bg-zinc-950/60">
          <span className="text-zinc-500 dark:text-zinc-400">
            Viewing{' '}
            <strong className="font-medium text-zinc-800 dark:text-zinc-200">
              {result && previewMode === 'compressed' ? 'Compressed' : 'Original'}
            </strong>{' '}
            page
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={pageNumber <= 1}
              onClick={() => setPageNumber((p) => Math.max(1, p - 1))}
              aria-label="Previous page"
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-600 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="min-w-12 text-center font-mono text-xs font-medium tabular-nums text-zinc-700 dark:text-zinc-200">
              {pageNumber} / {pageCount}
            </span>
            <button
              type="button"
              disabled={pageNumber >= pageCount}
              onClick={() => setPageNumber((p) => Math.min(pageCount, p + 1))}
              aria-label="Next page"
              className="inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-zinc-200 bg-white text-zinc-600 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-300 dark:hover:bg-zinc-800"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Right inspector (~340px) */}
      <aside className="flex w-full shrink-0 flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white lg:w-[340px] dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex-1 space-y-5 p-4">
          {/* Mode toggle */}
          <div>
            <span className="mb-2 block text-[11px] font-semibold tracking-wider text-zinc-400 uppercase dark:text-zinc-500">
              Compression Mode
            </span>
            <div className="grid grid-cols-2 gap-1 rounded-lg border border-zinc-200 bg-zinc-100 p-1 dark:border-zinc-800 dark:bg-zinc-950">
              {(
                [
                  { id: 'targetKB', label: 'Target KB' },
                  { id: 'preset', label: 'Quality Preset' },
                ] as { id: PdfCompressMode; label: string }[]
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setMode(item.id)}
                  className={cn(
                    'cursor-pointer rounded-md py-1.5 text-xs font-medium transition-all',
                    mode === item.id
                      ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100'
                      : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>

            {mode === 'targetKB' ? (
              <div className="mt-3.5 space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <label
                    htmlFor="pdf-target-kb"
                    className="text-xs font-medium text-zinc-700 dark:text-zinc-300"
                  >
                    Max PDF size
                  </label>
                  <div className="relative flex w-28 items-center">
                    <input
                      id="pdf-target-kb"
                      type="number"
                      min={10}
                      max={50000}
                      value={targetInput}
                      onChange={(event) => handleTargetInputChange(event.target.value)}
                      onBlur={handleTargetInputBlur}
                      className="w-full rounded-lg border border-zinc-200 bg-zinc-50 py-1.5 pr-9 pl-2.5 text-right font-mono text-xs font-semibold tabular-nums text-zinc-900 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                    />
                    <span className="pointer-events-none absolute right-2.5 text-[11px] font-medium text-zinc-400">
                      KB
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {TARGET_CHIPS.map((chip) => {
                    const isActive = targetKB === chip.kb;
                    return (
                      <button
                        key={chip.kb}
                        type="button"
                        onClick={() => {
                          setTargetKB(chip.kb);
                          setTargetInput(String(chip.kb));
                        }}
                        className={cn(
                          'cursor-pointer rounded-md border px-2 py-1 font-mono text-[11px] font-medium tabular-nums transition-colors',
                          isActive
                            ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:border-emerald-400/40 dark:bg-emerald-500/20 dark:text-emerald-300'
                            : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:border-zinc-300 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-zinc-200'
                        )}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="mt-3.5 grid grid-cols-3 gap-1.5">
                {PRESET_OPTIONS.map((opt) => {
                  const isActive = preset === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setPreset(opt.id)}
                      className={cn(
                        'flex cursor-pointer flex-col items-center rounded-lg border px-2 py-2 text-center transition-colors',
                        isActive
                          ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:border-emerald-400/40 dark:bg-emerald-500/20 dark:text-emerald-300'
                          : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-400 dark:hover:border-zinc-700'
                      )}
                    >
                      <span className="text-xs font-semibold">{opt.label}</span>
                      <span className="mt-0.5 font-mono text-[10px] opacity-75">
                        {opt.hint}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Grayscale Scan Mode */}
          <label className="flex cursor-pointer items-start justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-950/50">
            <div>
              <span className="block text-xs font-medium text-zinc-900 dark:text-zinc-100">
                Grayscale Scan Mode
              </span>
              <span className="mt-0.5 block text-[11px] leading-snug text-zinc-500 dark:text-zinc-400">
                Best for marksheets, IDs &amp; certificates
              </span>
            </div>
            <input
              type="checkbox"
              checked={grayscale}
              onChange={(event) => setGrayscale(event.target.checked)}
              className="mt-0.5 h-4 w-4 shrink-0 cursor-pointer rounded accent-emerald-600 dark:accent-emerald-400"
            />
          </label>

          {/* Progress */}
          {isCompressing && (
            <div className="space-y-2 rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700 dark:text-emerald-300">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Optimizing…
                </span>
                <span className="font-mono text-[11px] font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                  {progress}%
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-[width] duration-200"
                  style={{ width: `${Math.max(4, progress)}%` }}
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-[11px] text-zinc-500 dark:text-zinc-400">
                  {progressLabel}
                </span>
                <button
                  type="button"
                  onClick={handleCancel}
                  className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-red-600 hover:bg-red-500/10 dark:text-red-400"
                >
                  <XCircle className="h-3 w-3" />
                  Cancel
                </button>
              </div>
            </div>
          )}

          {/* Error banner */}
          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {/* Result size-delta banner */}
          {result && !isCompressing && (
            <div
              className={cn(
                'space-y-2 rounded-xl border p-3',
                result.hitTarget
                  ? 'border-emerald-500/30 bg-emerald-500/8'
                  : 'border-amber-500/30 bg-amber-500/10'
              )}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-mono text-xs tabular-nums">
                  <span className="text-zinc-500 dark:text-zinc-400">
                    {formatBytes(result.originalSizeBytes)}
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 text-zinc-400" />
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                    {formatBytes(result.sizeBytes)}
                  </span>
                </div>
                {deltaPct !== null && (
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums',
                      deltaPct <= 0
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                        : 'bg-amber-500/20 text-amber-700 dark:text-amber-300'
                    )}
                  >
                    {deltaPct <= 0 && <TrendingDown className="h-3 w-3" />}
                    {deltaPct > 0 ? '+' : ''}
                    {deltaPct.toFixed(1)}%
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-600 dark:text-zinc-300">
                {result.alreadyUnderTarget ? (
                  <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Already under {targetKB} KB
                  </span>
                ) : result.hitTarget ? (
                  <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                    ~{result.dpiApprox} DPI • Q:{Math.round(result.qualityUsed * 100)}% •{' '}
                    {result.durationMs} ms
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    Reached min scale (~{result.dpiApprox} DPI)
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="space-y-2 border-t border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
          <button
            type="button"
            disabled={isCompressing}
            onClick={() => void handleCompress(false)}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-semibold text-zinc-800 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
          >
            {isCompressing ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Compressing…
              </>
            ) : (
              <>
                <Minimize2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                {result ? 'Re-compress PDF' : 'Compress PDF'}
              </>
            )}
          </button>

          <button
            type="button"
            disabled={!result || isCompressing}
            onClick={handleDownload}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-emerald-500 dark:text-zinc-950 dark:hover:bg-emerald-400"
          >
            <Download className="h-4 w-4" />
            <span className="tabular-nums">
              Download PDF{result ? ` • ${formatBytes(result.sizeBytes)}` : ''}
            </span>
          </button>
        </div>
      </aside>
      </div>
    </div>
  );
}
