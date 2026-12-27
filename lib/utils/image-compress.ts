/**
 * Browser-only helper that down-scales and re-encodes large user photos
 * before we send them to OCR endpoints.
 *
 * Why this exists:
 *   - iPhones produce 3-8 MB HEIC/JPEG photos. Sent inline as base64 they
 *     overflow Vercel's 4.5 MB function body limit (see `MAX_BASE64_IMAGE_BYTES`).
 *   - Vision-capable LLMs (OpenAI / Anthropic) don't gain accuracy from
 *     anything larger than ~2K on the long edge, so down-scaling is free.
 *   - Safari/WebKit decodes HEIC into a canvas, so this also doubles as a
 *     HEIC → JPEG converter for the OCR providers that reject HEIC.
 *
 * Falls back to the original `File` whenever decoding fails, so the upload
 * flow never breaks because of compression.
 */

export interface CompressImageOptions {
  /** Longest-edge cap in pixels. Default: 2048 (good enough for OCR). */
  maxDimension?: number;
  /** JPEG quality [0..1]. Default: 0.85. */
  quality?: number;
  /** Skip compression entirely if the source is already this small. */
  skipBelowBytes?: number;
}

const DEFAULTS: Required<CompressImageOptions> = {
  maxDimension: 2048,
  quality: 0.85,
  skipBelowBytes: 800 * 1024,
};

export async function compressImageForUpload(
  file: File,
  options: CompressImageOptions = {}
): Promise<File> {
  if (typeof window === "undefined") return file;
  if (!file.type.startsWith("image/")) return file;

  const opts = { ...DEFAULTS, ...options };
  if (file.size <= opts.skipBelowBytes) return file;

  try {
    const bitmap = await loadBitmap(file);
    const { width, height } = scaleDimensions(bitmap.width, bitmap.height, opts.maxDimension);

    if (width === bitmap.width && height === bitmap.height && file.type === "image/jpeg") {
      releaseBitmap(bitmap);
      return file;
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      releaseBitmap(bitmap);
      return file;
    }
    ctx.drawImage(bitmap as CanvasImageSource, 0, 0, width, height);
    releaseBitmap(bitmap);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", opts.quality)
    );
    if (!blob || blob.size === 0) return file;

    // If compression somehow produced a larger file, keep the original.
    if (blob.size >= file.size) return file;

    const renamedName = file.name.replace(/\.[^.]+$/, "") + ".jpg";
    return new File([blob], renamedName, { type: "image/jpeg", lastModified: Date.now() });
  } catch {
    return file;
  }
}

type DecodedBitmap = ImageBitmap | HTMLImageElement;

async function loadBitmap(file: File): Promise<DecodedBitmap> {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file);
    } catch {
      // Some browsers (notably Safari with HEIC) reject createImageBitmap
      // but still decode through an <img> element. Fall through.
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.decoding = "async";
    img.src = url;
    if (typeof img.decode === "function") {
      await img.decode();
    } else {
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("Image load failed"));
      });
    }
    return img;
  } finally {
    URL.revokeObjectURL(url);
  }
}

function releaseBitmap(bitmap: DecodedBitmap) {
  if ("close" in bitmap && typeof bitmap.close === "function") {
    bitmap.close();
  }
}

function scaleDimensions(srcW: number, srcH: number, maxDim: number) {
  if (srcW <= maxDim && srcH <= maxDim) return { width: srcW, height: srcH };
  const ratio = srcW > srcH ? maxDim / srcW : maxDim / srcH;
  return {
    width: Math.round(srcW * ratio),
    height: Math.round(srcH * ratio),
  };
}
