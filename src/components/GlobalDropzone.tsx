import { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  UploadCloud,
} from 'lucide-react';
import { useFileStore } from '../store/useFileStore';
import {
  createLoadedImageFile,
  createLoadedPdfFile,
  isImageFile,
  isPdfFile,
} from '../utils/fileIntake';

function hasDraggedFiles(event: DragEvent): boolean {
  const types = event.dataTransfer?.types;
  if (!types) return false;
  return Array.from(types).includes('Files');
}

export function GlobalDropzone() {
  const [isDragging, setIsDragging] = useState(false);
  const dragDepthRef = useRef(0);

  const activeTool = useFileStore((state) => state.activeTool);
  const activePdfTab = useFileStore((state) => state.activePdfTab);
  const setActiveTool = useFileStore((state) => state.setActiveTool);
  const setActivePdfTab = useFileStore((state) => state.setActivePdfTab);
  const setImageFile = useFileStore((state) => state.setImageFile);
  const addPdfFiles = useFileStore((state) => state.addPdfFiles);
  const addPdfImages = useFileStore((state) => state.addPdfImages);
  const enqueueOrganizerImages = useFileStore((state) => state.enqueueOrganizerImages);
  const lastIntakeNotice = useFileStore((state) => state.lastIntakeNotice);
  const setIntakeNotice = useFileStore((state) => state.setIntakeNotice);
  const clearIntakeNotice = useFileStore((state) => state.clearIntakeNotice);

  const routeFiles = useCallback(
    async (incoming: File[], source: 'dropped' | 'pasted') => {
      if (incoming.length === 0) return;

      const images = incoming.filter(isImageFile);
      const pdfs = incoming.filter(isPdfFile);

      if (images.length === 0 && pdfs.length === 0) {
        return;
      }

      const currentTool = useFileStore.getState().activeTool;
      const currentPdfTab = useFileStore.getState().activePdfTab;

      if (currentTool === 'pdf' && images.length > 0 && pdfs.length === 0) {
        const loadedImages = await Promise.all(images.map(createLoadedImageFile));
        if (currentPdfTab === 'organize') {
          enqueueOrganizerImages(loadedImages);
          setIntakeNotice(
            `Added ${loadedImages.length} image${loadedImages.length > 1 ? 's' : ''} to Merge & Split`,
            'pdf'
          );
        } else {
          addPdfImages(loadedImages);
          setActivePdfTab('imagesToPdf');
          setIntakeNotice(
            `Added ${loadedImages.length} image${loadedImages.length > 1 ? 's' : ''} to Images → PDF`,
            'pdf'
          );
        }
        return;
      }

      if (pdfs.length > 0) {
        const loadedPdfs = pdfs.map(createLoadedPdfFile);
        addPdfFiles(loadedPdfs);
        setActiveTool('pdf');
        if (images.length > 0 && currentTool === 'pdf') {
          const loadedImages = await Promise.all(images.map(createLoadedImageFile));
          if (currentPdfTab === 'organize') {
            enqueueOrganizerImages(loadedImages);
          } else {
            addPdfImages(loadedImages);
          }
          setIntakeNotice(
            `Added ${loadedPdfs.length} PDF${loadedPdfs.length > 1 ? 's' : ''} and ${loadedImages.length} image${loadedImages.length > 1 ? 's' : ''} to PDF Studio`,
            'pdf'
          );
          return;
        }
        if (images.length === 0) {
          const label =
            loadedPdfs.length === 1
              ? `"${loadedPdfs[0].file.name}"`
              : `${loadedPdfs.length} PDF files`;
          setIntakeNotice(`PDF ${source}: added ${label} to PDF Studio`, 'pdf');
          return;
        }
      }

      if (images.length > 0) {
        const primaryImage = await createLoadedImageFile(images[0]);
        setImageFile(primaryImage);
        setActiveTool('image');
        setIntakeNotice(
          pdfs.length > 0
            ? `Routed image to Image Studio and added ${pdfs.length} PDF${pdfs.length > 1 ? 's' : ''} to PDF Studio`
            : `Image ${source}: routed "${primaryImage.file.name}" to Image Studio`,
          'image'
        );
      }
    },
    [
      addPdfFiles,
      addPdfImages,
      enqueueOrganizerImages,
      setActivePdfTab,
      setActiveTool,
      setImageFile,
      setIntakeNotice,
    ]
  );

  useEffect(() => {
    const handleDragEnter = (event: DragEvent) => {
      if (!hasDraggedFiles(event)) return;
      event.preventDefault();
      dragDepthRef.current += 1;
      setIsDragging(true);
    };

    const handleDragOver = (event: DragEvent) => {
      if (!hasDraggedFiles(event)) return;
      event.preventDefault();
      if (event.dataTransfer) {
        event.dataTransfer.dropEffect = 'copy';
      }
    };

    const handleDragLeave = (event: DragEvent) => {
      if (!hasDraggedFiles(event)) return;
      event.preventDefault();
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) {
        setIsDragging(false);
      }
    };

    const handleDrop = (event: DragEvent) => {
      if (!hasDraggedFiles(event)) return;
      event.preventDefault();
      dragDepthRef.current = 0;
      setIsDragging(false);
      const files = Array.from(event.dataTransfer?.files ?? []);
      void routeFiles(files, 'dropped');
    };

    const handlePaste = (event: ClipboardEvent) => {
      const items = event.clipboardData?.items;
      if (!items || items.length === 0) return;

      const files: File[] = [];
      for (const item of Array.from(items)) {
        if (item.kind === 'file') {
          const file = item.getAsFile();
          if (file) {
            files.push(file);
          }
        }
      }

      if (files.length === 0) return;

      const hasSupported = files.some((file) => isImageFile(file) || isPdfFile(file));
      if (!hasSupported) return;

      event.preventDefault();
      void routeFiles(files, 'pasted');
    };

    const handleWindowBlur = () => {
      dragDepthRef.current = 0;
      setIsDragging(false);
    };

    window.addEventListener('dragenter', handleDragEnter);
    window.addEventListener('dragover', handleDragOver);
    window.addEventListener('dragleave', handleDragLeave);
    window.addEventListener('drop', handleDrop);
    window.addEventListener('paste', handlePaste);
    window.addEventListener('blur', handleWindowBlur);

    return () => {
      window.removeEventListener('dragenter', handleDragEnter);
      window.removeEventListener('dragover', handleDragOver);
      window.removeEventListener('dragleave', handleDragLeave);
      window.removeEventListener('drop', handleDrop);
      window.removeEventListener('paste', handlePaste);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [routeFiles]);

  useEffect(() => {
    if (!lastIntakeNotice) return;
    const timeout = window.setTimeout(() => {
      clearIntakeNotice();
    }, 3200);
    return () => window.clearTimeout(timeout);
  }, [lastIntakeNotice, clearIntakeNotice]);

  const imageDestinationLabel =
    activeTool === 'pdf'
      ? activePdfTab === 'organize'
        ? 'Images → Merge & Split'
        : 'Images → Images to PDF'
      : 'Images → Image Studio';

  return (
    <>
      {isDragging && (
        <div
          aria-live="assertive"
          className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-zinc-50/75 p-6 backdrop-blur-md dark:bg-zinc-950/75"
        >
          <div className="flex w-full max-w-lg flex-col items-center rounded-2xl border-2 border-dashed border-indigo-500/80 bg-white/95 px-8 py-12 text-center shadow-2xl shadow-indigo-500/10 dark:bg-zinc-900/95 dark:shadow-black/60">
            <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-indigo-500/25 bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <UploadCloud className="h-7 w-7" />
            </div>
            <h2 className="text-lg font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
              Drop files to import locally
            </h2>
            <p className="mt-1.5 text-sm text-zinc-500 dark:text-zinc-400">
              Files stay in your browser and are auto-routed by context.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-200">
                <ImageIcon className="h-3.5 w-3.5 text-indigo-500 dark:text-indigo-400" />
                {imageDestinationLabel}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800/80 dark:text-zinc-200">
                <FileText className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                PDFs → PDF Studio
              </span>
            </div>
          </div>
        </div>
      )}

      {lastIntakeNotice && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-none fixed right-4 bottom-4 z-40 flex max-w-sm items-center gap-2.5 rounded-xl border border-emerald-500/25 bg-white px-3.5 py-2.5 text-xs font-medium text-zinc-800 shadow-lg shadow-zinc-900/10 dark:border-emerald-500/30 dark:bg-zinc-900 dark:text-zinc-100 dark:shadow-black/50"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
          <span className="truncate">{lastIntakeNotice.message}</span>
        </div>
      )}
    </>
  );
}
