import { AppError } from './errors.js';

export type DetectedImageFormat = 'jpg' | 'png' | 'webp';

/**
 * Validates actual image magic bytes instead of trusting client MIME type or filename.
 */
export function detectImageFormat(buffer: Buffer): DetectedImageFormat | null {
  if (!buffer || buffer.length < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpg';
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return 'png';
  }

  // WebP: RIFF....WEBP
  if (
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return 'webp';
  }

  return null;
}

export function assertValidImageFile(
  file: Express.Multer.File | undefined,
  maxBytes: number,
  fieldLabelAr: string
): { buffer: Buffer; format: DetectedImageFormat; mimeType: string } {
  if (!file || !file.buffer) {
    throw new AppError(400, `يرجى إرفاق ${fieldLabelAr}`, 'FILE_REQUIRED');
  }
  if (file.size > maxBytes) {
    const maxMb = Math.round((maxBytes / (1024 * 1024)) * 10) / 10;
    throw new AppError(400, `حجم ${fieldLabelAr} يجب ألا يتجاوز ${maxMb} ميجابايت`, 'FILE_TOO_LARGE');
  }
  const format = detectImageFormat(file.buffer);
  if (!format) {
    throw new AppError(
      400,
      `صيغة ${fieldLabelAr} غير مدعومة. الصيغ المسموحة: JPG, PNG, WebP فقط.`,
      'INVALID_FILE_TYPE'
    );
  }
  const mimeType = format === 'jpg' ? 'image/jpeg' : `image/${format}`;
  return { buffer: file.buffer, format, mimeType };
}
