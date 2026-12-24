import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ShoppingBag, Plus, Minus, CheckCircle2, AlertTriangle, ArrowRight } from 'lucide-react';
import { toast } from 'sonner';
import { apiFetch, apiUrl, type ProductDTO } from '../../lib/api';
import { useSiteConfig } from '../../context/SiteConfigContext';
import { useCartStore } from '../../store/cartStore';
import { ProductCard3D } from '../../components/store/ProductCard3D';

export function ProductDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { settings, fmtYer, fmtSar, toSar } = useSiteConfig();
  const addItem = useCartStore((s) => s.addItem);

  const { data, isLoading, error } = useQuery<{ product: ProductDTO; related: ProductDTO[] }>({
    queryKey: ['product', slug],
    queryFn: () => apiFetch(`/api/products/${slug}`),
    enabled: Boolean(slug),
  });

  const product = data?.product;
  const related = data?.related ?? [];

  const [selectedImageIdx, setSelectedImageIdx] = useState(0);
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    setSelectedImageIdx(0);
    setQuantity(1);
    if (product?.hasVariants && product.variants.length > 0) {
      const firstAvailable = product.variants.find((v) => v.isActive && v.stock > 0) ?? product.variants[0];
      setSelectedVariantId(firstAvailable.id);
    } else {
      setSelectedVariantId(null);
    }
  }, [product?.id, product?.hasVariants, product?.variants]);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="h-[520px] animate-pulse rounded-[2rem] bg-sand-light/80" />
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="mx-auto max-w-xl px-4 py-20 text-center space-y-4">
        <h1 className="text-2xl font-bold text-olive-deep">المنتج غير موجود</h1>
        <Link to="/products" className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm btn-sun">
          <ArrowRight className="h-4 w-4" />
          العودة للمنتجات
        </Link>
      </div>
    );
  }

  const activeVariant = product.hasVariants
    ? product.variants.find((v) => v.id === selectedVariantId) ?? null
    : null;

  const effectivePriceYer = activeVariant?.effectivePriceYer ?? product.priceYer;
  const effectivePriceSar = toSar(effectivePriceYer);
  const maxStock = product.hasVariants ? (activeVariant?.stock ?? 0) : product.stock;
  const isOutOfStock = maxStock <= 0;
  const currentImage = product.images[selectedImageIdx] ?? product.images[0];
  const hasDiscount = Boolean(product.compareAtPriceYer && product.compareAtPriceYer > effectivePriceYer);

  const handleAddToCart = () => {
    if (product.hasVariants && !activeVariant) {
      toast.error('يرجى اختيار أحد الخيارات المتاحة');
      return;
    }
    if (isOutOfStock) return;
    addItem({
      productId: product.id,
      variantId: activeVariant?.id ?? null,
      slug: product.slug,
      nameAr: product.nameAr,
      variantLabelAr: activeVariant?.labelAr ?? null,
      imageUrl: product.primaryImageUrl,
      unitPriceYer: effectivePriceYer,
      maxStock,
      quantity,
    });
    toast.success(`تمت إضافة ${quantity} من "${product.nameAr}" إلى السلة`);
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-16">
      <div className="flex items-center gap-2 text-xs font-semibold text-olive">
        <Link to="/" className="hover:underline">الرئيسية</Link>
        <span>/</span>
        <Link to="/products" className="hover:underline">المنتجات</Link>
        {product.categoryNameAr && (
          <>
            <span>/</span>
            <Link to={`/products?category=${product.categorySlug}`} className="hover:underline">
              {product.categoryNameAr}
            </Link>
          </>
        )}
      </div>

      <div className="surface-plinth rounded-[2.25rem] p-6 sm:p-10">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
          {/* Gallery */}
          <div className="lg:col-span-6 space-y-4">
            <div className="aspect-square w-full overflow-hidden rounded-[1.75rem] bg-sand-light border border-white/70 shadow-card">
              {currentImage ? (
                <img
                  src={apiUrl(currentImage.url)}
                  alt={currentImage.altAr || product.nameAr}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-olive/40">
                  <ShoppingBag className="h-16 w-16" />
                </div>
              )}
            </div>

            {product.images.length > 1 && (
              <div className="grid grid-cols-4 sm:grid-cols-5 gap-3">
                {product.images.map((img, idx) => (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => setSelectedImageIdx(idx)}
                    className={`aspect-square overflow-hidden rounded-xl border-2 cursor-pointer ${
                      idx === selectedImageIdx ? 'border-olive shadow-sm' : 'border-transparent opacity-75 hover:opacity-100'
                    }`}
                  >
                    <img src={apiUrl(img.url)} alt={img.altAr} className="h-full w-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Info */}
          <div className="lg:col-span-6 flex flex-col">
            {product.categoryNameAr && (
              <span className="inline-block w-fit rounded-full bg-olive/10 px-3 py-1 text-xs font-bold text-olive mb-3">
                {product.categoryNameAr}
              </span>
            )}
            <h1 className="text-2xl sm:text-4xl font-bold text-olive-deep leading-tight">{product.nameAr}</h1>

            {product.sku && (
              <p className="mt-2 text-xs text-ink-soft/75 font-latin">SKU: {activeVariant?.sku ?? product.sku}</p>
            )}

            <div className="mt-5 rounded-2xl bg-sand-white/85 border border-white/80 p-4 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="flex items-baseline gap-3">
                  <span className="text-3xl font-bold text-olive-deep tabular-nums">
                    {fmtYer(effectivePriceYer)}
                  </span>
                  {hasDiscount && (
                    <span className="text-sm text-ink-soft/60 line-through tabular-nums">
                      {fmtYer(product.compareAtPriceYer!)}
                    </span>
                  )}
                </div>
                {settings.showSarEquivalent && (
                  <div className="mt-1 text-sm font-bold text-olive tabular-nums">
                    المقابل بالريال السعودي: ≈ {fmtSar(effectivePriceSar)}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1.5 text-xs font-bold">
                {isOutOfStock ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-3 py-1.5 text-rose-800">
                    <AlertTriangle className="h-4 w-4" />
                    نفدت الكمية
                  </span>
                ) : maxStock <= product.lowStockThreshold ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-sun/45 px-3 py-1.5 text-ink-deep">
                    <AlertTriangle className="h-4 w-4" />
                    متبقي {maxStock} قطع فقط!
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-olive/15 px-3 py-1.5 text-olive-deep">
                    <CheckCircle2 className="h-4 w-4 text-olive" />
                    متوفر ({maxStock} قطعة)
                  </span>
                )}
              </div>
            </div>

            {product.shortDescriptionAr && (
              <p className="mt-5 text-base leading-relaxed text-ink-soft">{product.shortDescriptionAr}</p>
            )}

            {/* Variants Picker */}
            {product.hasVariants && product.variants.length > 0 && (
              <div className="mt-6 space-y-2.5">
                <label className="block text-sm font-bold text-olive-deep">اختر الخيار المتاح:</label>
                <div className="flex flex-wrap gap-2.5">
                  {product.variants.map((variant) => {
                    const selected = variant.id === selectedVariantId;
                    const vOut = variant.stock <= 0;
                    return (
                      <button
                        key={variant.id}
                        type="button"
                        onClick={() => {
                          setSelectedVariantId(variant.id);
                          setQuantity(1);
                        }}
                        className={`rounded-xl px-4 py-2.5 text-sm font-bold border-2 cursor-pointer ${
                          selected
                            ? 'bg-olive text-sand-white border-olive shadow-sm'
                            : vOut
                              ? 'bg-sand-light/60 text-ink-soft/60 border-sand-border/50 line-through'
                              : 'bg-sand-white text-olive-deep border-olive/20 hover:border-olive'
                        }`}
                      >
                        <span>{variant.labelAr}</span>
                        {variant.priceYer && variant.priceYer !== product.priceYer && (
                          <span className="mr-2 text-xs opacity-85 tabular-nums">
                            ({fmtYer(variant.priceYer)})
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Quantity + Add to cart */}
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <div className="inline-flex items-center rounded-2xl bg-sand-white border border-olive/25 p-1">
                <button
                  type="button"
                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                  className="p-2.5 rounded-xl text-olive-deep hover:bg-sand-light cursor-pointer"
                  aria-label="تقليل الكمية"
                >
                  <Minus className="h-4 w-4" />
                </button>
                <span className="w-10 text-center text-base font-bold tabular-nums">{quantity}</span>
                <button
                  type="button"
                  disabled={quantity >= maxStock}
                  onClick={() => setQuantity((q) => Math.min(maxStock, q + 1))}
                  className="p-2.5 rounded-xl text-olive-deep hover:bg-sand-light disabled:opacity-40 cursor-pointer"
                  aria-label="زيادة الكمية"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>

              <button
                type="button"
                disabled={isOutOfStock}
                onClick={handleAddToCart}
                className="flex-1 min-w-[200px] inline-flex items-center justify-center gap-2 rounded-2xl px-6 py-3.5 text-base btn-sun disabled:bg-sand-border/70 disabled:text-ink-soft disabled:cursor-not-allowed cursor-pointer"
              >
                <ShoppingBag className="h-5 w-5" />
                {isOutOfStock ? 'نفدت الكمية حالياً' : 'إضافة إلى السلة'}
              </button>
            </div>

            {product.descriptionAr && (
              <div className="mt-8 border-t border-olive/15 pt-6">
                <h2 className="text-base font-bold text-olive-deep mb-2">تفاصيل المنتج</h2>
                <p className="text-sm leading-loose text-ink-soft whitespace-pre-line">{product.descriptionAr}</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Related Products */}
      {related.length > 0 && (
        <section className="space-y-6">
          <h2 className="text-2xl font-bold text-olive-deep">منتجات مشابهة قد تعجبك</h2>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {related.map((p) => (
              <ProductCard3D key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
