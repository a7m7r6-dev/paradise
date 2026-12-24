import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { ShoppingBag, Layers } from 'lucide-react';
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
    addItem({
      productId: product.id,
      variantId: null,
      slug: product.slug,
      nameAr: product.nameAr,
      variantLabelAr: null,
      imageUrl: product.primaryImageUrl,
      unitPriceYer: product.priceYer,
      maxStock: product.stock,
      quantity: 1,
    });
    toast.success(`تمت إضافة "${product.nameAr}" إلى السلة`);
  };

  return (
    <div
      className="perspective-1200 h-full"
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
        className="group relative flex h-full flex-col overflow-hidden rounded-[1.5rem] bg-sand-card border border-white/70 shadow-card hover:shadow-card-hover preserve-3d"
      >
        {/* Dynamic Studio Light Sheen */}
        <div
          className="pointer-events-none absolute inset-0 z-10 rounded-[1.5rem] transition-opacity duration-300"
          style={{
            opacity: tilt.active ? 0.55 : 0,
            background: `radial-gradient(280px circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.45), transparent 65%)`,
          }}
        />

        {/* Image frame */}
        <div className="relative aspect-square w-full overflow-hidden bg-sand-light">
          {product.primaryImageUrl ? (
            <img
              src={apiUrl(product.primaryImageUrl)}
              alt={product.nameAr}
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
            />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-olive/40">
              <ShoppingBag className="h-12 w-12" />
            </div>
          )}

          {/* Corner badges */}
          <div className="absolute top-3 right-3 z-20 flex flex-col gap-1.5 items-start">
            {hasDiscount && (
              <span
                dir="ltr"
                className="rounded-full bg-sun px-2.5 py-1 text-[11px] font-bold text-ink-deep shadow-sm tabular-nums"
              >
                -{discountPercent}%
              </span>
            )}
            {isOutOfStock && (
              <span className="rounded-full bg-olive-deep/90 px-2.5 py-1 text-[11px] font-semibold text-sand-white">
                نفدت الكمية
              </span>
            )}
          </div>

          {product.hasVariants && !isOutOfStock && (
            <span className="absolute bottom-3 left-3 z-20 inline-flex items-center gap-1 rounded-full bg-sand-white/90 px-2.5 py-1 text-[11px] font-medium text-olive-deep backdrop-blur-md shadow-sm">
              <Layers className="h-3.5 w-3.5 text-olive" />
              خيارات متعددة
            </span>
          )}
        </div>

        {/* Content */}
        <div className="flex flex-1 flex-col p-4">
          {product.categoryNameAr && (
            <div className="text-[11px] font-semibold text-olive mb-1">{product.categoryNameAr}</div>
          )}
          <h3 className="text-base font-bold text-olive-deep leading-snug line-clamp-2 group-hover:text-olive">
            {product.nameAr}
          </h3>
          {product.shortDescriptionAr && (
            <p className="mt-1.5 text-xs text-ink-soft line-clamp-2 leading-relaxed">
              {product.shortDescriptionAr}
            </p>
          )}

          <div className="mt-auto pt-4 flex items-end justify-between gap-2">
            <div>
              <div className="flex items-baseline gap-2 flex-wrap">
                <span className="text-lg font-bold text-olive-deep tabular-nums">
                  {fmtYer(product.priceYer)}
                </span>
                {hasDiscount && (
                  <span className="text-xs text-ink-soft/60 line-through tabular-nums">
                    {fmtYer(product.compareAtPriceYer!)}
                  </span>
                )}
              </div>
              {settings.showSarEquivalent && (
                <div className="text-xs font-semibold text-olive tabular-nums mt-0.5">
                  ≈ {fmtSar(product.priceSar)}
                </div>
              )}
            </div>

            {product.hasVariants ? (
              <span className="shrink-0 rounded-xl bg-olive-tint px-3 py-2 text-xs font-bold text-olive-deep group-hover:bg-olive group-hover:text-sand-white">
                اختر
              </span>
            ) : (
              <button
                type="button"
                disabled={isOutOfStock}
                onClick={handleQuickAdd}
                aria-label={`إضافة ${product.nameAr} للسلة`}
                className="shrink-0 flex h-10 w-10 items-center justify-center rounded-xl bg-sun text-ink-deep shadow-sm hover:bg-sun-hover disabled:bg-sand-border/60 disabled:text-ink-soft/60 cursor-pointer disabled:cursor-not-allowed"
              >
                <ShoppingBag className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </Link>
    </div>
  );
}
