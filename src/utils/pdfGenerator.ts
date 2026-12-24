import { PDFDocument, PageSizes } from 'pdf-lib';
import type {
  GeneratedPdf,
  MarginOption,
  PdfGenerationOptions,
  PhotoItem,
  QualityOption,
} from '../types/pdf';

const MARGIN_POINTS: Record<MarginOption, number> = {
  none: 0,
  small: 24,
  medium: 48,
};

const QUALITY_PRESETS: Record<QualityOption, { maxDim: number; jpegQuality: number }> = {
  compact: { maxDim: 1280, jpegQuality: 0.65 },
  balanced: { maxDim: 1650, jpegQuality: 0.78 },
  high: { maxDim: 2200, jpegQuality: 0.88 },
};

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function sanitizeFileName(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/\.pdf$/i, '')
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '_')
    .replace(/\s+/g, '_');
  return `${cleaned || `Document_${new Date().toISOString().slice(0, 10)}`}.pdf`;
}

export async function readImageDimensions(file: File): Promise<{ width: number; height: number }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      const dims = { width: bitmap.width, height: bitmap.height };
      bitmap.close();
      return dims;
    } catch {
      try {
        const bitmap = await createImageBitmap(file);
        const dims = { width: bitmap.width, height: bitmap.height };
        bitmap.close();
        return dims;
      } catch {
        // Fallback to HTMLImageElement
      }
    }
  }

  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to load image'));
    };
    img.src = url;
  });
}

async function decodeImageSource(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === 'function') {
    try {
      return await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch {
      return await createImageBitmap(file);
    }
  }

  return new Promise<HTMLImageElement>((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Failed to decode image'));
    };
    img.src = url;
  });
}

async function renderNormalizedJpegBytes(
  file: File,
  rotation: 0 | 90 | 180 | 270,
  qualityOption: QualityOption
): Promise<{ bytes: Uint8Array; width: number; height: number }> {
  const { maxDim, jpegQuality } = QUALITY_PRESETS[qualityOption];
  const bitmap = await decodeImageSource(file);

  const srcWidth = bitmap instanceof HTMLImageElement ? bitmap.naturalWidth : bitmap.width;
  const srcHeight = bitmap instanceof HTMLImageElement ? bitmap.naturalHeight : bitmap.height;

  const swap = rotation === 90 || rotation === 270;
  const outWidth = swap ? srcHeight : srcWidth;
  const outHeight = swap ? srcWidth : srcHeight;

  const scale = Math.min(1, maxDim / Math.max(outWidth, outHeight));
  const targetWidth = Math.max(1, Math.round(outWidth * scale));
  const targetHeight = Math.max(1, Math.round(outHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    if ('close' in bitmap && typeof bitmap.close === 'function') bitmap.close();
    throw new Error('Canvas 2D context unavailable');
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, targetWidth, targetHeight);

  ctx.save();
  ctx.translate(targetWidth / 2, targetHeight / 2);
  ctx.rotate((rotation * Math.PI) / 180);
  const drawW = swap ? targetHeight : targetWidth;
  const drawH = swap ? targetWidth : targetHeight;
  ctx.drawImage(bitmap, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();

  if ('close' in bitmap && typeof bitmap.close === 'function') {
    bitmap.close();
  }

  const jpegBlob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to encode JPEG'))),
      'image/jpeg',
      jpegQuality
    );
  });

  const arrayBuffer = await jpegBlob.arrayBuffer();
  return {
    bytes: new Uint8Array(arrayBuffer),
    width: targetWidth,
    height: targetHeight,
  };
}

export async function generatePdfFromPhotos(
  photos: PhotoItem[],
  options: PdfGenerationOptions
): Promise<GeneratedPdf> {
  if (photos.length === 0) {
    throw new Error('No photos selected');
  }

  const pdfDoc = await PDFDocument.create();
  pdfDoc.setCreator('Chobi2PDF');
  pdfDoc.setProducer('Chobi2PDF');

  const margin = options.pageSize === 'fit' ? 0 : MARGIN_POINTS[options.margin];
  const originalSizeBytes = photos.reduce((sum, photo) => sum + photo.sizeBytes, 0);

  for (const photo of photos) {
    const normalized = await renderNormalizedJpegBytes(
      photo.file,
      photo.rotation,
      options.quality
    );

    let embeddedImage;
    let imgWidth = normalized.width;
    let imgHeight = normalized.height;

    const isOriginalJpeg =
      photo.rotation === 0 &&
      (photo.file.type === 'image/jpeg' || photo.file.type === 'image/jpg');

    // Never inflate an already-tiny JPEG that is smaller than our re-encoded output
    if (isOriginalJpeg && photo.file.size < normalized.bytes.byteLength) {
      try {
        const rawBytes = new Uint8Array(await photo.file.arrayBuffer());
        embeddedImage = await pdfDoc.embedJpg(rawBytes);
        imgWidth = embeddedImage.width;
        imgHeight = embeddedImage.height;
      } catch {
        embeddedImage = await pdfDoc.embedJpg(normalized.bytes);
      }
    } else {
      embeddedImage = await pdfDoc.embedJpg(normalized.bytes);
    }

    if (options.pageSize === 'fit') {
      const maxPt = 1200;
      const fitScale = Math.min(1, maxPt / Math.max(imgWidth, imgHeight));
      const pageW = Math.max(100, imgWidth * fitScale);
      const pageH = Math.max(100, imgHeight * fitScale);
      const page = pdfDoc.addPage([pageW, pageH]);
      page.drawImage(embeddedImage, {
        x: 0,
        y: 0,
        width: pageW,
        height: pageH,
      });
    } else {
      const baseSize = options.pageSize === 'a4' ? PageSizes.A4 : PageSizes.Letter;
      const isLandscape = imgWidth > imgHeight;
      const pageW = isLandscape ? baseSize[1] : baseSize[0];
      const pageH = isLandscape ? baseSize[0] : baseSize[1];
      const page = pdfDoc.addPage([pageW, pageH]);

      const availW = Math.max(40, pageW - margin * 2);
      const availH = Math.max(40, pageH - margin * 2);
      const ratio = Math.min(availW / imgWidth, availH / imgHeight);
      const drawW = imgWidth * ratio;
      const drawH = imgHeight * ratio;

      page.drawImage(embeddedImage, {
        x: (pageW - drawW) / 2,
        y: (pageH - drawH) / 2,
        width: drawW,
        height: drawH,
      });
    }
  }

  const pdfBytes = await pdfDoc.save({ useObjectStreams: true });
  const safeBytes = new Uint8Array(pdfBytes);
  const blob = new Blob([safeBytes], { type: 'application/pdf' });
  const fileName = sanitizeFileName(options.fileName);
  const url = URL.createObjectURL(blob);
  const file = new File([blob], fileName, { type: 'application/pdf' });

  return {
    id: crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
    fileName,
    pageCount: photos.length,
    sizeBytes: blob.size,
    originalSizeBytes,
    createdAt: Date.now(),
    blob,
    url,
    file,
  };
}

export function triggerDownloadToDevice(url: string, fileName: string): void {
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = 'noopener noreferrer';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
}
