import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Columns2,
  Crop,
  FileImage,
  Image as ImageIcon,
  Loader2,
  RefreshCw,
  Trash2,
  TrendingDown,
  Upload,
} from 'lucide-react';
import { ActivePresetBanner } from '../../components/ActivePresetBanner';
import { useFileStore } from '../../store/useFileStore';
import {
  DEFAULT_IMAGE_SETTINGS,
  type CropAreaPixels,
  type ImageProcessingSettings,
} from '../../types/filespace';
import { cn } from '../../utils/cn';
import { createLoadedImageFile, isImageFile } from '../../utils/fileIntake';
import { formatBytes } from '../../utils/formatBytes';
import { CompareSlider } from './CompareSlider';
import { ImageCropper } from './ImageCropper';
import { ImageInspector } from './ImageInspector';
import { useImageProcessor } from './useImageProcessor';

type StudioMode = 'compare' | 'crop';

export function ImageWorkspace() {
  const inputRef = useRef<HTMLInputElement>(null);
  const imageFile = useFileStore((state) => state.imageFile);
  const setImageFile = useFileStore((state) => state.setImageFile);
  const clearFiles = useFileStore((state) => state.clearFiles);
  const activePreset = useFileStore((state) => state.activePreset);
  const presetAppliedNonce = useFileStore((state) => state.presetAppliedNonce);
  const clearActivePreset = useFileStore((state) => state.clearActivePreset);

  const imagePreset = activePreset?.fileType === 'image' ? activePreset : null;

  const [studioMode, setStudioMode] = useState<StudioMode>('compare');
  const [settings, setSettings] = useState<ImageProcessingSettings>(
    DEFAULT_IMAGE_SETTINGS
  );

  // Apply selected portal preset settings cleanly when invoked.
  useEffect(() => {
    if (!imagePreset) return;
    setStudioMode('compare');
    setSettings((prev) => ({
      ...prev,
      format: imagePreset.format ?? 'image/jpeg',
      mode: 'targetKB',
      targetKB: imagePreset.maxSizeKB,
      minKB: imagePreset.minSizeKB,
      resizeWidth: imagePreset.widthPx ?? null,
      resizeHeight: imagePreset.heightPx ?? null,
      dpi: imagePreset.dpi ?? null,
      allowAutoDownscale: true,
      cropArea: null,
      rotation: 0,
    }));
  }, [imagePreset, presetAppliedNonce]);

  // Reset image-specific geometry whenever a new file is loaded, and clear stale minKB if preset is cleared.
  const loadedFileId = imageFile?.id ?? null;
  useEffect(() => {
    setStudioMode('compare');
    setSettings((prev) => ({
      ...prev,
      cropArea: null,
      rotation: 0,
      minKB: imagePreset ? imagePreset.minSizeKB : undefined,
      resizeWidth: imagePreset ? imagePreset.widthPx ?? null : null,
      resizeHeight: imagePreset ? imagePreset.heightPx ?? null : null,
    }));
  }, [loadedFileId, imagePreset]);

  const { result, isProcessing, error } = useImageProcessor(
    imageFile?.file ?? null,
    settings
  );

  const handleSettingsChange = useCallback(
    (patch: Partial<ImageProcessingSettings>) => {
      setSettings((prev) => ({ ...prev, ...patch }));
    },
    []
  );

  const handleApplyCrop = useCallback(
    (cropArea: CropAreaPixels | null, rotation: 0 | 90 | 180 | 270) => {
      setSettings((prev) => ({
        ...prev,
        cropArea,
        rotation,
        resizeWidth: null,
        resizeHeight: null,
      }));
      setStudioMode('compare');
    },
    []
  );

  const handleOpenPicker = () => {
    inputRef.current?.click();
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !isImageFile(file)) return;
    const loaded = await createLoadedImageFile(file);
    setImageFile(loaded);
  };

  const baseDimensions = useMemo(() => {
    if (!imageFile?.dimensions) {
      return { width: result?.width ?? 0, height: result?.height ?? 0 };
    }
    if (settings.cropArea) {
      return {
        width: settings.cropArea.width,
        height: settings.cropArea.height,
      };
    }
    const swap = settings.rotation === 90 || settings.rotation === 270;
    return {
      width: swap ? imageFile.dimensions.height : imageFile.dimensions.width,
      height: swap ? imageFile.dimensions.width : imageFile.dimensions.height,
    };
  }, [imageFile?.dimensions, result?.width, result?.height, settings.cropArea, settings.rotation]);

  const savingsPct = useMemo(() => {
    if (!imageFile || !result || imageFile.sizeBytes <= 0) return null;
    return ((result.sizeBytes - imageFile.sizeBytes) / imageFile.sizeBytes) * 100;
  }, [imageFile, result]);

  const geometryChanged = Boolean(settings.cropArea) || settings.rotation !== 0;
  const isPng = settings.format === 'image/png';

  return (
    <section
      className={cn(
        'mx-auto flex w-full flex-1 flex-col gap-4',
        imageFile ? 'max-w-7xl' : 'max-w-5xl gap-6'
      )}
    >
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        onChange={handleFileChange}
        className="hidden"
        aria-label="Choose an image file"
      />

      {!imageFile ? (
        <>
          {imagePreset && (
            <ActivePresetBanner
              preset={imagePreset}
              sizeBytes={null}
              onClear={clearActivePreset}
            />
          )}

          <div>
            <div className="mb-1.5 inline-flex items-center gap-1.5 rounded-full border border-indigo-500/20 bg-indigo-500/10 px-2.5 py-0.5 text-[11px] font-medium text-indigo-600 dark:text-indigo-400">
              <ImageIcon className="h-3 w-3" />
              Image Studio
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-zinc-900 dark:text-zinc-100">
              Prepare images for strict portals
            </h1>
            <p className="mt-1 text-sm text-zinc-500 dark:text-zinc-400">
              Crop, rotate, convert, stamp DPI, and compress to an exact KB target — 100% inside your browser.
            </p>
          </div>

          <div
            role="button"
            tabIndex={0}
            onClick={handleOpenPicker}
            onKeyDown={(event) => {
              if (event.key === 'Enter' || event.key === ' ') {
                event.preventDefault();
                handleOpenPicker();
              }
            }}
            className="studio-grid group flex min-h-[380px] cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed border-zinc-300 bg-white p-8 text-center transition-all hover:border-indigo-400 hover:bg-indigo-50/20 focus-visible:ring-2 focus-visible:ring-indigo-500 focus-visible:outline-none dark:border-zinc-800 dark:bg-zinc-900/50 dark:hover:border-indigo-500/60 dark:hover:bg-indigo-950/15"
          >
            <div className="mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-zinc-200 bg-zinc-50 text-zinc-500 shadow-xs transition-all group-hover:scale-105 group-hover:border-indigo-500/30 group-hover:bg-indigo-500/10 group-hover:text-indigo-600 dark:border-zinc-700/80 dark:bg-zinc-900 dark:text-zinc-400 dark:group-hover:text-indigo-400">
              <Upload className="h-6 w-6" />
            </div>

            <h2 className="text-base font-semibold text-zinc-900 dark:text-zinc-100">
              Drop an image here, or browse your computer
            </h2>
            <p className="mt-1.5 max-w-md text-sm text-zinc-500 dark:text-zinc-400">
              Drag &amp; drop anywhere on the window, or press{' '}
              <kbd className="rounded border border-zinc-300 bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                Ctrl+V
              </kbd>{' '}
              /{' '}
              <kbd className="rounded border border-zinc-300 bg-zinc-100 px-1.5 py-0.5 font-mono text-[11px] text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                ⌘V
              </kbd>{' '}
              to paste directly from your clipboard.
            </p>

            <button
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                handleOpenPicker();
              }}
              className="mt-6 inline-flex cursor-pointer items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-indigo-500 dark:bg-indigo-500 dark:hover:bg-indigo-400"
            >
              <FileImage className="h-4 w-4" />
              Select image
            </button>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-1.5">
              {['JPG', 'PNG', 'WEBP', 'AVIF', 'BMP'].map((format) => (
                <span
                  key={format}
                  className="rounded-md border border-zinc-200 bg-zinc-50 px-2 py-0.5 font-mono text-[11px] text-zinc-500 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400"
                >
                  {format}
                </span>
              ))}
            </div>
          </div>
        </>
      ) : (
        <>
          {/* Top Workspace Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div
                role="tablist"
                aria-label="Image studio view"
                className="inline-flex shrink-0 items-center rounded-lg border border-zinc-200 bg-zinc-100 p-0.5 dark:border-zinc-800 dark:bg-zinc-900"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={studioMode === 'compare'}
                  onClick={() => setStudioMode('compare')}
                  className={cn(
                    'inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                    studioMode === 'compare'
                      ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100'
                      : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
                  )}
                >
                  <Columns2 className="h-3.5 w-3.5" />
                  Compare &amp; Preview
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={studioMode === 'crop'}
                  onClick={() => setStudioMode('crop')}
                  className={cn(
                    'inline-flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                    studioMode === 'crop'
                      ? 'bg-white text-zinc-900 shadow-xs dark:bg-zinc-800 dark:text-zinc-100'
                      : 'text-zinc-500 hover:text-zinc-800 dark:text-zinc-400 dark:hover:text-zinc-200'
                  )}
                >
                  <Crop className="h-3.5 w-3.5" />
                  Crop &amp; Rotate
                  {geometryChanged && (
                    <span className="h-1.5 w-1.5 rounded-full bg-indigo-500" />
                  )}
                </button>
              </div>

              <span className="hidden truncate text-xs font-medium text-zinc-500 dark:text-zinc-400 xl:inline">
                {imageFile.file.name}
              </span>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={handleOpenPicker}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:border-zinc-300 hover:bg-zinc-50 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-200 dark:hover:border-zinc-600 dark:hover:bg-zinc-800"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Replace
              </button>
              <button
                type="button"
                onClick={() => clearFiles('image')}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-3 py-1.5 text-xs font-medium text-zinc-600 transition-colors hover:border-red-300 hover:bg-red-50 hover:text-red-600 dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-400 dark:hover:border-red-500/30 dark:hover:bg-red-500/10 dark:hover:text-red-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Clear
              </button>
            </div>
          </div>

          {/* Active Preset Banner */}
          {imagePreset && (
            <ActivePresetBanner
              preset={imagePreset}
              sizeBytes={result?.sizeBytes ?? null}
              onClear={clearActivePreset}
            />
          )}

          {/* Live Stats Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-zinc-200 bg-white px-4 py-2.5 text-xs dark:border-zinc-800 dark:bg-zinc-900">
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="flex items-center gap-1.5 font-mono tabular-nums">
                <span className="text-zinc-500 dark:text-zinc-400">
                  {formatBytes(imageFile.sizeBytes)}
                </span>
                <ArrowRight className="h-3.5 w-3.5 text-zinc-400" />
                {result ? (
                  <span className="font-semibold text-zinc-900 dark:text-zinc-100">
                    {formatBytes(result.sizeBytes)}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-zinc-400">
                    <Loader2 className="h-3 w-3 animate-spin" />
                    computing…
                  </span>
                )}
              </div>

              {savingsPct !== null && (
                <span
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums',
                    savingsPct <= 0
                      ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                      : 'border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-400'
                  )}
                >
                  {savingsPct <= 0 && <TrendingDown className="h-3 w-3" />}
                  {savingsPct > 0 ? '+' : ''}
                  {savingsPct.toFixed(1)}%
                </span>
              )}

              {result && (
                <>
                  <span className="hidden h-3.5 w-px bg-zinc-200 dark:bg-zinc-700 sm:inline-block" />
                  <span className="font-mono tabular-nums text-zinc-600 dark:text-zinc-300">
                    {result.width}×{result.height}
                  </span>
                  {result.wasDownscaled && (
                    <span className="rounded border border-indigo-500/20 bg-indigo-500/10 px-1.5 py-0.5 text-[10px] font-medium text-indigo-600 dark:text-indigo-300">
                      auto-resized
                    </span>
                  )}

                  <span className="hidden h-3.5 w-px bg-zinc-200 dark:bg-zinc-700 sm:inline-block" />
                  <span className="rounded-md border border-zinc-200 bg-zinc-50 px-1.5 py-0.5 font-mono text-[11px] font-medium tabular-nums text-zinc-700 dark:border-zinc-700 dark:bg-zinc-800 dark:text-zinc-300">
                    {isPng ? 'Lossless' : `Q: ${Math.round(result.qualityUsed * 100)}%`}
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2">
              {result && !result.hitTarget && settings.mode === 'targetKB' && (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 text-[11px] font-medium text-amber-700 dark:text-amber-300">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                  Target {settings.targetKB} KB unreachable
                  {!settings.allowAutoDownscale ? ' (enable auto-resize)' : ''}
                </span>
              )}

              {isProcessing && result && (
                <Loader2
                  className="h-3.5 w-3.5 animate-spin text-indigo-500 dark:text-indigo-400"
                  aria-label="Processing image"
                />
              )}
            </div>
          </div>

          {/* Main 2-column studio layout */}
          <div className="flex flex-1 flex-col gap-4 lg:flex-row lg:items-start">
            <div className="flex min-w-0 flex-1 flex-col">
              {studioMode === 'compare' ? (
                <CompareSlider
                  originalUrl={imageFile.previewUrl}
                  originalAlt={imageFile.file.name}
                  resultUrl={result?.previewUrl ?? null}
                  originalSizeBytes={imageFile.sizeBytes}
                  resultSizeBytes={result?.sizeBytes ?? null}
                  isProcessing={isProcessing}
                  geometryChanged={geometryChanged}
                  error={error}
                />
              ) : (
                <ImageCropper
                  imageUrl={imageFile.previewUrl}
                  naturalWidth={imageFile.dimensions?.width ?? result?.width ?? 1}
                  naturalHeight={imageFile.dimensions?.height ?? result?.height ?? 1}
                  initialCropArea={settings.cropArea}
                  initialRotation={settings.rotation}
                  onApply={handleApplyCrop}
                  onCancel={() => setStudioMode('compare')}
                />
              )}
            </div>

            <ImageInspector
              fileName={imageFile.file.name}
              settings={settings}
              onChange={handleSettingsChange}
              result={result}
              isProcessing={isProcessing}
              baseWidth={baseDimensions.width}
              baseHeight={baseDimensions.height}
            />
          </div>
        </>
      )}
    </section>
  );
}
