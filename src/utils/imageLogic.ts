export const ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
] as const;

export type AllowedImageMimeType = (typeof ALLOWED_IMAGE_MIME_TYPES)[number];

export const MAX_IMAGE_BASE64_CHARS = 8 * 1024 * 1024; // ~6 MB decoded binary
export const MAX_CLIENT_IMAGE_BYTES = 12 * 1024 * 1024; // raw input before optional downscale

export const DEFAULT_PHOTO_RECOGNITION_PROMPT =
  'Is photo ko dhyan se dekho aur pehchano (recognize karo) ki ismein kya hai — agar koi object, text, jagah, document, ya safety hazard dikhe toh poori detail aur useful guidance do.';

export interface AttachedPhoto {
  id: string;
  fileName: string;
  mimeType: AllowedImageMimeType;
  base64Data: string;
  previewUrl: string;
  sizeBytes: number;
}

export interface SanitizedImagePayload {
  mimeType: AllowedImageMimeType;
  data: string;
}

export function isAllowedImageMimeType(mime: unknown): mime is AllowedImageMimeType {
  return (
    typeof mime === 'string' &&
    (ALLOWED_IMAGE_MIME_TYPES as readonly string[]).includes(mime.toLowerCase().trim())
  );
}

export function extractBase64FromDataUrl(
  dataUrl: string,
): { mimeType: string; base64: string } | null {
  if (typeof dataUrl !== 'string') return null;
  const match = dataUrl.trim().match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) return null;
  return {
    mimeType: match[1].toLowerCase(),
    base64: match[2].replace(/\s+/g, ''),
  };
}

export function sanitizeAttachedImageInput(
  raw: unknown,
): { ok: true; image: SanitizedImagePayload | null } | { ok: false; error: string } {
  if (raw === undefined || raw === null) {
    return { ok: true, image: null };
  }
  if (typeof raw !== 'object') {
    return { ok: false, error: 'Invalid image payload format.' };
  }

  const obj = raw as { mimeType?: unknown; data?: unknown; dataUrl?: unknown };
  let resolvedMime = typeof obj.mimeType === 'string' ? obj.mimeType.toLowerCase().trim() : '';
  let resolvedData = typeof obj.data === 'string' ? obj.data.trim() : '';

  if (!resolvedData && typeof obj.dataUrl === 'string') {
    const parsed = extractBase64FromDataUrl(obj.dataUrl);
    if (parsed) {
      resolvedMime = resolvedMime || parsed.mimeType;
      resolvedData = parsed.base64;
    }
  } else if (resolvedData.startsWith('data:')) {
    const parsed = extractBase64FromDataUrl(resolvedData);
    if (!parsed) {
      return { ok: false, error: 'Invalid base64 image data URL.' };
    }
    resolvedMime = resolvedMime || parsed.mimeType;
    resolvedData = parsed.base64;
  }

  if (resolvedMime === 'image/jpg') {
    resolvedMime = 'image/jpeg';
  }

  if (!isAllowedImageMimeType(resolvedMime)) {
    return {
      ok: false,
      error: 'Unsupported photo format. Please attach a JPG, PNG, WebP, or GIF image.',
    };
  }

  const cleanedBase64 = resolvedData.replace(/\s+/g, '');
  if (
    cleanedBase64.length < 16 ||
    cleanedBase64.length > MAX_IMAGE_BASE64_CHARS ||
    !/^[A-Za-z0-9+/]+={0,2}$/.test(cleanedBase64)
  ) {
    return {
      ok: false,
      error: 'Attached photo is invalid or exceeds the 6 MB upload limit.',
    };
  }

  return {
    ok: true,
    image: {
      mimeType: resolvedMime,
      data: cleanedBase64,
    },
  };
}

export function formatImageSizeLabel(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export async function preparePhotoFileForUpload(file: File): Promise<AttachedPhoto> {
  if (!file || !file.type.startsWith('image/')) {
    throw new Error('Please choose a valid image file (JPG, PNG, WebP, or GIF).');
  }
  if (file.size > MAX_CLIENT_IMAGE_BYTES) {
    throw new Error('Photo file is too large (max 12 MB). Please pick a smaller image.');
  }

  const normalizedType =
    file.type.toLowerCase() === 'image/jpg' ? 'image/jpeg' : file.type.toLowerCase();

  // Preserve animated GIFs directly if within limit; otherwise convert/resize large photos via canvas
  if (normalizedType === 'image/gif') {
    const dataUrl = await readFileAsDataUrl(file);
    const parsed = extractBase64FromDataUrl(dataUrl);
    if (!parsed || parsed.base64.length > MAX_IMAGE_BASE64_CHARS) {
      throw new Error('GIF file is too large. Please keep GIFs under 5 MB.');
    }
    return {
      id: `img-${Date.now()}`,
      fileName: file.name || 'photo.gif',
      mimeType: 'image/gif',
      base64Data: parsed.base64,
      previewUrl: dataUrl,
      sizeBytes: file.size,
    };
  }

  const rawDataUrl = await readFileAsDataUrl(file);
  const loaded = await loadImageDimensions(rawDataUrl);
  const maxDimension = 1280;
  const needsResize =
    loaded.width > maxDimension ||
    loaded.height > maxDimension ||
    !isAllowedImageMimeType(normalizedType) ||
    file.size > 1.5 * 1024 * 1024;

  if (!needsResize && isAllowedImageMimeType(normalizedType)) {
    const parsed = extractBase64FromDataUrl(rawDataUrl);
    if (parsed && parsed.base64.length <= MAX_IMAGE_BASE64_CHARS) {
      return {
        id: `img-${Date.now()}`,
        fileName: file.name || 'photo.jpg',
        mimeType: normalizedType,
        base64Data: parsed.base64,
        previewUrl: rawDataUrl,
        sizeBytes: file.size,
      };
    }
  }

  const scale = Math.min(1, maxDimension / Math.max(loaded.width, loaded.height, 1));
  const targetWidth = Math.max(1, Math.round(loaded.width * scale));
  const targetHeight = Math.max(1, Math.round(loaded.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetWidth;
  canvas.height = targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to process photo in this browser.');
  }
  ctx.drawImage(loaded.img, 0, 0, targetWidth, targetHeight);

  const outputMime: AllowedImageMimeType =
    normalizedType === 'image/png' && file.size < 2 * 1024 * 1024
      ? 'image/png'
      : 'image/jpeg';
  const compressedDataUrl = canvas.toDataURL(outputMime, 0.85);
  const parsedCompressed = extractBase64FromDataUrl(compressedDataUrl);
  if (!parsedCompressed || parsedCompressed.base64.length > MAX_IMAGE_BASE64_CHARS) {
    throw new Error('Processed photo exceeds upload limit. Please try a smaller image.');
  }

  return {
    id: `img-${Date.now()}`,
    fileName: file.name || (outputMime === 'image/png' ? 'photo.png' : 'photo.jpg'),
    mimeType: outputMime,
    base64Data: parsedCompressed.base64,
    previewUrl: compressedDataUrl,
    sizeBytes: Math.round((parsedCompressed.base64.length * 3) / 4),
  };
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read photo file.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read photo file.'));
    reader.readAsDataURL(file);
  });
}

function loadImageDimensions(
  dataUrl: string,
): Promise<{ img: HTMLImageElement; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      resolve({
        img,
        width: img.naturalWidth || img.width || 1,
        height: img.naturalHeight || img.height || 1,
      });
    };
    img.onerror = () => reject(new Error('Could not decode attached image.'));
    img.src = dataUrl;
  });
}
