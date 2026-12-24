import { z } from 'zod';
import { normalizeDigits, normalizePhoneNumber } from './phone.js';
import { ORDER_STATUSES } from './order-status.js';

export const sarRoundingModeSchema = z.enum([
  'CEIL_INT',
  'NEAREST_HALF',
  'NEAREST_INT',
  'EXACT_2',
]);

export const phoneSchema = z
  .string()
  .trim()
  .min(8, 'رقم الهاتف قصير جداً')
  .max(24, 'رقم الهاتف غير صالح')
  .transform((val, ctx) => {
    const normalized = normalizePhoneNumber(val);
    if (!normalized) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'يرجى إدخال رقم جوال يمني أو سعودي أو دولي صحيح',
      });
      return z.NEVER;
    }
    return normalized;
  });

export const registerSchema = z.object({
  name: z.string().trim().min(2, 'الاسم يجب أن يكون حرفين على الأقل').max(80),
  phone: phoneSchema,
  password: z.string().min(6, 'كلمة المرور يجب أن تكون 6 أحرف على الأقل').max(100),
});

export const loginSchema = z.object({
  phone: phoneSchema,
  password: z.string().min(1, 'كلمة المرور مطلوبة'),
});

const optionalUrlSchema = z
  .string()
  .trim()
  .max(300)
  .refine(
    (v) => v === '' || v.startsWith('https://') || v.startsWith('http://') || v.startsWith('/'),
    'يجب أن يبدأ الرابط بـ https:// أو http:// أو /'
  )
  .optional()
  .nullable();

export const socialLinksSchema = z.object({
  instagram: optionalUrlSchema,
  facebook: optionalUrlSchema,
  tiktok: optionalUrlSchema,
  x: optionalUrlSchema,
  snapchat: optionalUrlSchema,
  telegram: optionalUrlSchema,
  youtube: optionalUrlSchema,
});

export const siteSettingsUpdateSchema = z.object({
  storeNameAr: z.string().trim().min(2, 'اسم المتجر بالعربية مطلوب').max(80),
  storeNameEn: z.string().trim().min(2, 'اسم المتجر بالإنجليزية مطلوب').max(80),
  taglineAr: z.string().trim().max(180).default(''),
  descriptionAr: z.string().trim().max(600).default(''),
  announcementEnabled: z.boolean().default(false),
  announcementText: z.string().trim().max(240).default(''),
  announcementLink: optionalUrlSchema,
  contactPhone: z.string().trim().max(40).default(''),
  contactWhatsappDisplay: z.string().trim().max(40).default(''),
  contactEmail: z
    .string()
    .trim()
    .max(120)
    .refine((v) => v === '' || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v), 'البريد الإلكتروني غير صالح')
    .default(''),
  addressAr: z.string().trim().max(260).default(''),
  workingHoursAr: z.string().trim().max(160).default(''),
  socialLinks: socialLinksSchema.default({}),
  footerAboutAr: z.string().trim().max(400).default(''),
  copyrightText: z.string().trim().max(180).default(''),
  shippingPolicyAr: z.string().trim().max(2000).default(''),
  returnPolicyAr: z.string().trim().max(2000).default(''),
  exchangeRateYerPerSar: z.coerce
    .number()
    .positive('سعر الصرف يجب أن يكون أكبر من صفر')
    .max(100000, 'سعر الصرف غير منطقي'),
  sarRoundingMode: sarRoundingModeSchema.default('CEIL_INT'),
  showSarEquivalent: z.boolean().default(true),
  primaryCurrencyLabel: z.string().trim().min(1).max(16).default('ر.ي'),
  secondaryCurrencyLabel: z.string().trim().min(1).max(16).default('ر.س'),
  freeShippingThresholdYer: z.coerce.number().int().min(0).max(100000000).nullable().optional(),
  seoTitle: z.string().trim().max(140).default(''),
  seoDescription: z.string().trim().max(320).default(''),
  heroBadgeAr: z.string().trim().max(60).default(''),
  heroTitleAr: z.string().trim().max(140).default(''),
  heroSubtitleAr: z.string().trim().max(320).default(''),
  heroCtaTextAr: z.string().trim().max(40).default('تسوق الآن'),
  heroCtaLink: optionalUrlSchema,
});

export const shippingZoneSchema = z.object({
  nameAr: z.string().trim().min(2, 'اسم المدينة/المنطقة مطلوب').max(100),
  feeYer: z.coerce.number().int().min(0, 'رسوم الشحن لا يمكن أن تكون سالبة').max(10000000),
  estimatedDaysAr: z.string().trim().max(80).default('1 - 3 أيام عمل'),
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
});

export const paymentAccountSchema = z.object({
  nameAr: z.string().trim().min(2, 'اسم البنك أو المحفظة مطلوب').max(100),
  type: z.enum(['BANK', 'WALLET']),
  accountHolder: z.string().trim().min(2, 'اسم صاحب الحساب مطلوب').max(120),
  accountNumber: z.string().trim().min(3, 'رقم الحساب/المحفظة مطلوب').max(80),
  currency: z.enum(['YER', 'SAR']),
  instructionsAr: z.string().trim().max(600).default(''),
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
});

export const bannerSchema = z.object({
  titleAr: z.string().trim().min(2, 'عنوان البانر مطلوب').max(120),
  subtitleAr: z.string().trim().max(260).default(''),
  badgeAr: z.string().trim().max(60).default(''),
  ctaTextAr: z.string().trim().max(40).default('اكتشف الآن'),
  ctaLink: optionalUrlSchema,
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
});

export const categorySchema = z.object({
  nameAr: z.string().trim().min(2, 'اسم القسم مطلوب').max(100),
  slug: z
    .string()
    .trim()
    .min(2)
    .max(120)
    .regex(/^[a-z0-9-]+$/, 'المعرف يجب أن يحتوي أحرفاً إنجليزية صغيرة وأرقاماً وشرطات فقط'),
  descriptionAr: z.string().trim().max(500).default(''),
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
});

export const productVariantInputSchema = z.object({
  id: z.string().optional(),
  labelAr: z.string().trim().min(1, 'اسم الخيار مطلوب').max(120),
  attributes: z.record(z.string(), z.string()).default({}),
  sku: z.string().trim().max(60).optional().nullable(),
  priceYer: z.coerce.number().int().positive('السعر يجب أن يكون أكبر من صفر').max(100000000).nullable().optional(),
  stock: z.coerce.number().int().min(0, 'المخزون لا يمكن أن يكون سالباً').max(1000000),
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
});

export const productSchema = z
  .object({
    categoryId: z.string().trim().min(1, 'القسم مطلوب'),
    nameAr: z.string().trim().min(2, 'اسم المنتج مطلوب').max(160),
    slug: z
      .string()
      .trim()
      .min(2)
      .max(160)
      .regex(/^[a-z0-9-]+$/, 'الرابط المختصر يجب أن يحتوي أحرفاً إنجليزية صغيرة وأرقاماً وشرطات فقط'),
    sku: z.string().trim().max(60).optional().nullable(),
    shortDescriptionAr: z.string().trim().max(260).default(''),
    descriptionAr: z.string().trim().max(5000).default(''),
    priceYer: z.coerce.number().int().positive('السعر بالريال اليمني يجب أن يكون أكبر من صفر').max(100000000),
    compareAtPriceYer: z.coerce.number().int().positive().max(100000000).nullable().optional(),
    stock: z.coerce.number().int().min(0).max(1000000).default(0),
    lowStockThreshold: z.coerce.number().int().min(0).max(1000).default(5),
    hasVariants: z.boolean().default(false),
    isFeatured: z.boolean().default(false),
    isActive: z.boolean().default(true),
    variants: z.array(productVariantInputSchema).max(50, 'الحد الأقصى لعدد الخيارات هو 50').default([]),
  })
  .superRefine((val, ctx) => {
    if (
      val.compareAtPriceYer !== null &&
      val.compareAtPriceYer !== undefined &&
      val.compareAtPriceYer <= val.priceYer
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['compareAtPriceYer'],
        message: 'السعر قبل الخصم يجب أن يكون أكبر من السعر الحالي',
      });
    }
  });

export const orderItemRequestSchema = z.object({
  productId: z.string().trim().min(1),
  variantId: z.string().trim().min(1).nullable().optional(),
  quantity: z.coerce.number().int().min(1, 'الكمية يجب أن تكون 1 على الأقل').max(99),
});

export const createOrderPayloadSchema = z.object({
  customerName: z.string().trim().min(2, 'الاسم الكامل مطلوب').max(100),
  customerPhone: phoneSchema,
  shippingZoneId: z.string().trim().min(1, 'يرجى اختيار منطقة الشحن'),
  addressDetails: z.string().trim().min(5, 'يرجى إدخال تفاصيل العنوان').max(400),
  customerNotes: z.string().trim().max(400).optional().default(''),
  paymentAccountId: z.string().trim().min(1, 'يرجى اختيار حساب الدفع المحول إليه'),
  senderName: z.string().trim().max(120).optional().default(''),
  transferReference: z.string().trim().max(100).optional().default(''),
  items: z.array(orderItemRequestSchema).min(1, 'السلة فارغة').max(50, 'تجاوزت السلة الحد الأقصى لعدد الأصناف'),
});

export const trackOrderSchema = z.object({
  orderNumber: z
    .string()
    .trim()
    .min(4, 'رقم الطلب مطلوب')
    .max(40)
    .transform((v) => v.toUpperCase()),
  customerPhone: phoneSchema.optional(),
});

export const verifyActivationCodeSchema = z.object({
  code: z
    .string()
    .trim()
    .transform((v) => normalizeDigits(v).replace(/\s+/g, ''))
    .pipe(z.string().regex(/^\d{6}$/, 'كود التفعيل يجب أن يتكون من 6 أرقام')),
});

export const adminUpdateUserStatusSchema = z.object({
  status: z.enum(['PENDING_APPROVAL', 'ACTIVE', 'SUSPENDED']),
  verificationMethod: z.enum(['WHATSAPP', 'ADMIN']).optional(),
});

export const cartValidateSchema = z.object({
  items: z
    .array(
      z.object({
        productId: z.string().trim().min(1),
        variantId: z.string().trim().min(1).nullable().optional(),
      })
    )
    .max(50, 'تجاوزت السلة الحد الأقصى لعدد الأصناف'),
});

export const currencyPreviewQuerySchema = z.object({
  amountYer: z.coerce.number().min(0, 'المبلغ لا يمكن أن يكون سالباً').max(1_000_000_000).default(0),
  rate: z.coerce.number().positive('سعر الصرف يجب أن يكون أكبر من صفر').max(100_000).default(140),
  mode: sarRoundingModeSchema.default('CEIL_INT'),
});

export const reviewReceiptSchema = z
  .object({
    decision: z.enum(['APPROVE', 'REJECT_RETRY', 'REJECT_FINAL']),
    rejectionReason: z.string().trim().max(400).optional().default(''),
    adminNote: z.string().trim().max(400).optional().default(''),
  })
  .superRefine((val, ctx) => {
    if (val.decision !== 'APPROVE' && val.rejectionReason.trim().length < 4) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['rejectionReason'],
        message: 'يرجى كتابة سبب الرفض بوضوح ليظهر للعميل',
      });
    }
  });

export const updateOrderStatusSchema = z.object({
  status: z.enum(ORDER_STATUSES),
  note: z.string().trim().max(400).optional().default(''),
});

export type SocialLinks = z.infer<typeof socialLinksSchema>;
export type SiteSettingsUpdateInput = z.infer<typeof siteSettingsUpdateSchema>;
export type ShippingZoneInput = z.infer<typeof shippingZoneSchema>;
export type PaymentAccountInput = z.infer<typeof paymentAccountSchema>;
export type BannerInput = z.infer<typeof bannerSchema>;
export type CategoryInput = z.infer<typeof categorySchema>;
export type ProductInput = z.infer<typeof productSchema>;
export type ProductVariantInput = z.infer<typeof productVariantInputSchema>;
export type CreateOrderPayload = z.infer<typeof createOrderPayloadSchema>;
export type ReviewReceiptInput = z.infer<typeof reviewReceiptSchema>;
export type VerifyActivationCodeInput = z.infer<typeof verifyActivationCodeSchema>;
export type AdminUpdateUserStatusInput = z.infer<typeof adminUpdateUserStatusSchema>;
export type CartValidateInput = z.infer<typeof cartValidateSchema>;
export type CurrencyPreviewQueryInput = z.infer<typeof currencyPreviewQuerySchema>;
