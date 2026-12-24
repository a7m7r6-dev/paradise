import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Load root .env if present, then server/.env override
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
  CLIENT_ORIGIN: z.string().default('http://localhost:5173'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL is required'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 characters'),
  JWT_EXPIRES_IN: z.string().default('7d'),
  COOKIE_SAMESITE: z.enum(['lax', 'strict', 'none']).default('lax'),
  COOKIE_SECURE: z
    .string()
    .optional()
    .transform((v) => v === 'true'),
  STORAGE_DRIVER: z.enum(['cloudinary', 'local']).default('local'),
  LOCAL_UPLOAD_DIR: z.string().default('./uploads'),
  CLOUDINARY_CLOUD_NAME: z.string().optional().default(''),
  CLOUDINARY_API_KEY: z.string().optional().default(''),
  CLOUDINARY_API_SECRET: z.string().optional().default(''),
  CLOUDINARY_FOLDER: z.string().default('paradise-store'),
  ADMIN_SEED_NAME: z.string().default('مدير متجر بارادايس'),
  ADMIN_SEED_PHONE: z.string().default('+967770000000'),
  ADMIN_SEED_PASSWORD: z.string().default('ChangeMe123!'),
  TELEGRAM_BOT_TOKEN: z.string().optional().default(''),
  TELEGRAM_BOT_USERNAME: z.string().optional().default(''),
  TELEGRAM_MODE: z.enum(['disabled', 'polling', 'webhook']).default('disabled'),
  TELEGRAM_WEBHOOK_SECRET: z.string().optional().default(''),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment variables:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

const envData = parsed.data;

if (envData.NODE_ENV === 'production') {
  if (envData.STORAGE_DRIVER !== 'cloudinary') {
    throw new Error('Production requires STORAGE_DRIVER=cloudinary (local storage is dev-only).');
  }
  if (!envData.CLOUDINARY_CLOUD_NAME || !envData.CLOUDINARY_API_KEY || !envData.CLOUDINARY_API_SECRET) {
    throw new Error('Missing Cloudinary credentials in production environment.');
  }
  if (envData.COOKIE_SAMESITE === 'none' && !envData.COOKIE_SECURE) {
    throw new Error('COOKIE_SAMESITE=none requires COOKIE_SECURE=true.');
  }
  if (envData.TELEGRAM_MODE === 'webhook' && !envData.TELEGRAM_WEBHOOK_SECRET) {
    throw new Error('TELEGRAM_MODE=webhook requires TELEGRAM_WEBHOOK_SECRET in production.');
  }
}

const cleanTelegramBotUsername = envData.TELEGRAM_BOT_USERNAME.trim().replace(/^@+/, '');

export const env = {
  ...envData,
  TELEGRAM_BOT_USERNAME: cleanTelegramBotUsername,
  isTelegramConfigured: Boolean(envData.TELEGRAM_BOT_TOKEN.trim() && envData.TELEGRAM_MODE !== 'disabled'),
  allowedOrigins: envData.CLIENT_ORIGIN.split(',')
    .map((o) => o.trim())
    .filter(Boolean),
  resolvedUploadDir: path.isAbsolute(envData.LOCAL_UPLOAD_DIR)
    ? envData.LOCAL_UPLOAD_DIR
    : path.resolve(__dirname, '../../', envData.LOCAL_UPLOAD_DIR),
};
