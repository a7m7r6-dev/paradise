import type {
  Banner,
  Category,
  Order,
  OrderItem,
  OrderStatusHistory,
  PaymentAccount,
  PaymentReceipt,
  Product,
  ProductImage,
  ProductVariant,
  ShippingZone,
  SiteSettings,
} from '@prisma/client';
import {
  convertYerToSar,
  type BannerDTO,
  type CategoryDTO,
  type PaymentAccountDTO,
  type ProductDTO,
  type ProductVariantDTO,
  type SarRoundingMode,
  type ShippingZoneDTO,
  type SiteConfigDTO,
} from '@paradise/shared';
import { getSignedReceiptUrl } from '../services/storage.service.js';

export function mapSiteSettings(settings: SiteSettings): SiteConfigDTO {
  const socialLinks =
    settings.socialLinks && typeof settings.socialLinks === 'object' && !Array.isArray(settings.socialLinks)
      ? (settings.socialLinks as SiteConfigDTO['socialLinks'])
      : {};

  return {
    id: settings.id,
    storeNameAr: settings.storeNameAr,
    storeNameEn: settings.storeNameEn,
    taglineAr: settings.taglineAr,
    descriptionAr: settings.descriptionAr,
    logoUrl: settings.logoUrl,
    faviconUrl: settings.faviconUrl,
    ogImageUrl: settings.ogImageUrl,
    announcementEnabled: settings.announcementEnabled,
    announcementText: settings.announcementText,
    announcementLink: settings.announcementLink,
    contactPhone: settings.contactPhone,
    contactWhatsappDisplay: settings.contactWhatsappDisplay,
    contactEmail: settings.contactEmail,
    addressAr: settings.addressAr,
    workingHoursAr: settings.workingHoursAr,
    socialLinks,
    footerAboutAr: settings.footerAboutAr,
    copyrightText: settings.copyrightText,
    shippingPolicyAr: settings.shippingPolicyAr,
    returnPolicyAr: settings.returnPolicyAr,
    exchangeRateYerPerSar: Number(settings.exchangeRateYerPerSar),
    sarRoundingMode: settings.sarRoundingMode as SarRoundingMode,
    showSarEquivalent: settings.showSarEquivalent,
    primaryCurrencyLabel: settings.primaryCurrencyLabel,
    secondaryCurrencyLabel: settings.secondaryCurrencyLabel,
    freeShippingThresholdYer: settings.freeShippingThresholdYer,
    seoTitle: settings.seoTitle,
    seoDescription: settings.seoDescription,
    heroBadgeAr: settings.heroBadgeAr,
    heroTitleAr: settings.heroTitleAr,
    heroSubtitleAr: settings.heroSubtitleAr,
    heroCtaTextAr: settings.heroCtaTextAr,
    heroCtaLink: settings.heroCtaLink,
    updatedAt: settings.updatedAt.toISOString(),
  };
}

export function mapShippingZone(
  zone: ShippingZone,
  exchangeRate: number,
  roundingMode: SarRoundingMode
): ShippingZoneDTO {
  return {
    id: zone.id,
    nameAr: zone.nameAr,
    feeYer: zone.feeYer,
    feeSar: convertYerToSar(zone.feeYer, exchangeRate, roundingMode),
    estimatedDaysAr: zone.estimatedDaysAr,
    isActive: zone.isActive,
    sortOrder: zone.sortOrder,
  };
}

export function mapPaymentAccount(account: PaymentAccount): PaymentAccountDTO {
  return {
    id: account.id,
    nameAr: account.nameAr,
    type: account.type,
    accountHolder: account.accountHolder,
    accountNumber: account.accountNumber,
    currency: account.currency,
    instructionsAr: account.instructionsAr,
    logoUrl: account.logoUrl,
    isActive: account.isActive,
    sortOrder: account.sortOrder,
  };
}

export function mapBanner(banner: Banner): BannerDTO {
  return {
    id: banner.id,
    titleAr: banner.titleAr,
    subtitleAr: banner.subtitleAr,
    badgeAr: banner.badgeAr,
    ctaTextAr: banner.ctaTextAr,
    ctaLink: banner.ctaLink,
    imageUrl: banner.imageUrl,
    mobileImageUrl: banner.mobileImageUrl,
    isActive: banner.isActive,
    sortOrder: banner.sortOrder,
  };
}

export function mapCategory(
  category: Category & { _count?: { products: number } }
): CategoryDTO {
  return {
    id: category.id,
    nameAr: category.nameAr,
    slug: category.slug,
    descriptionAr: category.descriptionAr,
    imageUrl: category.imageUrl,
    isActive: category.isActive,
    sortOrder: category.sortOrder,
    productCount: category._count?.products,
  };
}

type FullProduct = Product & {
  category?: { nameAr: string; slug: string };
  images: ProductImage[];
  variants: ProductVariant[];
};

export function mapProduct(
  product: FullProduct,
  exchangeRate: number,
  roundingMode: SarRoundingMode
): ProductDTO {
  const sortedImages = [...product.images].sort((a, b) => {
    if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
    return a.sortOrder - b.sortOrder;
  });

  const mappedVariants: ProductVariantDTO[] = [...product.variants]
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .map((variant) => {
      const effectivePriceYer = variant.priceYer ?? product.priceYer;
      const attrs =
        variant.attributes && typeof variant.attributes === 'object' && !Array.isArray(variant.attributes)
          ? (variant.attributes as Record<string, string>)
          : {};
      return {
        id: variant.id,
        labelAr: variant.labelAr,
        attributes: attrs,
        sku: variant.sku,
        priceYer: variant.priceYer,
        effectivePriceYer,
        effectivePriceSar: convertYerToSar(effectivePriceYer, exchangeRate, roundingMode),
        stock: variant.stock,
        isActive: variant.isActive,
        sortOrder: variant.sortOrder,
      };
    });

  const activeVariants = mappedVariants.filter((v) => v.isActive);
  const totalAvailableStock = product.hasVariants
    ? activeVariants.reduce((sum, v) => sum + v.stock, 0)
    : product.stock;

  return {
    id: product.id,
    categoryId: product.categoryId,
    categoryNameAr: product.category?.nameAr,
    categorySlug: product.category?.slug,
    nameAr: product.nameAr,
    slug: product.slug,
    sku: product.sku,
    shortDescriptionAr: product.shortDescriptionAr,
    descriptionAr: product.descriptionAr,
    priceYer: product.priceYer,
    priceSar: convertYerToSar(product.priceYer, exchangeRate, roundingMode),
    compareAtPriceYer: product.compareAtPriceYer,
    compareAtPriceSar: product.compareAtPriceYer
      ? convertYerToSar(product.compareAtPriceYer, exchangeRate, roundingMode)
      : null,
    stock: product.stock,
    totalAvailableStock,
    lowStockThreshold: product.lowStockThreshold,
    hasVariants: product.hasVariants,
    isFeatured: product.isFeatured,
    isActive: product.isActive,
    primaryImageUrl: sortedImages[0]?.url ?? null,
    images: sortedImages.map((img) => ({
      id: img.id,
      url: img.url,
      altAr: img.altAr,
      isPrimary: img.isPrimary,
      sortOrder: img.sortOrder,
    })),
    variants: mappedVariants,
    createdAt: product.createdAt.toISOString(),
  };
}

type FullOrder = Order & {
  items: OrderItem[];
  receipts: PaymentReceipt[];
  statusHistory: OrderStatusHistory[];
};

export function mapOrder(order: FullOrder, options: { includeSignedReceipts: boolean }) {
  return {
    id: order.id,
    orderNumber: order.orderNumber,
    status: order.status,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    cityNameSnapshot: order.cityNameSnapshot,
    addressDetails: order.addressDetails,
    customerNotes: order.customerNotes,
    subtotalYer: order.subtotalYer,
    shippingFeeYer: order.shippingFeeYer,
    totalYer: order.totalYer,
    exchangeRateSnapshot: Number(order.exchangeRateSnapshot),
    sarRoundingModeSnapshot: order.sarRoundingModeSnapshot,
    subtotalSarSnapshot: Number(order.subtotalSarSnapshot),
    shippingFeeSarSnapshot: Number(order.shippingFeeSarSnapshot),
    totalSarSnapshot: Number(order.totalSarSnapshot),
    paymentMethodNameSnapshot: order.paymentMethodNameSnapshot,
    paymentAccountSnapshot: order.paymentAccountSnapshot,
    paymentCurrencySnapshot: order.paymentCurrencySnapshot,
    stockRestored: order.stockRestored,
    adminNotes: options.includeSignedReceipts ? order.adminNotes : undefined,
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
    items: order.items.map((item) => ({
      id: item.id,
      productId: item.productId,
      variantId: item.variantId,
      productNameAr: item.productNameAr,
      variantLabelAr: item.variantLabelAr,
      imageUrl: item.imageUrl,
      sku: item.sku,
      unitPriceYer: item.unitPriceYer,
      unitPriceSar: Number(item.unitPriceSar),
      quantity: item.quantity,
      lineTotalYer: item.lineTotalYer,
      lineTotalSar: Number(item.lineTotalSar),
    })),
    receipts: [...order.receipts]
      .sort((a, b) => b.uploadedAt.getTime() - a.uploadedAt.getTime())
      .map((r) => ({
        id: r.id,
        status: r.status,
        rejectionReason: r.rejectionReason,
        senderName: r.senderName,
        transferReference: r.transferReference,
        uploadedAt: r.uploadedAt.toISOString(),
        reviewedAt: r.reviewedAt?.toISOString() ?? null,
        signedUrl: options.includeSignedReceipts
          ? getSignedReceiptUrl(r.publicId, r.format, r.storageProvider, 600)
          : null,
      })),
    statusHistory: [...order.statusHistory]
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((h) => ({
        id: h.id,
        fromStatus: h.fromStatus,
        toStatus: h.toStatus,
        note: h.note,
        createdAt: h.createdAt.toISOString(),
      })),
  };
}
