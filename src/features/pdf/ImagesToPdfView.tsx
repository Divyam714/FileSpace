import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  FileImage,
  GripVertical,
  ImagePlus,
  Loader2,
  RotateCw,
  Trash2,
} from 'lucide-react';
import { useFileStore } from '../../store/useFileStore';
import type {
  ImageToPdfItem,
  ImageToPdfPageSize,
  ImageToPdfResult,
} from '../../types/filespace';
import { cn } from '../../utils/cn';
import { createLoadedImageFile, isImageFile } from '../../utils/fileIntake';
import { formatBytes } from '../../utils/formatBytes';
import { triggerBlobDownload } from '../../utils/pageRanges';
import { imagesToPdf } from '../../utils/pdfEngine';

const PAGE_SIZES: { id: ImageToPdfPageSize; label: string }[] = [
  { id: 'a4', label: 'A4' },
  { id: 'letter', label: 'Letter' },
  { id: 'fit', label: 'Fit to Image' },
];

const MARGIN_OPTIONS: { label: string; pt: number }[] = [
  { label: 'None', pt: 0 },
  { label: 'Small', pt: 18 },
  { label: 'Medium', pt: 36 },
];

const TARGET_KB_CHIPS = [200, 300, 500];

export function ImagesToPdfView() {
  const inputRef = useRef<HTMLInputElement>(null);
  const pdfImagesQueue = useFileStore((state) => state.pdfImagesQueue);
  const addPdfImages = useFileStore((state) => state.addPdfImages);
  const removePdfImage = useFileStore((state) => state.removePdfImage);
  const clearPdfImages = useFileStore((state) => state.clearPdfImages);

  const [orderIds, setOrderIds] = useState<string[]>([]);
  const [rotations, setRotations] = useState<Record<string, number>>({});
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const [pageSize, setPageSize] = useState<ImageToPdfPageSize>('a4');
  const [marginPt, setMarginPt] = useState(18);
  const [limitEnabled, setLimitEnabled] = useState(false);
  const [targetKB, setTargetKB] = useState(300);
  const [targetInput, setTargetInput] = useState('300');
  const [grayscale, setGrayscale] = useState(false);

  const [isBuilding, setIsBuilding] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState('');
  const [result, setResult] = useState<ImageToPdfResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  const resultUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (resultUrlRef.current) {
        URL.revokeObjectURL(resultUrlRef.current);
        resultUrlRef.current = null;
      }
    };
  }, []);

  // Keep local ordering synced with store queue additions/removals
  useEffect(() => {
    const queueIds = pdfImagesQueue.map((item) => item.id);
    const queueIdSet = new Set(queueIds);
    setOrderIds((prev) => {
      const kept = prev.filter((id) => queueIdSet.has(id));
      const keptSet = new Set(kept);
      const added = queueIds.filter((id) => !keptSet.has(id));
      return [...kept, ...added];
    });
  }, [pdfImagesQueue]);

  const orderedItems: ImageToPdfItem[] = useMemo(() => {
    const byId = new Map(pdfImagesQueue.map((item) => [item.id, item]));
    return orderIds
      .map((id) => byId.get(id))
      .filter((item): item is NonNullable<typeof item> => Boolean(item))
      .map((item) => ({
        id: item.id,
        file: item.file,
        previewUrl: item.previewUrl,
        rotation: rotations[item.id] ?? 0,
        width: item.dimensions?.width,
        height: item.dimensions?.height,
      }));
  }, [orderIds, pdfImagesQueue, rotations]);

  const handleSelectImages = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []).filter(isImageFile);
    event.target.value = '';
    if (files.length === 0) return;
    const loaded = await Promise.all(files.map(createLoadedImageFile));
    addPdfImages(loaded);
  };

  const moveItem = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= orderIds.length || fromIdx === toIdx) return;
    setOrderIds((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const rotateItem = (id: string) => {
    setRotations((prev) => ({
      ...prev,
      [id]: ((prev[id] ?? 0) + 90) % 360,
    }));
  };

  const handleDropOnCard = (targetId: string) => {
    if (!draggingId || draggingId === targetId) {
      setDraggingId(null);
      setDragOverId(null);
      return;
    }
    const fromIdx = orderIds.indexOf(draggingId);
    const toIdx = orderIds.indexOf(targetId);
    if (fromIdx !== -1 && toIdx !== -1) {
      moveItem(fromIdx, toIdx);
    }
    setDraggingId(null);
    setDragOverId(null);
  };

  const handleTargetChange = (raw: string) => {
    setTargetInput(raw);
    const parsed = Number(raw);
    if (raw.trim() !== '' && Number.isFinite(parsed) && parsed >= 10) {
      setTargetKB(Math.min(50000, Math.round(parsed)));
    }
  };

  const handleBuildAndDownload = async () => {
    if (orderedItems.length === 0) return;
    setIsBuilding(true);
    setError(null);
    setProgress(5);
    setProgressLabel('Preparing images…');

    try {
      const built = await imagesToPdf(
        orderedItems,
        {
          pageSize,
          marginPt,
          targetKB: limitEnabled ? targetKB : null,
          grayscale,
        },
        (pct, label) => {
          setProgress(pct);
          setProgressLabel(label);
        }
      );

      if (resultUrlRef.current) {
        URL.revokeObjectURL(resultUrlRef.current);
      }
      resultUrlRef.current = built.previewUrl;
      setResult(built);
      triggerBlobDownload(built.blob, 'images-filespace.pdf');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create PDF.');
    } finally {
      setIsBuilding(false);
    }
  };

  return (
    <div className="flex flex-1 flex-col gap-4 lg:flex-row lg:items-start">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleSelectImages}
        className="hidden"
        aria-label="Choose images to convert to PDF"
      />

      {/* Main grid column */}
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-emerald-500 dark:bg-emerald-500 dark:text-zinc-950 dark:hover:bg-emerald-400"
            >
              <ImagePlus className="h-3.5 w-3.5" />
              Add Images
            </button>
            {orderedItems.length > 0 && (
              <span className="rounded-full bg-zinc-100 px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                {orderedItems.length} {orderedItems.length === 1 ? 'image' : 'images'}
              </span>
            )}
          </div>

          {orderedItems.length > 0 && (
            <button
              type="button"
              onClick={() => {
                clearPdfImages();
                setRotations({});
                if (resultUrlRef.current) {
                  URL.revokeObjectURL(resultUrlRef.current);
                  resultUrlRef.current = null;
                }
                setResult(null);
              }}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-600 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:border-red-500/30 dark:hover:bg-red-500/10 dark:hover:text-red-400"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear images
            </button>
          )}
        </div>

        {orderedItems.length === 0 ? (
          <div
            role="button"
            tabIndex={0}
            onClick={() => inputRef.current?.click()}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                inputRef.current?.click();
              }
            }}
            className="studio-grid group flex min-h-[360px] cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-300 bg-white p-8 text-center transition-all hover:border-emerald-400 hover:bg-emerald-50/20 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:outline-none dark:border-zinc-800 dark:bg-zinc-900/50 dark:hover:border-emerald-500/60"
          >
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-zinc-200 bg-zinc-50 text-zinc-500 shadow-xs transition-transform group-hover:scale-105 group-hover:border-emerald-500/30 group-hover:bg-emerald-500/10 group-hover:text-emerald-600 dark:border-zinc-700/80 dark:bg-zinc-900 dark:text-zinc-400 dark:group-hover:text-emerald-400">
              <FileImage className="h-6 w-6" />
            </div>
            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Combine multiple images into a single PDF
            </h2>
            <p className="mt-1.5 max-w-md text-sm text-zinc-500 dark:text-zinc-400">
              Drop photos or scans right into PDF Studio — reorder pages, rotate sideways shots, and cap the final PDF size.
            </p>
            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                inputRef.current?.click();
              }}
              className="mt-6 inline-flex cursor-pointer items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-emerald-500 dark:bg-emerald-500 dark:text-zinc-950 dark:hover:bg-emerald-400"
            >
              <ImagePlus className="h-4 w-4" />
              Select images
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {orderedItems.map((item, index) => (
              <div
                key={item.id}
                draggable
                onDragStart={() => setDraggingId(item.id)}
                onDragOver={(event) => {
                  event.preventDefault();
                  if (dragOverId !== item.id) setDragOverId(item.id);
                }}
                onDragLeave={() => {
                  if (dragOverId === item.id) setDragOverId(null);
                }}
                onDrop={() => handleDropOnCard(item.id)}
                onDragEnd={() => {
                  setDraggingId(null);
                  setDragOverId(null);
                }}
                className={cn(
                  'flex flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white transition-all dark:border-zinc-800 dark:bg-zinc-900',
                  dragOverId === item.id && 'border-indigo-500 ring-2 ring-indigo-500/40',
                  draggingId === item.id && 'scale-95 opacity-40'
                )}
              >
                <div className="flex items-center justify-between border-b border-zinc-100 px-2 py-1.5 dark:border-zinc-800">
                  <span className="font-mono text-[11px] font-semibold tabular-nums text-zinc-600 dark:text-zinc-300">
                    Page {index + 1}
                  </span>
                  <GripVertical className="h-3.5 w-3.5 cursor-grab text-zinc-400 active:cursor-grabbing" />
                </div>

                <div className="studio-grid flex h-36 items-center justify-center overflow-hidden p-2">
                  <img
                    src={item.previewUrl}
                    alt={item.file.name}
                    draggable={false}
                    className="max-h-full max-w-full rounded border border-zinc-200 object-contain transition-transform duration-200 dark:border-zinc-700"
                    style={{ transform: `rotate(${item.rotation}deg)` }}
                  />
                </div>

                <div className="px-2 pt-1.5 text-[10px] text-zinc-500 dark:text-zinc-400">
                  <p className="truncate font-medium text-zinc-700 dark:text-zinc-200">
                    {item.file.name}
                  </p>
                  <p className="font-mono tabular-nums">
                    {formatBytes(item.file.size)}
                    {item.rotation > 0 ? ` • ${item.rotation}°` : ''}
                  </p>
                </div>

                <div className="mt-1.5 flex items-center justify-between border-t border-zinc-100 px-1.5 py-1 dark:border-zinc-800">
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => moveItem(index, index - 1)}
                      aria-label={`Move image ${index + 1} left`}
                      className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-30 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={index === orderedItems.length - 1}
                      onClick={() => moveItem(index, index + 1)}
                      aria-label={`Move image ${index + 1} right`}
                      className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-30 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                    >
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => rotateItem(item.id)}
                      aria-label={`Rotate image ${index + 1} by 90 degrees`}
                      className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                    >
                      <RotateCw className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removePdfImage(item.id)}
                      aria-label={`Remove ${item.file.name}`}
                      className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-zinc-400 hover:bg-red-500/10 hover:text-red-500"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Right inspector (~340px) */}
      <aside className="flex w-full shrink-0 flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white lg:w-[340px] dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex-1 space-y-5 p-4">
          {/* Page Size */}
          <div>
            <span className="mb-2 block text-[11px] font-semibold tracking-wider text-zinc-400 uppercase dark:text-zinc-500">
              Page Size
            </span>
            <div className="grid grid-cols-3 gap-1 rounded-lg border border-zinc-200 bg-zinc-100 p-1 dark:border-zinc-800 dark:bg-zinc-950">
              {PAGE_SIZES.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPageSize(opt.id)}
                  className={cn(
                    'cursor-pointer rounded-md py-1.5 text-xs font-medium transition-all',
                    pageSize === opt.id
                      ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100'
                      : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400'
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Margin */}
          <div>
            <span className="mb-2 block text-[11px] font-semibold tracking-wider text-zinc-400 uppercase dark:text-zinc-500">
              Margin
            </span>
            <div className="grid grid-cols-3 gap-1 rounded-lg border border-zinc-200 bg-zinc-100 p-1 dark:border-zinc-800 dark:bg-zinc-950">
              {MARGIN_OPTIONS.map((opt) => (
                <button
                  key={opt.pt}
                  type="button"
                  onClick={() => setMarginPt(opt.pt)}
                  className={cn(
                    'cursor-pointer rounded-md py-1.5 text-xs font-medium transition-all',
                    marginPt === opt.pt
                      ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100'
                      : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400'
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Optional total PDF size cap */}
          <div className="space-y-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-950/50">
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <span className="text-xs font-medium text-zinc-900 dark:text-zinc-100">
                Limit Total PDF Size (KB)
              </span>
              <input
                type="checkbox"
                checked={limitEnabled}
                onChange={(event) => setLimitEnabled(event.target.checked)}
                className="h-4 w-4 cursor-pointer rounded accent-emerald-600 dark:accent-emerald-400"
              />
            </label>

            {limitEnabled && (
              <div className="space-y-2.5 pt-1">
                <div className="relative flex items-center">
                  <input
                    type="number"
                    min={10}
                    max={50000}
                    value={targetInput}
                    onChange={(event) => handleTargetChange(event.target.value)}
                    onBlur={() => {
                      const parsed = Number(targetInput);
                      if (!Number.isFinite(parsed) || parsed < 10) {
                        setTargetInput(String(targetKB));
                      }
                    }}
                    aria-label="Total PDF size limit in KB"
                    className="w-full rounded-lg border border-zinc-200 bg-white py-1.5 pr-9 pl-2.5 text-right font-mono text-xs font-semibold tabular-nums text-zinc-900 focus:border-emerald-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100"
                  />
                  <span className="pointer-events-none absolute right-2.5 text-[11px] font-medium text-zinc-400">
                    KB
                  </span>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {TARGET_KB_CHIPS.map((kb) => (
                    <button
                      key={kb}
                      type="button"
                      onClick={() => {
                        setTargetKB(kb);
                        setTargetInput(String(kb));
                      }}
                      className={cn(
                        'cursor-pointer rounded-md border px-2 py-1 font-mono text-[11px] font-medium tabular-nums transition-colors',
                        targetKB === kb
                          ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:border-emerald-400/40 dark:bg-emerald-500/20 dark:text-emerald-300'
                          : 'border-zinc-200 bg-white text-zinc-600 hover:border-zinc-300 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400'
                      )}
                    >
                      {kb} KB
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Grayscale */}
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50/70 p-3 dark:border-zinc-800 dark:bg-zinc-950/50">
            <div>
              <span className="block text-xs font-medium text-zinc-900 dark:text-zinc-100">
                Grayscale
              </span>
              <span className="block text-[11px] text-zinc-500 dark:text-zinc-400">
                Clean black &amp; white scan output
              </span>
            </div>
            <input
              type="checkbox"
              checked={grayscale}
              onChange={(event) => setGrayscale(event.target.checked)}
              className="h-4 w-4 cursor-pointer rounded accent-emerald-600 dark:accent-emerald-400"
            />
          </label>

          {isBuilding && (
            <div className="space-y-1.5 rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3">
              <div className="flex justify-between text-xs font-medium text-emerald-700 dark:text-emerald-300">
                <span className="truncate">{progressLabel}</span>
                <span className="font-mono tabular-nums">{progress}%</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-[width]"
                  style={{ width: `${Math.max(4, progress)}%` }}
                />
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}

          {result && !isBuilding && (
            <div
              className={cn(
                'flex items-center justify-between gap-2 rounded-xl border p-3 text-xs',
                result.hitTarget
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                  : 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200'
              )}
            >
              <div className="flex items-center gap-1.5">
                {result.hitTarget ? (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                ) : (
                  <AlertTriangle className="h-4 w-4 shrink-0 text-amber-500" />
                )}
                <span>
                  {result.pageCount} {result.pageCount === 1 ? 'page' : 'pages'} •{' '}
                  <strong className="font-mono tabular-nums">
                    {formatBytes(result.sizeBytes)}
                  </strong>
                </span>
              </div>
              <span className="font-mono text-[10px] opacity-75">
                {result.durationMs} ms
              </span>
            </div>
          )}
        </div>

        <div className="border-t border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
          <button
            type="button"
            disabled={orderedItems.length === 0 || isBuilding}
            onClick={() => void handleBuildAndDownload()}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-emerald-500 dark:text-zinc-950 dark:hover:bg-emerald-400"
          >
            {isBuilding ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            Build &amp; Download PDF
          </button>
        </div>
      </aside>
    </div>
  );
}
