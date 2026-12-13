import imageCompression from 'browser-image-compression';
import compressionWorkerUrl from 'browser-image-compression/dist/browser-image-compression.js?url';
import { getImageTargetBytes } from './imageOptimizationPolicy';

const MB = 1024 * 1024;
export const MAX_IMAGE_SOURCE_BYTES = 150 * MB;
const MAX_DIMENSION = 10_000;

const SUPPORTED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const EXTENSION_BY_TYPE: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

async function hasValidImageSignature(file: File): Promise<boolean> {
  const header = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  if (file.type === 'image/jpeg') {
    return header[0] === 0xff && header[1] === 0xd8 && header[2] === 0xff;
  }
  if (file.type === 'image/png') {
    return [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every(
      (byte, index) => header[index] === byte
    );
  }
  return (
    file.type === 'image/webp' &&
    String.fromCharCode(...header.slice(0, 4)) === 'RIFF' &&
    String.fromCharCode(...header.slice(8, 12)) === 'WEBP'
  );
}

export interface OptimizedImage {
  optimized: true;
  file: File;
  originalBytes: number;
  optimizedBytes: number;
  savingsPercent: number;
}

export interface ImageOptimizationOptions {
  signal?: AbortSignal;
  onProgress?: (progress: number) => void;
  originalSizeBytes?: number;
}

export async function optimizeImage(
  source: File,
  options: ImageOptimizationOptions = {}
): Promise<OptimizedImage> {
  if (!SUPPORTED_IMAGE_TYPES.has(source.type)) {
    throw new Error('Choose a JPEG, PNG, or WebP image. Animated and unsupported formats are not accepted.');
  }
  if (source.size > MAX_IMAGE_SOURCE_BYTES) {
    throw new Error('Images must be 150 MB or smaller to process safely in this browser.');
  }
  if (options.signal?.aborted) {
    throw new DOMException('Image optimisation was cancelled.', 'AbortError');
  }

  const originalBytes = options.originalSizeBytes ?? source.size;
  const targetBytes = getImageTargetBytes(originalBytes);
  let optimizedFile = source;

  if (source.size > targetBytes) {
    try {
      optimizedFile = await imageCompression(source, {
        maxSizeMB: targetBytes / MB,
        maxWidthOrHeight: MAX_DIMENSION,
        useWebWorker: true,
        maxIteration: 6,
        initialQuality: 0.92,
        fileType: 'image/webp',
        preserveExif: false,
        libURL: compressionWorkerUrl,
        signal: options.signal,
        onProgress: options.onProgress,
      });
    } catch (reason) {
      if (options.signal?.aborted) {
        throw new DOMException('Image optimisation was cancelled.', 'AbortError');
      }
      throw new Error(
        reason instanceof Error
          ? `Unable to optimise this image: ${reason.message}`
          : 'Unable to optimise this image. Try a smaller image or another format.'
      );
    }

    if (!SUPPORTED_IMAGE_TYPES.has(optimizedFile.type)) {
      throw new Error('The browser produced an unsupported image format. Please try another image.');
    }

    if (optimizedFile.size > source.size) {
      optimizedFile = source;
    } else {
      const extension = EXTENSION_BY_TYPE[optimizedFile.type];
      const baseName = source.name.replace(/\.[^.]+$/, '') || 'image';
      optimizedFile = new File([optimizedFile], `${baseName}.${extension}`, {
        type: optimizedFile.type,
        lastModified: source.lastModified,
      });
    }
  }

  if (!(await hasValidImageSignature(optimizedFile))) {
    throw new Error('The image data does not match its format or is corrupted. Please choose another image.');
  }

  options.onProgress?.(100);
  return {
    optimized: true,
    file: optimizedFile,
    originalBytes,
    optimizedBytes: optimizedFile.size,
    savingsPercent:
      originalBytes === 0
        ? 0
        : Math.max(0, ((originalBytes - optimizedFile.size) / originalBytes) * 100),
  };
}

export function formatImageSize(bytes: number): string {
  if (bytes < MB) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / MB).toFixed(1)} MB`;
}
