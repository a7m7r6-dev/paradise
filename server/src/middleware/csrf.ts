import type { Request, Response, NextFunction } from 'express';
import { env } from '../config/env.js';
import { AUTH_COOKIE_NAME } from './auth.js';
import { AppError } from '../utils/errors.js';

const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const EXEMPT_PATHS = new Set(['/api/auth/telegram/webhook']);

function extractOrigin(urlStr: string): string | null {
  try {
    return new URL(urlStr).origin;
  } catch {
    return null;
  }
}

/**
 * Protects cookie-authenticated state-changing endpoints against CSRF attacks,
 * especially when COOKIE_SAMESITE=none is used across split domains.
 */
export function csrfProtection(req: Request, _res: Response, next: NextFunction): void {
  if (!MUTATING_METHODS.has(req.method)) {
    return next();
  }

  const normalizedPath = req.path.replace(/\/+$/, '');
  if (EXEMPT_PATHS.has(normalizedPath)) {
    return next();
  }

  const originHeader = req.get('origin');
  if (originHeader) {
    if (!env.allowedOrigins.includes(originHeader)) {
      return next(new AppError(403, 'تم رفض الطلب لأسباب أمنية (CSRF Origin)', 'CSRF_ORIGIN_DENIED'));
    }
  } else {
    const refererHeader = req.get('referer');
    if (refererHeader) {
      const refOrigin = extractOrigin(refererHeader);
      if (!refOrigin || !env.allowedOrigins.includes(refOrigin)) {
        return next(new AppError(403, 'تم رفض الطلب لأسباب أمنية (CSRF Referer)', 'CSRF_ORIGIN_DENIED'));
      }
    }
  }

  // Require a non-simple header or JSON content-type when authenticating via cookies
  // to block classic HTML form submissions (multipart/form-data or urlencoded).
  if (req.cookies?.[AUTH_COOKIE_NAME]) {
    const hasCustomHeader = Boolean(req.get('x-requested-with'));
    const isJson = Boolean(req.is('application/json'));
    if (!hasCustomHeader && !isJson) {
      return next(
        new AppError(403, 'تم رفض الطلب لغياب ترويسة الحماية الأمنية', 'CSRF_HEADER_REQUIRED')
      );
    }
  }

  return next();
}
