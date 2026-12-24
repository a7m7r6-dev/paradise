import { Suspense, lazy, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ShieldCheck, Truck, RefreshCw, Sparkles, Grid2x2, LayoutGrid } from 'lucide-react';
import { motion } from 'framer-motion';
import { apiFetch, apiUrl, type BannerDTO, type CategoryDTO, type ProductListResponse } from '../../lib/api';
import { useSiteConfig } from '../../context/SiteConfigContext';
import { Hero3DFallback } from '../../components/three/Hero3DFallback';
import { ProductCard3D } from '../../components/store/ProductCard3D';

const Hero3DScene = lazy(() => import('../../components/three/Hero3DScene'));

const GRID_STORAGE_KEY = 'paradise_product_grid_cols';

function readInitialGridCols(): 2 | 4 {
  try {
    return window.localStorage.getItem(GRID_STORAGE_KEY) === '4' ? 4 : 2;
  } catch {
    return 2;
  }
}

function isExternalHttpUrl(url?: string | null): boolean {
  return Boolean(url && /^https?:\/\//i.test(url.trim()));
}

function SmartCtaLink({
  href,
  className,
  children,
}: {
  href?: string | null;
  className: string;
  children: React.ReactNode;
}) {
  const target = href?.trim() || '/products';
  if (isExternalHttpUrl(target)) {
    return (
      <a href={target} target="_blank" rel="noopener noreferrer" className={className}>
        {children}
      </a>
    );
  }
  return (
    <Link to={target} className={className}>
      {children}
    </Link>
  );
}

export function HomePage() {
  const { settings, fmtYer } = useSiteConfig();
  const [gridCols, setGridCols] = useState<2 | 4>(readInitialGridCols);

  const handleGridColsChange = (cols: 2 | 4) => {
    setGridCols(cols);
    try {
      window.localStorage.setItem(GRID_STORAGE_KEY, String(cols));
    } catch {
      // ignore storage errors
    }
  };

  const { data: bannersData } = useQuery<{ banners: BannerDTO[] }>({
    queryKey: ['banners'],
    queryFn: () => apiFetch('/api/banners'),
  });

  const { data: categoriesData } = useQuery<{ categories: CategoryDTO[] }>({
    queryKey: ['categories'],
    queryFn: () => apiFetch('/api/categories'),
  });

  const { data: featuredData, isLoading: loadingFeatured } = useQuery<ProductListResponse>({
    queryKey: ['products-featured'],
    queryFn: () => apiFetch('/api/products?featured=true&limit=8'),
  });

  const banners = bannersData?.banners ?? [];
  const categories = categoriesData?.categories ?? [];
  const featured = featuredData?.products ?? [];

  return (
    <div className="space-y-16 sm:space-y-24 pb-12">
      {/* ==================== 3D STUDIO HERO ==================== */}
      <section className="mx-auto max-w-7xl px-4 pt-6 sm:px-6 lg:pt-10">
        <div className="surface-plinth relative overflow-hidden rounded-[2.25rem] p-6 sm:p-10 lg:p-12">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
            {/* RTL Text Side (right) */}
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className="lg:col-span-6 space-y-6 text-right"
            >
              {settings.heroBadgeAr && (
                <div className="inline-flex items-center gap-2 rounded-full bg-olive/10 border border-olive/20 px-4 py-1.5 text-xs font-bold text-olive-deep">
                  <Sparkles className="h-3.5 w-3.5 text-olive" />
                  {settings.heroBadgeAr}
                </div>
              )}

              <h1 className="text-3xl sm:text-5xl lg:text-[3.4rem] font-bold leading-[1.18] tracking-tight text-olive-deep">
                {settings.heroTitleAr || `أهلاً بك في ${settings.storeNameAr}`}
              </h1>

              <p className="max-w-xl text-base sm:text-lg leading-relaxed text-ink-soft">
                {settings.heroSubtitleAr || settings.taglineAr}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <SmartCtaLink
                  href={settings.heroCtaLink}
                  className="inline-flex items-center gap-2 rounded-2xl px-7 py-3.5 text-base btn-sun"
                >
                  {settings.heroCtaTextAr || 'تصفح المنتجات'}
                  <ArrowLeft className="h-5 w-5" />
                </SmartCtaLink>
                <Link
                  to="/track-order"
                  className="inline-flex items-center gap-2 rounded-2xl px-6 py-3.5 text-base btn-outline-olive"
                >
                  تتبع طلبك
                </Link>
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-4 text-xs sm:text-sm font-semibold text-olive">
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="h-4 w-4 text-olive-deep" />
                  تحويل موثق ومراجعة سريعة
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Truck className="h-4 w-4 text-olive-deep" />
                  {settings.freeShippingThresholdYer
                    ? `شحن مجاني فوق ${fmtYer(settings.freeShippingThresholdYer)}`
                    : 'توصيل لجميع المدن'}
                </span>
                <span className="inline-flex items-center gap-1.5 tabular-nums">
                  <RefreshCw className="h-4 w-4 text-olive-deep" />
                  1 {settings.secondaryCurrencyLabel} = {settings.exchangeRateYerPerSar} {settings.primaryCurrencyLabel}
                </span>
              </div>
            </motion.div>

            {/* 3D Interactive Scene Side (left) */}
            <motion.div
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.75, ease: [0.22, 1, 0.36, 1], delay: 0.1 }}
              className="lg:col-span-6 h-[340px] sm:h-[420px] lg:h-[470px]"
            >
              <Suspense fallback={<Hero3DFallback />}>
                <Hero3DScene />
              </Suspense>
            </motion.div>
          </div>
        </div>
      </section>

      {/* ==================== CATEGORIES ==================== */}
      {categories.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="flex items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold text-olive-deep">تسوق حسب القسم</h2>
              <p className="mt-1 text-sm text-ink-soft">أقسام منتقاة تجمع كل احتياجاتك اليومية في مكان واحد.</p>
            </div>
            <Link to="/products" className="text-sm font-bold text-olive hover:text-olive-deep inline-flex items-center gap-1">
              كل الأقسام
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-4 md:grid-cols-4 md:gap-6">
            {categories.map((cat) => (
              <Link
                key={cat.id}
                to={`/products?category=${cat.slug}`}
                className="group relative overflow-hidden rounded-[1.5rem] sm:rounded-[1.75rem] bg-sand-card border border-white/70 shadow-card hover:shadow-card-hover"
              >
                <div className="aspect-[4/5] w-full overflow-hidden bg-sand-light">
                  {cat.imageUrl && (
                    <img
                      src={apiUrl(cat.imageUrl)}
                      alt={cat.nameAr}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                  )}
                </div>
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-olive-deep/90 via-olive-deep/45 to-transparent p-3.5 sm:p-4 pt-10 sm:pt-12 text-right">
                  <h3 className="text-sm sm:text-lg font-bold text-sand-white">{cat.nameAr}</h3>
                  {typeof cat.productCount === 'number' && (
                    <span className="mt-0.5 inline-block text-[11px] sm:text-xs font-medium text-sun tabular-nums">
                      {cat.productCount} منتج
                    </span>
                  )}
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* ==================== PRIMARY PROMO BANNER ==================== */}
      {banners[0] && (
        <section className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="relative overflow-hidden rounded-[2rem] shadow-studio border border-white/60 min-h-[300px] sm:min-h-[360px] flex items-center">
            <img
              src={apiUrl(banners[0].imageUrl)}
              alt={banners[0].titleAr}
              className="absolute inset-0 h-full w-full object-cover"
              loading="lazy"
            />
            <div className="absolute inset-0 bg-sand-card/86 sm:bg-transparent sm:bg-gradient-to-l sm:from-sand-card/95 sm:via-sand-card/75 sm:to-transparent" />
            <div className="relative z-10 max-w-xl p-8 sm:p-12 space-y-4">
              {banners[0].badgeAr && (
                <span className="inline-block rounded-full bg-olive px-3.5 py-1 text-xs font-bold text-sun">
                  {banners[0].badgeAr}
                </span>
              )}
              <h2 className="text-2xl sm:text-4xl font-bold text-olive-deep leading-tight">
                {banners[0].titleAr}
              </h2>
              {banners[0].subtitleAr && (
                <p className="text-sm sm:text-base text-ink-soft leading-relaxed">{banners[0].subtitleAr}</p>
              )}
              <SmartCtaLink
                href={banners[0].ctaLink}
                className="inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm btn-sun"
              >
                {banners[0].ctaTextAr || 'اكتشف الآن'}
                <ArrowLeft className="h-4 w-4" />
              </SmartCtaLink>
            </div>
          </div>
        </section>
      )}

      {/* ==================== FEATURED PRODUCTS ==================== */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4 mb-6 sm:mb-8">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold text-olive-deep">اختيارات {settings.storeNameAr} المميزة</h2>
            <p className="mt-1 text-sm text-ink-soft">
              أسعار واضحة بالريال اليمني مع تحويل فوري للسعودي حسب سعر الصرف الحالي.
            </p>
          </div>
          <div className="flex items-center gap-3">
            <div
              role="group"
              aria-label="تخطيط شبكة المنتجات المميزة"
              className="hidden md:inline-flex items-center rounded-xl bg-sand-white/90 border border-olive/20 p-1 shadow-sm"
            >
              <button
                type="button"
                onClick={() => handleGridColsChange(2)}
                aria-pressed={gridCols === 2}
                title="شبكة ×2"
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold cursor-pointer ${
                  gridCols === 2
                    ? 'bg-olive text-sand-white shadow-sm'
                    : 'text-olive-deep hover:bg-olive/10'
                }`}
              >
                <Grid2x2 className="h-3.5 w-3.5" />
                <span className="tabular-nums">×2</span>
              </button>
              <button
                type="button"
                onClick={() => handleGridColsChange(4)}
                aria-pressed={gridCols === 4}
                title="شبكة ×4"
                className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold cursor-pointer ${
                  gridCols === 4
                    ? 'bg-olive text-sand-white shadow-sm'
                    : 'text-olive-deep hover:bg-olive/10'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span className="tabular-nums">×4</span>
              </button>
            </div>
            <Link to="/products" className="text-sm font-bold text-olive hover:text-olive-deep inline-flex items-center gap-1">
              عرض الكل
              <ArrowLeft className="h-4 w-4" />
            </Link>
          </div>
        </div>

        {loadingFeatured ? (
          <div
            className={
              gridCols === 4
                ? 'grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4'
                : 'grid grid-cols-2 gap-3 sm:gap-5 lg:gap-6'
            }
          >
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-64 sm:h-96 animate-pulse rounded-[1.25rem] sm:rounded-[1.5rem] bg-sand-light/80" />
            ))}
          </div>
        ) : featured.length === 0 ? (
          <div className="rounded-[1.5rem] surface-glass p-10 text-center text-ink-soft">
            لا توجد منتجات مميزة حالياً.
          </div>
        ) : (
          <div
            className={
              gridCols === 4
                ? 'grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4'
                : 'grid grid-cols-2 gap-3 sm:gap-5 lg:gap-6'
            }
          >
            {featured.map((product) => (
              <ProductCard3D key={product.id} product={product} />
            ))}
          </div>
        )}
      </section>

      {/* ==================== SECONDARY BANNER (OLIVE EDITORIAL) ==================== */}
      {banners[1] && (
        <section className="mx-auto max-w-7xl px-4 sm:px-6">
          <div className="relative overflow-hidden rounded-[2rem] shadow-studio border border-white/25 min-h-[290px] sm:min-h-[340px] flex items-center bg-olive">
            <img
              src={apiUrl(banners[1].imageUrl)}
              alt={banners[1].titleAr}
              className="absolute inset-0 h-full w-full object-cover"
              loading="lazy"
            />
            <div className="absolute inset-0 bg-olive-deep/80 sm:bg-transparent sm:bg-gradient-to-l sm:from-olive-deep/92 sm:via-olive-deep/65 sm:to-transparent" />
            <div className="relative z-10 max-w-xl p-8 sm:p-12 space-y-4">
              {banners[1].badgeAr && (
                <span className="inline-block rounded-full bg-sun px-3.5 py-1 text-xs font-bold text-ink-deep">
                  {banners[1].badgeAr}
                </span>
              )}
              <h2 className="text-2xl sm:text-4xl font-bold text-sand-white leading-tight">
                {banners[1].titleAr}
              </h2>
              {banners[1].subtitleAr && (
                <p className="text-sm sm:text-base text-sand-light/90 leading-relaxed">{banners[1].subtitleAr}</p>
              )}
              <SmartCtaLink
                href={banners[1].ctaLink}
                className="inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm btn-sun"
              >
                {banners[1].ctaTextAr || 'اكتشف الآن'}
                <ArrowLeft className="h-4 w-4" />
              </SmartCtaLink>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
