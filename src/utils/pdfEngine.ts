import JSZip from 'jszip';
import { PDFDocument, degrees } from 'pdf-lib';
import type {
  ImageToPdfItem,
  ImageToPdfOptions,
  ImageToPdfResult,
  OrganizerPageItem,
  PdfCompressOptions,
  PdfCompressPreset,
  PdfCompressResult,
  PdfPagesMeta,
  PdfToImagesOptions,
  RenderedPdfPageImage,
} from '../types/filespace';
import { getFileStem, triggerBlobDownload } from './pageRanges';
import { pdfjsLib } from './pdfWorkerInit';

export type ProgressCallback = (percent: number, label: string) => void;

const SCALE_LADDER = [1.5, 1.2, 0.95, 0.75, 0.6];
const MIN_JPEG_QUALITY = 0.25;
const MAX_JPEG_QUALITY = 0.85;
const BINARY_SEARCH_PASSES = 6;
const A4_PORTRAIT: [number, number] = [595.28, 841.89];
const LETTER_PORTRAIT: [number, number] = [612, 792];

const PRESET_CONFIG: Record<PdfCompressPreset, { scale: number; quality: number }> = {
  extreme: { scale: 0.95, quality: 0.45 },
  balanced: { scale: 1.2, quality: 0.68 },
  high: { scale: 1.5, quality: 0.82 },
};

function yieldToUi(): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, 0));
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException('Operation cancelled', 'AbortError');
  }
}

export function isAbortError(error: unknown): boolean {
  return (
    (error instanceof DOMException && error.name === 'AbortError') ||
    (error instanceof Error && error.name === 'AbortError')
  );
}

function applyGrayscale(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return;
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;
  for (let i = 0; i < data.length; i += 4) {
    const lum = Math.round(0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]);
    data[i] = lum;
    data[i + 1] = lum;
    data[i + 2] = lum;
  }
  ctx.putImageData(imageData, 0, 0);
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) {
          resolve(blob);
        } else {
          reject(new Error(`Failed to encode canvas as ${mimeType}.`));
        }
      },
      mimeType,
      quality
    );
  });
}

function releaseCanvases(canvases: { canvas: HTMLCanvasElement }[]): void {
  for (const item of canvases) {
    item.canvas.width = 0;
    item.canvas.height = 0;
  }
}

function createWhiteCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  return canvas;
}

interface RenderedPageCanvas {
  canvas: HTMLCanvasElement;
  widthPt: number;
  heightPt: number;
}

async function packCanvasesIntoPdf(
  pages: RenderedPageCanvas[],
  quality: number,
  signal?: AbortSignal
): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  for (const entry of pages) {
    throwIfAborted(signal);
    const jpegBlob = await canvasToBlob(entry.canvas, 'image/jpeg', quality);
    const jpegBytes = new Uint8Array(await jpegBlob.arrayBuffer());
    const embedded = await doc.embedJpg(jpegBytes);
    const page = doc.addPage([entry.widthPt, entry.heightPt]);
    page.drawImage(embedded, {
      x: 0,
      y: 0,
      width: entry.widthPt,
      height: entry.heightPt,
    });
  }
  return doc.save({ useObjectStreams: true });
}

export async function loadPdfPagesMeta(
  file: File,
  thumbnailScale = 0.35
): Promise<PdfPagesMeta> {
  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data });
  const pdfDoc = await loadingTask.promise;
  const thumbnails: string[] = [];

  try {
    for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      try {
        const viewport = page.getViewport({ scale: thumbnailScale });
        const canvas = createWhiteCanvas(viewport.width, viewport.height);
        await page.render({ canvas, viewport }).promise;
        const blob = await canvasToBlob(canvas, 'image/jpeg', 0.7);
        thumbnails.push(URL.createObjectURL(blob));
        canvas.width = 0;
        canvas.height = 0;
      } finally {
        page.cleanup();
      }
      await yieldToUi();
    }

    return {
      pageCount: pdfDoc.numPages,
      thumbnails,
      fileSize: file.size,
    };
  } catch (error) {
    thumbnails.forEach((url) => URL.revokeObjectURL(url));
    throw error;
  } finally {
    await loadingTask.destroy();
  }
}

export async function renderPdfPagePreview(
  source: File | Blob,
  pageNumber: number,
  scale = 1.4
): Promise<{ url: string; pageCount: number; width: number; height: number }> {
  const data = new Uint8Array(await source.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data });
  try {
    const pdfDoc = await loadingTask.promise;
    const safePage = Math.max(1, Math.min(pdfDoc.numPages, pageNumber));
    const page = await pdfDoc.getPage(safePage);
    try {
      const viewport = page.getViewport({ scale });
      const canvas = createWhiteCanvas(viewport.width, viewport.height);
      await page.render({ canvas, viewport }).promise;
      const blob = await canvasToBlob(canvas, 'image/jpeg', 0.88);
      const result = {
        url: URL.createObjectURL(blob),
        pageCount: pdfDoc.numPages,
        width: canvas.width,
        height: canvas.height,
      };
      canvas.width = 0;
      canvas.height = 0;
      return result;
    } finally {
      page.cleanup();
    }
  } finally {
    await loadingTask.destroy();
  }
}

export async function compressPdfToTargetKB(
  file: File,
  options: PdfCompressOptions,
  onProgress?: ProgressCallback,
  signal?: AbortSignal
): Promise<PdfCompressResult> {
  const startTime = performance.now();
  const maxBytes = Math.max(1, Math.floor(Math.max(1, options.targetKB) * 1000));
  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data });

  let cachedCanvases: RenderedPageCanvas[] = [];

  try {
    const pdfDoc = await loadingTask.promise;
    const pageCount = pdfDoc.numPages;

    if (
      options.mode === 'targetKB' &&
      !options.forceCompress &&
      !options.grayscale &&
      file.size <= maxBytes
    ) {
      onProgress?.(100, 'Already within target size');
      const blob = new Blob([await file.arrayBuffer()], { type: 'application/pdf' });
      return {
        blob,
        previewUrl: URL.createObjectURL(blob),
        sizeBytes: blob.size,
        originalSizeBytes: file.size,
        pageCount,
        dpiApprox: 0,
        qualityUsed: 1,
        hitTarget: true,
        alreadyUnderTarget: true,
        durationMs: Math.round(performance.now() - startTime),
      };
    }

    const renderPagesAtScale = async (
      scale: number,
      progressStart: number,
      progressEnd: number
    ): Promise<RenderedPageCanvas[]> => {
      const canvases: RenderedPageCanvas[] = [];
      for (let pageNum = 1; pageNum <= pageCount; pageNum++) {
        throwIfAborted(signal);
        const pct = Math.round(
          progressStart + ((pageNum - 1) / pageCount) * (progressEnd - progressStart)
        );
        onProgress?.(
          pct,
          `Rendering page ${pageNum}/${pageCount} (~${Math.round(scale * 72)} DPI)…`
        );
        const page = await pdfDoc.getPage(pageNum);
        try {
          const baseViewport = page.getViewport({ scale: 1 });
          const viewport = page.getViewport({ scale });
          const canvas = createWhiteCanvas(viewport.width, viewport.height);
          await page.render({ canvas, viewport }).promise;
          if (options.grayscale) {
            applyGrayscale(canvas);
          }
          canvases.push({
            canvas,
            widthPt: baseViewport.width,
            heightPt: baseViewport.height,
          });
        } finally {
          page.cleanup();
        }
        await yieldToUi();
      }
      return canvases;
    };

    if (options.mode === 'preset') {
      const preset = PRESET_CONFIG[options.preset];
      cachedCanvases = await renderPagesAtScale(preset.scale, 10, 75);
      onProgress?.(85, 'Packing compressed PDF…');
      const pdfBytes = await packCanvasesIntoPdf(cachedCanvases, preset.quality, signal);
      const blob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
      onProgress?.(100, 'Complete');
      return {
        blob,
        previewUrl: URL.createObjectURL(blob),
        sizeBytes: blob.size,
        originalSizeBytes: file.size,
        pageCount,
        dpiApprox: Math.round(preset.scale * 72),
        qualityUsed: preset.quality,
        hitTarget: true,
        durationMs: Math.round(performance.now() - startTime),
      };
    }

    // Target KB optimization loop
    let bestFitting: {
      bytes: Uint8Array;
      scale: number;
      quality: number;
    } | null = null;
    let smallestAttempt: {
      bytes: Uint8Array;
      scale: number;
      quality: number;
    } | null = null;

    const recordAttempt = (bytes: Uint8Array, scale: number, quality: number) => {
      if (!smallestAttempt || bytes.byteLength < smallestAttempt.bytes.byteLength) {
        smallestAttempt = { bytes, scale, quality };
      }
    };

    for (let sIdx = 0; sIdx < SCALE_LADDER.length; sIdx++) {
      throwIfAborted(signal);
      const scale = SCALE_LADDER[sIdx];
      const stepSpan = 90 / SCALE_LADDER.length;
      const stepStart = 5 + sIdx * stepSpan;

      releaseCanvases(cachedCanvases);
      cachedCanvases = await renderPagesAtScale(
        scale,
        stepStart,
        stepStart + stepSpan * 0.5
      );

      let localBest: { bytes: Uint8Array; scale: number; quality: number } | null = null;

      if (sIdx === 0) {
        // Test max crisp quality first at top scale; skip binary search if already under target.
        onProgress?.(
          Math.round(stepStart + stepSpan * 0.6),
          `Checking high quality (~${Math.round(scale * 72)} DPI)…`
        );
        const maxBytesOut = await packCanvasesIntoPdf(cachedCanvases, MAX_JPEG_QUALITY, signal);
        recordAttempt(maxBytesOut, scale, MAX_JPEG_QUALITY);
        if (maxBytesOut.byteLength <= maxBytes) {
          bestFitting = { bytes: maxBytesOut, scale, quality: MAX_JPEG_QUALITY };
          break;
        }
      } else {
        // On lower scales, quickly test min quality to skip unreachable scales fast.
        const minBytesOut = await packCanvasesIntoPdf(cachedCanvases, MIN_JPEG_QUALITY, signal);
        recordAttempt(minBytesOut, scale, MIN_JPEG_QUALITY);
        if (minBytesOut.byteLength > maxBytes) {
          continue;
        }
        localBest = { bytes: minBytesOut, scale, quality: MIN_JPEG_QUALITY };
      }

      let low = MIN_JPEG_QUALITY;
      let high = MAX_JPEG_QUALITY;

      for (let pass = 0; pass < BINARY_SEARCH_PASSES; pass++) {
        throwIfAborted(signal);
        const mid = (low + high) / 2;
        const pct = Math.round(
          stepStart + stepSpan * (0.55 + (pass / BINARY_SEARCH_PASSES) * 0.45)
        );
        onProgress?.(
          pct,
          `Optimizing ~${Math.round(scale * 72)} DPI • Q${Math.round(mid * 100)}% (pass ${pass + 1}/${BINARY_SEARCH_PASSES})`
        );

        const packed = await packCanvasesIntoPdf(cachedCanvases, mid, signal);
        recordAttempt(packed, scale, mid);

        if (packed.byteLength <= maxBytes) {
          localBest = { bytes: packed, scale, quality: mid };
          low = mid;
        } else {
          high = mid;
        }

        if (high - low < 0.025) {
          break;
        }
      }

      if (localBest) {
        bestFitting = localBest;
        break;
      }
    }

    const chosen = bestFitting ?? smallestAttempt!;
    const blob = new Blob([new Uint8Array(chosen.bytes)], { type: 'application/pdf' });
    onProgress?.(100, bestFitting ? 'Target size achieved' : 'Reached minimum compression limit');

    return {
      blob,
      previewUrl: URL.createObjectURL(blob),
      sizeBytes: blob.size,
      originalSizeBytes: file.size,
      pageCount,
      dpiApprox: Math.round(chosen.scale * 72),
      qualityUsed: chosen.quality,
      hitTarget: blob.size <= maxBytes,
      durationMs: Math.round(performance.now() - startTime),
    };
  } finally {
    releaseCanvases(cachedCanvases);
    await loadingTask.destroy();
  }
}

async function renderImageToCanvas(
  file: File,
  rotation: number,
  options?: { maxDimension?: number; scale?: number; grayscale?: boolean }
): Promise<HTMLCanvasElement> {
  const bitmap = await createImageBitmap(file);
  try {
    const normalizedRot = ((rotation % 360) + 360) % 360;
    const swap = normalizedRot === 90 || normalizedRot === 270;
    let targetW = swap ? bitmap.height : bitmap.width;
    let targetH = swap ? bitmap.width : bitmap.height;

    const scale = options?.scale ?? 1;
    targetW *= scale;
    targetH *= scale;

    if (options?.maxDimension && Math.max(targetW, targetH) > options.maxDimension) {
      const ratio = options.maxDimension / Math.max(targetW, targetH);
      targetW *= ratio;
      targetH *= ratio;
    }

    const canvas = createWhiteCanvas(targetW, targetH);
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Could not initialize 2D canvas context.');
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((normalizedRot * Math.PI) / 180);

    const drawW = swap ? canvas.height : canvas.width;
    const drawH = swap ? canvas.width : canvas.height;
    ctx.drawImage(bitmap, -drawW / 2, -drawH / 2, drawW, drawH);

    if (options?.grayscale) {
      applyGrayscale(canvas);
    }

    return canvas;
  } finally {
    bitmap.close();
  }
}

function resolvePdfPageBox(
  imgW: number,
  imgH: number,
  pageSize: 'fit' | 'a4' | 'letter',
  marginPt: number
): {
  pageW: number;
  pageH: number;
  drawX: number;
  drawY: number;
  drawW: number;
  drawH: number;
} {
  if (pageSize === 'fit') {
    const pageW = imgW + marginPt * 2;
    const pageH = imgH + marginPt * 2;
    return {
      pageW,
      pageH,
      drawX: marginPt,
      drawY: marginPt,
      drawW: imgW,
      drawH: imgH,
    };
  }

  const base = pageSize === 'a4' ? A4_PORTRAIT : LETTER_PORTRAIT;
  const isLandscape = imgW > imgH;
  const pageW = isLandscape ? base[1] : base[0];
  const pageH = isLandscape ? base[0] : base[1];
  const availW = Math.max(10, pageW - marginPt * 2);
  const availH = Math.max(10, pageH - marginPt * 2);
  const fitScale = Math.min(availW / imgW, availH / imgH);
  const drawW = imgW * fitScale;
  const drawH = imgH * fitScale;

  return {
    pageW,
    pageH,
    drawX: (pageW - drawW) / 2,
    drawY: (pageH - drawH) / 2,
    drawW,
    drawH,
  };
}

export async function mergeAndOrganizePdf(
  pages: OrganizerPageItem[],
  onProgress?: ProgressCallback
): Promise<Blob> {
  const selectedPages = pages.filter((item) => item.selected);
  if (selectedPages.length === 0) {
    throw new Error('Select at least one page to export.');
  }

  const outDoc = await PDFDocument.create();
  const pdfDocCache = new Map<File, PDFDocument>();

  for (let i = 0; i < selectedPages.length; i++) {
    const item = selectedPages[i];
    const pct = Math.round(((i + 0.5) / selectedPages.length) * 90);
    onProgress?.(pct, `Adding page ${i + 1} of ${selectedPages.length}…`);

    if (item.sourceType === 'pdf') {
      let srcDoc = pdfDocCache.get(item.file);
      if (!srcDoc) {
        const bytes = new Uint8Array(await item.file.arrayBuffer());
        srcDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
        pdfDocCache.set(item.file, srcDoc);
      }
      const pageIndex = item.pageIndex ?? 0;
      const [copiedPage] = await outDoc.copyPages(srcDoc, [pageIndex]);
      if (item.rotation % 360 !== 0) {
        const currentAngle = copiedPage.getRotation().angle;
        copiedPage.setRotation(degrees((currentAngle + item.rotation) % 360));
      }
      outDoc.addPage(copiedPage);
    } else {
      const canvas = await renderImageToCanvas(item.file, item.rotation, {
        maxDimension: 2400,
      });
      const jpgBlob = await canvasToBlob(canvas, 'image/jpeg', 0.9);
      const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
      const embedded = await outDoc.embedJpg(jpgBytes);
      const box = resolvePdfPageBox(canvas.width, canvas.height, 'a4', 24);
      const page = outDoc.addPage([box.pageW, box.pageH]);
      page.drawImage(embedded, {
        x: box.drawX,
        y: box.drawY,
        width: box.drawW,
        height: box.drawH,
      });
      canvas.width = 0;
      canvas.height = 0;
    }

    await yieldToUi();
  }

  onProgress?.(95, 'Finalizing PDF…');
  const bytes = await outDoc.save({ useObjectStreams: true });
  onProgress?.(100, 'Complete');
  return new Blob([new Uint8Array(bytes)], { type: 'application/pdf' });
}

async function encodeImageWithinBudget(
  file: File,
  rotation: number,
  maxBytes: number,
  grayscale: boolean
): Promise<{ bytes: Uint8Array; width: number; height: number }> {
  const scales = [1.0, 0.82, 0.67, 0.54, 0.42, 0.32, 0.24, 0.18];
  let smallest: { bytes: Uint8Array; width: number; height: number } | null = null;

  for (const scale of scales) {
    const canvas = await renderImageToCanvas(file, rotation, {
      scale,
      maxDimension: Math.round(2400 * scale),
      grayscale,
    });
    const w = canvas.width;
    const h = canvas.height;

    if (w < 40 && h < 40 && smallest) {
      canvas.width = 0;
      canvas.height = 0;
      break;
    }

    // Check max quality at first scale
    let bestBlob: Blob | null = null;
    const minBlob = await canvasToBlob(canvas, 'image/jpeg', 0.22);
    const minBytes = new Uint8Array(await minBlob.arrayBuffer());
    if (!smallest || minBytes.byteLength < smallest.bytes.byteLength) {
      smallest = { bytes: minBytes, width: w, height: h };
    }

    if (minBytes.byteLength <= maxBytes) {
      bestBlob = minBlob;
      let low = 0.22;
      let high = 0.92;
      for (let pass = 0; pass < 6; pass++) {
        const mid = (low + high) / 2;
        const candidate = await canvasToBlob(canvas, 'image/jpeg', mid);
        if (candidate.size <= maxBytes) {
          bestBlob = candidate;
          low = mid;
        } else {
          high = mid;
        }
        if (high - low < 0.03) break;
      }
    }

    canvas.width = 0;
    canvas.height = 0;

    if (bestBlob) {
      return {
        bytes: new Uint8Array(await bestBlob.arrayBuffer()),
        width: w,
        height: h,
      };
    }
  }

  return smallest!;
}

export async function imagesToPdf(
  images: ImageToPdfItem[],
  options: ImageToPdfOptions,
  onProgress?: ProgressCallback
): Promise<ImageToPdfResult> {
  if (images.length === 0) {
    throw new Error('Add at least one image to build a PDF.');
  }

  const startTime = performance.now();
  const targetMaxBytes =
    options.targetKB !== null && options.targetKB > 0
      ? Math.floor(options.targetKB * 1000)
      : null;

  const assemblePdf = async (perImageBudget: number | null): Promise<Uint8Array> => {
    const doc = await PDFDocument.create();
    for (let i = 0; i < images.length; i++) {
      const item = images[i];
      onProgress?.(
        Math.round(((i + 0.5) / images.length) * 85),
        `Processing image ${i + 1} of ${images.length}…`
      );

      let embedded;
      let drawSrcW: number;
      let drawSrcH: number;

      if (perImageBudget !== null) {
        const encoded = await encodeImageWithinBudget(
          item.file,
          item.rotation,
          perImageBudget,
          options.grayscale
        );
        embedded = await doc.embedJpg(encoded.bytes);
        drawSrcW = encoded.width;
        drawSrcH = encoded.height;
      } else if (
        item.file.type === 'image/png' &&
        item.rotation % 360 === 0 &&
        !options.grayscale
      ) {
        const pngBytes = new Uint8Array(await item.file.arrayBuffer());
        embedded = await doc.embedPng(pngBytes);
        drawSrcW = embedded.width;
        drawSrcH = embedded.height;
      } else {
        const canvas = await renderImageToCanvas(item.file, item.rotation, {
          maxDimension: 2600,
          grayscale: options.grayscale,
        });
        const jpgBlob = await canvasToBlob(canvas, 'image/jpeg', 0.92);
        embedded = await doc.embedJpg(new Uint8Array(await jpgBlob.arrayBuffer()));
        drawSrcW = canvas.width;
        drawSrcH = canvas.height;
        canvas.width = 0;
        canvas.height = 0;
      }

      const box = resolvePdfPageBox(
        drawSrcW,
        drawSrcH,
        options.pageSize,
        options.marginPt
      );
      const page = doc.addPage([box.pageW, box.pageH]);
      page.drawImage(embedded, {
        x: box.drawX,
        y: box.drawY,
        width: box.drawW,
        height: box.drawH,
      });

      await yieldToUi();
    }

    return doc.save({ useObjectStreams: true });
  };

  let perImageBudget =
    targetMaxBytes !== null
      ? Math.max(2000, Math.floor((targetMaxBytes * 0.92) / images.length))
      : null;

  let pdfBytes = await assemblePdf(perImageBudget);

  if (targetMaxBytes !== null && perImageBudget !== null) {
    let tightenAttempt = 0;
    while (pdfBytes.byteLength > targetMaxBytes && tightenAttempt < 3) {
      tightenAttempt += 1;
      const ratio = Math.min(0.8, (targetMaxBytes / pdfBytes.byteLength) * 0.88);
      perImageBudget = Math.max(1500, Math.floor(perImageBudget * ratio));
      onProgress?.(
        90,
        `Tightening PDF to fit ${options.targetKB} KB (pass ${tightenAttempt})…`
      );
      pdfBytes = await assemblePdf(perImageBudget);
    }
  }

  const blob = new Blob([new Uint8Array(pdfBytes)], { type: 'application/pdf' });
  onProgress?.(100, 'Complete');

  return {
    blob,
    previewUrl: URL.createObjectURL(blob),
    sizeBytes: blob.size,
    pageCount: images.length,
    hitTarget: targetMaxBytes === null ? true : blob.size <= targetMaxBytes,
    durationMs: Math.round(performance.now() - startTime),
  };
}

export async function pdfToImages(
  file: File,
  options: PdfToImagesOptions,
  onProgress?: ProgressCallback
): Promise<RenderedPdfPageImage[]> {
  const data = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data });
  const results: RenderedPdfPageImage[] = [];

  try {
    const pdfDoc = await loadingTask.promise;
    const indices =
      options.pageIndices && options.pageIndices.length > 0
        ? options.pageIndices.filter((idx) => idx >= 0 && idx < pdfDoc.numPages)
        : Array.from({ length: pdfDoc.numPages }, (_, idx) => idx);

    if (indices.length === 0) {
      throw new Error('No valid pages selected for conversion.');
    }

    const scale = options.dpi / 72;

    for (let i = 0; i < indices.length; i++) {
      const pageIndex = indices[i];
      const pageNumber = pageIndex + 1;
      onProgress?.(
        Math.round(((i + 0.5) / indices.length) * 95),
        `Rendering page ${pageNumber} (${i + 1}/${indices.length}) at ${options.dpi} DPI…`
      );

      const page = await pdfDoc.getPage(pageNumber);
      try {
        const viewport = page.getViewport({ scale });
        const canvas = createWhiteCanvas(viewport.width, viewport.height);
        await page.render({ canvas, viewport }).promise;
        const blob = await canvasToBlob(
          canvas,
          options.format,
          options.format === 'image/jpeg' ? options.quality : undefined
        );
        results.push({
          pageNumber,
          blob,
          previewUrl: URL.createObjectURL(blob),
          sizeBytes: blob.size,
          width: canvas.width,
          height: canvas.height,
        });
        canvas.width = 0;
        canvas.height = 0;
      } finally {
        page.cleanup();
      }

      await yieldToUi();
    }

    onProgress?.(100, 'Complete');
    return results;
  } catch (error) {
    results.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    throw error;
  } finally {
    await loadingTask.destroy();
  }
}

export async function downloadPagesAsZip(
  pages: RenderedPdfPageImage[],
  baseName: string
): Promise<void> {
  if (pages.length === 0) return;
  const zip = new JSZip();
  const maxPage = Math.max(...pages.map((p) => p.pageNumber));
  const padWidth = Math.max(2, String(maxPage).length);
  const stem = getFileStem(baseName);

  for (const page of pages) {
    const ext = page.blob.type === 'image/png' ? 'png' : 'jpg';
    const label = String(page.pageNumber).padStart(padWidth, '0');
    zip.file(`${stem}-page-${label}.${ext}`, page.blob);
  }

  const zipBlob = await zip.generateAsync({ type: 'blob' });
  triggerBlobDownload(zipBlob, `${stem}-pages.zip`);
}
