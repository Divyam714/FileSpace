import type { FileDimensions, LoadedFile } from '../types/filespace';

function createFileId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export function isImageFile(file: File): boolean {
  if (file.type.startsWith('image/')) return true;
  return /\.(png|jpe?g|webp|gif|bmp|avif|svg)$/i.test(file.name);
}

export function isPdfFile(file: File): boolean {
  if (file.type === 'application/pdf') return true;
  return /\.pdf$/i.test(file.name);
}

export function getImageDimensions(previewUrl: string): Promise<FileDimensions | undefined> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      if (img.naturalWidth > 0 && img.naturalHeight > 0) {
        resolve({ width: img.naturalWidth, height: img.naturalHeight });
      } else {
        resolve(undefined);
      }
    };
    img.onerror = () => resolve(undefined);
    img.src = previewUrl;
  });
}

export async function createLoadedImageFile(file: File): Promise<LoadedFile> {
  const previewUrl = URL.createObjectURL(file);
  const dimensions = await getImageDimensions(previewUrl);
  return {
    id: createFileId(),
    file,
    previewUrl,
    sizeBytes: file.size,
    type: file.type || 'image/*',
    dimensions,
  };
}

export function createLoadedPdfFile(file: File): LoadedFile {
  const previewUrl = URL.createObjectURL(file);
  return {
    id: createFileId(),
    file,
    previewUrl,
    sizeBytes: file.size,
    type: file.type || 'application/pdf',
  };
}
