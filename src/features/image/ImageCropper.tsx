import { useCallback, useMemo, useState } from 'react';
import Cropper, { type Area, type Point } from 'react-easy-crop';
import 'react-easy-crop/react-easy-crop.css';
import { Check, RotateCw, RotateCcw, ZoomIn } from 'lucide-react';
import type { CropAreaPixels } from '../../types/filespace';
import { cn } from '../../utils/cn';

interface ImageCropperProps {
  imageUrl: string;
  naturalWidth: number;
  naturalHeight: number;
  initialCropArea: CropAreaPixels | null;
  initialRotation: 0 | 90 | 180 | 270;
  onApply: (cropArea: CropAreaPixels | null, rotation: 0 | 90 | 180 | 270) => void;
  onCancel: () => void;
}

type AspectPresetId = 'free' | '1:1' | 'passport' | 'signature' | '4:3' | '16:9';

interface AspectPreset {
  id: AspectPresetId;
  label: string;
  ratio: number | null;
}

const ASPECT_PRESETS: AspectPreset[] = [
  { id: 'free', label: 'Free', ratio: null },
  { id: '1:1', label: '1:1', ratio: 1 },
  { id: 'passport', label: '3.5:4.5 (Passport)', ratio: 3.5 / 4.5 },
  { id: 'signature', label: '3:1 (Signature)', ratio: 3 / 1 },
  { id: '4:3', label: '4:3', ratio: 4 / 3 },
  { id: '16:9', label: '16:9', ratio: 16 / 9 },
];

export function ImageCropper({
  imageUrl,
  naturalWidth,
  naturalHeight,
  initialCropArea,
  initialRotation,
  onApply,
  onCancel,
}: ImageCropperProps) {
  const [crop, setCrop] = useState<Point>({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState<0 | 90 | 180 | 270>(initialRotation);
  const [aspectPreset, setAspectPreset] = useState<AspectPresetId>('free');
  const [croppedAreaPixels, setCroppedAreaPixels] = useState<CropAreaPixels | null>(
    initialCropArea
  );
  const [hasEditedSinceReset, setHasEditedSinceReset] = useState(Boolean(initialCropArea));
  const [cropperKey, setCropperKey] = useState(0);

  const rotatedAspect = useMemo(() => {
    const swap = rotation === 90 || rotation === 270;
    const w = swap ? naturalHeight : naturalWidth;
    const h = swap ? naturalWidth : naturalHeight;
    if (w > 0 && h > 0) return w / h;
    return 4 / 3;
  }, [naturalWidth, naturalHeight, rotation]);

  const activeAspect = useMemo(() => {
    const preset = ASPECT_PRESETS.find((item) => item.id === aspectPreset);
    return preset?.ratio ?? rotatedAspect;
  }, [aspectPreset, rotatedAspect]);

  const handleCropComplete = useCallback((_croppedArea: Area, pixels: Area) => {
    setCroppedAreaPixels({
      x: Math.round(pixels.x),
      y: Math.round(pixels.y),
      width: Math.max(1, Math.round(pixels.width)),
      height: Math.max(1, Math.round(pixels.height)),
    });
  }, []);

  const handleRotate = () => {
    const next = ((rotation + 90) % 360) as 0 | 90 | 180 | 270;
    setRotation(next);
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setHasEditedSinceReset(true);
  };

  const handleSelectAspect = (presetId: AspectPresetId) => {
    setAspectPreset(presetId);
    setCrop({ x: 0, y: 0 });
    if (presetId !== 'free') {
      setHasEditedSinceReset(true);
    }
  };

  const handleReset = () => {
    setCrop({ x: 0, y: 0 });
    setZoom(1);
    setRotation(0);
    setAspectPreset('free');
    setCroppedAreaPixels(null);
    setHasEditedSinceReset(false);
    setCropperKey((key) => key + 1);
  };

  const handleApply = () => {
    const swap = rotation === 90 || rotation === 270;
    const frameW = swap ? naturalHeight : naturalWidth;
    const frameH = swap ? naturalWidth : naturalHeight;

    const isFullFrame =
      croppedAreaPixels &&
      Math.abs(croppedAreaPixels.width - frameW) <= 2 &&
      Math.abs(croppedAreaPixels.height - frameH) <= 2 &&
      croppedAreaPixels.x <= 2 &&
      croppedAreaPixels.y <= 2;

    if (isFullFrame || !hasEditedSinceReset) {
      onApply(null, rotation);
      return;
    }

    onApply(croppedAreaPixels, rotation);
  };

  return (
    <div className="flex min-h-[480px] flex-1 flex-col overflow-hidden rounded-2xl border border-zinc-200 bg-white dark:border-zinc-800 dark:bg-zinc-900">
      {/* Aspect ratio toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-200 px-3.5 py-2.5 dark:border-zinc-800">
        <div className="flex flex-wrap items-center gap-1.5">
          {ASPECT_PRESETS.map((preset) => {
            const isActive = aspectPreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectAspect(preset.id)}
                className={cn(
                  'cursor-pointer rounded-md border px-2.5 py-1 text-xs font-medium transition-colors',
                  isActive
                    ? 'border-indigo-500/40 bg-indigo-500/12 text-indigo-600 dark:border-indigo-400/40 dark:bg-indigo-500/20 dark:text-indigo-300'
                    : 'border-zinc-200 bg-zinc-50 text-zinc-600 hover:border-zinc-300 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-950/60 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-zinc-200'
                )}
              >
                {preset.label}
              </button>
            );
          })}
        </div>

        {croppedAreaPixels && (
          <span className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-zinc-600 dark:border-zinc-800 dark:bg-zinc-950 dark:text-zinc-300">
            {croppedAreaPixels.width} × {croppedAreaPixels.height} px
          </span>
        )}
      </div>

      {/* Interactive crop stage */}
      <div className="relative h-[360px] flex-1 bg-zinc-950 sm:h-[420px]">
        <Cropper
          key={cropperKey}
          image={imageUrl}
          crop={crop}
          zoom={zoom}
          rotation={rotation}
          aspect={activeAspect}
          minZoom={1}
          maxZoom={4}
          showGrid
          restrictPosition
          disableAutomaticStylesInjection
          initialCroppedAreaPixels={
            rotation === initialRotation && initialCropArea && cropperKey === 0
              ? initialCropArea
              : undefined
          }
          onCropChange={(location) => {
            setCrop(location);
            if (Math.abs(location.x) > 0.5 || Math.abs(location.y) > 0.5) {
              setHasEditedSinceReset(true);
            }
          }}
          onZoomChange={(nextZoom) => {
            setZoom(nextZoom);
            if (nextZoom > 1.005) {
              setHasEditedSinceReset(true);
            }
          }}
          onCropComplete={handleCropComplete}
          classes={{
            containerClassName: 'bg-zinc-950',
            cropAreaClassName: '!border-indigo-400/90 !shadow-[0_0_0_9999px_rgba(9,9,11,0.72)]',
          }}
        />
      </div>

      {/* Bottom controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-zinc-200 bg-zinc-50/70 px-4 py-3 dark:border-zinc-800 dark:bg-zinc-950/60">
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex items-center gap-2 text-xs text-zinc-600 dark:text-zinc-400">
            <ZoomIn className="h-3.5 w-3.5 shrink-0" />
            <input
              type="range"
              min={1}
              max={4}
              step={0.01}
              value={zoom}
              onChange={(event) => {
                const value = Number(event.target.value);
                setZoom(value);
                if (value > 1.005) setHasEditedSinceReset(true);
              }}
              aria-label="Crop zoom level"
              className="h-1.5 w-28 cursor-pointer appearance-none rounded-full bg-zinc-300 accent-indigo-600 sm:w-32 dark:bg-zinc-700 dark:accent-indigo-400"
            />
            <span className="w-10 font-mono text-[11px] font-medium tabular-nums text-zinc-700 dark:text-zinc-300">
              {zoom.toFixed(2)}×
            </span>
          </label>

          <button
            type="button"
            onClick={handleRotate}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-100 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-zinc-600 dark:hover:bg-zinc-800"
          >
            <RotateCw className="h-3.5 w-3.5" />
            Rotate 90°
            {rotation > 0 && (
              <span className="rounded bg-indigo-500/15 px-1 font-mono text-[10px] tabular-nums text-indigo-600 dark:text-indigo-300">
                {rotation}°
              </span>
            )}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:border-zinc-300 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-zinc-200"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset
          </button>
          <button
            type="button"
            onClick={onCancel}
            className="inline-flex cursor-pointer items-center rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:border-zinc-300 hover:text-zinc-900 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:border-zinc-700 dark:hover:text-zinc-200"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleApply}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white shadow-xs transition-colors hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400"
          >
            <Check className="h-3.5 w-3.5" />
            Apply Crop
          </button>
        </div>
      </div>
    </div>
  );
}
