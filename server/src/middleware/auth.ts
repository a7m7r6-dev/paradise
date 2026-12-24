import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import type { AccountStatus, UserRole, VerificationMethod } from '@prisma/client';
import type { AuthUserDTO } from '@paradise/shared';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { AppError } from '../utils/errors.js';

export const AUTH_COOKIE_NAME = 'paradise_session';

export interface JwtPayload {
  sub: string;
  role: UserRole;
}

export interface AuthenticatedUser {
  id: string;
  name: string;
  phone: string;
  role: UserRole;
  status: AccountStatus;
  verificationMethod: VerificationMethod;
  verifiedAt: Date | null;
  telegramUserId: string | null;
  whatsappVerificationCode: string | null;
  createdAt: Date;
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthenticatedUser;
    }
  }
}

function parseDurationMs(spec: string, fallbackMs: number): number {
  const match = /^(\d+)\s*(ms|s|m|h|d)?$/i.exec(spec.trim());
  if (!match) return fallbackMs;
  const amount = Number(match[1]);
  if (!Number.isFinite(amount) || amount <= 0) return fallbackMs;
  const unit = (match[2] ?? 's').toLowerCase();
  switch (unit) {
    case 'ms':
      return amount;
    case 's':
      return amount * 1000;
    case 'm':
      return amount * 60 * 1000;
    case 'h':
      return amount * 60 * 60 * 1000;
    case 'd':
      return amount * 24 * 60 * 60 * 1000;
    default:
      return fallbackMs;
  }
}

const DEFAULT_COOKIE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export function mapAuthUser(user: AuthenticatedUser): AuthUserDTO {
  return {
    id: user.id,
    name: user.name,
    phone: user.phone,
    role: user.role,
    status: user.status,
    verificationMethod: user.verificationMethod,
    verifiedAt: user.verifiedAt ? user.verifiedAt.toISOString() : null,
    telegramLinked: Boolean(user.telegramUserId),
    whatsappVerificationCode: user.whatsappVerificationCode,
    createdAt: user.createdAt.toISOString(),
  };
}

export function signAuthToken(userId: string, role: UserRole): string {
  return jwt.sign({ sub: userId, role }, env.JWT_SECRET, {
    algorithm: 'HS256',
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

export function setAuthCookie(res: Response, token: string): void {
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production' ? true : env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAMESITE,
    maxAge: parseDurationMs(env.JWT_EXPIRES_IN, DEFAULT_COOKIE_MAX_AGE_MS),
    path: '/',
  });
}

export function clearAuthCookie(res: Response): void {
  res.clearCookie(AUTH_COOKIE_NAME, {
    httpOnly: true,
    secure: env.NODE_ENV === 'production' ? true : env.COOKIE_SECURE,
    sameSite: env.COOKIE_SAMESITE,
    path: '/',
  });
}

async function resolveUserFromRequest(req: Request): Promise<AuthenticatedUser | null> {
  const token = req.cookies?.[AUTH_COOKIE_NAME];
  if (!token || typeof token !== 'string') return null;

  let decoded: JwtPayload;
  try {
    decoded = jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] }) as JwtPayload;
  } catch {
    return null;
  }

  if (!decoded?.sub) return null;

  // Do NOT swallow database errors so outages surface as 500 instead of silent logouts.
  return prisma.user.findUnique({
    where: { id: decoded.sub },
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
}

export async function optionalAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await resolveUserFromRequest(req);
    if (user && user.status === 'SUSPENDED') {
      clearAuthCookie(res);
      return next();
    }
    if (user) req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await resolveUserFromRequest(req);
    if (!user) {
      return next(new AppError(401, 'يرجى تسجيل الدخول للمتابعة', 'UNAUTHORIZED'));
    }
    if (user.status === 'SUSPENDED') {
      clearAuthCookie(res);
      return next(new AppError(403, 'تم إيقاف هذا الحساب من قبل الإدارة', 'ACCOUNT_SUSPENDED'));
    }
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

export function requireActiveUser(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    return next(new AppError(401, 'يرجى تسجيل الدخول للمتابعة', 'UNAUTHORIZED'));
  }
  if (req.user.status === 'SUSPENDED') {
    return next(new AppError(403, 'تم إيقاف هذا الحساب من قبل الإدارة', 'ACCOUNT_SUSPENDED'));
  }
  if (req.user.role !== 'ADMIN' && req.user.status !== 'ACTIVE') {
    return next(
      new AppError(
        403,
        'حسابك بانتظار التفعيل. يرجى توثيق حسابك عبر بوت تيليجرام أو واتساب المتجر للمتابعة.',
        'ACCOUNT_PENDING_APPROVAL'
      )
    );
  }
  next();
}

export function requireAdmin(req: Request, _res: Response, next: NextFunction): void {
  if (!req.user) {
    return next(new AppError(401, 'يرجى تسجيل الدخول للمتابعة', 'UNAUTHORIZED'));
  }
  if (req.user.role !== 'ADMIN') {
    return next(new AppError(403, 'غير مصرح لك بالوصول إلى لوحة الإدارة', 'FORBIDDEN'));
  }
  next();
}
