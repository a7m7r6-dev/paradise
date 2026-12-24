import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X, Plus, Minus, Trash2, ShoppingBag, ArrowLeft, Truck } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { useCartStore } from '../../store/cartStore';
import { useSiteConfig } from '../../context/SiteConfigContext';
import { apiUrl } from '../../lib/api';

export function CartDrawer() {
  const { items, isDrawerOpen, closeDrawer, updateQuantity, removeItem, getSubtotalYer, syncWithServer } =
    useCartStore();
  const { settings, fmtYer, fmtYerAsSar } = useSiteConfig();

  useEffect(() => {
    if (!isDrawerOpen || items.length === 0) return;
    void syncWithServer().then((res) => {
      if (res.removedCount > 0) {
        toast.warning(`تمت إزالة ${res.removedCount} منتج غير متوفر حالياً من السلة`);
      } else if (res.adjustedCount > 0 || res.priceChangedCount > 0) {
        toast.info('تم تحديث أسعار أو كميات بعض المنتجات حسب آخر حالة للمخزون');
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDrawerOpen]);

  const subtotalYer = getSubtotalYer();
  const threshold = settings.freeShippingThresholdYer;
  const hasThreshold = threshold !== null && threshold > 0;
  const progress = hasThreshold ? Math.min(100, Math.round((subtotalYer / threshold) * 100)) : 0;
  const remaining = hasThreshold ? Math.max(0, threshold - subtotalYer) : 0;

  return (
    <AnimatePresence>
      {isDrawerOpen && (
        <>
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeDrawer}
            className="fixed inset-0 z-50 bg-olive-deep/45 backdrop-blur-sm"
          />
          <motion.aside
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
            className="fixed inset-y-0 left-0 z-50 flex w-full max-w-md flex-col bg-sand-card shadow-float border-r border-white/60"
            aria-label="سلة التسوق"
          >
            <div className="flex items-center justify-between border-b border-sand-border/50 px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-olive text-sun">
                  <ShoppingBag className="h-4 w-4" />
                </span>
                <div>
                  <h2 className="text-base font-bold text-olive-deep">سلة التسوق</h2>
                  <p className="text-xs text-ink-soft tabular-nums">{items.reduce((s, i) => s + i.quantity, 0)} قطعة</p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeDrawer}
                className="flex h-9 w-9 items-center justify-center rounded-xl hover:bg-sand-light text-olive-deep cursor-pointer"
                aria-label="إغلاق السلة"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {hasThreshold && items.length > 0 && (
              <div className="bg-sand-light/90 px-5 py-3 border-b border-sand-border/40">
                <div className="flex items-center gap-2 text-xs font-semibold text-olive-deep mb-1.5">
                  <Truck className="h-4 w-4 text-olive shrink-0" />
                  {remaining > 0 ? (
                    <span>
                      أضف <strong className="tabular-nums">{fmtYer(remaining)}</strong> للحصول على شحن مجاني!
                    </span>
                  ) : (
                    <span className="text-olive">مبروك! طلبك مؤهل للشحن المجاني 🎉</span>
                  )}
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-sand-border/40">
                  <div
                    className="h-full rounded-full bg-olive transition-all duration-300"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            )}

            <div className="flex-1 overflow-y-auto px-5 py-4">
              {items.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center text-center py-12">
                  <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-sand-light text-olive/60">
                    <ShoppingBag className="h-8 w-8" />
                  </div>
                  <p className="text-base font-bold text-olive-deep">سلتك فارغة حالياً</p>
                  <p className="mt-1 text-sm text-ink-soft">تصفح تشكيلة {settings.storeNameAr} وأضف ما يعجبك.</p>
                  <Link
                    to="/products"
                    onClick={closeDrawer}
                    className="mt-5 inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-sm btn-sun"
                  >
                    تصفح المنتجات
                  </Link>
                </div>
              ) : (
                <ul className="space-y-3">
                  {items.map((item) => (
                    <li
                      key={item.key}
                      className="flex gap-3 rounded-2xl bg-sand-white p-3 border border-sand-border/40 shadow-sm"
                    >
                      <Link
                        to={`/products/${item.slug}`}
                        onClick={closeDrawer}
                        className="h-20 w-20 shrink-0 overflow-hidden rounded-xl bg-sand-light"
                      >
                        {item.imageUrl ? (
                          <img src={apiUrl(item.imageUrl)} alt={item.nameAr} className="h-full w-full object-cover" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-olive/40">
                            <ShoppingBag className="h-6 w-6" />
                          </div>
                        )}
                      </Link>
                      <div className="flex flex-1 flex-col min-w-0">
                        <div className="flex items-start justify-between gap-2">
                          <Link
                            to={`/products/${item.slug}`}
                            onClick={closeDrawer}
                            className="text-sm font-bold text-olive-deep line-clamp-2 hover:text-olive"
                          >
                            {item.nameAr}
                          </Link>
                          <button
                            type="button"
                            onClick={() => removeItem(item.key)}
                            className="text-ink-soft/60 hover:text-rose-700 cursor-pointer shrink-0"
                            aria-label="حذف المنتج"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                        {item.variantLabelAr && (
                          <span className="mt-0.5 text-xs text-olive font-medium">{item.variantLabelAr}</span>
                        )}
                        <div className="mt-auto pt-2 flex items-center justify-between gap-2">
                          <div className="inline-flex items-center rounded-xl bg-sand-light border border-sand-border/40">
                            <button
                              type="button"
                              onClick={() => updateQuantity(item.key, item.quantity - 1)}
                              className="p-1.5 text-olive-deep hover:bg-sand-soft rounded-r-xl cursor-pointer"
                              aria-label="إنقاص الكمية"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="w-7 text-center text-xs font-bold tabular-nums">{item.quantity}</span>
                            <button
                              type="button"
                              onClick={() => updateQuantity(item.key, item.quantity + 1)}
                              disabled={item.quantity >= item.maxStock}
                              className="p-1.5 text-olive-deep hover:bg-sand-soft rounded-l-xl disabled:opacity-40 cursor-pointer"
                              aria-label="زيادة الكمية"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <div className="text-left">
                            <div className="text-sm font-bold text-olive-deep tabular-nums">
                              {fmtYer(item.unitPriceYer * item.quantity)}
                            </div>
                            {settings.showSarEquivalent && (
                              <div className="text-[11px] font-semibold text-olive tabular-nums">
                                ≈ {fmtYerAsSar(item.unitPriceYer * item.quantity)}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {items.length > 0 && (
              <div className="border-t border-sand-border/50 bg-sand-white/95 px-5 py-4 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold text-ink-soft">المجموع الفرعي</span>
                  <div className="text-left">
                    <div className="text-lg font-bold text-olive-deep tabular-nums">{fmtYer(subtotalYer)}</div>
                    {settings.showSarEquivalent && (
                      <div className="text-xs font-semibold text-olive tabular-nums">
                        ≈ {fmtYerAsSar(subtotalYer)}
                      </div>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <Link
                    to="/cart"
                    onClick={closeDrawer}
                    className="inline-flex items-center justify-center rounded-xl py-2.5 text-sm btn-outline-olive"
                  >
                    عرض السلة
                  </Link>
                  <Link
                    to="/checkout"
                    onClick={closeDrawer}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm btn-sun"
                  >
                    إتمام الطلب
                    <ArrowLeft className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
