export * from './currency.js';
export * from './phone.js';
export * from './order-status.js';
export * from './schemas.js';

export interface SetupChecklistItem {
  key: string;
  labelAr: string;
  done: boolean;
  href: string;
  hintAr: string;
}

export interface SiteConfigDTO {
  id: number;
  storeNameAr: string;
  storeNameEn: string;
  taglineAr: string;
  descriptionAr: string;
  logoUrl: string | null;
  faviconUrl: string | null;
  ogImageUrl: string | null;
  announcementEnabled: boolean;
  announcementText: string;
  announcementLink: string | null;
  contactPhone: string;
  contactWhatsappDisplay: string;
  contactEmail: string;
  addressAr: string;
  workingHoursAr: string;
  socialLinks: {
    instagram?: string | null;
    facebook?: string | null;
    tiktok?: string | null;
    x?: string | null;
    snapchat?: string | null;
    telegram?: string | null;
    youtube?: string | null;
  };
  footerAboutAr: string;
  copyrightText: string;
  shippingPolicyAr: string;
  returnPolicyAr: string;
  exchangeRateYerPerSar: number;
  sarRoundingMode: 'CEIL_INT' | 'NEAREST_HALF' | 'NEAREST_INT' | 'EXACT_2';
  showSarEquivalent: boolean;
  primaryCurrencyLabel: string;
  secondaryCurrencyLabel: string;
  freeShippingThresholdYer: number | null;
  seoTitle: string;
  seoDescription: string;
  heroBadgeAr: string;
  heroTitleAr: string;
  heroSubtitleAr: string;
  heroCtaTextAr: string;
  heroCtaLink: string | null;
  updatedAt: string;
}

export interface ShippingZoneDTO {
  id: string;
  nameAr: string;
  feeYer: number;
  feeSar: number;
  estimatedDaysAr: string;
  isActive: boolean;
  sortOrder: number;
}

export interface PaymentAccountDTO {
  id: string;
  nameAr: string;
  type: 'BANK' | 'WALLET';
  accountHolder: string;
  accountNumber: string;
  currency: 'YER' | 'SAR';
  instructionsAr: string;
  logoUrl: string | null;
  isActive: boolean;
  sortOrder: number;
}

export interface BannerDTO {
  id: string;
  titleAr: string;
  subtitleAr: string;
  badgeAr: string;
  ctaTextAr: string;
  ctaLink: string | null;
  imageUrl: string;
  mobileImageUrl: string | null;
  isActive: boolean;
  sortOrder: number;
}

export interface CategoryDTO {
  id: string;
  nameAr: string;
  slug: string;
  descriptionAr: string;
  imageUrl: string | null;
  isActive: boolean;
  sortOrder: number;
  productCount?: number;
}

export interface ProductImageDTO {
  id: string;
  url: string;
  altAr: string;
  isPrimary: boolean;
  sortOrder: number;
}

export interface ProductVariantDTO {
  id: string;
  labelAr: string;
  attributes: Record<string, string>;
  sku: string | null;
  priceYer: number | null;
  effectivePriceYer: number;
  effectivePriceSar: number;
  stock: number;
  isActive: boolean;
  sortOrder: number;
}

export interface ProductDTO {
  id: string;
  categoryId: string;
  categoryNameAr?: string;
  categorySlug?: string;
  nameAr: string;
  slug: string;
  sku: string | null;
  shortDescriptionAr: string;
  descriptionAr: string;
  priceYer: number;
  priceSar: number;
  compareAtPriceYer: number | null;
  compareAtPriceSar: number | null;
  stock: number;
  totalAvailableStock: number;
  lowStockThreshold: number;
  hasVariants: boolean;
  isFeatured: boolean;
  isActive: boolean;
  primaryImageUrl: string | null;
  images: ProductImageDTO[];
  variants: ProductVariantDTO[];
  createdAt: string;
}

export interface PublicSitePayload {
  settings: SiteConfigDTO;
  shippingZones: ShippingZoneDTO[];
  paymentAccounts: PaymentAccountDTO[];
}

export const ACCOUNT_STATUSES = ['PENDING_APPROVAL', 'ACTIVE', 'SUSPENDED'] as const;
export type AccountStatus = (typeof ACCOUNT_STATUSES)[number];

export const ACCOUNT_STATUS_LABELS: Record<AccountStatus, string> = {
  PENDING_APPROVAL: 'بانتظار التفعيل',
  ACTIVE: 'مفعّل',
  SUSPENDED: 'موقوف',
};

export const VERIFICATION_METHODS = ['NONE', 'TELEGRAM', 'WHATSAPP', 'ADMIN'] as const;
export type VerificationMethod = (typeof VERIFICATION_METHODS)[number];

export const VERIFICATION_METHOD_LABELS: Record<VerificationMethod, string> = {
  NONE: 'غير موثّق',
  TELEGRAM: 'تيليجرام',
  WHATSAPP: 'واتساب',
  ADMIN: 'الإدارة',
};

export interface AuthUserDTO {
  id: string;
  name: string;
  phone: string;
  role: 'CUSTOMER' | 'ADMIN';
  status: AccountStatus;
  verificationMethod: VerificationMethod;
  verifiedAt: string | null;
  telegramLinked: boolean;
  whatsappVerificationCode: string | null;
  createdAt: string;
}

export interface TelegramPairingCipherDTO {
  cipher: string;
  expiresAt: string;
  botUsername: string;
  deepLink: string | null;
  telegramEnabled: boolean;
}

