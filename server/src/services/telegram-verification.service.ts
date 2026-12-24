import crypto from 'node:crypto';
import { Prisma } from '@prisma/client';
import { normalizePhoneNumber, type TelegramPairingCipherDTO } from '@paradise/shared';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/errors.js';

const CODE_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const CIPHER_TTL_MS = 15 * 60 * 1000; // 15 minutes
const OTP_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_OTP_ATTEMPTS = 5;

function randomFromAlphabet(length: number): string {
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += CODE_ALPHABET[crypto.randomInt(0, CODE_ALPHABET.length)];
  }
  return out;
}

export function normalizeCipherInput(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '');
}

export function hmacVerificationHash(purpose: 'cipher' | 'otp', value: string): string {
  const normalized = purpose === 'cipher' ? normalizeCipherInput(value) : value.trim();
  return crypto
    .createHmac('sha256', `${env.JWT_SECRET}:verify:${purpose}`)
    .update(normalized)
    .digest('hex');
}

function safeHexEqual(aHex: string, bHex: string): boolean {
  if (!/^[a-f0-9]{64}$/.test(aHex) || !/^[a-f0-9]{64}$/.test(bHex)) return false;
  const a = Buffer.from(aHex, 'hex');
  const b = Buffer.from(bHex, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/**
 * Generates or returns the user's unique human-readable WhatsApp verification code (WA-XXXXXX).
 */
export async function ensureWhatsappVerificationCode(
  userId: string,
  forceRegenerate = false
): Promise<string> {
  if (!forceRegenerate) {
    const existing = await prisma.user.findUnique({
      where: { id: userId },
      select: { whatsappVerificationCode: true },
    });
    if (existing?.whatsappVerificationCode) {
      return existing.whatsappVerificationCode;
    }
  }

  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = `WA-${randomFromAlphabet(6)}`;
    try {
      const updated = await prisma.user.update({
        where: { id: userId },
        data: { whatsappVerificationCode: code },
        select: { whatsappVerificationCode: true },
      });
      return updated.whatsappVerificationCode!;
    } catch (err) {
      if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
        continue;
      }
      throw err;
    }
  }

  throw new AppError(500, 'تعذر توليد كود توثيق واتساب فريد، حاول مجدداً', 'CODE_GENERATION_FAILED');
}

/**
 * Issues a short-lived pairing cipher (PRD-XXXX-XXXX) and stores only its HMAC-SHA256 hash.
 */
export async function issueTelegramPairingCipher(userId: string): Promise<TelegramPairingCipherDTO> {
  const cipher = `PRD-${randomFromAlphabet(4)}-${randomFromAlphabet(4)}`;
  const expiresAt = new Date(Date.now() + CIPHER_TTL_MS);
  const cipherHash = hmacVerificationHash('cipher', cipher);

  await prisma.user.update({
    where: { id: userId },
    data: {
      pairingCipherHash: cipherHash,
      pairingCipherExpiresAt: expiresAt,
      pendingTelegramUserId: null,
      pendingTelegramChatId: null,
    },
  });

  const botUsername = env.TELEGRAM_BOT_USERNAME;
  const deepLink =
    env.isTelegramConfigured && botUsername
      ? `https://t.me/${encodeURIComponent(botUsername)}?start=${encodeURIComponent(cipher)}`
      : null;

  return {
    cipher,
    expiresAt: expiresAt.toISOString(),
    botUsername,
    deepLink,
    telegramEnabled: env.isTelegramConfigured,
  };
}

export interface TelegramUser {
  id: number;
  username?: string;
  first_name?: string;
}

export interface TelegramContact {
  phone_number: string;
  user_id?: number;
}

export interface TelegramMessage {
  message_id?: number;
  from?: TelegramUser;
  chat: { id: number };
  text?: string;
  contact?: TelegramContact;
}

export interface TelegramUpdate {
  update_id?: number;
  message?: TelegramMessage;
}

export interface TelegramSendPayload {
  chat_id: number | string;
  text: string;
  reply_markup?: Record<string, unknown>;
}

export type TelegramSendFn = (payload: TelegramSendPayload) => Promise<void>;

async function defaultTelegramSend(payload: TelegramSendPayload): Promise<void> {
  if (!env.TELEGRAM_BOT_TOKEN.trim()) return;
  const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    console.error(`Telegram sendMessage failed (${res.status}):`, body.slice(0, 200));
  }
}

function normalizeTelegramPhone(raw: string): string | null {
  const cleaned = raw.trim().replace(/[\s\-().]/g, '');
  if (!cleaned) return null;
  const withPlus = cleaned.startsWith('+') || cleaned.startsWith('00') ? cleaned : `+${cleaned}`;
  return normalizePhoneNumber(withPlus) ?? normalizePhoneNumber(cleaned);
}

/**
 * Processes an incoming Telegram bot update (either via webhook or long polling).
 * 1) User sends `/start PRD-XXXX-XXXX` or `PRD-XXXX-XXXX` -> Bot asks for native `request_contact`.
 * 2) User shares their own contact -> Bot verifies ownership + phone match and sends a 6-digit OTP.
 */
export async function processTelegramUpdate(
  update: TelegramUpdate,
  customSend: TelegramSendFn = defaultTelegramSend
): Promise<{ handled: boolean; reason: string }> {
  const msg = update.message;
  if (!msg || !msg.from || !msg.chat) {
    return { handled: false, reason: 'NO_MESSAGE' };
  }

  const fromId = String(msg.from.id);
  const chatId = String(msg.chat.id);
  const removeKeyboard = { remove_keyboard: true };

  // Step 2: Native contact verification
  if (msg.contact) {
    // Reject forwarded contacts that do not belong to the sender's Telegram account
    if (msg.contact.user_id !== msg.from.id) {
      await customSend({
        chat_id: chatId,
        text: '⚠️ لا يمكن قبول جهة اتصال محوّلة. يرجى استخدام زر مشاركة رقمك الشخصي بالأسفل فقط.',
      });
      return { handled: true, reason: 'CONTACT_NOT_OWNED_BY_SENDER' };
    }

    const pendingUser = await prisma.user.findFirst({
      where: {
        pendingTelegramUserId: fromId,
        status: 'PENDING_APPROVAL',
      },
    });

    if (!pendingUser) {
      await customSend({
        chat_id: chatId,
        text: '⚠️ لا يوجد طلب ربط نشط لحسابك حالياً. أرسل شيفرة الربط الجديدة من صفحة تفعيل الحساب في متجر بارادايس.',
        reply_markup: removeKeyboard,
      });
      return { handled: true, reason: 'NO_PENDING_PAIRING' };
    }

    const normalizedContactPhone = normalizeTelegramPhone(msg.contact.phone_number);
    if (!normalizedContactPhone || normalizedContactPhone !== pendingUser.phone) {
      await customSend({
        chat_id: chatId,
        text: `❌ رقم الهاتف المشارك لا يطابق الرقم المسجّل في حساب بارادايس (${pendingUser.phone}). يرجى التسجيل بنفس رقم تيليجرام أو استخدام طريقة التوثيق عبر واتساب.`,
        reply_markup: removeKeyboard,
      });
      return { handled: true, reason: 'PHONE_MISMATCH' };
    }

    const alreadyLinked = await prisma.user.findFirst({
      where: {
        telegramUserId: fromId,
        id: { not: pendingUser.id },
      },
      select: { id: true },
    });
    if (alreadyLinked) {
      await customSend({
        chat_id: chatId,
        text: '❌ حساب تيليجرام هذا مرتبط مسبقاً بحساب آخر في المتجر.',
        reply_markup: removeKeyboard,
      });
      return { handled: true, reason: 'TELEGRAM_ALREADY_LINKED' };
    }

    const otpCode = String(crypto.randomInt(100000, 1000000));
    const otpHash = hmacVerificationHash('otp', otpCode);
    const otpExpiresAt = new Date(Date.now() + OTP_TTL_MS);

    await prisma.user.update({
      where: { id: pendingUser.id },
      data: {
        telegramUserId: fromId,
        telegramUsername: msg.from.username ?? null,
        pendingTelegramUserId: null,
        pendingTelegramChatId: null,
        pairingCipherHash: null,
        pairingCipherExpiresAt: null,
        activationCodeHash: otpHash,
        activationCodeExpiresAt: otpExpiresAt,
        activationAttempts: 0,
      },
    });

    await customSend({
      chat_id: chatId,
      text:
        `✅ تم التحقق من رقمك بنجاح!\n\n` +
        `كود تفعيل حسابك في بارادايس هو:\n${otpCode}\n\n` +
        `أدخل هذا الكود في صفحة تفعيل الحساب (صالح لمدة 10 دقائق). لا تشاركه مع أي شخص.`,
      reply_markup: removeKeyboard,
    });

    return { handled: true, reason: 'OTP_ISSUED' };
  }

  // Step 1: Pairing cipher command or message
  const rawText = msg.text?.trim() ?? '';
  if (!rawText) {
    return { handled: false, reason: 'EMPTY_TEXT' };
  }

  let candidateCipher = rawText;
  if (rawText.startsWith('/start')) {
    const parts = rawText.split(/\s+/);
    if (parts.length < 2) {
      await customSend({
        chat_id: chatId,
        text: 'مرحباً بك في بوت توثيق متجر بارادايس 🌿\nأرسل شيفرة الربط الظاهرة في صفحة تفعيل الحساب (مثال: PRD-XXXX-XXXX) لبدء التحقق.',
      });
      return { handled: true, reason: 'START_WITHOUT_CIPHER' };
    }
    candidateCipher = parts.slice(1).join('');
  }

  const normalizedCipher = normalizeCipherInput(candidateCipher);
  if (!/^PRD-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(normalizedCipher)) {
    await customSend({
      chat_id: chatId,
      text: 'يرجى إرسال شيفرة الربط الصحيحة كما تظهر في صفحة تفعيل الحساب (مثال: PRD-XXXX-XXXX).',
    });
    return { handled: true, reason: 'INVALID_CIPHER_FORMAT' };
  }

  const cipherHash = hmacVerificationHash('cipher', normalizedCipher);
  const user = await prisma.user.findFirst({
    where: {
      pairingCipherHash: cipherHash,
      pairingCipherExpiresAt: { gt: new Date() },
    },
  });

  if (!user) {
    await customSend({
      chat_id: chatId,
      text: '❌ شيفرة الربط غير صحيحة أو منتهية الصلاحية. اطلب شيفرة جديدة من صفحة تفعيل الحساب في الموقع.',
    });
    return { handled: true, reason: 'CIPHER_NOT_FOUND_OR_EXPIRED' };
  }

  if (user.status === 'ACTIVE') {
    await customSend({
      chat_id: chatId,
      text: '✅ حسابك مفعّل بالفعل! يمكنك تسجيل الدخول وإتمام طلباتك مباشرةً.',
      reply_markup: removeKeyboard,
    });
    return { handled: true, reason: 'ALREADY_ACTIVE' };
  }

  if (user.status === 'SUSPENDED') {
    await customSend({
      chat_id: chatId,
      text: '⚠️ هذا الحساب موقوف حالياً. يرجى التواصل مع إدارة متجر بارادايس.',
      reply_markup: removeKeyboard,
    });
    return { handled: true, reason: 'ACCOUNT_SUSPENDED' };
  }

  // Ensure a Telegram user only has one pending pairing session at a time
  await prisma.$transaction([
    prisma.user.updateMany({
      where: {
        pendingTelegramUserId: fromId,
        id: { not: user.id },
      },
      data: {
        pendingTelegramUserId: null,
        pendingTelegramChatId: null,
      },
    }),
    prisma.user.update({
      where: { id: user.id },
      data: {
        pendingTelegramUserId: fromId,
        pendingTelegramChatId: chatId,
      },
    }),
  ]);

  await customSend({
    chat_id: chatId,
    text:
      `مرحباً ${user.name} 🌿\n` +
      `تم العثور على طلب تفعيل حسابك.\n\n` +
      `لإصدار كود التفعيل تلقائياً، اضغط الزر بالأسفل لمشاركة رقم هاتفك الموثّق في تيليجرام:`,
    reply_markup: {
      keyboard: [[{ text: '📱 مشاركة رقم هاتفي للتحقق', request_contact: true }]],
      one_time_keyboard: true,
      resize_keyboard: true,
    },
  });

  return { handled: true, reason: 'CONTACT_REQUESTED' };
}

/**
 * Verifies the 6-digit OTP issued by the Telegram bot and activates the user account.
 */
export async function verifyTelegramActivationCode(userId: string, rawCode: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) {
    throw new AppError(404, 'المستخدم غير موجود', 'USER_NOT_FOUND');
  }
  if (user.status === 'SUSPENDED') {
    throw new AppError(403, 'هذا الحساب موقوف من الإدارة', 'ACCOUNT_SUSPENDED');
  }
  if (user.status === 'ACTIVE') {
    return user;
  }

  if (!user.activationCodeHash || !user.activationCodeExpiresAt) {
    throw new AppError(
      400,
      'لم يصدر كود تفعيل بعد. أرسل شيفرة الربط إلى بوت تيليجرام أولاً أو استخدم طريقة واتساب.',
      'OTP_NOT_ISSUED'
    );
  }

  if (user.activationCodeExpiresAt.getTime() < Date.now()) {
    await prisma.user.update({
      where: { id: user.id },
      data: {
        activationCodeHash: null,
        activationCodeExpiresAt: null,
        activationAttempts: 0,
      },
    });
    throw new AppError(400, 'انتهت صلاحية كود التفعيل، يرجى توليد شيفرة ربط جديدة', 'OTP_EXPIRED');
  }

  if (user.activationAttempts >= MAX_OTP_ATTEMPTS) {
    await prisma.user.update({
      where: { id: user.id },
      data: {
        activationCodeHash: null,
        activationCodeExpiresAt: null,
        activationAttempts: 0,
      },
    });
    throw new AppError(
      429,
      'تم تجاوز عدد المحاولات المسموح به. يرجى توليد شيفرة ربط جديدة.',
      'TOO_MANY_ATTEMPTS'
    );
  }

  const candidateHash = hmacVerificationHash('otp', rawCode);
  if (!safeHexEqual(candidateHash, user.activationCodeHash)) {
    const nextAttempts = user.activationAttempts + 1;
    await prisma.user.update({
      where: { id: user.id },
      data:
        nextAttempts >= MAX_OTP_ATTEMPTS
          ? {
              activationCodeHash: null,
              activationCodeExpiresAt: null,
              activationAttempts: 0,
            }
          : {
              activationAttempts: nextAttempts,
            },
    });
    const remaining = Math.max(0, MAX_OTP_ATTEMPTS - nextAttempts);
    throw new AppError(
      400,
      remaining > 0
        ? `كود التفعيل غير صحيح. تبقّت لك ${remaining} محاولات.`
        : 'كود التفعيل غير صحيح وتم إبطاله لكثرة المحاولات. يرجى طلب شيفرة ربط جديدة.',
      'INVALID_OTP'
    );
  }

  return prisma.user.update({
    where: { id: user.id },
    data: {
      status: 'ACTIVE',
      verificationMethod: 'TELEGRAM',
      verifiedAt: new Date(),
      activationCodeHash: null,
      activationCodeExpiresAt: null,
      activationAttempts: 0,
      pairingCipherHash: null,
      pairingCipherExpiresAt: null,
      pendingTelegramUserId: null,
      pendingTelegramChatId: null,
    },
  });
}

// Optional Long Polling Loop (for local dev / VPS when TELEGRAM_MODE=polling)
let pollingActive = false;
let pollingAbort: AbortController | null = null;

export function startTelegramPolling(): void {
  if (!env.isTelegramConfigured || env.TELEGRAM_MODE !== 'polling' || pollingActive) {
    return;
  }
  pollingActive = true;
  pollingAbort = new AbortController();
  console.log(`🤖 Telegram verification bot polling started (@${env.TELEGRAM_BOT_USERNAME || 'bot'})`);

  void (async () => {
    let offset = 0;
    while (pollingActive) {
      try {
        const res = await fetch(
          `https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/getUpdates?timeout=25&offset=${offset}`,
          { signal: pollingAbort?.signal }
        );
        if (!res.ok) {
          await new Promise((r) => setTimeout(r, 4000));
          continue;
        }
        const data = (await res.json()) as { ok?: boolean; result?: TelegramUpdate[] };
        if (data.ok && Array.isArray(data.result)) {
          for (const upd of data.result) {
            if (typeof upd.update_id === 'number' && upd.update_id >= offset) {
              offset = upd.update_id + 1;
            }
            await processTelegramUpdate(upd).catch((err) => {
              console.error('Telegram update processing error:', err);
            });
          }
        }
      } catch (err) {
        if (!pollingActive) break;
        if ((err as Error)?.name !== 'AbortError') {
          console.error('Telegram polling error:', (err as Error)?.message ?? err);
          await new Promise((r) => setTimeout(r, 4000));
        }
      }
    }
  })();
}

export function stopTelegramPolling(): void {
  pollingActive = false;
  pollingAbort?.abort();
  pollingAbort = null;
}
