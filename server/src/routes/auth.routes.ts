import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { loginSchema, registerSchema } from '@paradise/shared';
import { prisma } from '../config/prisma.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import {
  clearAuthCookie,
  optionalAuth,
  setAuthCookie,
  signAuthToken,
} from '../middleware/auth.js';
import { AppError } from '../utils/errors.js';

export const authRouter = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'محاولات كثيرة، يرجى المحاولة لاحقاً', code: 'RATE_LIMITED' },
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
    const user = await prisma.user.create({
      data: {
        name: input.name,
        phone: input.phone,
        passwordHash,
        role: 'CUSTOMER',
      },
      select: { id: true, name: true, phone: true, role: true, createdAt: true },
    });

    const token = signAuthToken(user.id, user.role);
    setAuthCookie(res, token);

    res.status(201).json({
      user: { ...user, createdAt: user.createdAt.toISOString() },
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

    const token = signAuthToken(user.id, user.role);
    setAuthCookie(res, token);

    res.json({
      user: {
        id: user.id,
        name: user.name,
        phone: user.phone,
        role: user.role,
        createdAt: user.createdAt.toISOString(),
      },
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
    res.json({ user: null });
    return;
  }
  res.json({
    user: {
      id: user.id,
      name: user.name,
      phone: user.phone,
      role: user.role,
      createdAt: user.createdAt.toISOString(),
    },
  });
});
