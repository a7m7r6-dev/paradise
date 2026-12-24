import crypto from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { loginSchema, registerSchema, verifyActivationCodeSchema } from '@paradise/shared';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import {
  clearAuthCookie,
  mapAuthUser,
  optionalAuth,
  requireAuth,
  setAuthCookie,
  signAuthToken,
} from '../middleware/auth.js';
import {
  ensureWhatsappVerificationCode,
  issueTelegramPairingCipher,
  processTelegramUpdate,
  verifyTelegramActivationCode,
  type TelegramUpdate,
} from '../services/telegram-verification.service.js';
import { AppError } from '../utils/errors.js';

export const authRouter = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'محاولات كثيرة، يرجى المحاولة لاحقاً', code: 'RATE_LIMITED' },
});

const activationLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'محاولات تفعيل كثيرة، يرجى الانتظار قليلاً', code: 'RATE_LIMITED' },
});

authRouter.post(
  '/register',
  authLimiter,
  asyncHandler(async (req, res) => {
    const input = registerSchema.parse(req.body);
    const existing = await prisma.user.findUnique({ where: { phone: input.phone } });
    if (existing) {
      throw new AppError(409, 'رقم الهاتف مسجل مسبقاً', 'PHONE_EXISTS');
    }

    const passwordHash = await bcrypt.hash(input.password, 12);
    const created = await prisma.user.create({
      data: {
        name: input.name,
        phone: input.phone,
        passwordHash,
        role: 'CUSTOMER',
        status: 'PENDING_APPROVAL',
        verificationMethod: 'NONE',
      },
      select: {
        id: true,
        name: true,
        phone: true,
        role: true,
        status: true,
        verificationMethod: true,
        verifiedAt: true,
        telegramUserId: true,
        whatsappVerificationCode: true,
        createdAt: true,
      },
    });

    // Generate both a unique WhatsApp manual-match code and an initial Telegram pairing cipher
    const [whatsappCode, telegramPairing] = await Promise.all([
      ensureWhatsappVerificationCode(created.id),
      issueTelegramPairingCipher(created.id),
    ]);

    const token = signAuthToken(created.id, created.role);
    setAuthCookie(res, token);

    res.status(201).json({
      user: mapAuthUser({ ...created, whatsappVerificationCode: whatsappCode }),
      telegramPairing,
      telegramEnabled: env.isTelegramConfigured,
      telegramBotUsername: env.TELEGRAM_BOT_USERNAME,
    });
  })
);

authRouter.post(
  '/login',
  authLimiter,
  asyncHandler(async (req, res) => {
    const input = loginSchema.parse(req.body);
    const user = await prisma.user.findUnique({ where: { phone: input.phone } });
    if (!user) {
      throw new AppError(401, 'رقم الهاتف أو كلمة المرور غير صحيحة', 'INVALID_CREDENTIALS');
    }

    const valid = await bcrypt.compare(input.password, user.passwordHash);
    if (!valid) {
      throw new AppError(401, 'رقم الهاتف أو كلمة المرور غير صحيحة', 'INVALID_CREDENTIALS');
    }

    if (user.status === 'SUSPENDED') {
      throw new AppError(403, 'تم إيقاف هذا الحساب من قبل الإدارة', 'ACCOUNT_SUSPENDED');
    }

    const whatsappCode =
      user.status === 'PENDING_APPROVAL' && !user.whatsappVerificationCode
        ? await ensureWhatsappVerificationCode(user.id)
        : user.whatsappVerificationCode;

    const token = signAuthToken(user.id, user.role);
    setAuthCookie(res, token);

    res.json({
      user: mapAuthUser({ ...user, whatsappVerificationCode: whatsappCode }),
      telegramEnabled: env.isTelegramConfigured,
      telegramBotUsername: env.TELEGRAM_BOT_USERNAME,
    });
  })
);

authRouter.post('/logout', (_req, res) => {
  clearAuthCookie(res);
  res.json({ ok: true });
});

authRouter.get('/me', optionalAuth, (req, res) => {
  const user = req.user;
  if (!user) {
    res.json({
      user: null,
      telegramEnabled: env.isTelegramConfigured,
      telegramBotUsername: env.TELEGRAM_BOT_USERNAME,
    });
    return;
  }
  res.json({
    user: mapAuthUser(user),
    telegramEnabled: env.isTelegramConfigured,
    telegramBotUsername: env.TELEGRAM_BOT_USERNAME,
  });
});

// ==================== Account Activation Endpoints ====================
authRouter.post(
  '/activation/cipher',
  activationLimiter,
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    if (user.status === 'ACTIVE' || user.role === 'ADMIN') {
      throw new AppError(400, 'حسابك مفعّل بالفعل', 'ALREADY_ACTIVE');
    }

    const telegramPairing = await issueTelegramPairingCipher(user.id);
    res.json({ telegramPairing });
  })
);

authRouter.post(
  '/activation/whatsapp-code',
  activationLimiter,
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = req.user!;
    if (user.status === 'ACTIVE' || user.role === 'ADMIN') {
      throw new AppError(400, 'حسابك مفعّل بالفعل', 'ALREADY_ACTIVE');
    }

    const regenerate = Boolean(req.body?.regenerate);
    const whatsappVerificationCode = await ensureWhatsappVerificationCode(user.id, regenerate);
    res.json({ whatsappVerificationCode });
  })
);

authRouter.post(
  '/activation/verify',
  activationLimiter,
  requireAuth,
  asyncHandler(async (req, res) => {
    const input = verifyActivationCodeSchema.parse(req.body);
    const updated = await verifyTelegramActivationCode(req.user!.id, input.code);
    res.json({ user: mapAuthUser(updated) });
  })
);

// Telegram Bot Webhook endpoint (protected by X-Telegram-Bot-Api-Secret-Token)
authRouter.post(
  '/telegram/webhook',
  asyncHandler(async (req, res) => {
    if (!env.isTelegramConfigured || env.TELEGRAM_MODE !== 'webhook') {
      res.status(404).json({ error: 'Telegram webhook is disabled' });
      return;
    }

    const secret = env.TELEGRAM_WEBHOOK_SECRET;
    if (secret) {
      const provided = req.get('x-telegram-bot-api-secret-token') ?? '';
      const a = Buffer.from(secret);
      const b = Buffer.from(provided);
      if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
        res.status(403).json({ error: 'Invalid webhook secret' });
        return;
      }
    }

    const update = (req.body ?? {}) as TelegramUpdate;
    await processTelegramUpdate(update);
    res.json({ ok: true });
  })
);
