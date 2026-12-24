import { Router } from 'express';
import path from 'node:path';
import fs from 'node:fs/promises';
import rateLimit from 'express-rate-limit';
import {
  cartValidateSchema,
  convertYerToSar,
  createOrderPayloadSchema,
  trackOrderSchema,
  type SarRoundingMode,
} from '@paradise/shared';
import { env } from '../config/env.js';
import { prisma } from '../config/prisma.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { requireActiveUser, requireAuth } from '../middleware/auth.js';
import { MAX_RECEIPT_BYTES, receiptUpload } from '../middleware/upload.js';
import { createOrderWithReceipt, reuploadOrderReceipt } from '../services/order.service.js';
import { getOrCreateSiteSettings } from '../services/site.service.js';
import { getActiveStorageDriver, verifyLocalReceiptSignature } from '../services/storage.service.js';
import { AppError } from '../utils/errors.js';
import { assertValidImageFile } from '../utils/file-validation.js';
import {
  mapBanner,
  mapCategory,
  mapOrder,
  mapPaymentAccount,
  mapProduct,
  mapShippingZone,
  mapSiteSettings,
} from '../utils/mappers.js';

export const publicRouter = Router();

const trackLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'طلبات متكررة جداً، يرجى الانتظار قليلاً', code: 'RATE_LIMITED' },
});

const orderLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'تم تجاوز الحد المسموح للطلبات المؤقتة، حاول بعد قليل', code: 'RATE_LIMITED' },
});

publicRouter.get(
  '/health',
  asyncHandler(async (_req, res) => {
    await prisma.$queryRaw`SELECT 1`;
    res.json({
      status: 'ok',
      storageDriver: getActiveStorageDriver(),
      timestamp: new Date().toISOString(),
    });
  })
);

publicRouter.get(
  '/site',
  asyncHandler(async (_req, res) => {
    const settings = await getOrCreateSiteSettings();
    const exchangeRate = Number(settings.exchangeRateYerPerSar);
    const roundingMode = settings.sarRoundingMode as SarRoundingMode;

    const [shippingZones, paymentAccounts] = await Promise.all([
      prisma.shippingZone.findMany({
        where: { isActive: true },
        orderBy: [{ sortOrder: 'asc' }, { nameAr: 'asc' }],
      }),
      prisma.paymentAccount.findMany({
        where: { isActive: true },
        orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
      }),
    ]);

    res.json({
      settings: mapSiteSettings(settings),
      shippingZones: shippingZones.map((z) => mapShippingZone(z, exchangeRate, roundingMode)),
      paymentAccounts: paymentAccounts.map(mapPaymentAccount),
    });
  })
);

publicRouter.get(
  '/banners',
  asyncHandler(async (_req, res) => {
    const banners = await prisma.banner.findMany({
      where: { isActive: true },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    });
    res.json({ banners: banners.map(mapBanner) });
  })
);

publicRouter.get(
  '/categories',
  asyncHandler(async (_req, res) => {
    const categories = await prisma.category.findMany({
      where: { isActive: true },
      include: {
        _count: {
          select: { products: { where: { isActive: true } } },
        },
      },
      orderBy: [{ sortOrder: 'asc' }, { nameAr: 'asc' }],
    });
    res.json({ categories: categories.map(mapCategory) });
  })
);

publicRouter.get(
  '/products',
  asyncHandler(async (req, res) => {
    const settings = await getOrCreateSiteSettings();
    const exchangeRate = Number(settings.exchangeRateYerPerSar);
    const roundingMode = settings.sarRoundingMode as SarRoundingMode;

    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const categorySlug = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const featured = req.query.featured === 'true';
    const inStockOnly = req.query.inStock === 'true';
    const minPrice = req.query.minPrice ? Number(req.query.minPrice) : undefined;
    const maxPrice = req.query.maxPrice ? Number(req.query.maxPrice) : undefined;
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'newest';
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(48, Math.max(1, Number(req.query.limit) || 12));

    const where: Record<string, unknown> = {
      isActive: true,
    };

    if (search) {
      where.OR = [
        { nameAr: { contains: search, mode: 'insensitive' } },
        { shortDescriptionAr: { contains: search, mode: 'insensitive' } },
        { descriptionAr: { contains: search, mode: 'insensitive' } },
        { sku: { contains: search, mode: 'insensitive' } },
      ];
    }

    if (categorySlug) {
      where.category = { slug: categorySlug, isActive: true };
    }

    if (featured) {
      where.isFeatured = true;
    }

    if (Number.isFinite(minPrice) || Number.isFinite(maxPrice)) {
      const priceFilter: { gte?: number; lte?: number } = {};
      if (Number.isFinite(minPrice) && minPrice! >= 0) priceFilter.gte = Math.floor(minPrice!);
      if (Number.isFinite(maxPrice) && maxPrice! > 0) priceFilter.lte = Math.floor(maxPrice!);
      if (Object.keys(priceFilter).length > 0) {
        where.priceYer = priceFilter;
      }
    }

    if (inStockOnly) {
      where.OR = [
        ...(Array.isArray(where.OR) ? [] : []),
        { hasVariants: false, stock: { gt: 0 } },
        { hasVariants: true, variants: { some: { isActive: true, stock: { gt: 0 } } } },
      ];
      if (search) {
        where.AND = [
          {
            OR: [
              { nameAr: { contains: search, mode: 'insensitive' } },
              { shortDescriptionAr: { contains: search, mode: 'insensitive' } },
              { descriptionAr: { contains: search, mode: 'insensitive' } },
              { sku: { contains: search, mode: 'insensitive' } },
            ],
          },
          {
            OR: [
              { hasVariants: false, stock: { gt: 0 } },
              { hasVariants: true, variants: { some: { isActive: true, stock: { gt: 0 } } } },
            ],
          },
        ];
        delete where.OR;
      }
    }

    let orderBy: Record<string, 'asc' | 'desc'>[] = [{ createdAt: 'desc' }];
    if (sort === 'price_asc') orderBy = [{ priceYer: 'asc' }];
    else if (sort === 'price_desc') orderBy = [{ priceYer: 'desc' }];
    else if (sort === 'featured') orderBy = [{ isFeatured: 'desc' }, { createdAt: 'desc' }];

    const [total, products] = await Promise.all([
      prisma.product.count({ where }),
      prisma.product.findMany({
        where,
        include: {
          category: { select: { nameAr: true, slug: true } },
          images: true,
          variants: true,
        },
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
      }),
    ]);

    res.json({
      products: products.map((p) => mapProduct(p, exchangeRate, roundingMode)),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  })
);

publicRouter.get(
  '/products/:slug',
  asyncHandler(async (req, res) => {
    const settings = await getOrCreateSiteSettings();
    const exchangeRate = Number(settings.exchangeRateYerPerSar);
    const roundingMode = settings.sarRoundingMode as SarRoundingMode;

    const product = await prisma.product.findFirst({
      where: { slug: req.params.slug, isActive: true },
      include: {
        category: { select: { nameAr: true, slug: true } },
        images: true,
        variants: { where: { isActive: true } },
      },
    });

    if (!product) {
      throw new AppError(404, 'المنتج غير موجود', 'PRODUCT_NOT_FOUND');
    }

    const related = await prisma.product.findMany({
      where: {
        categoryId: product.categoryId,
        id: { not: product.id },
        isActive: true,
      },
      include: {
        category: { select: { nameAr: true, slug: true } },
        images: true,
        variants: { where: { isActive: true } },
      },
      orderBy: [{ isFeatured: 'desc' }, { createdAt: 'desc' }],
      take: 4,
    });

    res.json({
      product: mapProduct(product, exchangeRate, roundingMode),
      related: related.map((p) => mapProduct(p, exchangeRate, roundingMode)),
    });
  })
);

publicRouter.post(
  '/cart/validate',
  asyncHandler(async (req, res) => {
    const input = cartValidateSchema.parse(req.body);
    const settings = await getOrCreateSiteSettings();
    const exchangeRate = Number(settings.exchangeRateYerPerSar);
    const roundingMode = settings.sarRoundingMode as SarRoundingMode;

    const productIds = Array.from(new Set(input.items.map((i) => i.productId)));
    const products = await prisma.product.findMany({
      where: { id: { in: productIds } },
      include: {
        images: { orderBy: [{ isPrimary: 'desc' }, { sortOrder: 'asc' }], take: 1 },
        variants: true,
      },
    });
    const productMap = new Map(products.map((p) => [p.id, p]));

    const validated = input.items.map((item) => {
      const product = productMap.get(item.productId);
      if (!product || !product.isActive) {
        return {
          productId: item.productId,
          variantId: item.variantId ?? null,
          isAvailable: false,
          unitPriceYer: 0,
          unitPriceSar: 0,
          maxStock: 0,
          reason: 'PRODUCT_UNAVAILABLE',
        };
      }

      if (product.hasVariants) {
        const variant = item.variantId
          ? product.variants.find((v) => v.id === item.variantId && v.isActive)
          : undefined;
        if (!variant) {
          return {
            productId: product.id,
            variantId: item.variantId ?? null,
            slug: product.slug,
            nameAr: product.nameAr,
            imageUrl: product.images[0]?.url ?? null,
            isAvailable: false,
            unitPriceYer: product.priceYer,
            unitPriceSar: convertYerToSar(product.priceYer, exchangeRate, roundingMode),
            maxStock: 0,
            reason: 'VARIANT_UNAVAILABLE',
          };
        }
        const unitPriceYer = variant.priceYer ?? product.priceYer;
        return {
          productId: product.id,
          variantId: variant.id,
          slug: product.slug,
          nameAr: product.nameAr,
          variantLabelAr: variant.labelAr,
          imageUrl: product.images[0]?.url ?? null,
          isAvailable: variant.stock > 0,
          unitPriceYer,
          unitPriceSar: convertYerToSar(unitPriceYer, exchangeRate, roundingMode),
          maxStock: variant.stock,
          reason: variant.stock > 0 ? null : 'OUT_OF_STOCK',
        };
      }

      return {
        productId: product.id,
        variantId: null,
        slug: product.slug,
        nameAr: product.nameAr,
        variantLabelAr: null,
        imageUrl: product.images[0]?.url ?? null,
        isAvailable: product.stock > 0,
        unitPriceYer: product.priceYer,
        unitPriceSar: convertYerToSar(product.priceYer, exchangeRate, roundingMode),
        maxStock: product.stock,
        reason: product.stock > 0 ? null : 'OUT_OF_STOCK',
      };
    });

    res.json({ items: validated });
  })
);

publicRouter.post(
  '/orders',
  orderLimiter,
  requireAuth,
  requireActiveUser,
  receiptUpload.single('receipt'),
  asyncHandler(async (req, res) => {
    const validatedFile = assertValidImageFile(req.file, MAX_RECEIPT_BYTES, 'صورة إيصال التحويل');

    let rawItems: unknown = req.body.items;
    if (typeof rawItems === 'string') {
      try {
        rawItems = JSON.parse(rawItems);
      } catch {
        throw new AppError(400, 'بيانات عناصر السلة غير صالحة', 'INVALID_ITEMS');
      }
    }

    const payload = createOrderPayloadSchema.parse({
      customerName: req.body.customerName || req.user!.name,
      customerPhone: req.body.customerPhone || req.user!.phone,
      shippingZoneId: req.body.shippingZoneId,
      addressDetails: req.body.addressDetails,
      customerNotes: req.body.customerNotes ?? '',
      paymentAccountId: req.body.paymentAccountId,
      senderName: req.body.senderName ?? '',
      transferReference: req.body.transferReference ?? '',
      items: rawItems,
    });

    const order = await createOrderWithReceipt({
      payload,
      userId: req.user!.id,
      receiptBuffer: validatedFile.buffer,
      receiptFormat: validatedFile.format,
    });

    res.status(201).json({
      order: mapOrder(order, { includeSignedReceipts: false }),
    });
  })
);

publicRouter.post(
  '/orders/track',
  trackLimiter,
  requireAuth,
  requireActiveUser,
  asyncHandler(async (req, res) => {
    const input = trackOrderSchema.parse(req.body);
    const isAdmin = req.user!.role === 'ADMIN';
    const order = await prisma.order.findFirst({
      where: isAdmin
        ? { orderNumber: input.orderNumber }
        : {
            orderNumber: input.orderNumber,
            userId: req.user!.id,
          },
      include: {
        items: true,
        receipts: true,
        statusHistory: true,
      },
    });

    if (!order) {
      throw new AppError(404, 'لم يتم العثور على طلب مطابق ضمن حسابك', 'ORDER_NOT_FOUND');
    }

    res.json({
      order: mapOrder(order, { includeSignedReceipts: false }),
    });
  })
);

publicRouter.post(
  '/orders/:orderNumber/receipt',
  orderLimiter,
  requireAuth,
  requireActiveUser,
  receiptUpload.single('receipt'),
  asyncHandler(async (req, res) => {
    const validatedFile = assertValidImageFile(req.file, MAX_RECEIPT_BYTES, 'صورة الإيصال الجديد');

    const order = await reuploadOrderReceipt({
      orderNumber: req.params.orderNumber,
      userId: req.user!.id,
      isAdmin: req.user!.role === 'ADMIN',
      senderName: typeof req.body.senderName === 'string' ? req.body.senderName.trim().slice(0, 120) : '',
      transferReference:
        typeof req.body.transferReference === 'string'
          ? req.body.transferReference.trim().slice(0, 100)
          : '',
      receiptBuffer: validatedFile.buffer,
      receiptFormat: validatedFile.format,
    });

    res.json({
      order: mapOrder(order, { includeSignedReceipts: false }),
    });
  })
);

publicRouter.get(
  '/account/orders',
  requireAuth,
  asyncHandler(async (req, res) => {
    const orders = await prisma.order.findMany({
      where: {
        userId: req.user!.id,
      },
      include: {
        items: true,
        receipts: true,
        statusHistory: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({
      orders: orders.map((o) => mapOrder(o, { includeSignedReceipts: false })),
    });
  })
);

// Dev-only local upload routes (disabled automatically when NODE_ENV === 'production')
if (env.NODE_ENV !== 'production') {
  publicRouter.get(
    '/dev-uploads/public/:folder/:filename',
    asyncHandler(async (req, res) => {
      const folder = req.params.folder.replace(/[^a-zA-Z0-9_-]/g, '');
      const filename = path.basename(req.params.filename);
      const baseDir = path.resolve(env.resolvedUploadDir, 'public');
      const fullPath = path.resolve(baseDir, folder, filename);
      if (!fullPath.startsWith(baseDir)) {
        throw new AppError(403, 'Forbidden', 'FORBIDDEN');
      }
      await fs.access(fullPath);
      res.sendFile(fullPath);
    })
  );

  publicRouter.get(
    '/dev-uploads/receipt',
    asyncHandler(async (req, res) => {
      const key = typeof req.query.key === 'string' ? path.basename(req.query.key) : '';
      const exp = Number(req.query.exp);
      const sig = typeof req.query.sig === 'string' ? req.query.sig : '';

      if (!verifyLocalReceiptSignature(key, exp, sig)) {
        throw new AppError(403, 'رابط الإيصال غير صالح أو منتهي الصلاحية', 'INVALID_SIGNATURE');
      }

      const baseDir = path.resolve(env.resolvedUploadDir, 'private', 'receipts');
      const fullPath = path.resolve(baseDir, key);
      if (!fullPath.startsWith(baseDir)) {
        throw new AppError(403, 'Forbidden', 'FORBIDDEN');
      }
      await fs.access(fullPath);
      res.setHeader('Cache-Control', 'no-store');
      res.sendFile(fullPath);
    })
  );
}
