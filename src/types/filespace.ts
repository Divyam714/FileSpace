export type ActiveTool = 'image' | 'pdf' | 'presets';

export type Theme = 'dark' | 'light';

export interface FileDimensions {
  width: number;
  height: number;
}

export interface LoadedFile {
  id: string;
  file: File;
  previewUrl: string;
  sizeBytes: number;
  type: string;
  dimensions?: FileDimensions;
}

export type ImageOutputFormat = 'image/jpeg' | 'image/webp' | 'image/png';

export type CompressionMode = 'targetKB' | 'manual';

export interface CropAreaPixels {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type JpegDpiOption = null | 200 | 300;

export interface ImageProcessingSettings {
  format: ImageOutputFormat;
  mode: CompressionMode;
  targetKB: number;
  minKB?: number;
  quality: number;
  allowAutoDownscale: boolean;
  resizeWidth: number | null;
  resizeHeight: number | null;
  lockAspectRatio: boolean;
  rotation: 0 | 90 | 180 | 270;
  cropArea: CropAreaPixels | null;
  backgroundColor: string;
  dpi: JpegDpiOption;
}

export interface ProcessedImageResult {
  blob: Blob;
  previewUrl: string;
  sizeBytes: number;
  width: number;
  height: number;
  qualityUsed: number;
  iterations: number;
  wasDownscaled: boolean;
  hitTarget: boolean;
  durationMs: number;
}

export const DEFAULT_IMAGE_SETTINGS: ImageProcessingSettings = {
  format: 'image/jpeg',
  mode: 'targetKB',
  targetKB: 50,
  quality: 0.85,
  allowAutoDownscale: true,
  resizeWidth: null,
  resizeHeight: null,
  lockAspectRatio: true,
  rotation: 0,
  cropArea: null,
  backgroundColor: '#ffffff',
  dpi: null,
};

export interface ImageWorkerRequest {
  requestId: number;
  file: File;
  settings: ImageProcessingSettings;
}

export type WorkerProcessedImagePayload = Omit<ProcessedImageResult, 'previewUrl'>;

export type ImageWorkerResponse =
  | { requestId: number; result: WorkerProcessedImagePayload }
  | { requestId: number; error: string };

/* ================= PDF Studio Types ================= */

export type PdfSubTab = 'compress' | 'organize' | 'imagesToPdf' | 'pdfToImages';

export type PdfCompressMode = 'targetKB' | 'preset';

export type PdfCompressPreset = 'extreme' | 'balanced' | 'high';

export interface PdfCompressOptions {
  mode: PdfCompressMode;
  targetKB: number;
  preset: PdfCompressPreset;
  grayscale: boolean;
  forceCompress?: boolean;
}

export interface PdfPagesMeta {
  pageCount: number;
  thumbnails: string[];
  fileSize: number;
}

export interface PdfCompressResult {
  blob: Blob;
  previewUrl: string;
  sizeBytes: number;
  originalSizeBytes: number;
  pageCount: number;
  dpiApprox: number;
  qualityUsed: number;
  hitTarget: boolean;
  alreadyUnderTarget?: boolean;
  durationMs: number;
}

export interface OrganizerPageItem {
  id: string;
  sourceType: 'pdf' | 'image';
  file: File;
  pageIndex?: number;
  rotation: number;
  thumbnailUrl: string;
  selected: boolean;
}

export type ImageToPdfPageSize = 'fit' | 'a4' | 'letter';

export interface ImageToPdfItem {
  id: string;
  file: File;
  previewUrl: string;
  rotation: number;
  width?: number;
  height?: number;
}

export interface ImageToPdfOptions {
  pageSize: ImageToPdfPageSize;
  marginPt: number;
  targetKB: number | null;
  grayscale: boolean;
}

export interface ImageToPdfResult {
  blob: Blob;
  previewUrl: string;
  sizeBytes: number;
  pageCount: number;
  hitTarget: boolean;
  durationMs: number;
}

export interface PdfToImagesOptions {
  format: 'image/jpeg' | 'image/png';
  dpi: 150 | 300;
  quality: number;
  pageIndices?: number[];
}

export interface RenderedPdfPageImage {
  pageNumber: number;
  blob: Blob;
  previewUrl: string;
  sizeBytes: number;
  width: number;
  height: number;
}

/* ================= Portal Presets Types ================= */

export type PresetCountry = 'India' | 'Global';

export type PresetCategory =
  | 'Exams'
  | 'Government & ID'
  | 'Visa & Passport'
  | 'General';

export interface PortalPreset {
  id: string;
  name: string;
  authority: string;
  country: PresetCountry;
  category: PresetCategory;
  fileType: 'image' | 'pdf';
  maxSizeKB: number;
  minSizeKB?: number;
  format?: ImageOutputFormat;
  widthPx?: number;
  heightPx?: number;
  aspectRatio?: number;
  dpi?: 200 | 300;
  grayscale?: boolean;
  notes: string;
  isCustom?: boolean;
}
