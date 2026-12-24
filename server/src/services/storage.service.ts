import { v2 as cloudinary } from 'cloudinary';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env.js';
import type { DetectedImageFormat } from '../utils/file-validation.js';

export interface UploadedPublicAsset {
  url: string;
  publicId: string;
  provider: 'cloudinary' | 'local';
  format: string;
}

export interface UploadedPrivateAsset {
  publicId: string;
  provider: 'cloudinary' | 'local';
  format: string;
}

const isCloudinaryConfigured =
  env.STORAGE_DRIVER === 'cloudinary' &&
  Boolean(env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET);

if (isCloudinaryConfigured) {
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

function signLocalReceipt(key: string, exp: number): string {
  return crypto
    .createHmac('sha256', env.JWT_SECRET)
    .update(`${key}:${exp}`)
    .digest('hex');
}

export function verifyLocalReceiptSignature(key: string, exp: number, sig: string): boolean {
  if (!Number.isFinite(exp) || Date.now() > exp) return false;
  if (!sig || !/^[a-f0-9]{64}$/.test(sig)) return false;
  const expected = signLocalReceipt(key, exp);
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(sig, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function safeFileSegment(input: string): string {
  return input.replace(/[^a-zA-Z0-9._-]/g, '_');
}

async function ensureDir(dir: string): Promise<void> {
  await fs.mkdir(dir, { recursive: true });
}

export async function uploadPublicImage(
  buffer: Buffer,
  format: DetectedImageFormat,
  subFolder: 'products' | 'categories' | 'banners' | 'branding' | 'payments'
): Promise<UploadedPublicAsset> {
  if (isCloudinaryConfigured) {
    return new Promise((resolve, reject) => {
      const folder = `${env.CLOUDINARY_FOLDER}/${subFolder}`;
      const stream = cloudinary.uploader.upload_stream(
        {
          folder,
          resource_type: 'image',
          type: 'upload',
          transformation: [{ quality: 'auto', fetch_format: 'auto' }],
        },
        (err, result) => {
          if (err || !result) {
            return reject(err ?? new Error('Cloudinary upload failed'));
          }
          resolve({
            url: result.secure_url,
            publicId: result.public_id,
            provider: 'cloudinary',
            format: result.format || format,
          });
        }
      );
      stream.end(buffer);
    });
  }

  // Strictly dev/test local storage fallback
  const dir = path.join(env.resolvedUploadDir, 'public', subFolder);
  await ensureDir(dir);
  const id = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}`;
  const filename = `${id}.${format}`;
  await fs.writeFile(path.join(dir, filename), buffer);
  const publicId = `local:${subFolder}/${filename}`;
  return {
    url: `/api/dev-uploads/public/${subFolder}/${filename}`,
    publicId,
    provider: 'local',
    format,
  };
}

export async function uploadPrivateReceipt(
  buffer: Buffer,
  format: DetectedImageFormat
): Promise<UploadedPrivateAsset> {
  if (isCloudinaryConfigured) {
    return new Promise((resolve, reject) => {
      const folder = `${env.CLOUDINARY_FOLDER}/private-receipts`;
      const stream = cloudinary.uploader.upload_stream(
        {
          folder,
          resource_type: 'image',
          type: 'authenticated',
          access_mode: 'authenticated',
        },
        (err, result) => {
          if (err || !result) {
            return reject(err ?? new Error('Cloudinary receipt upload failed'));
          }
          resolve({
            publicId: result.public_id,
            provider: 'cloudinary',
            format: result.format || format,
          });
        }
      );
      stream.end(buffer);
    });
  }

  // Strictly dev/test private folder (never served statically without HMAC signature)
  const dir = path.join(env.resolvedUploadDir, 'private', 'receipts');
  await ensureDir(dir);
  const id = `${Date.now()}-${crypto.randomUUID()}`;
  const filename = `${id}.${format}`;
  await fs.writeFile(path.join(dir, filename), buffer);
  return {
    publicId: filename,
    provider: 'local',
    format,
  };
}

export function getSignedReceiptUrl(publicId: string, format: string, provider: string, ttlSeconds = 600): string {
  if (provider === 'cloudinary' && isCloudinaryConfigured) {
    const expiresAt = Math.floor(Date.now() / 1000) + ttlSeconds;
    return cloudinary.utils.private_download_url(publicId, format || 'jpg', {
      resource_type: 'image',
      type: 'authenticated',
      expires_at: expiresAt,
      attachment: false,
    });
  }

  const safeKey = safeFileSegment(publicId);
  const exp = Date.now() + ttlSeconds * 1000;
  const sig = signLocalReceipt(safeKey, exp);
  return `/api/dev-uploads/receipt?key=${encodeURIComponent(safeKey)}&exp=${exp}&sig=${sig}`;
}

export async function deleteStoredAsset(
  publicId: string | null | undefined,
  deliveryType: 'upload' | 'authenticated' = 'upload'
): Promise<void> {
  if (!publicId) return;

  if (publicId.startsWith('local:')) {
    const relative = publicId.slice('local:'.length);
    const fullPath = path.resolve(env.resolvedUploadDir, 'public', relative);
    const baseDir = path.resolve(env.resolvedUploadDir, 'public');
    if (fullPath.startsWith(baseDir)) {
      await fs.unlink(fullPath).catch(() => undefined);
    }
    return;
  }

  if (isCloudinaryConfigured) {
    await cloudinary.uploader
      .destroy(publicId, { resource_type: 'image', type: deliveryType, invalidate: true })
      .catch(() => undefined);
    return;
  }

  if (deliveryType === 'authenticated') {
    const safeKey = safeFileSegment(publicId);
    const fullPath = path.resolve(env.resolvedUploadDir, 'private', 'receipts', safeKey);
    const baseDir = path.resolve(env.resolvedUploadDir, 'private', 'receipts');
    if (fullPath.startsWith(baseDir)) {
      await fs.unlink(fullPath).catch(() => undefined);
    }
  }
}

export function getActiveStorageDriver(): 'cloudinary' | 'local' {
  return isCloudinaryConfigured ? 'cloudinary' : 'local';
}
