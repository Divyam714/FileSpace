import { useEffect, useRef, useState } from 'react';
import type {
  ImageProcessingSettings,
  ImageWorkerRequest,
  ImageWorkerResponse,
  ProcessedImageResult,
} from '../../types/filespace';

interface UseImageProcessorReturn {
  result: ProcessedImageResult | null;
  isProcessing: boolean;
  error: string | null;
}

const DEBOUNCE_MS = 200;

export function useImageProcessor(
  file: File | null,
  settings: ImageProcessingSettings
): UseImageProcessorReturn {
  const workerRef = useRef<Worker | null>(null);
  const requestIdRef = useRef(0);
  const previewUrlRef = useRef<string | null>(null);

  const [result, setResult] = useState<ProcessedImageResult | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const worker = new Worker(
      new URL('../../workers/imageProcessor.worker.ts', import.meta.url),
      { type: 'module' }
    );
    workerRef.current = worker;

    worker.onmessage = (event: MessageEvent<ImageWorkerResponse>) => {
      const data = event.data;
      if (data.requestId !== requestIdRef.current) {
        return;
      }

      setIsProcessing(false);

      if ('error' in data) {
        setError(data.error);
        return;
      }

      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
      }

      const nextPreviewUrl = URL.createObjectURL(data.result.blob);
      previewUrlRef.current = nextPreviewUrl;

      setError(null);
      setResult({
        ...data.result,
        previewUrl: nextPreviewUrl,
      });
    };

    worker.onerror = (event) => {
      setIsProcessing(false);
      setError(event.message || 'Image processing worker encountered an error.');
    };

    return () => {
      worker.terminate();
      workerRef.current = null;
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (!file) {
      requestIdRef.current += 1;
      if (previewUrlRef.current) {
        URL.revokeObjectURL(previewUrlRef.current);
        previewUrlRef.current = null;
      }
      setResult(null);
      setError(null);
      setIsProcessing(false);
      return;
    }

    const requestId = ++requestIdRef.current;
    setIsProcessing(true);
    setError(null);

    const timer = window.setTimeout(() => {
      const worker = workerRef.current;
      if (!worker || requestId !== requestIdRef.current) return;
      const payload: ImageWorkerRequest = { requestId, file, settings };
      worker.postMessage(payload);
    }, DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
    };
  }, [file, settings]);

  return { result, isProcessing, error };
}
