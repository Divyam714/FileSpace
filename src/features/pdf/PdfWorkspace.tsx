import { useRef, type ChangeEvent } from 'react';
import {
  Combine,
  FileImage,
  FileText,
  ImageDown,
  Minimize2,
  Trash2,
} from 'lucide-react';
import { useFileStore } from '../../store/useFileStore';
import type { PdfSubTab } from '../../types/filespace';
import { cn } from '../../utils/cn';
import { createLoadedPdfFile, isPdfFile } from '../../utils/fileIntake';
import { ImagesToPdfView } from './ImagesToPdfView';
import { PdfCompressView } from './PdfCompressView';
import { PdfOrganizerView } from './PdfOrganizerView';
import { PdfToImagesView } from './PdfToImagesView';

const SUB_TABS: {
  id: PdfSubTab;
  label: string;
  icon: typeof Minimize2;
}[] = [
  { id: 'compress', label: 'Compress', icon: Minimize2 },
  { id: 'organize', label: 'Merge & Split', icon: Combine },
  { id: 'imagesToPdf', label: 'Images → PDF', icon: FileImage },
  { id: 'pdfToImages', label: 'PDF → Images', icon: ImageDown },
];

export function PdfWorkspace() {
  const inputRef = useRef<HTMLInputElement>(null);
  const activePdfTab = useFileStore((state) => state.activePdfTab);
  const setActivePdfTab = useFileStore((state) => state.setActivePdfTab);
  const pdfFiles = useFileStore((state) => state.pdfFiles);
  const pdfImagesQueue = useFileStore((state) => state.pdfImagesQueue);
  const addPdfFiles = useFileStore((state) => state.addPdfFiles);
  const clearFiles = useFileStore((state) => state.clearFiles);

  const handlePickPdfs = () => {
    inputRef.current?.click();
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []).filter(isPdfFile);
    event.target.value = '';
    if (files.length === 0) return;
    addPdfFiles(files.map(createLoadedPdfFile), activePdfTab === 'compress');
  };

  return (
    <section className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4">
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        multiple
        onChange={handleFileChange}
        className="hidden"
        aria-label="Choose PDF files"
      />

      {/* Top Studio Header + 4 sub-tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
            <FileText className="h-3 w-3" />
            PDF Studio
          </div>

          <div
            role="tablist"
            aria-label="PDF studio tools"
            className="inline-flex flex-wrap items-center gap-0.5 rounded-lg border border-zinc-200 bg-zinc-100 p-0.5 dark:border-zinc-800 dark:bg-zinc-900"
          >
            {SUB_TABS.map((tab) => {
              const Icon = tab.icon;
              const isActive = activePdfTab === tab.id;
              const count =
                tab.id === 'imagesToPdf' && pdfImagesQueue.length > 0
                  ? pdfImagesQueue.length
                  : tab.id === 'organize' && pdfFiles.length > 0
                    ? pdfFiles.length
                    : null;

              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActivePdfTab(tab.id)}
                  className={cn(
                    'inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors',
                    isActive
                      ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100'
                      : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
                  )}
                >
                  <Icon
                    className={cn(
                      'h-3.5 w-3.5',
                      isActive && 'text-emerald-600 dark:text-emerald-400'
                    )}
                  />
                  <span>{tab.label}</span>
                  {count !== null && (
                    <span className="rounded-full bg-emerald-500/15 px-1.5 font-mono text-[10px] font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                      {count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {(pdfFiles.length > 0 || pdfImagesQueue.length > 0) && (
          <button
            type="button"
            onClick={() => clearFiles('pdf')}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:border-red-500/30 dark:hover:bg-red-500/10 dark:hover:text-red-400"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear PDFs
          </button>
        )}
      </div>

      {/* Sub-tab workspace */}
      {activePdfTab === 'compress' && (
        <PdfCompressView onPickPdfs={handlePickPdfs} />
      )}
      {activePdfTab === 'organize' && (
        <PdfOrganizerView onPickPdfs={handlePickPdfs} />
      )}
      {activePdfTab === 'imagesToPdf' && <ImagesToPdfView />}
      {activePdfTab === 'pdfToImages' && (
        <PdfToImagesView onPickPdfs={handlePickPdfs} />
      )}
    </section>
  );
}
