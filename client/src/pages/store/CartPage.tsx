import { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Minus, Plus, Trash2, ShoppingBag, ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import { useCartStore } from '../../store/cartStore';
import { useSiteConfig } from '../../context/SiteConfigContext';
import { apiUrl } from '../../lib/api';

export function CartPage() {
  const { items, updateQuantity, removeItem, getSubtotalYer, syncWithServer } = useCartStore();
  const { settings, fmtYer, fmtYerAsSar } = useSiteConfig();
  const subtotalYer = getSubtotalYer();

  useEffect(() => {
    if (items.length === 0) return;
    void syncWithServer().then((res) => {
      if (res.removedCount > 0) {
        toast.warning(`تمت إزالة ${res.removedCount} منتج غير متوفر حالياً من السلة`);
      } else if (res.adjustedCount > 0 || res.priceChangedCount > 0) {
        toast.info('تم تحديث الأسعار أو الكميات المتاحة في السلة');
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (items.length === 0) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <div className="surface-plinth rounded-[2rem] p-12 space-y-4">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-olive/10 text-olive">
            <ShoppingBag className="h-8 w-8" />
          </div>
          <h1 className="text-2xl font-bold text-olive-deep">سلة التسوق فارغة</h1>
          <p className="text-sm text-ink-soft">أضف منتجاتك المفضلة من {settings.storeNameAr} للمتابعة إلى الطلب.</p>
          <Link to="/products" className="inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm btn-sun">
            تصفح المنتجات
            <ArrowLeft className="h-4 w-4" />
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl sm:text-3xl font-bold text-olive-deep mb-6">سلة التسوق</h1>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-8 space-y-3">
          {items.map((item) => (
            <div
              key={item.key}
              className="surface-glass rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center gap-4"
            >
              <Link
                to={`/products/${item.slug}`}
                className="h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-sand-light"
              >
                {item.imageUrl ? (
                  <img src={apiUrl(item.imageUrl)} alt={item.nameAr} className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-olive/40">
                    <ShoppingBag className="h-7 w-7" />
                  </div>
                )}
              </Link>
              <div className="flex-1 min-w-0">
                <Link to={`/products/${item.slug}`} className="text-base font-bold text-olive-deep hover:text-olive">
                  {item.nameAr}
                </Link>
                {item.variantLabelAr && (
                  <div className="text-xs font-semibold text-olive mt-0.5">{item.variantLabelAr}</div>
                )}
                <div className="text-xs text-ink-soft mt-1 tabular-nums">
                  سعر الوحدة: {fmtYer(item.unitPriceYer)}
                  {settings.showSarEquivalent && ` (≈ ${fmtYerAsSar(item.unitPriceYer)})`}
                </div>
              </div>
              <div className="flex items-center justify-between sm:justify-end gap-4">
                <div className="inline-flex items-center rounded-xl bg-sand-white border border-olive/20">
                  <button
                    type="button"
                    onClick={() => updateQuantity(item.key, item.quantity - 1)}
                    className="p-2 hover:bg-sand-light rounded-r-xl cursor-pointer"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="w-8 text-center text-sm font-bold tabular-nums">{item.quantity}</span>
                  <button
                    type="button"
                    disabled={item.quantity >= item.maxStock}
                    onClick={() => updateQuantity(item.key, item.quantity + 1)}
                    className="p-2 hover:bg-sand-light rounded-l-xl disabled:opacity-40 cursor-pointer"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
                <div className="text-left min-w-[96px]">
                  <div className="text-base font-bold text-olive-deep tabular-nums">
                    {fmtYer(item.unitPriceYer * item.quantity)}
                  </div>
                  {settings.showSarEquivalent && (
                    <div className="text-xs font-semibold text-olive tabular-nums">
                      ≈ {fmtYerAsSar(item.unitPriceYer * item.quantity)}
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => removeItem(item.key)}
                  className="text-ink-soft/60 hover:text-rose-700 cursor-pointer"
                  aria-label="حذف"
                >
                  <Trash2 className="h-5 w-5" />
                </button>
              </div>
            </div>
          ))}
        </div>

        <aside className="lg:col-span-4">
          <div className="surface-plinth rounded-[1.75rem] p-6 space-y-4 sticky top-24">
            <h2 className="text-lg font-bold text-olive-deep">ملخص السلة</h2>
            <div className="space-y-2 text-sm border-y border-olive/15 py-4">
              <div className="flex items-center justify-between">
                <span className="text-ink-soft">المجموع الفرعي</span>
                <span className="font-bold text-olive-deep tabular-nums">{fmtYer(subtotalYer)}</span>
              </div>
              {settings.showSarEquivalent && (
                <div className="flex items-center justify-between">
                  <span className="text-ink-soft">ما يعادله بالسعودي</span>
                  <span className="font-bold text-olive tabular-nums">≈ {fmtYerAsSar(subtotalYer)}</span>
                </div>
              )}
              <div className="flex items-center justify-between text-xs text-ink-soft pt-1">
                <span>الشحن</span>
                <span>يُحسب عند اختيار المدينة</span>
              </div>
            </div>
            <Link
              to="/checkout"
              className="w-full inline-flex items-center justify-center gap-2 rounded-2xl py-3.5 text-base btn-sun"
            >
              متابعة إتمام الطلب
              <ArrowLeft className="h-5 w-5" />
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
