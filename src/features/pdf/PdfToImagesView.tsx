import { useEffect, useRef, useState } from 'react';
import {
  Archive,
  Download,
  FilePlus2,
  FileText,
  ImageDown,
  Loader2,
} from 'lucide-react';
import { useFileStore } from '../../store/useFileStore';
import type { LoadedFile, RenderedPdfPageImage } from '../../types/filespace';
import { cn } from '../../utils/cn';
import { formatBytes } from '../../utils/formatBytes';
import { getFileStem, parsePageRange, triggerBlobDownload } from '../../utils/pageRanges';
import {
  downloadPagesAsZip,
  pdfToImages,
} from '../../utils/pdfEngine';
import { pdfjsLib } from '../../utils/pdfWorkerInit';

interface PdfToImagesViewProps {
  onPickPdfs: () => void;
}

export function PdfToImagesView({ onPickPdfs }: PdfToImagesViewProps) {
  const pdfFiles = useFileStore((state) => state.pdfFiles);
  const activePdfId = useFileStore((state) => state.activePdfId);
  const setActivePdfId = useFileStore((state) => state.setActivePdfId);

  const activeFile: LoadedFile | null =
    pdfFiles.find((item) => item.id === activePdfId) ?? pdfFiles[0] ?? null;

  const [totalPages, setTotalPages] = useState(0);
  const [rangeMode, setRangeMode] = useState<'all' | 'custom'>('all');
  const [rangeText, setRangeText] = useState('1-3');
  const [format, setFormat] = useState<'image/jpeg' | 'image/png'>('image/jpeg');
  const [dpi, setDpi] = useState<150 | 300>(150);

  const [isConverting, setIsConverting] = useState(false);
  const [isZipping, setIsZipping] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState('');
  const [renderedPages, setRenderedPages] = useState<RenderedPdfPageImage[]>([]);
  const [error, setError] = useState<string | null>(null);

  const renderedUrlsRef = useRef<string[]>([]);

  const revokeRendered = () => {
    renderedUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    renderedUrlsRef.current = [];
  };

  useEffect(() => {
    return () => revokeRendered();
  }, []);

  // Load page count and clear stale outputs when active PDF changes
  useEffect(() => {
    revokeRendered();
    setRenderedPages([]);
    setError(null);
    setProgress(0);
    setProgressLabel('');

    if (!activeFile) {
      setTotalPages(0);
      return;
    }

    let cancelled = false;
    (async () => {
      const data = new Uint8Array(await activeFile.file.arrayBuffer());
      const loadingTask = pdfjsLib.getDocument({ data });
      try {
        const doc = await loadingTask.promise;
        if (!cancelled) {
          setTotalPages(doc.numPages);
        }
      } finally {
        await loadingTask.destroy();
      }
    })().catch(() => {
      if (!cancelled) setTotalPages(0);
    });

    return () => {
      cancelled = true;
    };
  }, [activeFile]);

  const handleConvert = async () => {
    if (!activeFile) return;

    let pageIndices: number[] | undefined;
    if (rangeMode === 'custom') {
      const parsed = parsePageRange(rangeText, totalPages || 9999);
      if (parsed.length === 0) {
        setError('Enter a valid page range (for example: 1-3, 5).');
        return;
      }
      pageIndices = parsed;
    }

    setIsConverting(true);
    setError(null);
    setProgress(5);
    setProgressLabel('Opening PDF…');

    try {
      const pages = await pdfToImages(
        activeFile.file,
        {
          format,
          dpi,
          quality: 0.9,
          pageIndices,
        },
        (pct, label) => {
          setProgress(pct);
          setProgressLabel(label);
        }
      );

      revokeRendered();
      renderedUrlsRef.current = pages.map((p) => p.previewUrl);
      setRenderedPages(pages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF to images conversion failed.');
    } finally {
      setIsConverting(false);
    }
  };

  const handleDownloadOne = (page: RenderedPdfPageImage) => {
    if (!activeFile) return;
    const ext = page.blob.type === 'image/png' ? 'png' : 'jpg';
    const stem = getFileStem(activeFile.file.name);
    triggerBlobDownload(page.blob, `${stem}-page-${page.pageNumber}.${ext}`);
  };

  const handleDownloadZip = async () => {
    if (!activeFile || renderedPages.length === 0) return;
    setIsZipping(true);
    try {
      await downloadPagesAsZip(renderedPages, activeFile.file.name);
    } finally {
      setIsZipping(false);
    }
  };

  if (!activeFile) {
    return (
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
        className="studio-grid group flex min-h-[380px] cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-300 bg-white p-8 text-center transition-all hover:border-emerald-400 hover:bg-emerald-50/20 focus-visible:ring-2 focus-visible:ring-emerald-500 focus-visible:outline-none dark:border-zinc-800 dark:bg-zinc-900/50 dark:hover:border-emerald-500/60"
      >
        <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-zinc-200 bg-zinc-50 text-zinc-500 shadow-xs transition-transform group-hover:scale-105 group-hover:border-emerald-500/30 group-hover:bg-emerald-500/10 group-hover:text-emerald-600 dark:border-zinc-700/80 dark:bg-zinc-900 dark:text-zinc-400 dark:group-hover:text-emerald-400">
          <ImageDown className="h-6 w-6" />
        </div>
        <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
          Export PDF pages as crisp JPG or PNG images
        </h2>
        <p className="mt-1.5 max-w-md text-sm text-zinc-500 dark:text-zinc-400">
          Render all pages or a custom range at 150 or 300 DPI and download individually or as a single ZIP.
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
    );
  }

  return (
    <div className="flex flex-1 flex-col gap-4 lg:flex-row lg:items-start">
      {/* Main rendered gallery */}
      <div className="flex min-w-0 flex-1 flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 dark:border-zinc-800 dark:bg-zinc-900">
          <div className="flex min-w-0 items-center gap-2">
            <FileText className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            {pdfFiles.length > 1 ? (
              <select
                value={activeFile.id}
                onChange={(event) => setActivePdfId(event.target.value)}
                aria-label="Choose active PDF to render"
                className="max-w-[260px] truncate rounded-md border border-zinc-200 bg-zinc-50 px-2 py-1 text-xs font-medium text-zinc-800 focus:border-emerald-500 focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              >
                {pdfFiles.map((pdf) => (
                  <option key={pdf.id} value={pdf.id}>
                    {pdf.file.name}
                  </option>
                ))}
              </select>
            ) : (
              <span className="truncate text-xs font-medium text-zinc-800 dark:text-zinc-100">
                {activeFile.file.name}
              </span>
            )}
            {totalPages > 0 && (
              <span className="rounded-md bg-zinc-100 px-2 py-0.5 font-mono text-[11px] tabular-nums text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                {totalPages} {totalPages === 1 ? 'page' : 'pages'}
              </span>
            )}
          </div>

          <button
            type="button"
            onClick={onPickPdfs}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-zinc-200 bg-white px-2.5 py-1 text-[11px] font-medium text-zinc-700 transition-colors hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:bg-zinc-800"
          >
            <FilePlus2 className="h-3.5 w-3.5" />
            Add PDF
          </button>
        </div>

        {renderedPages.length === 0 ? (
          <div className="studio-grid flex min-h-[340px] flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-300 bg-white p-8 text-center dark:border-zinc-800 dark:bg-zinc-900/50">
            <ImageDown className="mb-3 h-9 w-9 text-zinc-400" />
            <p className="text-sm font-medium text-zinc-800 dark:text-zinc-200">
              Ready to convert {totalPages > 0 ? `${totalPages} page${totalPages > 1 ? 's' : ''}` : 'PDF'}
            </p>
            <p className="mt-1 max-w-sm text-xs text-zinc-500 dark:text-zinc-400">
              Choose format, DPI, and page range on the right, then click <strong>Convert</strong>.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {renderedPages.map((page) => (
              <div
                key={page.pageNumber}
                className="flex flex-col overflow-hidden rounded-xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900"
              >
                <div className="studio-grid flex h-40 items-center justify-center p-2">
                  <img
                    src={page.previewUrl}
                    alt={`Page ${page.pageNumber}`}
                    className="max-h-full max-w-full rounded border border-zinc-200 bg-white object-contain shadow-xs dark:border-zinc-700"
                  />
                </div>
                <div className="flex items-center justify-between gap-2 border-t border-zinc-100 px-2.5 py-2 dark:border-zinc-800">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-zinc-800 dark:text-zinc-100">
                      Page {page.pageNumber}
                    </p>
                    <p className="font-mono text-[10px] tabular-nums text-zinc-500 dark:text-zinc-400">
                      {page.width}×{page.height} • {formatBytes(page.sizeBytes)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDownloadOne(page)}
                    aria-label={`Download page ${page.pageNumber}`}
                    className="inline-flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md border border-zinc-200 bg-zinc-50 text-zinc-700 transition-colors hover:border-emerald-500/40 hover:bg-emerald-500/10 hover:text-emerald-600 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-200 dark:hover:text-emerald-400"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Right inspector (~340px) */}
      <aside className="flex w-full shrink-0 flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white lg:w-[340px] dark:border-zinc-800 dark:bg-zinc-900">
        <div className="flex-1 space-y-5 p-4">
          {/* Page Range */}
          <div>
            <span className="mb-2 block text-[11px] font-semibold tracking-wider text-zinc-400 uppercase dark:text-zinc-500">
              Pages
            </span>
            <div className="grid grid-cols-2 gap-1 rounded-lg border border-zinc-200 bg-zinc-100 p-1 dark:border-zinc-800 dark:bg-zinc-950">
              {(
                [
                  { id: 'all', label: 'All Pages' },
                  { id: 'custom', label: 'Custom Range' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setRangeMode(item.id)}
                  className={cn(
                    'cursor-pointer rounded-md py-1.5 text-xs font-medium transition-all',
                    rangeMode === item.id
                      ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100'
                      : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400'
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
            {rangeMode === 'custom' && (
              <input
                type="text"
                value={rangeText}
                onChange={(event) => setRangeText(event.target.value)}
                placeholder="e.g. 1-3, 5"
                aria-label="Custom page range"
                className="mt-2.5 w-full rounded-lg border border-zinc-200 bg-zinc-50 px-2.5 py-1.5 font-mono text-xs text-zinc-900 focus:border-emerald-500 focus:bg-white focus:outline-none dark:border-zinc-700 dark:bg-zinc-950 dark:text-zinc-100"
              />
            )}
          </div>

          {/* Format */}
          <div>
            <span className="mb-2 block text-[11px] font-semibold tracking-wider text-zinc-400 uppercase dark:text-zinc-500">
              Format
            </span>
            <div className="grid grid-cols-2 gap-1 rounded-lg border border-zinc-200 bg-zinc-100 p-1 dark:border-zinc-800 dark:bg-zinc-950">
              {(
                [
                  { id: 'image/jpeg', label: 'JPG' },
                  { id: 'image/png', label: 'PNG' },
                ] as const
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setFormat(item.id)}
                  className={cn(
                    'cursor-pointer rounded-md py-1.5 text-xs font-semibold transition-all',
                    format === item.id
                      ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100'
                      : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400'
                  )}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          {/* Resolution */}
          <div>
            <span className="mb-2 block text-[11px] font-semibold tracking-wider text-zinc-400 uppercase dark:text-zinc-500">
              Resolution
            </span>
            <div className="grid grid-cols-2 gap-1 rounded-lg border border-zinc-200 bg-zinc-100 p-1 dark:border-zinc-800 dark:bg-zinc-950">
              {([150, 300] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  onClick={() => setDpi(value)}
                  className={cn(
                    'cursor-pointer rounded-md py-1.5 font-mono text-xs font-medium tabular-nums transition-all',
                    dpi === value
                      ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100'
                      : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400'
                  )}
                >
                  {value} DPI
                </button>
              ))}
            </div>
          </div>

          {isConverting && (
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
        </div>

        <div className="space-y-2 border-t border-zinc-200 bg-zinc-50/70 p-4 dark:border-zinc-800 dark:bg-zinc-950/60">
          <button
            type="button"
            disabled={isConverting}
            onClick={() => void handleConvert()}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg border border-zinc-200 bg-white px-4 py-2 text-xs font-semibold text-zinc-800 transition-colors hover:bg-zinc-100 disabled:cursor-not-allowed disabled:opacity-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100 dark:hover:bg-zinc-800"
          >
            {isConverting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ImageDown className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
            )}
            {isConverting ? 'Converting…' : 'Convert'}
          </button>

          <button
            type="button"
            disabled={renderedPages.length === 0 || isZipping}
            onClick={() => void handleDownloadZip()}
            className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-xs font-semibold text-white shadow-sm transition-colors hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-emerald-500 dark:text-zinc-950 dark:hover:bg-emerald-400"
          >
            {isZipping ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Archive className="h-4 w-4" />
            )}
            Download All as ZIP
          </button>
        </div>
      </aside>
    </div>
  );
}
