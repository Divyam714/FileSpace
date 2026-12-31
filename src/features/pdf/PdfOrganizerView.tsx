import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Download,
  FilePlus2,
  GripVertical,
  ImagePlus,
  Loader2,
  Minimize2,
  RotateCw,
  Trash2,
} from 'lucide-react';
import { useFileStore } from '../../store/useFileStore';
import type { LoadedFile, OrganizerPageItem } from '../../types/filespace';
import { cn } from '../../utils/cn';
import { createLoadedPdfFile, isImageFile } from '../../utils/fileIntake';
import { formatBytes } from '../../utils/formatBytes';
import { parsePageRange, triggerBlobDownload } from '../../utils/pageRanges';
import { loadPdfPagesMeta, mergeAndOrganizePdf } from '../../utils/pdfEngine';

interface PdfOrganizerViewProps {
  onPickPdfs: () => void;
}

function createId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function PdfOrganizerView({ onPickPdfs }: PdfOrganizerViewProps) {
  const imageInputRef = useRef<HTMLInputElement>(null);
  const pdfFiles = useFileStore((state) => state.pdfFiles);
  const addPdfFiles = useFileStore((state) => state.addPdfFiles);
  const setActivePdfTab = useFileStore((state) => state.setActivePdfTab);
  const organizerIncomingImages = useFileStore(
    (state) => state.organizerIncomingImages
  );
  const consumeOrganizerImages = useFileStore(
    (state) => state.consumeOrganizerImages
  );

  const [pages, setPages] = useState<OrganizerPageItem[]>([]);
  const [loadingThumbs, setLoadingThumbs] = useState(false);
  const [rangeInput, setRangeInput] = useState('');
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [exportLabel, setExportLabel] = useState('');
  const [error, setError] = useState<string | null>(null);

  const ingestedPdfIdsRef = useRef<Set<string>>(new Set());
  const ownedThumbUrlsRef = useRef<Set<string>>(new Set());

  const revokeThumb = useCallback((url: string) => {
    if (ownedThumbUrlsRef.current.has(url)) {
      URL.revokeObjectURL(url);
      ownedThumbUrlsRef.current.delete(url);
    }
  }, []);

  // Cleanup all owned thumbnail URLs on unmount
  useEffect(() => {
    return () => {
      ownedThumbUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
      ownedThumbUrlsRef.current.clear();
    };
  }, []);

  // Ingest newly added PDFs from the store into thumbnail cards
  useEffect(() => {
    const newPdfs: LoadedFile[] = pdfFiles.filter(
      (pdf) => !ingestedPdfIdsRef.current.has(pdf.id)
    );
    if (newPdfs.length === 0) return;

    newPdfs.forEach((pdf) => ingestedPdfIdsRef.current.add(pdf.id));
    let cancelled = false;
    setLoadingThumbs(true);
    setError(null);

    (async () => {
      for (const pdf of newPdfs) {
        try {
          const meta = await loadPdfPagesMeta(pdf.file, 0.35);
          if (cancelled) {
            meta.thumbnails.forEach((url) => URL.revokeObjectURL(url));
            return;
          }
          meta.thumbnails.forEach((url) => ownedThumbUrlsRef.current.add(url));
          const items: OrganizerPageItem[] = meta.thumbnails.map((thumb, idx) => ({
            id: createId(),
            sourceType: 'pdf',
            file: pdf.file,
            pageIndex: idx,
            rotation: 0,
            thumbnailUrl: thumb,
            selected: true,
          }));
          setPages((prev) => [...prev, ...items]);
        } catch (err) {
          if (!cancelled) {
            setError(
              err instanceof Error
                ? `Failed to read "${pdf.file.name}": ${err.message}`
                : `Failed to read "${pdf.file.name}".`
            );
          }
        }
      }
      if (!cancelled) {
        setLoadingThumbs(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [pdfFiles]);

  // Clear organizer entries if user clears all PDFs globally
  useEffect(() => {
    if (pdfFiles.length === 0) {
      ingestedPdfIdsRef.current.clear();
      setPages((prev) => {
        prev.forEach((item) => {
          if (item.sourceType === 'pdf') revokeThumb(item.thumbnailUrl);
        });
        return prev.filter((item) => item.sourceType === 'image');
      });
    }
  }, [pdfFiles.length, revokeThumb]);

  // Consume images dropped while on Merge & Split tab
  useEffect(() => {
    if (organizerIncomingImages.length === 0) return;
    const incoming = consumeOrganizerImages();
    const newItems: OrganizerPageItem[] = incoming.map((loaded) => {
      const thumbUrl = URL.createObjectURL(loaded.file);
      ownedThumbUrlsRef.current.add(thumbUrl);
      return {
        id: createId(),
        sourceType: 'image',
        file: loaded.file,
        rotation: 0,
        thumbnailUrl: thumbUrl,
        selected: true,
      };
    });
    setPages((prev) => [...prev, ...newItems]);
  }, [organizerIncomingImages, consumeOrganizerImages]);

  const handleAddImages = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []).filter(isImageFile);
    event.target.value = '';
    if (files.length === 0) return;
    const newItems: OrganizerPageItem[] = files.map((file) => {
      const thumbUrl = URL.createObjectURL(file);
      ownedThumbUrlsRef.current.add(thumbUrl);
      return {
        id: createId(),
        sourceType: 'image',
        file,
        rotation: 0,
        thumbnailUrl: thumbUrl,
        selected: true,
      };
    });
    setPages((prev) => [...prev, ...newItems]);
  };

  const movePage = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= pages.length || fromIdx === toIdx) return;
    setPages((prev) => {
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const toggleSelect = (id: string) => {
    setPages((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, selected: !item.selected } : item
      )
    );
  };

  const rotatePage = (id: string) => {
    setPages((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, rotation: (item.rotation + 90) % 360 } : item
      )
    );
  };

  const deletePage = (id: string) => {
    setPages((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) revokeThumb(target.thumbnailUrl);
      return prev.filter((item) => item.id !== id);
    });
  };

  const handleApplyRange = () => {
    const indices = new Set(parsePageRange(rangeInput, pages.length));
    if (indices.size === 0) return;
    setPages((prev) =>
      prev.map((item, idx) => ({ ...item, selected: indices.has(idx) }))
    );
  };

  const handleSelectAll = () => {
    setPages((prev) => prev.map((item) => ({ ...item, selected: true })));
  };

  const handleInvert = () => {
    setPages((prev) =>
      prev.map((item) => ({ ...item, selected: !item.selected }))
    );
  };

  const handleClearSelection = () => {
    setPages((prev) => prev.map((item) => ({ ...item, selected: false })));
  };

  const handleDropOnCard = (targetId: string) => {
    if (!draggingId || draggingId === targetId) {
      setDraggingId(null);
      setDragOverId(null);
      return;
    }
    const fromIdx = pages.findIndex((p) => p.id === draggingId);
    const toIdx = pages.findIndex((p) => p.id === targetId);
    if (fromIdx !== -1 && toIdx !== -1) {
      movePage(fromIdx, toIdx);
    }
    setDraggingId(null);
    setDragOverId(null);
  };

  const buildOrganizedBlob = async (): Promise<Blob | null> => {
    setIsExporting(true);
    setError(null);
    setExportProgress(5);
    setExportLabel('Building PDF…');
    try {
      const blob = await mergeAndOrganizePdf(pages, (pct, label) => {
        setExportProgress(pct);
        setExportLabel(label);
      });
      return blob;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to build organized PDF.');
      return null;
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportDownload = async () => {
    const blob = await buildOrganizedBlob();
    if (!blob) return;
    triggerBlobDownload(blob, 'organized-filespace.pdf');
  };

  const handleSendToCompress = async () => {
    const blob = await buildOrganizedBlob();
    if (!blob) return;
    const mergedFile = new File([blob], 'merged-document.pdf', {
      type: 'application/pdf',
    });
    const loaded = createLoadedPdfFile(mergedFile);
    ingestedPdfIdsRef.current.add(loaded.id);
    addPdfFiles([loaded], true);
    setActivePdfTab('compress');
  };

  const selectedCount = pages.filter((p) => p.selected).length;
  const rotatedCount = pages.filter((p) => p.selected && p.rotation % 360 !== 0).length;

  return (
    <div className="flex flex-1 flex-col gap-4 lg:flex-row lg:items-start">
      <input
        ref={imageInputRef}
        type="file"
        accept="image/*"
        multiple
        onChange={handleAddImages}
        className="hidden"
        aria-label="Add images as PDF pages"
      />

      {/* Main thumbnail grid column */}
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onPickPdfs}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-emerald-500 dark:bg-emerald-500 dark:text-zinc-950 dark:hover:bg-emerald-400"
            >
              <FilePlus2 className="h-3.5 w-3.5" />
              Add PDFs
            </button>
            <button
              type="button"
              onClick={() => imageInputRef.current?.click()}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
            >
              <ImagePlus className="h-3.5 w-3.5" />
              Add Images
            </button>
          </div>

          {pages.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <div className="flex items-center gap-1">
                <input
                  type="text"
                  value={rangeInput}
                  onChange={(event) => setRangeInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') handleApplyRange();
                  }}
                  placeholder="e.g. 1-3, 5"
                  aria-label="Page range selection"
                  className="w-24 rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 font-mono text-[11px] text-zinc-800 placeholder:text-zinc-400 focus:border-emerald-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
                />
                <button
                  type="button"
                  onClick={handleApplyRange}
                  className="cursor-pointer rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 text-[11px] font-medium text-zinc-700 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:bg-zinc-700"
                >
                  Apply
                </button>
              </div>
              <button
                type="button"
                onClick={handleSelectAll}
                className="cursor-pointer rounded-md px-2 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
              >
                All
              </button>
              <button
                type="button"
                onClick={handleInvert}
                className="cursor-pointer rounded-md px-2 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
              >
                Invert
              </button>
              <button
                type="button"
                onClick={handleClearSelection}
                className="cursor-pointer rounded-md px-2 py-1 text-[11px] font-medium text-zinc-600 hover:bg-zinc-100 dark:text-zinc-400 dark:hover:bg-zinc-800"
              >
                Clear
              </button>
            </div>
          )}
        </div>

        {loadingThumbs && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
            Rendering page thumbnails locally…
          </div>
        )}

        {pages.length === 0 && !loadingThumbs ? (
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
            className="studio-grid flex min-h-[340px] cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-300 bg-white p-8 text-center transition-colors hover:border-emerald-400 dark:border-zinc-800 dark:bg-zinc-900/50 dark:hover:border-emerald-500/60"
          >
            <FilePlus2 className="mb-3 h-9 w-9 text-zinc-400" />
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              Add PDFs or images to organize, merge, or split
            </h2>
            <p className="mt-1 max-w-sm text-xs text-zinc-500 dark:text-zinc-400">
              Reorder vector pages with drag-and-drop, rotate sideways scans, or select a subset without re-encoding text.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {pages.map((page, index) => (
              <div
                key={page.id}
                draggable
                onDragStart={() => setDraggingId(page.id)}
                onDragOver={(event) => {
                  event.preventDefault();
                  if (dragOverId !== page.id) setDragOverId(page.id);
                }}
                onDragLeave={() => {
                  if (dragOverId === page.id) setDragOverId(null);
                }}
                onDrop={() => handleDropOnCard(page.id)}
                onDragEnd={() => {
                  setDraggingId(null);
                  setDragOverId(null);
                }}
                className={cn(
                  'group relative flex flex-col overflow-hidden rounded-xl border bg-white transition-all dark:bg-zinc-900',
                  page.selected
                    ? 'border-emerald-500/50 ring-1 ring-emerald-500/20'
                    : 'border-zinc-200 opacity-60 dark:border-zinc-800',
                  dragOverId === page.id && 'border-indigo-500 ring-2 ring-indigo-500/40',
                  draggingId === page.id && 'scale-95 opacity-40'
                )}
              >
                {/* Header strip */}
                <div className="flex items-center justify-between gap-1 border-b border-zinc-100 px-2 py-1.5 dark:border-zinc-800">
                  <button
                    type="button"
                    onClick={() => toggleSelect(page.id)}
                    aria-label={page.selected ? `Deselect page ${index + 1}` : `Select page ${index + 1}`}
                    className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-zinc-700 dark:text-zinc-200"
                  >
                    <span
                      className={cn(
                        'flex h-4 w-4 items-center justify-center rounded border transition-colors',
                        page.selected
                          ? 'border-emerald-500 bg-emerald-500 text-white dark:text-zinc-950'
                          : 'border-zinc-300 bg-white dark:border-zinc-700 dark:bg-zinc-950'
                      )}
                    >
                      {page.selected && <Check className="h-3 w-3 stroke-[3]" />}
                    </span>
                    <span className="font-mono tabular-nums">#{index + 1}</span>
                  </button>
                  <GripVertical className="h-3.5 w-3.5 cursor-grab text-zinc-400 active:cursor-grabbing" />
                </div>

                {/* Thumbnail */}
                <button
                  type="button"
                  onClick={() => toggleSelect(page.id)}
                  className="studio-grid flex h-36 cursor-pointer items-center justify-center overflow-hidden p-2"
                >
                  <img
                    src={page.thumbnailUrl}
                    alt={`${page.file.name} page ${(page.pageIndex ?? 0) + 1}`}
                    draggable={false}
                    className="max-h-full max-w-full rounded border border-zinc-200 bg-white object-contain shadow-xs transition-transform duration-200 dark:border-zinc-700"
                    style={{ transform: `rotate(${page.rotation}deg)` }}
                  />
                </button>

                {/* File badge */}
                <div className="px-2 pt-1.5 text-[10px] text-zinc-500 dark:text-zinc-400">
                  <p className="truncate font-medium">{page.file.name}</p>
                  <p className="font-mono tabular-nums">
                    {page.sourceType === 'pdf'
                      ? `p.${(page.pageIndex ?? 0) + 1}`
                      : `IMG • ${formatBytes(page.file.size)}`}
                    {page.rotation > 0 ? ` • ${page.rotation}°` : ''}
                  </p>
                </div>

                {/* Action row */}
                <div className="mt-1.5 flex items-center justify-between border-t border-zinc-100 px-1.5 py-1 dark:border-zinc-800">
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      disabled={index === 0}
                      onClick={() => movePage(index, index - 1)}
                      title="Move left"
                      aria-label={`Move page ${index + 1} left`}
                      className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-30 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={index === pages.length - 1}
                      onClick={() => movePage(index, index + 1)}
                      title="Move right"
                      aria-label={`Move page ${index + 1} right`}
                      className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 disabled:opacity-30 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                    >
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => rotatePage(page.id)}
                      title="Rotate 90°"
                      aria-label={`Rotate page ${index + 1} by 90 degrees`}
                      className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900 dark:hover:bg-zinc-800 dark:hover:text-zinc-100"
                    >
                      <RotateCw className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deletePage(page.id)}
                      title="Delete page"
                      aria-label={`Delete page ${index + 1}`}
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
        <div className="flex-1 space-y-4 p-4">
          <div>
            <span className="text-[11px] font-semibold tracking-wider text-zinc-400 uppercase dark:text-zinc-500">
              Export Summary
            </span>
            <div className="mt-2.5 rounded-xl border border-zinc-200 bg-zinc-50/80 p-3.5 dark:border-zinc-800 dark:bg-zinc-950/60">
              <p className="text-lg font-semibold tabular-nums text-zinc-900 dark:text-zinc-100">
                {selectedCount} of {pages.length}{' '}
                <span className="text-sm font-normal text-zinc-500 dark:text-zinc-400">
                  {pages.length === 1 ? 'page' : 'pages'} selected
                </span>
              </p>
              <dl className="mt-3 space-y-1.5 border-t border-zinc-200/80 pt-2.5 text-xs dark:border-zinc-800">
                <div className="flex justify-between">
                  <dt className="text-zinc-500 dark:text-zinc-400">Source PDFs</dt>
                  <dd className="font-mono tabular-nums text-zinc-800 dark:text-zinc-200">
                    {pdfFiles.length}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-zinc-500 dark:text-zinc-400">Rotated pages</dt>
                  <dd className="font-mono tabular-nums text-zinc-800 dark:text-zinc-200">
                    {rotatedCount}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-zinc-500 dark:text-zinc-400">Quality</dt>
                  <dd className="font-medium text-emerald-700 dark:text-emerald-400">
                    Vector lossless
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          <p className="text-[11px] leading-relaxed text-zinc-500 dark:text-zinc-400">
            Pages are copied losslessly via <code className="font-mono">pdf-lib</code> so selectable text stays razor sharp. Need a strict KB ceiling? Use <strong>Send to Compress</strong> below.
          </p>

          {isExporting && (
            <div className="space-y-1.5 rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3">
              <div className="flex justify-between text-xs font-medium text-emerald-700 dark:text-emerald-300">
                <span className="truncate">{exportLabel}</span>
                <span className="font-mono tabular-nums">{exportProgress}%</span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-zinc-200 dark:bg-zinc-800">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-[width]"
                  style={{ width: `${Math.max(4, exportProgress)}%` }}
                />
              </div>
            </div>
          )}

          {error && (
            <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}
        </div>

        <div className="space-y-2 border-t border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
          <button
            type="button"
            disabled={selectedCount === 0 || isExporting}
            onClick={() => void handleExportDownload()}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-emerald-500 dark:text-zinc-950 dark:hover:bg-emerald-400"
          >
            {isExporting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            Export Organized PDF
          </button>

          <button
            type="button"
            disabled={selectedCount === 0 || isExporting}
            onClick={() => void handleSendToCompress()}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-indigo-500/35 bg-indigo-500/10 px-4 py-2 text-xs font-semibold text-indigo-600 transition-colors hover:bg-indigo-500/15 disabled:cursor-not-allowed disabled:opacity-50 dark:border-indigo-400/35 dark:bg-indigo-500/15 dark:text-indigo-300 dark:hover:bg-indigo-500/25"
          >
            <Minimize2 className="h-3.5 w-3.5" />
            Send to Compress
          </button>
        </div>
      </aside>
    </div>
  );
}
