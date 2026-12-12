/**
 * Image downscale/compress helpers for AI uploads.
 *
 * Local (camera/file) photos are typically multi-megapixel. Sending the
 * full-resolution base64 to the Gemini vision pipeline is slow and wastes
 * token budget without improving identification accuracy. We downscale to a
 * max dimension and re-encode as JPEG (quality ~0.85) BEFORE sending, so the
 * payload is smaller and the AI request starts faster — without harming
 * orchid identification (flowers/roots remain clearly legible at this size).
 */

/** Max edge (px) for the image sent to the vision model. */
const MAX_DIMENSION = 1280;

/** JPEG re-encode quality (0..1). */
const JPEG_QUALITY = 0.85;

/**
 * Downscale + compress an uploaded File into a JPEG `data:` URL.
 * Falls back to a plain FileReader data URL if the target cannot be decoded
 * (corrupt/unsupported image) so the upload flow never breaks.
 */
/**
 * Prepare an AI Doctor upload as a predictable JPEG payload.
 * Always re-encodes (including already-small images) so HEIC/WebP/PNG inputs
 * are normalized and five-photo consultations stay below the proxy payload cap.
 * Unlike the general-purpose helper, this fails clearly instead of forwarding
 * an unsupported original format under a false image/jpeg MIME type.
 */
export async function prepareDoctorImageFile(file: File): Promise<string> {
  const knownImage = file.type.startsWith('image/') || /\\.(heic|heif|jpe?g|png|webp)$/i.test(file.name);
  if (!knownImage) throw new Error('Unsupported image format');

  const dataUrl = await readFileAsDataURL(file);
  const img = await loadImage(dataUrl);
  const { width, height } = img;
  if (!width || !height) throw new Error('Image dimensions are unavailable');

  const scale = Math.min(1, MAX_DIMENSION / Math.max(width, height));
  const targetW = Math.max(1, Math.round(width * scale));
  const targetH = Math.max(1, Math.round(height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Image conversion is unavailable');

  // Flatten transparency onto white before JPEG encoding.
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetW, targetH);
  ctx.drawImage(img, 0, 0, targetW, targetH);
  const jpeg = canvas.toDataURL('image/jpeg', 0.78);
  if (!jpeg.startsWith('data:image/jpeg;base64,')) {
    throw new Error('Image conversion failed');
  }
  return jpeg;
}

export async function compressImageFile(file: File): Promise<string> {
  try {
    const dataUrl = await readFileAsDataURL(file);
    return await compressDataUrl(dataUrl);
  } catch {
    return readFileAsDataURL(file);
  }
}

/**
 * Downscale + compress an existing `data:` URL (image/*) into a JPEG data URL.
 * If the image is already small enough, it is returned unchanged (no re-encode).
 * Never throws: on any failure the original is returned untouched.
 */
export async function compressDataUrl(dataUrl: string): Promise<string> {
  if (!dataUrl || !dataUrl.startsWith('data:image/')) return dataUrl;

  try {
    const img = await loadImage(dataUrl);
    const { width, height } = img;

    // Already within budget — avoid an unnecessary re-encode.
    if (width <= MAX_DIMENSION && height <= MAX_DIMENSION) {
      return dataUrl;
    }

    const scale = Math.min(1, MAX_DIMENSION / Math.max(width, height));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return dataUrl;

    ctx.drawImage(img, 0, 0, targetW, targetH);
    return canvas.toDataURL('image/jpeg', JPEG_QUALITY);
  } catch {
    return dataUrl;
  }
}

function readFileAsDataURL(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Image decode failed'));
    img.src = src;
  });
}
