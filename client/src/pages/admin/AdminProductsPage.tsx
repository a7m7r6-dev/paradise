import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Search, Edit3, Trash2, ShoppingBag } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError, apiFetch, apiUrl, type ProductDTO } from '../../lib/api';
import { useSiteConfig } from '../../context/SiteConfigContext';

export function AdminProductsPage() {
  const { fmtYer, fmtSar } = useSiteConfig();
  const queryClient = useQueryClient();
  const [search, setSearch] = useState('');

  const { data, isLoading } = useQuery<{ products: ProductDTO[] }>({
    queryKey: ['admin-products', search],
    queryFn: () => apiFetch(`/api/admin/products?search=${encodeURIComponent(search.trim())}`),
  });

  const handleDelete = async (product: ProductDTO) => {
    if (!window.confirm(`هل أنت متأكد من حذف "${product.nameAr}"؟`)) return;
    try {
      await apiFetch(`/api/admin/products/${product.id}`, { method: 'DELETE' });
      await queryClient.invalidateQueries({ queryKey: ['admin-products'] });
      toast.success('تم حذف المنتج');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'تعذر الحذف');
    }
  };

  const products = data?.products ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-olive-deep">المنتجات والمخزون</h1>
          <p className="text-sm text-ink-soft mt-1">أضف منتجات بسيطة أو متعددة الخيارات بأسعار يمنية وتحويل تلقائي للسعودي.</p>
        </div>
        <Link to="/admin/products/new" className="inline-flex items-center gap-1.5 rounded-xl px-5 py-3 text-sm btn-sun">
          <Plus className="h-4 w-4" />
          إضافة منتج جديد
        </Link>
      </div>

      <div className="surface-glass rounded-2xl p-4">
        <div className="relative max-w-md">
          <Search className="absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-olive/70" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث باسم المنتج أو SKU..."
            className="input-paradise pr-10 py-2 text-sm"
          />
        </div>
      </div>

      <div className="surface-glass rounded-[1.75rem] overflow-hidden">
        {isLoading ? (
          <div className="p-8 text-center text-ink-soft">جاري تحميل المنتجات...</div>
        ) : products.length === 0 ? (
          <div className="p-12 text-center text-ink-soft">لا توجد منتجات بعد.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-sand-light border-b border-olive/15 text-xs text-ink-soft">
                <tr>
                  <th className="p-4 font-bold">المنتج</th>
                  <th className="p-4 font-bold">القسم</th>
                  <th className="p-4 font-bold">السعر</th>
                  <th className="p-4 font-bold">المخزون</th>
                  <th className="p-4 font-bold">الحالة</th>
                  <th className="p-4 font-bold">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-olive/10">
                {products.map((p) => (
                  <tr key={p.id} className="hover:bg-sand-white/60">
                    <td className="p-4">
                      <div className="flex items-center gap-3">
                        <div className="h-12 w-12 shrink-0 overflow-hidden rounded-xl bg-sand-light">
                          {p.primaryImageUrl ? (
                            <img src={apiUrl(p.primaryImageUrl)} alt={p.nameAr} className="h-full w-full object-cover" />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-olive/40">
                              <ShoppingBag className="h-5 w-5" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="font-bold text-olive-deep truncate max-w-xs">{p.nameAr}</div>
                          <div className="text-xs text-ink-soft font-latin">{p.sku || p.slug}</div>
                        </div>
                      </div>
                    </td>
                    <td className="p-4 text-ink-soft">{p.categoryNameAr}</td>
                    <td className="p-4 tabular-nums">
                      <div className="font-bold text-olive-deep">{fmtYer(p.priceYer)}</div>
                      <div className="text-xs text-olive">≈ {fmtSar(p.priceSar)}</div>
                    </td>
                    <td className="p-4 tabular-nums">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                          p.totalAvailableStock <= 0
                            ? 'bg-rose-100 text-rose-800'
                            : p.totalAvailableStock <= p.lowStockThreshold
                              ? 'bg-amber-200 text-amber-950'
                              : 'bg-olive/12 text-olive-deep'
                        }`}
                      >
                        {p.totalAvailableStock} {p.hasVariants ? `(${p.variants.length} خيارات)` : 'قطعة'}
                      </span>
                    </td>
                    <td className="p-4">
                      <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${p.isActive ? 'bg-olive text-sand-white' : 'bg-sand-border/60 text-ink-soft'}`}>
                        {p.isActive ? 'نشط' : 'مخفي'}
                      </span>
                    </td>
                    <td className="p-4">
                      <div className="flex items-center gap-2">
                        <Link
                          to={`/admin/products/${p.id}`}
                          className="rounded-lg p-2 bg-sand-white hover:bg-sun text-olive-deep"
                          aria-label="تعديل"
                        >
                          <Edit3 className="h-4 w-4" />
                        </Link>
                        <button
                          type="button"
                          onClick={() => void handleDelete(p)}
                          className="rounded-lg p-2 bg-rose-100 hover:bg-rose-200 text-rose-800 cursor-pointer"
                          aria-label="حذف"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
