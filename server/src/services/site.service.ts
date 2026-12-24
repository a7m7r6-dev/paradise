import type { SiteSettings } from '@prisma/client';
import type { SetupChecklistItem } from '@paradise/shared';
import { prisma } from '../config/prisma.js';

export async function getOrCreateSiteSettings(): Promise<SiteSettings> {
  const existing = await prisma.siteSettings.findUnique({ where: { id: 1 } });
  if (existing) return existing;
  return prisma.siteSettings.create({ data: { id: 1 } });
}

export async function computeSetupChecklist(settings: SiteSettings): Promise<SetupChecklistItem[]> {
  const [activeZonesCount, activePaymentsCount, activeBannersCount, activeProductsCount] =
    await Promise.all([
      prisma.shippingZone.count({ where: { isActive: true } }),
      prisma.paymentAccount.count({ where: { isActive: true } }),
      prisma.banner.count({ where: { isActive: true } }),
      prisma.product.count({ where: { isActive: true } }),
    ]);

  const hasIdentity =
    settings.storeNameAr.trim().length > 0 &&
    settings.storeNameEn.trim().length > 0 &&
    settings.taglineAr.trim().length > 0;

  const hasContact =
    settings.contactPhone.trim().length > 0 ||
    settings.contactEmail.trim().length > 0 ||
    settings.contactWhatsappDisplay.trim().length > 0;

  const hasExchangeRate = Number(settings.exchangeRateYerPerSar) > 0;

  return [
    {
      key: 'identity',
      labelAr: 'تهيئة الهوية والشعار والوصف',
      done: hasIdentity && Boolean(settings.logoUrl),
      href: '/admin/settings?tab=identity',
      hintAr: settings.logoUrl
        ? 'تم ضبط الاسم والشعار والوصف.'
        : 'أضف شعار المتجر (Logo) ووصف SEO من تبويب الهوية.',
    },
    {
      key: 'contact',
      labelAr: 'إضافة بيانات التواصل والعنوان',
      done: hasContact,
      href: '/admin/settings?tab=identity',
      hintAr: hasContact
        ? 'بيانات التواصل مهيأة وتظهر في الفوتر.'
        : 'أدخل رقم الهاتف أو البريد أو العنوان ليظهر للعملاء.',
    },
    {
      key: 'currency',
      labelAr: 'ضبط سعر الصرف (يمني ← سعودي)',
      done: hasExchangeRate,
      href: '/admin/settings?tab=currency',
      hintAr: `السعر الحالي: 1 ر.س = ${Number(settings.exchangeRateYerPerSar)} ر.ي`,
    },
    {
      key: 'shipping',
      labelAr: 'إضافة مناطق ورسوم الشحن',
      done: activeZonesCount > 0,
      href: '/admin/settings?tab=shipping',
      hintAr:
        activeZonesCount > 0
          ? `${activeZonesCount} مناطق شحن نشطة.`
          : 'أضف مدينة أو منطقة شحن واحدة على الأقل لتفعيل الطلبات.',
    },
    {
      key: 'payments',
      labelAr: 'إضافة حسابات الدفع والمحافظ',
      done: activePaymentsCount > 0,
      href: '/admin/settings?tab=payments',
      hintAr:
        activePaymentsCount > 0
          ? `${activePaymentsCount} حسابات دفع نشطة.`
          : 'أضف حساباً بنكياً أو محفظة لاستلام التحويلات.',
    },
    {
      key: 'banners',
      labelAr: 'إضافة بانر ترويجي رئيسي',
      done: activeBannersCount > 0,
      href: '/admin/banners',
      hintAr:
        activeBannersCount > 0
          ? `${activeBannersCount} بانرات نشطة.`
          : 'أضف بانراً لإبراز العروض في الصفحة الرئيسية.',
    },
    {
      key: 'products',
      labelAr: 'إضافة منتجات نشطة للمتجر',
      done: activeProductsCount > 0,
      href: '/admin/products',
      hintAr:
        activeProductsCount > 0
          ? `${activeProductsCount} منتجات متوفرة في المتجر.`
          : 'أضف منتجك الأول للبدء بالبيع.',
    },
  ];
}
