import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ShoppingBag, Layers, Images } from 'lucide-react';
import { toast } from 'sonner';
import type { ProductDTO } from '../../lib/api';
import { apiUrl } from '../../lib/api';
import { useSiteConfig } from '../../context/SiteConfigContext';
import { useCartStore } from '../../store/cartStore';

interface ProductCard3DProps {
  product: ProductDTO;
}

export function ProductCard3D({ product }: ProductCard3DProps) {
  const { settings, fmtYer, fmtSar } = useSiteConfig();
  const addItem = useCartStore((s) => s.addItem);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 50, active: false });

  const isOutOfStock = product.totalAvailableStock <= 0;
  const hasDiscount = Boolean(product.compareAtPriceYer && product.compareAtPriceYer > product.priceYer);
  const discountPercent = hasDiscount
    ? Math.round(((product.compareAtPriceYer! - product.priceYer) / product.compareAtPriceYer!) * 100)
    : 0;
  const displayImageUrl = product.primaryImageUrl || product.images?.[0]?.url || null;
  const imageCount = product.images?.length ?? 0;

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    setTilt({
      rx: (0.5 - py) * 7,
      ry: (px - 0.5) * 9,
      gx: px * 100,
      gy: py * 100,
      active: true,
    });
  };

  const handleQuickAdd = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isOutOfStock || product.hasVariants) return;
    const res = addItem({
      productId: product.id,
      variantId: null,
      slug: product.slug,
      nameAr: product.nameAr,
      variantLabelAr: null,
      imageUrl: displayImageUrl,
      unitPriceYer: product.priceYer,
      maxStock: product.stock,
      quantity: 1,
    });
    if (res.added === 0) {
      toast.warning(`وصلت للحد الأقصى المتوفر من "${product.nameAr}" في المخزون`);
    } else {
      toast.success(`تمت إضافة "${product.nameAr}" إلى السلة`);
    }
  };

  return (
    <div
      className="perspective-1200 h-full min-w-0"
      onPointerMove={handleMove}
      onPointerLeave={() => setTilt({ rx: 0, ry: 0, gx: 50, gy: 50, active: false })}
    >
      <Link
        to={`/products/${product.slug}`}
        style={{
          transform: tilt.active
            ? `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translateY(-4px)`
            : 'rotateX(0deg) rotateY(0deg) translateY(0px)',
          transition: tilt.active ? 'transform 110ms ease-out' : 'transform 420ms cubic-bezier(0.22,1,0.36,1)',
        }}
        className="group relative flex h-full flex-col overflow-hidden rounded-[1.25rem] sm:rounded-[1.5rem] bg-sand-card border border-white/70 shadow-card hover:shadow-card-hover preserve-3d"
      >
        {/* Dynamic Studio Light Sheen */}
        <div
          className="pointer-events-none absolute inset-0 z-10 rounded-[1.25rem] sm:rounded-[1.5rem] transition-opacity duration-300"
          style={{
            opacity: tilt.active ? 0.55 : 0,
            background: `radial-gradient(280px circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.45), transparent 65%)`,
          }}
        />

        {/* Image frame */}
        <div className="relative aspect-square w-full overflow-hidden bg-sand-light">
          {displayImageUrl ? (
            <img
              src={apiUrl(displayImageUrl)}
              alt={product.nameAr}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-olive/40">
              <ShoppingBag className="h-9 w-9 sm:h-12 sm:w-12" />
            </div>
          )}

          {/* Corner badges */}
          <div className="absolute top-2 right-2 sm:top-3 sm:right-3 z-20 flex flex-col gap-1 sm:gap-1.5 items-start">
            {hasDiscount && (
              <span
                dir="ltr"
                className="rounded-full bg-sun px-1.5 py-0.5 sm:px-2.5 sm:py-1 text-[10px] sm:text-[11px] font-bold text-ink-deep shadow-sm tabular-nums"
              >
                -{discountPercent}%
              </span>
            )}
            {isOutOfStock && (
              <span className="rounded-full bg-olive-deep/90 px-1.5 py-0.5 sm:px-2.5 sm:py-1 text-[10px] sm:text-[11px] font-semibold text-sand-white whitespace-nowrap">
                نفدت الكمية
              </span>
            )}
          </div>

          {/* Multi-image count pill */}
          {imageCount > 1 && (
            <span
              className="absolute bottom-2 right-2 sm:bottom-3 sm:right-3 z-20 inline-flex items-center gap-1 rounded-full bg-olive-deep/80 px-1.5 py-0.5 sm:px-2 sm:py-1 text-[10px] sm:text-[11px] font-semibold text-sand-white backdrop-blur-md shadow-sm tabular-nums"
              aria-label={`يحتوي على ${imageCount} صور`}
            >
              <Images className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-sun" />
              <span>{imageCount}</span>
            </span>
          )}

          {product.hasVariants && !isOutOfStock && (
            <span className="absolute bottom-2 left-2 sm:bottom-3 sm:left-3 z-20 inline-flex items-center gap-1 rounded-full bg-sand-white/92 px-1.5 py-0.5 sm:px-2.5 sm:py-1 text-[10px] sm:text-[11px] font-medium text-olive-deep backdrop-blur-md shadow-sm whitespace-nowrap">
              <Layers className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-olive" />
              <span className="sm:hidden">خيارات</span>
              <span className="hidden sm:inline">خيارات متعددة</span>
            </span>
          )}
        </div>

        {/* Content */}
        <div className="flex flex-1 flex-col min-w-0 p-2.5 sm:p-4">
          {product.categoryNameAr && (
            <div className="text-[10px] sm:text-[11px] font-semibold text-olive mb-0.5 sm:mb-1 truncate">
              {product.categoryNameAr}
            </div>
          )}
          <h3 className="text-xs sm:text-base font-bold text-olive-deep leading-snug line-clamp-2 group-hover:text-olive">
            {product.nameAr}
          </h3>
          {product.shortDescriptionAr && (
            <p className="hidden sm:block mt-1.5 text-xs text-ink-soft line-clamp-2 leading-relaxed">
              {product.shortDescriptionAr}
            </p>
          )}

          <div className="mt-auto pt-2.5 sm:pt-4 flex items-end justify-between gap-1.5 sm:gap-2">
            <div className="min-w-0">
              <div className="flex items-baseline gap-1 sm:gap-2 flex-wrap">
                <span className="text-sm sm:text-lg font-bold text-olive-deep tabular-nums leading-tight">
                  {fmtYer(product.priceYer)}
                </span>
                {hasDiscount && (
                  <span className="text-[10px] sm:text-xs text-ink-soft/60 line-through tabular-nums">
                    {fmtYer(product.compareAtPriceYer!)}
                  </span>
                )}
              </div>
              {settings.showSarEquivalent && (
                <div className="text-[10px] sm:text-xs font-semibold text-olive tabular-nums mt-0.5 truncate">
                  ≈ {fmtSar(product.priceSar)}
                </div>
              )}
            </div>

            {product.hasVariants ? (
              <span className="shrink-0 rounded-lg sm:rounded-xl bg-olive-tint px-2.5 py-1.5 sm:px-3 sm:py-2 text-[11px] sm:text-xs font-bold text-olive-deep group-hover:bg-olive group-hover:text-sand-white">
                اختر
              </span>
            ) : (
              <button
                type="button"
                disabled={isOutOfStock}
                onClick={handleQuickAdd}
                aria-label={`إضافة ${product.nameAr} للسلة`}
                className="shrink-0 flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-lg sm:rounded-xl bg-sun text-ink-deep shadow-sm hover:bg-sun-hover disabled:bg-sand-border/60 disabled:text-ink-soft/60 cursor-pointer disabled:cursor-not-allowed"
              >
                <ShoppingBag className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
              </button>
            )}
          </div>
        </div>
      </Link>
    </div>
  );
}
