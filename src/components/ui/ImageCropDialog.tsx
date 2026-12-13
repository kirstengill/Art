import React, {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Crop, Loader2, RotateCcw, RotateCw, X, ZoomIn, ZoomOut } from 'lucide-react';
import {
  formatImageSize,
  MAX_IMAGE_SOURCE_BYTES,
  optimizeImage,
  type OptimizedImage,
} from '../../services/imageOptimization';

/**
 * Built-in Louvre Singa image cropping editor.
 *
 * Opens whenever a member selects an image on their device (artwork uploads,
 * community post images, profile pictures, class thumbnails). The user can
 * pan, zoom, and rotate (90° steps) inside a framing viewport, choose a
 * suitable output format (original aspect, square, portrait, landscape), and
 * preview the framed result before anything is uploaded.
 *
 * Crops are encoded locally and optimised before being passed to an uploader.
 */

interface CropFormatOption {
  id: string;
  label: string;
  /** Width / height ratio, or null for the image's own aspect ("Original / Fit"). */
  ratio: number | null;
}

const CROP_FORMAT_OPTIONS: CropFormatOption[] = [
  { id: 'original', label: 'Original', ratio: null },
  { id: 'square', label: 'Square', ratio: 1 },
  { id: 'portrait', label: 'Portrait', ratio: 4 / 5 },
  { id: 'landscape', label: 'Landscape', ratio: 16 / 9 },
];

interface CropApplyResult {
  image: OptimizedImage;
}

const MAX_OUTPUT_EDGE = 4096;
const ENCODE_QUALITY = 0.92;
const MAX_ZOOM = 4;

interface ImageCropDialogProps {
  file: File;
  /** Aspect formats offered to the user. Defaults to the standard set. */
  formatOptions?: CropFormatOption[];
  /** Format selected when the dialog opens. */
  defaultFormatId?: string;
  /** Render a circular mask (profile pictures). */
  circular?: boolean;
  title?: string;
  onCancel: () => void;
  /** Receives an optimised image while retaining the original proportions. */
  onUseOriginal: (result: CropApplyResult) => void;
  /** Receives the locally cropped and optimised image. */
  onApply: (result: CropApplyResult) => void;
}

interface PointerState {
  id: number;
  startX: number;
  startY: number;
  baseOffsetX: number;
  baseOffsetY: number;
}

export const ImageCropDialog: React.FC<ImageCropDialogProps> = ({
  file,
  formatOptions = CROP_FORMAT_OPTIONS,
  defaultFormatId = 'original',
  circular = false,
  title = 'Frame your image',
  onCancel,
  onUseOriginal,
  onApply,
}) => {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [image, setImage] = useState<HTMLImageElement | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [formatId, setFormatId] = useState(defaultFormatId);
  const [rotation, setRotation] = useState(0); // 0-3 quarter turns
  const [zoom, setZoom] = useState(1); // multiplier on top of the base scale
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [encoding, setEncoding] = useState(false);
  const [processingProgress, setProcessingProgress] = useState(0);
  const [previewing, setPreviewing] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const processingController = useRef<AbortController | null>(null);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const pointers = useRef(new Map<number, PointerState>());
  const pinchBase = useRef<{ distance: number; zoom: number } | null>(null);

  useEffect(() => {
    if (!previewUrl) return;
    return () => URL.revokeObjectURL(previewUrl);
  }, [previewUrl]);

  // Load the selected file.
  useEffect(() => {
    setImage(null);
    setImageUrl(null);
    if (file.size > MAX_IMAGE_SOURCE_BYTES) {
      setError('Images must be 150 MB or smaller to process safely in this browser.');
      return;
    }
    const objectUrl = URL.createObjectURL(file);
    const element = new Image();
    element.onload = () => {
      setImageUrl(objectUrl);
      setImage(element);
      setError(null);
    };
    element.onerror = () => {
      setError('This file could not be opened as an image.');
      URL.revokeObjectURL(objectUrl);
    };
    element.src = objectUrl;
    return () => {
      element.onload = null;
      element.onerror = null;
      URL.revokeObjectURL(objectUrl);
    };
  }, [file]);

  const rotatedDimensions = useMemo(() => {
    if (!image) return null;
    const natural = rotation % 2 === 0
      ? { width: image.naturalWidth, height: image.naturalHeight }
      : { width: image.naturalHeight, height: image.naturalWidth };
    return natural;
  }, [image, rotation]);

  const activeFormat = formatOptions.find((option) => option.id === formatId) ?? formatOptions[0];

  // Size the framing viewport from its container so it works on mobile widths.
  useLayoutEffect(() => {
    const node = viewportRef.current;
    if (!node || !rotatedDimensions) return;
    const measure = () => {
      const availableWidth = Math.min(node.clientWidth || 320, 560);
      const maxHeight = Math.max(240, Math.min(window.innerHeight * 0.52, 430));
      const ratio = activeFormat?.ratio ?? rotatedDimensions.width / rotatedDimensions.height;
      let width = availableWidth;
      let height = width / ratio;
      if (height > maxHeight) {
        height = maxHeight;
        width = height * ratio;
      }
      setViewport({ width: Math.round(width), height: Math.round(height) });
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [activeFormat, rotatedDimensions]);

  // Scale maths: the base scale keeps the (rotated) image covering the viewport;
  // zoom multiplies on top of it. "Original / Fit" starts showing the whole image.
  const scales = useMemo(() => {
    if (!viewport.width || !viewport.height || !rotatedDimensions) return null;
    const { width: rw, height: rh } = rotatedDimensions;
    const coverScale = Math.max(viewport.width / rw, viewport.height / rh);
    const fitScale = Math.min(viewport.width / rw, viewport.height / rh);
    const isFitStart = !activeFormat?.ratio;
    return { coverScale, fitScale, base: isFitStart ? fitScale : coverScale };
  }, [viewport, rotatedDimensions, activeFormat]);

  const maxOffset = useMemo(() => {
    if (!scales || !rotatedDimensions) return { x: 0, y: 0 };
    const scale = scales.base * zoom;
    return {
      x: Math.max(0, (rotatedDimensions.width * scale - viewport.width) / 2),
      y: Math.max(0, (rotatedDimensions.height * scale - viewport.height) / 2),
    };
  }, [scales, rotatedDimensions, zoom, viewport]);

  // Reset framing when the format or rotation changes.
  useEffect(() => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setPreviewing(false);
    setPreviewUrl(null);
  }, [formatId, rotation, file]);

  const clampOffset = useCallback(
    (next: { x: number; y: number }) => {
      setOffset({
        x: Math.min(maxOffset.x, Math.max(-maxOffset.x, next.x)),
        y: Math.min(maxOffset.y, Math.max(-maxOffset.y, next.y)),
      });
    },
    [maxOffset]
  );

  useEffect(() => {
    clampOffset(offset);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clampOffset]);

  const changeZoom = (nextZoom: number) => {
    const clamped = Math.min(MAX_ZOOM, Math.max(1, nextZoom));
    setZoom(clamped);
  };

  const nudgeZoom = (direction: 1 | -1) => {
    changeZoom(zoom * (direction > 0 ? 1.2 : 1 / 1.2));
  };

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!image || previewing) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, {
      id: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      baseOffsetX: offset.x,
      baseOffsetY: offset.y,
    });
    if (pointers.current.size === 1) setDragging(true);
    if (pointers.current.size === 2) {
      const [first, second] = [...pointers.current.values()];
      pinchBase.current = {
        distance: Math.hypot(first.startX - second.startX, first.startY - second.startY),
        zoom,
      };
    }
  };

  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const pointer = pointers.current.get(event.pointerId);
    if (!pointer) return;
    if (pointers.current.size === 2 && pinchBase.current) {
      pointer.startX = event.clientX;
      pointer.startY = event.clientY;
      const [first, second] = [...pointers.current.values()];
      const distance = Math.hypot(first.startX - second.startX, first.startY - second.startY);
      if (distance > 0) changeZoom(pinchBase.current.zoom * (distance / pinchBase.current.distance));
      return;
    }
    if (pointers.current.size === 1) {
      clampOffset({
        x: pointer.baseOffsetX + (event.clientX - pointer.startX),
        y: pointer.baseOffsetY + (event.clientY - pointer.startY),
      });
    }
  };

  const endPointer = (event: React.PointerEvent<HTMLDivElement>) => {
    pointers.current.delete(event.pointerId);
    if (pointers.current.size < 2) pinchBase.current = null;
    if (pointers.current.size === 0) setDragging(false);
  };

  const onWheel = (event: React.WheelEvent<HTMLDivElement>) => {
    if (!image || previewing) return;
    event.preventDefault();
    nudgeZoom(event.deltaY < 0 ? 1 : -1);
  };

  const renderCropToCanvas = useCallback((): HTMLCanvasElement | null => {
    if (!image || !scales) return null;
    const scale = scales.base * zoom;
    const cropWidth = Math.min(MAX_OUTPUT_EDGE, Math.round(viewport.width / scale));
    const cropHeight = Math.min(MAX_OUTPUT_EDGE, Math.round(viewport.height / scale));
    if (cropWidth < 1 || cropHeight < 1) return null;

    const canvas = document.createElement('canvas');
    canvas.width = cropWidth;
    canvas.height = cropHeight;
    const context = canvas.getContext('2d');
    if (!context) return null;
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, cropWidth, cropHeight);

    const outputPerDisplay = cropWidth / viewport.width;
    const drawWidth = rotatedDimensions!.width * scale * outputPerDisplay;
    const drawHeight = rotatedDimensions!.height * scale * outputPerDisplay;

    context.translate(cropWidth / 2, cropHeight / 2);
    context.rotate((rotation * Math.PI) / 2);
    context.drawImage(
      image,
      -(drawWidth / 2) + offset.x * outputPerDisplay,
      -(drawHeight / 2) + offset.y * outputPerDisplay,
      drawWidth,
      drawHeight
    );
    return canvas;
  }, [image, scales, zoom, viewport, rotation, offset, rotatedDimensions]);

  const pickMimeType = (source: string): string =>
    ['image/png', 'image/webp'].includes(source) ? source : 'image/jpeg';

  const handleTogglePreview = async () => {
    if (previewing) {
      setPreviewing(false);
      setPreviewUrl(null);
      return;
    }
    const canvas = renderCropToCanvas();
    if (!canvas) {
      setError('Unable to prepare the preview, please try again.');
      return;
    }
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, pickMimeType(file.type), ENCODE_QUALITY)
      );
      if (!blob) throw new Error('Unable to prepare the preview, please try again.');
      setPreviewUrl(URL.createObjectURL(blob));
      setPreviewing(true);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to prepare the preview.');
    }
  };

  const processImage = async (
    source: File,
    callback: (result: CropApplyResult) => void
  ) => {
    const controller = new AbortController();
    processingController.current = controller;
    setEncoding(true);
    setProcessingProgress(0);
    setError(null);
    try {
      const image = await optimizeImage(source, {
        signal: controller.signal,
        originalSizeBytes: file.size,
        onProgress: setProcessingProgress,
      });
      callback({ image });
    } catch (reason) {
      if (controller.signal.aborted) return;
      setError(reason instanceof Error ? reason.message : 'Unable to apply the crop.');
    } finally {
      processingController.current = null;
      setEncoding(false);
    }
  };

  const handleApply = async () => {
    if (!image) return;
    const canvas = renderCropToCanvas();
    if (!canvas) {
      setError('Unable to process the crop, please try again.');
      return;
    }
    const mimeType = pickMimeType(file.type);
    try {
      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, mimeType, ENCODE_QUALITY)
      );
      if (!blob) throw new Error('Unable to encode the cropped image. Please try again.');
      const extension = mimeType === 'image/jpeg' ? 'jpg' : mimeType.split('/')[1];
      const baseName = file.name.replace(/\.[^.]+$/, '') || 'image';
      const croppedFile = new File([blob], `${baseName}.${extension}`, {
        type: mimeType,
        lastModified: file.lastModified,
      });
      await processImage(croppedFile, onApply);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to apply the crop.');
    }
  };

  const handleUseOriginal = async () => {
    await processImage(file, onUseOriginal);
  };

  const handleCancel = () => {
    processingController.current?.abort();
    onCancel();
  };

  const imageStyle: React.CSSProperties = image
    ? {
        width: rotation % 2 === 0 ? image.naturalWidth : image.naturalHeight,
        height: rotation % 2 === 0 ? image.naturalHeight : image.naturalWidth,
        transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px)) rotate(${rotation * 90}deg) scale(${(scales?.base ?? 1) * zoom})`,
      }
    : {};

  return (
    <div
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/80 backdrop-blur-sm sm:items-center sm:p-4"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) handleCancel();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="image-crop-title"
        className="flex max-h-[96dvh] w-full max-w-xl flex-col overflow-hidden rounded-t-2xl bg-[#faf8f3] text-[#141312] shadow-2xl sm:rounded-2xl"
      >
        <header className="flex items-center justify-between gap-3 border-b border-[#E6DFD3] px-5 py-4">
          <div className="flex items-center gap-2.5">
            <Crop className="h-4 w-4 text-[#a6813b]" />
            <h2 id="image-crop-title" className="font-serif text-lg">{title}</h2>
          </div>
          <button
            type="button"
            onClick={handleCancel}
            aria-label="Cancel cropping"
            className="rounded-lg border border-[#E0D8C8] p-1.5 text-[#655d50] hover:border-[#B38B40] hover:text-[#141312]"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {error && (
            <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800">
              {error}
            </p>
          )}

          {!image && !error && (
            <p role="status" className="flex items-center justify-center gap-2 py-12 text-sm text-[#655d50]">
              <Loader2 className="h-4 w-4 animate-spin" /> Preparing image…
            </p>
          )}

          {image && (
            <>
              <div className="flex flex-wrap gap-2">
                {formatOptions.map((option) => (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={formatId === option.id}
                    onClick={() => setFormatId(option.id)}
                    className={`rounded-full border px-3.5 py-1.5 text-xs transition-colors ${
                      formatId === option.id
                        ? 'border-[#B38B40] bg-[#B38B40] text-white'
                        : 'border-[#E0D8C8] bg-white text-[#655d50] hover:border-[#B38B40]'
                    }`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>

              <div
                ref={viewportRef}
                className="mx-auto flex items-center justify-center"
              >
                <div
                  className={`relative touch-none select-none overflow-hidden bg-[#211f1a] ${
                    circular ? 'rounded-full' : 'rounded-xl'
                  } ${dragging ? 'cursor-grabbing' : 'cursor-grab'}`}
                  style={{ width: viewport.width, height: viewport.height }}
                  onPointerDown={onPointerDown}
                  onPointerMove={onPointerMove}
                  onPointerUp={endPointer}
                  onPointerCancel={endPointer}
                  onWheel={onWheel}
                >
                  {imageUrl && (
                    <img
                      src={imageUrl}
                      alt="Crop framing preview"
                      draggable={false}
                      className="pointer-events-none absolute left-1/2 top-1/2 max-w-none"
                      style={imageStyle}
                    />
                  )}
                  {previewUrl && (
                    <img
                      src={previewUrl}
                      alt="Final cropped result preview"
                      draggable={false}
                      className="pointer-events-none absolute inset-0 h-full w-full"
                    />
                  )}
                  {circular && (
                    <div className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-white/45 ring-inset" />
                  )}
                </div>
              </div>

              <div className="flex items-center justify-center gap-3 rounded-xl border border-[#E6DFD3] bg-white px-4 py-3">
                <button
                  type="button"
                  onClick={() => nudgeZoom(-1)}
                  aria-label="Zoom out"
                  className="rounded-lg border border-[#E0D8C8] p-2 text-[#655d50] hover:border-[#B38B40] hover:text-[#141312]"
                >
                  <ZoomOut className="h-4 w-4" />
                </button>
                <input
                  type="range"
                  min={1}
                  max={MAX_ZOOM}
                  step={0.01}
                  value={zoom}
                  onChange={(event) => changeZoom(Number(event.target.value))}
                  aria-label="Zoom"
                  className="h-1.5 flex-1 accent-[#B38B40]"
                />
                <button
                  type="button"
                  onClick={() => nudgeZoom(1)}
                  aria-label="Zoom in"
                  className="rounded-lg border border-[#E0D8C8] p-2 text-[#655d50] hover:border-[#B38B40] hover:text-[#141312]"
                >
                  <ZoomIn className="h-4 w-4" />
                </button>
                <span className="hidden w-12 text-center text-[11px] tabular-nums text-[#655d50] sm:block">
                  {Math.round(zoom * 100)}%
                </span>
              </div>

              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setRotation((value) => (value + 3) % 4)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E0D8C8] bg-white px-3 py-2 text-xs text-[#3B352F] hover:border-[#B38B40]"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Rotate left
                </button>
                <button
                  type="button"
                  onClick={() => setRotation((value) => (value + 1) % 4)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-[#E0D8C8] bg-white px-3 py-2 text-xs text-[#3B352F] hover:border-[#B38B40]"
                >
                  <RotateCw className="h-3.5 w-3.5" /> Rotate right
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRotation(0);
                    setZoom(1);
                    setOffset({ x: 0, y: 0 });
                  }}
                  className="rounded-lg border border-[#E0D8C8] bg-white px-3 py-2 text-xs text-[#3B352F] hover:border-[#B38B40]"
                >
                  Reset
                </button>
                <button
                  type="button"
                  onClick={() => void handleTogglePreview()}
                  aria-pressed={previewing}
                  className="rounded-lg border border-[#E0D8C8] bg-white px-3 py-2 text-xs text-[#3B352F] hover:border-[#B38B40]"
                >
                  {previewing ? 'Back to framing' : 'Preview result'}
                </button>
              </div>

              <p className="text-center text-[11px] leading-5 text-[#8a8073]">
                Drag to move, pinch or use the slider to zoom. Nothing is cropped until you
                apply — choose <strong>Original</strong> to keep the complete artwork with its
                edges and signature.
              </p>
            </>
          )}
        </div>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E6DFD3] px-5 py-4">
          <button
            type="button"
            onClick={() => void handleUseOriginal()}
            disabled={encoding || !image}
            className="text-xs font-medium text-[#6b6456] underline underline-offset-4 hover:text-[#141312] disabled:opacity-50"
          >
            Use original image
          </button>
          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={handleCancel}
              className="rounded-xl border border-[#E0D8C8] px-4 py-2.5 text-xs font-medium text-[#3B352F] hover:border-[#B38B40] disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => void handleApply()}
              disabled={encoding || !image}
              className="inline-flex items-center gap-2 rounded-xl bg-[#B38B40] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#C69D4E] disabled:opacity-50"
            >
              {encoding && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {encoding ? `Optimising… ${processingProgress}%` : 'Apply Crop'}
            </button>
          </div>
        </footer>
        {encoding && (
          <p role="status" className="border-t border-[#E6DFD3] px-5 py-3 text-center text-xs text-[#6b6456]">
            Optimising {formatImageSize(file.size)} locally. The original image is not uploaded.
          </p>
        )}
      </section>
    </div>
  );
};
