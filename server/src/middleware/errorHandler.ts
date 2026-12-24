import type { Request, Response, NextFunction } from 'express';
import { Prisma } from '@prisma/client';
import multer from 'multer';
import { ZodError } from 'zod';
import { AppError } from '../utils/errors.js';

export function errorHandler(
  err: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction
): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      error: err.message,
      code: err.code,
      details: err.details,
    });
    return;
  }

  if (err instanceof ZodError) {
    const firstIssue = err.issues[0]?.message ?? 'بيانات الإدخال غير صالحة';
    res.status(400).json({
      error: firstIssue,
      code: 'VALIDATION_ERROR',
      details: err.flatten().fieldErrors,
    });
    return;
  }

  if (err instanceof multer.MulterError) {
    const message =
      err.code === 'LIMIT_FILE_SIZE'
        ? 'حجم الملف يتجاوز الحد المسموح به'
        : 'خطأ أثناء معالجة الملف المرفوع';
    res.status(400).json({ error: message, code: err.code });
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      res.status(409).json({
        error: 'هذه القيمة مستخدمة مسبقاً (حقل فريد)',
        code: 'UNIQUE_CONSTRAINT',
      });
      return;
    }
    if (err.code === 'P2025') {
      res.status(404).json({
        error: 'السجل المطلوب غير موجود',
        code: 'NOT_FOUND',
      });
      return;
    }
  }

  console.error('Unhandled server error:', err);
  res.status(500).json({
    error: 'حدث خطأ غير متوقع في الخادم',
    code: 'INTERNAL_SERVER_ERROR',
  });
}
