import { Router } from 'express';
import {
  bannerSchema,
  categorySchema,
  convertYerToSar,
  paymentAccountSchema,
  productSchema,
  reviewReceiptSchema,
  shippingZoneSchema,
  siteSettingsUpdateSchema,
  updateOrderStatusSchema,
  type SarRoundingMode,
} from '@paradise/shared';
import { prisma } from '../config/prisma.js';
import { asyncHandler } from '../middleware/asyncHandler.js';
import { requireAdmin, requireAuth } from '../middleware/auth.js';
import { imageUpload, MAX_IMAGE_BYTES } from '../middleware/upload.js';
import { reviewOrderReceipt, updateOrderStatus } from '../services/order.service.js';
import { computeSetupChecklist, getOrCreateSiteSettings } from '../services/site.service.js';
import { deleteStoredAsset, getActiveStorageDriver, uploadPublicImage } from '../services/storage.service.js';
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

export const adminRouter = Router();

adminRouter.use(requireAuth, requireAdmin);

// ==================== Dashboard Overview ====================
adminRouter.get(
  '/dashboard',
  asyncHandler(async (_req, res) => {
    const settings = await getOrCreateSiteSettings();
    const exchangeRate = Number(settings.exchangeRateYerPerSar);
    const roundingMode = settings.sarRoundingMode as SarRoundingMode;

    const [
      pendingReviewCount,
      retryCount,
      totalOrdersCount,
      revenueAgg,
      activeProducts,
      setupChecklist,
      recentOrders,
    ] = await Promise.all([
      prisma.order.count({ where: { status: 'PENDING_PAYMENT_REVIEW' } }),
      prisma.order.count({ where: { status: 'RECEIPT_REJECTED_RETRY' } }),
      prisma.order.count(),
      prisma.order.aggregate({
        where: { status: { in: ['CONFIRMED', 'PREPARING', 'SHIPPED', 'DELIVERED'] } },
        _sum: { totalYer: true, totalSarSnapshot: true },
        _count: { _all: true },
      }),
      prisma.product.findMany({
        where: { isActive: true },
        include: { images: true, variants: true, category: { select: { nameAr: true, slug: true } } },
      }),
      computeSetupChecklist(settings),
      prisma.order.findMany({
        take: 6,
        orderBy: { createdAt: 'desc' },
        include: { items: true, receipts: true, statusHistory: true },
      }),
    ]);

    const lowStockProducts = activeProducts
      .map((p) => mapProduct(p, exchangeRate, roundingMode))
      .filter((p) => p.totalAvailableStock <= p.lowStockThreshold)
      .sort((a, b) => a.totalAvailableStock - b.totalAvailableStock)
      .slice(0, 8);

    const completedSetupCount = setupChecklist.filter((c) => c.done).length;

    res.json({
      stats: {
        pendingReviewCount,
        retryCount,
        totalOrdersCount,
        confirmedOrdersCount: revenueAgg._count._all,
        revenueYer: revenueAgg._sum.totalYer ?? 0,
        revenueSar: Number(revenueAgg._sum.totalSarSnapshot ?? 0),
        lowStockCount: lowStockProducts.length,
        activeProductsCount: activeProducts.length,
      },
      storageDriver: getActiveStorageDriver(),
      setupChecklist,
      setupProgress: {
        completed: completedSetupCount,
        total: setupChecklist.length,
      },
      lowStockProducts,
      recentOrders: recentOrders.map((o) => mapOrder(o, { includeSignedReceipts: false })),
    });
  })
);

// ==================== Site Settings (التهيئة الأساسية) ====================
adminRouter.get(
  '/settings',
  asyncHandler(async (_req, res) => {
    const settings = await getOrCreateSiteSettings();
    const checklist = await computeSetupChecklist(settings);
    res.json({
      settings: mapSiteSettings(settings),
      checklist,
      storageDriver: getActiveStorageDriver(),
    });
  })
);

adminRouter.put(
  '/settings',
  asyncHandler(async (req, res) => {
    const input = siteSettingsUpdateSchema.parse(req.body);
    await getOrCreateSiteSettings();

    const updated = await prisma.siteSettings.update({
      where: { id: 1 },
      data: {
        storeNameAr: input.storeNameAr,
        storeNameEn: input.storeNameEn,
        taglineAr: input.taglineAr,
        descriptionAr: input.descriptionAr,
        announcementEnabled: input.announcementEnabled,
        announcementText: input.announcementText,
        announcementLink: input.announcementLink || null,
        contactPhone: input.contactPhone,
        contactWhatsappDisplay: input.contactWhatsappDisplay,
        contactEmail: input.contactEmail,
        addressAr: input.addressAr,
        workingHoursAr: input.workingHoursAr,
        socialLinks: input.socialLinks,
        footerAboutAr: input.footerAboutAr,
        copyrightText: input.copyrightText,
        shippingPolicyAr: input.shippingPolicyAr,
        returnPolicyAr: input.returnPolicyAr,
        exchangeRateYerPerSar: input.exchangeRateYerPerSar,
        sarRoundingMode: input.sarRoundingMode,
        showSarEquivalent: input.showSarEquivalent,
        primaryCurrencyLabel: input.primaryCurrencyLabel,
        secondaryCurrencyLabel: input.secondaryCurrencyLabel,
        freeShippingThresholdYer: input.freeShippingThresholdYer ?? null,
        seoTitle: input.seoTitle,
        seoDescription: input.seoDescription,
        heroBadgeAr: input.heroBadgeAr,
        heroTitleAr: input.heroTitleAr,
        heroSubtitleAr: input.heroSubtitleAr,
        heroCtaTextAr: input.heroCtaTextAr,
        heroCtaLink: input.heroCtaLink || '/products',
      },
    });

    const checklist = await computeSetupChecklist(updated);
    res.json({ settings: mapSiteSettings(updated), checklist });
  })
);

adminRouter.post(
  '/settings/upload/:assetType',
  imageUpload.single('image'),
  asyncHandler(async (req, res) => {
    const assetType = req.params.assetType;
    if (assetType !== 'logo' && assetType !== 'favicon' && assetType !== 'og') {
      throw new AppError(400, 'نوع الصورة غير مدعوم', 'INVALID_ASSET_TYPE');
    }

    const validated = assertValidImageFile(req.file, MAX_IMAGE_BYTES, 'صورة الهوية');
    const settings = await getOrCreateSiteSettings();
    const uploaded = await uploadPublicImage(validated.buffer, validated.format, 'branding');

    let oldPublicId: string | null = null;
    const data: Record<string, string | null> = {};

    if (assetType === 'logo') {
      oldPublicId = settings.logoPublicId;
      data.logoUrl = uploaded.url;
      data.logoPublicId = uploaded.publicId;
    } else if (assetType === 'favicon') {
      oldPublicId = settings.faviconPublicId;
      data.faviconUrl = uploaded.url;
      data.faviconPublicId = uploaded.publicId;
    } else {
      oldPublicId = settings.ogImagePublicId;
      data.ogImageUrl = uploaded.url;
      data.ogImagePublicId = uploaded.publicId;
    }

    const updated = await prisma.siteSettings.update({ where: { id: 1 }, data });
    if (oldPublicId) {
      await deleteStoredAsset(oldPublicId, 'upload');
    }

    res.json({ settings: mapSiteSettings(updated) });
  })
);

adminRouter.delete(
  '/settings/upload/:assetType',
  asyncHandler(async (req, res) => {
    const assetType = req.params.assetType;
    if (assetType !== 'logo' && assetType !== 'favicon' && assetType !== 'og') {
      throw new AppError(400, 'نوع الصورة غير مدعوم', 'INVALID_ASSET_TYPE');
    }

    const settings = await getOrCreateSiteSettings();
    const data: Record<string, null> = {};
    let oldPublicId: string | null = null;

    if (assetType === 'logo') {
      oldPublicId = settings.logoPublicId;
      data.logoUrl = null;
      data.logoPublicId = null;
    } else if (assetType === 'favicon') {
      oldPublicId = settings.faviconPublicId;
      data.faviconUrl = null;
      data.faviconPublicId = null;
    } else {
      oldPublicId = settings.ogImagePublicId;
      data.ogImageUrl = null;
      data.ogImagePublicId = null;
    }

    const updated = await prisma.siteSettings.update({ where: { id: 1 }, data });
    if (oldPublicId) await deleteStoredAsset(oldPublicId, 'upload');

    res.json({ settings: mapSiteSettings(updated) });
  })
);

// ==================== Shipping Zones ====================
adminRouter.get(
  '/shipping-zones',
  asyncHandler(async (_req, res) => {
    const settings = await getOrCreateSiteSettings();
    const rate = Number(settings.exchangeRateYerPerSar);
    const mode = settings.sarRoundingMode as SarRoundingMode;
    const zones = await prisma.shippingZone.findMany({
      orderBy: [{ sortOrder: 'asc' }, { nameAr: 'asc' }],
    });
    res.json({ shippingZones: zones.map((z) => mapShippingZone(z, rate, mode)) });
  })
);

adminRouter.post(
  '/shipping-zones',
  asyncHandler(async (req, res) => {
    const input = shippingZoneSchema.parse(req.body);
    const settings = await getOrCreateSiteSettings();
    const zone = await prisma.shippingZone.create({ data: input });
    res.status(201).json({
      shippingZone: mapShippingZone(
        zone,
        Number(settings.exchangeRateYerPerSar),
        settings.sarRoundingMode as SarRoundingMode
      ),
    });
  })
);

adminRouter.put(
  '/shipping-zones/:id',
  asyncHandler(async (req, res) => {
    const input = shippingZoneSchema.parse(req.body);
    const settings = await getOrCreateSiteSettings();
    const zone = await prisma.shippingZone.update({ where: { id: req.params.id }, data: input });
    res.json({
      shippingZone: mapShippingZone(
        zone,
        Number(settings.exchangeRateYerPerSar),
        settings.sarRoundingMode as SarRoundingMode
      ),
    });
  })
);

adminRouter.delete(
  '/shipping-zones/:id',
  asyncHandler(async (req, res) => {
    await prisma.shippingZone.delete({ where: { id: req.params.id } });
    res.json({ ok: true });
  })
);

// ==================== Payment Accounts ====================
adminRouter.get(
  '/payment-accounts',
  asyncHandler(async (_req, res) => {
    const accounts = await prisma.paymentAccount.findMany({
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'asc' }],
    });
    res.json({ paymentAccounts: accounts.map(mapPaymentAccount) });
  })
);

adminRouter.post(
  '/payment-accounts',
  asyncHandler(async (req, res) => {
    const input = paymentAccountSchema.parse(req.body);
    const account = await prisma.paymentAccount.create({ data: input });
    res.status(201).json({ paymentAccount: mapPaymentAccount(account) });
  })
);

adminRouter.put(
  '/payment-accounts/:id',
  asyncHandler(async (req, res) => {
    const input = paymentAccountSchema.parse(req.body);
    const account = await prisma.paymentAccount.update({ where: { id: req.params.id }, data: input });
    res.json({ paymentAccount: mapPaymentAccount(account) });
  })
);

adminRouter.delete(
  '/payment-accounts/:id',
  asyncHandler(async (req, res) => {
    const existing = await prisma.paymentAccount.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError(404, 'حساب الدفع غير موجود', 'NOT_FOUND');
    await prisma.paymentAccount.delete({ where: { id: req.params.id } });
    if (existing.logoPublicId) await deleteStoredAsset(existing.logoPublicId, 'upload');
    res.json({ ok: true });
  })
);

// ==================== Banners ====================
adminRouter.get(
  '/banners',
  asyncHandler(async (_req, res) => {
    const banners = await prisma.banner.findMany({
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
    });
    res.json({ banners: banners.map(mapBanner) });
  })
);

adminRouter.post(
  '/banners',
  imageUpload.single('image'),
  asyncHandler(async (req, res) => {
    const input = bannerSchema.parse({
      ...req.body,
      isActive: req.body.isActive === 'true' || req.body.isActive === true,
      sortOrder: req.body.sortOrder ?? 0,
    });
    const validated = assertValidImageFile(req.file, MAX_IMAGE_BYTES, 'صورة البانر');
    const uploaded = await uploadPublicImage(validated.buffer, validated.format, 'banners');

    const banner = await prisma.banner.create({
      data: {
        ...input,
        ctaLink: input.ctaLink || '/products',
        imageUrl: uploaded.url,
        imagePublicId: uploaded.publicId,
      },
    });
    res.status(201).json({ banner: mapBanner(banner) });
  })
);

adminRouter.put(
  '/banners/:id',
  imageUpload.single('image'),
  asyncHandler(async (req, res) => {
    const existing = await prisma.banner.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError(404, 'البانر غير موجود', 'NOT_FOUND');

    const input = bannerSchema.parse({
      ...req.body,
      isActive: req.body.isActive === 'true' || req.body.isActive === true,
      sortOrder: req.body.sortOrder ?? existing.sortOrder,
    });

    let imageUrl = existing.imageUrl;
    let imagePublicId = existing.imagePublicId;

    if (req.file) {
      const validated = assertValidImageFile(req.file, MAX_IMAGE_BYTES, 'صورة البانر');
      const uploaded = await uploadPublicImage(validated.buffer, validated.format, 'banners');
      imageUrl = uploaded.url;
      imagePublicId = uploaded.publicId;
    }

    const updated = await prisma.banner.update({
      where: { id: req.params.id },
      data: {
        ...input,
        ctaLink: input.ctaLink || '/products',
        imageUrl,
        imagePublicId,
      },
    });

    if (req.file && existing.imagePublicId) {
      await deleteStoredAsset(existing.imagePublicId, 'upload');
    }

    res.json({ banner: mapBanner(updated) });
  })
);

adminRouter.delete(
  '/banners/:id',
  asyncHandler(async (req, res) => {
    const existing = await prisma.banner.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError(404, 'البانر غير موجود', 'NOT_FOUND');
    await prisma.banner.delete({ where: { id: req.params.id } });
    if (existing.imagePublicId) await deleteStoredAsset(existing.imagePublicId, 'upload');
    res.json({ ok: true });
  })
);

// ==================== Categories ====================
adminRouter.get(
  '/categories',
  asyncHandler(async (_req, res) => {
    const categories = await prisma.category.findMany({
      include: { _count: { select: { products: true } } },
      orderBy: [{ sortOrder: 'asc' }, { nameAr: 'asc' }],
    });
    res.json({ categories: categories.map(mapCategory) });
  })
);

adminRouter.post(
  '/categories',
  imageUpload.single('image'),
  asyncHandler(async (req, res) => {
    const input = categorySchema.parse({
      ...req.body,
      isActive: req.body.isActive === 'true' || req.body.isActive === true,
      sortOrder: req.body.sortOrder ?? 0,
    });

    let imageUrl: string | null = null;
    let imagePublicId: string | null = null;
    if (req.file) {
      const validated = assertValidImageFile(req.file, MAX_IMAGE_BYTES, 'صورة القسم');
      const uploaded = await uploadPublicImage(validated.buffer, validated.format, 'categories');
      imageUrl = uploaded.url;
      imagePublicId = uploaded.publicId;
    }

    const category = await prisma.category.create({
      data: { ...input, imageUrl, imagePublicId },
      include: { _count: { select: { products: true } } },
    });
    res.status(201).json({ category: mapCategory(category) });
  })
);

adminRouter.put(
  '/categories/:id',
  imageUpload.single('image'),
  asyncHandler(async (req, res) => {
    const existing = await prisma.category.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError(404, 'القسم غير موجود', 'NOT_FOUND');

    const input = categorySchema.parse({
      ...req.body,
      isActive: req.body.isActive === 'true' || req.body.isActive === true,
      sortOrder: req.body.sortOrder ?? existing.sortOrder,
    });

    let imageUrl = existing.imageUrl;
    let imagePublicId = existing.imagePublicId;
    if (req.file) {
      const validated = assertValidImageFile(req.file, MAX_IMAGE_BYTES, 'صورة القسم');
      const uploaded = await uploadPublicImage(validated.buffer, validated.format, 'categories');
      imageUrl = uploaded.url;
      imagePublicId = uploaded.publicId;
    }

    const updated = await prisma.category.update({
      where: { id: req.params.id },
      data: { ...input, imageUrl, imagePublicId },
      include: { _count: { select: { products: true } } },
    });

    if (req.file && existing.imagePublicId) {
      await deleteStoredAsset(existing.imagePublicId, 'upload');
    }

    res.json({ category: mapCategory(updated) });
  })
);

adminRouter.delete(
  '/categories/:id',
  asyncHandler(async (req, res) => {
    const count = await prisma.product.count({ where: { categoryId: req.params.id } });
    if (count > 0) {
      throw new AppError(400, 'لا يمكن حذف قسم يحتوي على منتجات. انقل المنتجات أو احذفها أولاً.', 'CATEGORY_NOT_EMPTY');
    }
    const existing = await prisma.category.findUnique({ where: { id: req.params.id } });
    if (!existing) throw new AppError(404, 'القسم غير موجود', 'NOT_FOUND');
    await prisma.category.delete({ where: { id: req.params.id } });
    if (existing.imagePublicId) await deleteStoredAsset(existing.imagePublicId, 'upload');
    res.json({ ok: true });
  })
);

// ==================== Products ====================
adminRouter.get(
  '/products',
  asyncHandler(async (req, res) => {
    const settings = await getOrCreateSiteSettings();
    const rate = Number(settings.exchangeRateYerPerSar);
    const mode = settings.sarRoundingMode as SarRoundingMode;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const products = await prisma.product.findMany({
      where: search
        ? {
            OR: [
              { nameAr: { contains: search, mode: 'insensitive' } },
              { sku: { contains: search, mode: 'insensitive' } },
              { slug: { contains: search, mode: 'insensitive' } },
            ],
          }
        : undefined,
      include: {
        category: { select: { nameAr: true, slug: true } },
        images: true,
        variants: true,
      },
      orderBy: { createdAt: 'desc' },
    });

    res.json({ products: products.map((p) => mapProduct(p, rate, mode)) });
  })
);

adminRouter.get(
  '/products/:id',
  asyncHandler(async (req, res) => {
    const settings = await getOrCreateSiteSettings();
    const product = await prisma.product.findUnique({
      where: { id: req.params.id },
      include: {
        category: { select: { nameAr: true, slug: true } },
        images: true,
        variants: true,
      },
    });
    if (!product) throw new AppError(404, 'المنتج غير موجود', 'NOT_FOUND');
    res.json({
      product: mapProduct(
        product,
        Number(settings.exchangeRateYerPerSar),
        settings.sarRoundingMode as SarRoundingMode
      ),
    });
  })
);

adminRouter.post(
  '/products',
  asyncHandler(async (req, res) => {
    const input = productSchema.parse(req.body);
    const settings = await getOrCreateSiteSettings();

    if (input.hasVariants && input.variants.length === 0) {
      throw new AppError(400, 'يرجى إضافة خيار واحد على الأقل عند تفعيل المتغيرات', 'VARIANTS_REQUIRED');
    }

    const created = await prisma.product.create({
      data: {
        categoryId: input.categoryId,
        nameAr: input.nameAr,
        slug: input.slug,
        sku: input.sku || null,
        shortDescriptionAr: input.shortDescriptionAr,
        descriptionAr: input.descriptionAr,
        priceYer: input.priceYer,
        compareAtPriceYer: input.compareAtPriceYer ?? null,
        stock: input.hasVariants ? 0 : input.stock,
        lowStockThreshold: input.lowStockThreshold,
        hasVariants: input.hasVariants,
        isFeatured: input.isFeatured,
        isActive: input.isActive,
        variants: input.hasVariants
          ? {
              create: input.variants.map((v, idx) => ({
                labelAr: v.labelAr,
                attributes: v.attributes,
                sku: v.sku || null,
                priceYer: v.priceYer ?? null,
                stock: v.stock,
                isActive: v.isActive,
                sortOrder: v.sortOrder ?? idx,
              })),
            }
          : undefined,
      },
      include: {
        category: { select: { nameAr: true, slug: true } },
        images: true,
        variants: true,
      },
    });

    res.status(201).json({
      product: mapProduct(
        created,
        Number(settings.exchangeRateYerPerSar),
        settings.sarRoundingMode as SarRoundingMode
      ),
    });
  })
);

adminRouter.put(
  '/products/:id',
  asyncHandler(async (req, res) => {
    const input = productSchema.parse(req.body);
    const settings = await getOrCreateSiteSettings();
    const existing = await prisma.product.findUnique({
      where: { id: req.params.id },
      include: { variants: true },
    });
    if (!existing) throw new AppError(404, 'المنتج غير موجود', 'NOT_FOUND');

    if (input.hasVariants && input.variants.length === 0) {
      throw new AppError(400, 'يرجى إضافة خيار واحد على الأقل عند تفعيل المتغيرات', 'VARIANTS_REQUIRED');
    }

    const updated = await prisma.$transaction(async (tx) => {
      await tx.product.update({
        where: { id: req.params.id },
        data: {
          categoryId: input.categoryId,
          nameAr: input.nameAr,
          slug: input.slug,
          sku: input.sku || null,
          shortDescriptionAr: input.shortDescriptionAr,
          descriptionAr: input.descriptionAr,
          priceYer: input.priceYer,
          compareAtPriceYer: input.compareAtPriceYer ?? null,
          stock: input.hasVariants ? 0 : input.stock,
          lowStockThreshold: input.lowStockThreshold,
          hasVariants: input.hasVariants,
          isFeatured: input.isFeatured,
          isActive: input.isActive,
        },
      });

      if (input.hasVariants) {
        const incomingIds = new Set(input.variants.map((v) => v.id).filter(Boolean) as string[]);
        const toDelete = existing.variants.filter((v) => !incomingIds.has(v.id)).map((v) => v.id);
        if (toDelete.length > 0) {
          await tx.productVariant.deleteMany({ where: { id: { in: toDelete } } });
        }

        for (let idx = 0; idx < input.variants.length; idx++) {
          const v = input.variants[idx];
          if (v.id && existing.variants.some((ev) => ev.id === v.id)) {
            await tx.productVariant.update({
              where: { id: v.id },
              data: {
                labelAr: v.labelAr,
                attributes: v.attributes,
                sku: v.sku || null,
                priceYer: v.priceYer ?? null,
                stock: v.stock,
                isActive: v.isActive,
                sortOrder: v.sortOrder ?? idx,
              },
            });
          } else {
            await tx.productVariant.create({
              data: {
                productId: req.params.id,
                labelAr: v.labelAr,
                attributes: v.attributes,
                sku: v.sku || null,
                priceYer: v.priceYer ?? null,
                stock: v.stock,
                isActive: v.isActive,
                sortOrder: v.sortOrder ?? idx,
              },
            });
          }
        }
      } else {
        await tx.productVariant.deleteMany({ where: { productId: req.params.id } });
      }

      return tx.product.findUniqueOrThrow({
        where: { id: req.params.id },
        include: {
          category: { select: { nameAr: true, slug: true } },
          images: true,
          variants: true,
        },
      });
    });

    res.json({
      product: mapProduct(
        updated,
        Number(settings.exchangeRateYerPerSar),
        settings.sarRoundingMode as SarRoundingMode
      ),
    });
  })
);

adminRouter.post(
  '/products/:id/images',
  imageUpload.array('images', 8),
  asyncHandler(async (req, res) => {
    const product = await prisma.product.findUnique({
      where: { id: req.params.id },
      include: { images: true },
    });
    if (!product) throw new AppError(404, 'المنتج غير موجود', 'NOT_FOUND');

    const files = (req.files as Express.Multer.File[]) ?? [];
    if (files.length === 0) {
      throw new AppError(400, 'يرجى اختيار صورة واحدة على الأقل', 'FILES_REQUIRED');
    }

    const hasPrimaryAlready = product.images.some((i) => i.isPrimary);
    const createdImages = [];

    for (let idx = 0; idx < files.length; idx++) {
      const validated = assertValidImageFile(files[idx], MAX_IMAGE_BYTES, 'صورة المنتج');
      const uploaded = await uploadPublicImage(validated.buffer, validated.format, 'products');
      const img = await prisma.productImage.create({
        data: {
          productId: product.id,
          url: uploaded.url,
          publicId: uploaded.publicId,
          altAr: product.nameAr,
          isPrimary: !hasPrimaryAlready && idx === 0,
          sortOrder: product.images.length + idx,
        },
      });
      createdImages.push(img);
    }

    res.status(201).json({ images: createdImages });
  })
);

adminRouter.patch(
  '/products/:id/images/:imageId/primary',
  asyncHandler(async (req, res) => {
    await prisma.$transaction([
      prisma.productImage.updateMany({
        where: { productId: req.params.id },
        data: { isPrimary: false },
      }),
      prisma.productImage.update({
        where: { id: req.params.imageId },
        data: { isPrimary: true },
      }),
    ]);
    res.json({ ok: true });
  })
);

adminRouter.delete(
  '/products/:id/images/:imageId',
  asyncHandler(async (req, res) => {
    const img = await prisma.productImage.findFirst({
      where: { id: req.params.imageId, productId: req.params.id },
    });
    if (!img) throw new AppError(404, 'الصورة غير موجودة', 'NOT_FOUND');
    await prisma.productImage.delete({ where: { id: img.id } });
    if (img.publicId) await deleteStoredAsset(img.publicId, 'upload');

    if (img.isPrimary) {
      const firstRemaining = await prisma.productImage.findFirst({
        where: { productId: req.params.id },
        orderBy: { sortOrder: 'asc' },
      });
      if (firstRemaining) {
        await prisma.productImage.update({
          where: { id: firstRemaining.id },
          data: { isPrimary: true },
        });
      }
    }

    res.json({ ok: true });
  })
);

adminRouter.delete(
  '/products/:id',
  asyncHandler(async (req, res) => {
    const product = await prisma.product.findUnique({
      where: { id: req.params.id },
      include: { images: true },
    });
    if (!product) throw new AppError(404, 'المنتج غير موجود', 'NOT_FOUND');
    await prisma.product.delete({ where: { id: product.id } });
    for (const img of product.images) {
      if (img.publicId) await deleteStoredAsset(img.publicId, 'upload');
    }
    res.json({ ok: true });
  })
);

// ==================== Orders & Receipt Verification ====================
adminRouter.get(
  '/orders',
  asyncHandler(async (req, res) => {
    const status = typeof req.query.status === 'string' && req.query.status !== 'ALL' ? req.query.status : undefined;
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';

    const where: Record<string, unknown> = {};
    if (status) where.status = status;
    if (search) {
      where.OR = [
        { orderNumber: { contains: search, mode: 'insensitive' } },
        { customerName: { contains: search, mode: 'insensitive' } },
        { customerPhone: { contains: search, mode: 'insensitive' } },
      ];
    }

    const orders = await prisma.order.findMany({
      where,
      include: { items: true, receipts: true, statusHistory: true },
      orderBy: { createdAt: 'desc' },
    });

    res.json({
      orders: orders.map((o) => mapOrder(o, { includeSignedReceipts: false })),
    });
  })
);

adminRouter.get(
  '/orders/:id',
  asyncHandler(async (req, res) => {
    const order = await prisma.order.findUnique({
      where: { id: req.params.id },
      include: { items: true, receipts: true, statusHistory: true },
    });
    if (!order) throw new AppError(404, 'الطلب غير موجود', 'NOT_FOUND');

    res.json({
      order: mapOrder(order, { includeSignedReceipts: true }),
    });
  })
);

adminRouter.post(
  '/orders/:id/review-receipt',
  asyncHandler(async (req, res) => {
    const input = reviewReceiptSchema.parse(req.body);
    const updated = await reviewOrderReceipt(req.params.id, input, req.user!.id);
    res.json({
      order: mapOrder(updated, { includeSignedReceipts: true }),
    });
  })
);

adminRouter.patch(
  '/orders/:id/status',
  asyncHandler(async (req, res) => {
    const input = updateOrderStatusSchema.parse(req.body);
    const updated = await updateOrderStatus(req.params.id, input.status, input.note, req.user!.id);
    res.json({
      order: mapOrder(updated, { includeSignedReceipts: true }),
    });
  })
);

// Helper preview endpoint for exchange rate calculation
adminRouter.get(
  '/currency-preview',
  asyncHandler(async (req, res) => {
    const amountYer = Number(req.query.amountYer) || 0;
    const rate = Number(req.query.rate) || 140;
    const mode = (req.query.mode as SarRoundingMode) || 'CEIL_INT';
    res.json({
      amountYer,
      rate,
      mode,
      amountSar: convertYerToSar(amountYer, rate, mode),
    });
  })
);
