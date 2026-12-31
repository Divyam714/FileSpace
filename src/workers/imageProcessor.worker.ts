/// <reference lib="webworker" />

import type {
  CropAreaPixels,
  ImageProcessingSettings,
  ImageWorkerRequest,
  ImageWorkerResponse,
  WorkerProcessedImagePayload,
} from '../types/filespace';
import { stampJpegDpi } from '../utils/jpegDpi';

const MIN_DIMENSION_PX = 80;
const MIN_LOSSY_QUALITY = 0.2;
const MAX_LOSSY_QUALITY = 0.94;
const HIGH_FLOOR_QUALITY = 0.98;
const LOSSY_BINARY_ITERATIONS = 8;
const LOSSY_DOWNSCALE_STEPS = 8;
const PNG_DOWNSCALE_STEPS = 10;
const DOWNSCALE_FACTOR = 0.82;

interface RenderAttempt {
  blob: Blob;
  width: number;
  height: number;
  quality: number;
}

interface SourceGeometry {
  source: ImageBitmap | OffscreenCanvas;
  cropX: number;
  cropY: number;
  cropW: number;
  cropH: number;
  baseW: number;
  baseH: number;
  cleanup: () => void;
}

function clampCropArea(
  crop: CropAreaPixels | null,
  frameW: number,
  frameH: number
): { x: number; y: number; width: number; height: number } {
  if (!crop) {
    return { x: 0, y: 0, width: frameW, height: frameH };
  }
  const x = Math.max(0, Math.min(frameW - 1, Math.round(crop.x)));
  const y = Math.max(0, Math.min(frameH - 1, Math.round(crop.y)));
  const width = Math.max(1, Math.min(frameW - x, Math.round(crop.width)));
  const height = Math.max(1, Math.min(frameH - y, Math.round(crop.height)));
  return { x, y, width, height };
}

function resolveTargetDimensions(
  sourceW: number,
  sourceH: number,
  resizeWidth: number | null,
  resizeHeight: number | null
): { width: number; height: number } {
  const validW =
    resizeWidth !== null && Number.isFinite(resizeWidth) && resizeWidth > 0
      ? Math.max(1, Math.round(resizeWidth))
      : null;
  const validH =
    resizeHeight !== null && Number.isFinite(resizeHeight) && resizeHeight > 0
      ? Math.max(1, Math.round(resizeHeight))
      : null;

  if (validW !== null && validH !== null) {
    return { width: validW, height: validH };
  }
  if (validW !== null) {
    return {
      width: validW,
      height: Math.max(1, Math.round(sourceH * (validW / sourceW))),
    };
  }
  if (validH !== null) {
    return {
      width: Math.max(1, Math.round(sourceW * (validH / sourceH))),
      height: validH,
    };
  }
  return { width: sourceW, height: sourceH };
}

function prepareSourceGeometry(
  bitmap: ImageBitmap,
  settings: ImageProcessingSettings
): SourceGeometry {
  const normalizedRotation = ((settings.rotation % 360) + 360) % 360;
  const swapAxes = normalizedRotation === 90 || normalizedRotation === 270;
  const frameW = swapAxes ? bitmap.height : bitmap.width;
  const frameH = swapAxes ? bitmap.width : bitmap.height;

  let rotatedCanvas: OffscreenCanvas | null = null;
  let source: ImageBitmap | OffscreenCanvas = bitmap;

  // react-easy-crop returns croppedAreaPixels in the rotated bounding-box frame,
  // so apply rotation before slicing the crop rectangle.
  if (normalizedRotation !== 0) {
    rotatedCanvas = new OffscreenCanvas(frameW, frameH);
    const rCtx = rotatedCanvas.getContext('2d');
    if (!rCtx) {
      throw new Error('Could not initialize OffscreenCanvas 2D context for rotation.');
    }
    rCtx.imageSmoothingEnabled = true;
    rCtx.imageSmoothingQuality = 'high';
    rCtx.translate(frameW / 2, frameH / 2);
    rCtx.rotate((normalizedRotation * Math.PI) / 180);
    rCtx.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);
    source = rotatedCanvas;
  }

  const crop = clampCropArea(settings.cropArea, frameW, frameH);
  const target = resolveTargetDimensions(
    crop.width,
    crop.height,
    settings.resizeWidth,
    settings.resizeHeight
  );

  return {
    source,
    cropX: crop.x,
    cropY: crop.y,
    cropW: crop.width,
    cropH: crop.height,
    baseW: target.width,
    baseH: target.height,
    cleanup: () => {
      if (rotatedCanvas) {
        rotatedCanvas.width = 0;
        rotatedCanvas.height = 0;
        rotatedCanvas = null;
      }
    },
  };
}

function createScaledCanvas(
  geometry: SourceGeometry,
  settings: ImageProcessingSettings,
  scale: number
): { canvas: OffscreenCanvas; width: number; height: number } {
  const width = Math.max(1, Math.round(geometry.baseW * scale));
  const height = Math.max(1, Math.round(geometry.baseH * scale));

  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize OffscreenCanvas 2D context.');
  }

  if (settings.format === 'image/jpeg') {
    ctx.fillStyle = settings.backgroundColor || '#ffffff';
    ctx.fillRect(0, 0, width, height);
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    geometry.source,
    geometry.cropX,
    geometry.cropY,
    geometry.cropW,
    geometry.cropH,
    0,
    0,
    width,
    height
  );

  return { canvas, width, height };
}

async function encodeCanvas(
  canvas: OffscreenCanvas,
  format: ImageProcessingSettings['format'],
  quality: number
): Promise<Blob> {
  if (format === 'image/png') {
    return canvas.convertToBlob({ type: format });
  }
  return canvas.convertToBlob({ type: format, quality });
}

async function processImage(
  file: File,
  settings: ImageProcessingSettings
): Promise<WorkerProcessedImagePayload> {
  const startTime = performance.now();
  const bitmap = await createImageBitmap(file);
  let geometry: SourceGeometry | null = null;

  try {
    geometry = prepareSourceGeometry(bitmap, settings);
    const { format, mode, quality, allowAutoDownscale } = settings;
    const isLossy = format === 'image/jpeg' || format === 'image/webp';
    const maxBytes = Math.max(1, Math.floor(Math.max(1, settings.targetKB) * 1000));
    const minBytes =
      settings.minKB !== undefined && Number.isFinite(settings.minKB) && settings.minKB > 0
        ? Math.floor(settings.minKB * 1024)
        : null;

    let iterations = 0;
    let wasDownscaled = false;
    let hitTarget = true;
    let chosen: RenderAttempt;

    if (mode === 'manual') {
      const clampedQuality = Math.min(1, Math.max(0.1, quality));
      const { canvas, width, height } = createScaledCanvas(geometry, settings, 1.0);
      const blob = await encodeCanvas(canvas, format, clampedQuality);
      iterations = 1;
      chosen = {
        blob,
        width,
        height,
        quality: isLossy ? clampedQuality : 1,
      };
    } else if (isLossy) {
      let bestValid: RenderAttempt | null = null;
      let smallestAttempt: RenderAttempt | null = null;

      const recordAttempt = (attempt: RenderAttempt): void => {
        if (!smallestAttempt || attempt.blob.size < smallestAttempt.blob.size) {
          smallestAttempt = attempt;
        }
      };

      const searchQualityAtScale = async (
        scale: number
      ): Promise<RenderAttempt | null> => {
        const { canvas, width, height } = createScaledCanvas(geometry!, settings, scale);

        // First test maximum crisp quality at this scale.
        iterations += 1;
        const maxBlob = await encodeCanvas(canvas, format, MAX_LOSSY_QUALITY);
        const maxAttempt: RenderAttempt = {
          blob: maxBlob,
          width,
          height,
          quality: MAX_LOSSY_QUALITY,
        };
        recordAttempt(maxAttempt);

        if (maxBlob.size <= maxBytes) {
          return maxAttempt;
        }

        // For downscaled steps, quickly confirm minimum quality can actually fit
        // before spending binary-search iterations.
        let low = MIN_LOSSY_QUALITY;
        let high = MAX_LOSSY_QUALITY;
        let localBest: RenderAttempt | null = null;

        if (scale < 1.0) {
          iterations += 1;
          const minBlob = await encodeCanvas(canvas, format, MIN_LOSSY_QUALITY);
          const minAttempt: RenderAttempt = {
            blob: minBlob,
            width,
            height,
            quality: MIN_LOSSY_QUALITY,
          };
          recordAttempt(minAttempt);
          if (minBlob.size > maxBytes) {
            return null;
          }
          localBest = minAttempt;
        }

        for (let i = 0; i < LOSSY_BINARY_ITERATIONS; i++) {
          const mid = (low + high) / 2;
          iterations += 1;
          const blob = await encodeCanvas(canvas, format, mid);
          const attempt: RenderAttempt = {
            blob,
            width,
            height,
            quality: mid,
          };
          recordAttempt(attempt);

          if (blob.size <= maxBytes) {
            localBest = attempt;
            low = mid;
          } else {
            high = mid;
          }

          if (high - low < 0.01) {
            break;
          }
        }

        return localBest;
      };

      let scale = 1.0;
      bestValid = await searchQualityAtScale(scale);

      if (!bestValid && allowAutoDownscale) {
        for (let step = 0; step < LOSSY_DOWNSCALE_STEPS; step++) {
          const nextScale = scale * DOWNSCALE_FACTOR;
          const nextW = Math.max(1, Math.round(geometry.baseW * nextScale));
          const nextH = Math.max(1, Math.round(geometry.baseH * nextScale));
          if (nextW < MIN_DIMENSION_PX || nextH < MIN_DIMENSION_PX) {
            break;
          }
          scale = nextScale;
          wasDownscaled = true;
          bestValid = await searchQualityAtScale(scale);
          if (bestValid) {
            break;
          }
        }
      }

      if (bestValid) {
        chosen = bestValid;
        hitTarget = true;

        // If a portal preset specifies a minimum floor, try boosting quality to stay above it.
        if (minBytes !== null && chosen.blob.size < minBytes) {
          const { canvas, width, height } = createScaledCanvas(geometry, settings, scale);
          iterations += 1;
          const boostedBlob = await encodeCanvas(canvas, format, HIGH_FLOOR_QUALITY);
          if (boostedBlob.size <= maxBytes && boostedBlob.size > chosen.blob.size) {
            chosen = {
              blob: boostedBlob,
              width,
              height,
              quality: HIGH_FLOOR_QUALITY,
            };
          }
        }
      } else {
        chosen = smallestAttempt!;
        hitTarget = false;
      }
    } else {
      // Lossless PNG: binary quality does not reduce size, so step scale down when allowed.
      let scale = 1.0;
      let { canvas, width, height } = createScaledCanvas(geometry, settings, scale);
      iterations += 1;
      let blob = await encodeCanvas(canvas, format, 1);
      let smallestAttempt: RenderAttempt = { blob, width, height, quality: 1 };
      let found: RenderAttempt | null = blob.size <= maxBytes ? smallestAttempt : null;

      if (!found && allowAutoDownscale) {
        for (let step = 0; step < PNG_DOWNSCALE_STEPS; step++) {
          const nextScale = scale * DOWNSCALE_FACTOR;
          const nextW = Math.max(1, Math.round(geometry.baseW * nextScale));
          const nextH = Math.max(1, Math.round(geometry.baseH * nextScale));
          if (nextW < MIN_DIMENSION_PX || nextH < MIN_DIMENSION_PX) {
            break;
          }
          scale = nextScale;
          wasDownscaled = true;
          ({ canvas, width, height } = createScaledCanvas(geometry, settings, scale));
          iterations += 1;
          blob = await encodeCanvas(canvas, format, 1);
          const attempt: RenderAttempt = { blob, width, height, quality: 1 };
          if (attempt.blob.size < smallestAttempt.blob.size) {
            smallestAttempt = attempt;
          }
          if (attempt.blob.size <= maxBytes) {
            found = attempt;
            break;
          }
        }
      }

      if (found) {
        chosen = found;
        hitTarget = true;
      } else {
        chosen = smallestAttempt;
        hitTarget = false;
      }
    }

    let finalBlob = chosen.blob;
    if (format === 'image/jpeg' && (settings.dpi === 200 || settings.dpi === 300)) {
      finalBlob = await stampJpegDpi(finalBlob, settings.dpi);
      if (mode === 'targetKB') {
        hitTarget = finalBlob.size <= maxBytes;
      }
    }

    return {
      blob: finalBlob,
      sizeBytes: finalBlob.size,
      width: chosen.width,
      height: chosen.height,
      qualityUsed: chosen.quality,
      iterations,
      wasDownscaled,
      hitTarget,
      durationMs: Math.round(performance.now() - startTime),
    };
  } finally {
    geometry?.cleanup();
    bitmap.close();
  }
}

self.onmessage = async (event: MessageEvent<ImageWorkerRequest>) => {
  const { requestId, file, settings } = event.data;
  try {
    const result = await processImage(file, settings);
    const response: ImageWorkerResponse = { requestId, result };
    self.postMessage(response);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Failed to process image in browser worker.';
    const response: ImageWorkerResponse = { requestId, error: message };
    self.postMessage(response);
  }
};
