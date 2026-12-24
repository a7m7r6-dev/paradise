import { useMemo, useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Search,
  Edit3,
  Trash2,
  ShoppingBag,
  Star,
  Copy,
  ExternalLink,
  Layers,
  Check,
  Minus,
  X,
  RotateCcw,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  ApiError,
  apiFetch,
  apiUrl,
  type CategoryDTO,
  type ProductDTO,
} from '../../lib/api';
import { useSiteConfig } from '../../context/SiteConfigContext';

type StockFilter = 'ALL' | 'IN_STOCK' | 'LOW' | 'OUT';
type StatusFilter = 'ALL' | 'ACTIVE' | 'HIDDEN';

function getStockLevel(product: ProductDTO): Exclude<StockFilter, 'ALL'> {
  if (product.totalAvailableStock <= 0) return 'OUT';
  if (product.totalAvailableStock <= product.lowStockThreshold) return 'LOW';
  return 'IN_STOCK';
}

export function AdminProductsPage() {
  const { fmtYer, fmtSar } = useSiteConfig();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const [search, setSearch] = useState('');
  const categoryFilter = searchParams.get('category') ?? 'ALL';
  const [stockFilter, setStockFilter] = useState<StockFilter>('ALL');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [featuredOnly, setFeaturedOnly] = useState(false);

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [stockDrafts, setStockDrafts] = useState<Record<string, number>>({});
  const [variantModalProductId, setVariantModalProductId] = useState<string | null>(null);
  const [variantDrafts, setVariantDrafts] = useState<Record<string, number>>({});

  const { data, isLoading } = useQuery<{ products: ProductDTO[] }>({
    queryKey: ['admin-products'],
    queryFn: () => apiFetch('/api/admin/products'),
  });

  const { data: catData } = useQuery<{ categories: CategoryDTO[] }>({
    queryKey: ['admin-categories'],
    queryFn: () => apiFetch('/api/admin/categories'),
  });

  const products = data?.products ?? [];
  const categories = catData?.categories ?? [];

  const variantModalProduct = useMemo(
    () => products.find((p) => p.id === variantModalProductId) ?? null,
    [products, variantModalProductId]
  );

  useEffect(() => {
    if (!variantModalProductId) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setVariantModalProductId(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [variantModalProductId]);

  const summary = useMemo(() => {
    let active = 0;
    let featured = 0;
    let low = 0;
    let out = 0;
    for (const p of products) {
      if (p.isActive) active += 1;
      if (p.isFeatured) featured += 1;
      const lvl = getStockLevel(p);
      if (lvl === 'LOW') low += 1;
      if (lvl === 'OUT') out += 1;
    }
    return { total: products.length, active, featured, low, out };
  }, [products]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (q) {
        const hay = [p.nameAr, p.sku ?? '', p.slug, p.categoryNameAr ?? '']
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      if (categoryFilter !== 'ALL') {
        const matchesCat =
          p.categorySlug === categoryFilter || p.categoryId === categoryFilter;
        if (!matchesCat) return false;
      }
      if (statusFilter === 'ACTIVE' && !p.isActive) return false;
      if (statusFilter === 'HIDDEN' && p.isActive) return false;
      if (stockFilter !== 'ALL' && getStockLevel(p) !== stockFilter) return false;
      if (featuredOnly && !p.isFeatured) return false;
      return true;
    });
  }, [products, search, categoryFilter, statusFilter, stockFilter, featuredOnly]);

  const hasActiveFilters =
    search.trim() !== '' ||
    categoryFilter !== 'ALL' ||
    stockFilter !== 'ALL' ||
    statusFilter !== 'ALL' ||
    featuredOnly;

  const setCategoryFilter = (value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value === 'ALL') next.delete('category');
    else next.set('category', value);
    setSearchParams(next);
  };

  const resetFilters = () => {
    setSearch('');
    setCategoryFilter('ALL');
    setStockFilter('ALL');
    setStatusFilter('ALL');
    setFeaturedOnly(false);
  };

  const invalidateCatalog = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin-products'] }),
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] }),
      queryClient.invalidateQueries({
        predicate: (query) => {
          const key = String(query.queryKey[0] ?? '');
          return (
            key === 'products' ||
            key === 'products-featured' ||
            key === 'products-catalog' ||
            key === 'product'
          );
        },
      }),
    ]);
  };

  const handleToggleField = async (
    product: ProductDTO,
    field: 'isActive' | 'isFeatured'
  ) => {
    const key = `${product.id}:${field}`;
    setBusyKey(key);
    const nextVal = !product[field];
    try {
      await apiFetch(`/api/admin/products/${product.id}/toggle`, {
        method: 'PATCH',
        body: JSON.stringify({ field, value: nextVal }),
      });
      await invalidateCatalog();
      if (field === 'isActive') {
        toast.success(nextVal ? 'تم تفعيل ظهور المنتج' : 'تم إخفاء المنتج عن المتجر');
      } else {
        toast.success(nextVal ? 'تم تمييز المنتج في الرئيسية' : 'تمت إزالة التمييز');
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'تعذر تحديث الحالة');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveSimpleStock = async (product: ProductDTO, nextStock: number) => {
    const sanitized = Math.max(0, Math.floor(Number.isFinite(nextStock) ? nextStock : 0));
    const key = `${product.id}:stock`;
    setBusyKey(key);
    try {
      await apiFetch(`/api/admin/products/${product.id}/stock`, {
        method: 'PATCH',
        body: JSON.stringify({ variantId: null, stock: sanitized }),
      });
      setStockDrafts((prev) => {
        const copy = { ...prev };
        delete copy[product.id];
        return copy;
      });
      await invalidateCatalog();
      toast.success(`تم تحديث مخزون "${product.nameAr}" إلى ${sanitized}`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'تعذر تحديث المخزون');
    } finally {
      setBusyKey(null);
    }
  };

  const openVariantStockModal = (product: ProductDTO) => {
    const drafts: Record<string, number> = {};
    for (const v of product.variants) {
      drafts[v.id] = v.stock;
    }
    setVariantDrafts(drafts);
    setVariantModalProductId(product.id);
  };

  const handleSaveVariantStock = async (product: ProductDTO, variantId: string, nextStock: number) => {
    const sanitized = Math.max(0, Math.floor(Number.isFinite(nextStock) ? nextStock : 0));
    const key = `variant:${variantId}`;
    setBusyKey(key);
    try {
      await apiFetch(`/api/admin/products/${product.id}/stock`, {
        method: 'PATCH',
        body: JSON.stringify({ variantId, stock: sanitized }),
      });
      setVariantDrafts((prev) => ({ ...prev, [variantId]: sanitized }));
      await invalidateCatalog();
      toast.success('تم تحديث مخزون الخيار');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'تعذر تحديث مخزون الخيار');
    } finally {
      setBusyKey(null);
    }
  };

  const handleSaveAllVariantStocks = async (product: ProductDTO) => {
    const dirty = product.variants.filter(
      (v) => variantDrafts[v.id] !== undefined && variantDrafts[v.id] !== v.stock
    );
    if (dirty.length === 0) return;
    setBusyKey(`variants-all:${product.id}`);
    try {
      for (const v of dirty) {
        const sanitized = Math.max(
          0,
          Math.floor(Number.isFinite(variantDrafts[v.id]) ? variantDrafts[v.id] : 0)
        );
        await apiFetch(`/api/admin/products/${product.id}/stock`, {
          method: 'PATCH',
          body: JSON.stringify({ variantId: v.id, stock: sanitized }),
        });
      }
      await invalidateCatalog();
      toast.success(`تم تحديث مخزون ${dirty.length} خيارات بنجاح`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'تعذر حفظ بعض التعديلات');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDuplicate = async (product: ProductDTO) => {
    const key = `${product.id}:duplicate`;
    setBusyKey(key);
    try {
      await apiFetch(`/api/admin/products/${product.id}/duplicate`, {
        method: 'POST',
      });
      await invalidateCatalog();
      toast.success('تم نسخ المنتج (مخفي حتى مراجعته وتفعيله)');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'تعذر نسخ المنتج');
    } finally {
      setBusyKey(null);
    }
  };

  const handleDelete = async (product: ProductDTO) => {
    if (!window.confirm(`هل أنت متأكد من حذف "${product.nameAr}"؟`)) return;
    const key = `${product.id}:delete`;
    setBusyKey(key);
    try {
      await apiFetch(`/api/admin/products/${product.id}`, { method: 'DELETE' });
      await invalidateCatalog();
      toast.success('تم حذف المنتج');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'تعذر الحذف');
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-olive-deep">المنتجات والمخزون</h1>
          <p className="text-sm text-ink-soft mt-1">
            أدِر المنتجات، فعّل أو أخفِ الظهور، وعدّل المخزون مباشرةً بأسعار يمنية وتحويل تلقائي للسعودي.
          </p>
        </div>
        <Link
          to="/admin/products/new"
          className="inline-flex items-center gap-1.5 rounded-xl px-5 py-3 text-sm btn-sun"
        >
          <Plus className="h-4 w-4" />
          إضافة منتج جديد
        </Link>
      </div>

      {/* Inline Summary Counts */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={resetFilters}
          className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold border cursor-pointer ${
            !hasActiveFilters
              ? 'bg-olive text-sand-white border-olive-dark'
              : 'bg-sand-white/85 text-olive-deep border-olive/20 hover:border-olive'
          }`}
        >
          <span>إجمالي</span>
          <span className={`rounded-full px-2 py-0.5 tabular-nums ${!hasActiveFilters ? 'bg-sand-white/20 text-sand-white' : 'bg-olive/10 text-olive-deep'}`}>
            {summary.total}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter((prev) => (prev === 'ACTIVE' ? 'ALL' : 'ACTIVE'))}
          className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold border cursor-pointer ${
            statusFilter === 'ACTIVE'
              ? 'bg-olive text-sand-white border-olive-dark'
              : 'bg-sand-white/85 text-olive-deep border-olive/20 hover:border-olive'
          }`}
        >
          <span>نشط</span>
          <span className={`rounded-full px-2 py-0.5 tabular-nums ${statusFilter === 'ACTIVE' ? 'bg-sand-white/20 text-sand-white' : 'bg-emerald-100 text-emerald-900'}`}>
            {summary.active}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setFeaturedOnly((prev) => !prev)}
          className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold border cursor-pointer ${
            featuredOnly
              ? 'bg-sun text-ink-deep border-sun-hover'
              : 'bg-sand-white/85 text-olive-deep border-olive/20 hover:border-sun-hover'
          }`}
        >
          <Star className={`h-3.5 w-3.5 ${featuredOnly ? 'fill-ink-deep' : 'text-amber-600'}`} />
          <span>مميز</span>
          <span className={`rounded-full px-2 py-0.5 tabular-nums ${featuredOnly ? 'bg-ink-deep/10 text-ink-deep' : 'bg-sun/35 text-ink-deep'}`}>
            {summary.featured}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setStockFilter((prev) => (prev === 'LOW' ? 'ALL' : 'LOW'))}
          className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold border cursor-pointer ${
            stockFilter === 'LOW'
              ? 'bg-amber-300 text-amber-950 border-amber-500'
              : 'bg-sand-white/85 text-olive-deep border-olive/20 hover:border-amber-400'
          }`}
        >
          <span>منخفض</span>
          <span className={`rounded-full px-2 py-0.5 tabular-nums ${stockFilter === 'LOW' ? 'bg-amber-950/10 text-amber-950' : 'bg-amber-200 text-amber-950'}`}>
            {summary.low}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setStockFilter((prev) => (prev === 'OUT' ? 'ALL' : 'OUT'))}
          className={`inline-flex items-center gap-2 rounded-full px-4 py-2 text-xs font-bold border cursor-pointer ${
            stockFilter === 'OUT'
              ? 'bg-rose-600 text-white border-rose-700'
              : 'bg-sand-white/85 text-olive-deep border-olive/20 hover:border-rose-400'
          }`}
        >
          <span>نافد</span>
          <span className={`rounded-full px-2 py-0.5 tabular-nums ${stockFilter === 'OUT' ? 'bg-white/20 text-white' : 'bg-rose-100 text-rose-800'}`}>
            {summary.out}
          </span>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="surface-glass rounded-2xl p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-center">
          <div className="relative lg:col-span-5">
            <Search className="absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-olive/70 pointer-events-none" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="ابحث باسم المنتج أو SKU أو الرابط..."
              className="input-paradise pr-10 py-2 text-sm"
            />
          </div>

          <div className="lg:col-span-3">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="تصفية حسب القسم"
              className="input-paradise py-2 text-sm font-semibold"
            >
              <option value="ALL">جميع الأقسام</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.slug}>
                  {cat.nameAr}
                  {!cat.isActive ? ' (مخفي)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-2">
            <select
              value={stockFilter}
              onChange={(e) => setStockFilter(e.target.value as StockFilter)}
              aria-label="تصفية حسب المخزون"
              className="input-paradise py-2 text-sm font-semibold"
            >
              <option value="ALL">كل المخزون</option>
              <option value="IN_STOCK">متوفر</option>
              <option value="LOW">منخفض</option>
              <option value="OUT">نافد</option>
            </select>
          </div>

          <div className="lg:col-span-2 flex items-center gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
              aria-label="تصفية حسب الحالة"
              className="input-paradise py-2 text-sm font-semibold"
            >
              <option value="ALL">كل الحالات</option>
              <option value="ACTIVE">نشط</option>
              <option value="HIDDEN">مخفي</option>
            </select>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                title="مسح الفلاتر"
                aria-label="مسح الفلاتر"
                className="shrink-0 rounded-xl p-2.5 bg-sand-white border border-olive/20 text-olive-deep hover:border-olive cursor-pointer"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Products Table */}
      <div className="surface-glass rounded-[1.75rem] overflow-hidden">
        {isLoading ? (
          <div className="p-8 text-center text-ink-soft">جاري تحميل المنتجات...</div>
        ) : filteredProducts.length === 0 ? (
          <div className="p-12 text-center space-y-3">
            <p className="text-ink-soft">
              {products.length === 0
                ? 'لا توجد منتجات بعد.'
                : 'لا توجد منتجات مطابقة للفلاتر المحددة.'}
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs btn-outline-olive cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                إظهار جميع المنتجات
              </button>
            )}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-[13px] text-right">
              <thead className="bg-sand-light border-b border-olive/15 text-[11px] text-ink-soft">
                <tr>
                  <th className="py-3 pr-3.5 pl-2 font-bold">المنتج</th>
                  <th className="py-3 px-2 font-bold whitespace-nowrap">القسم</th>
                  <th className="py-3 px-2 font-bold whitespace-nowrap">السعر</th>
                  <th className="py-3 px-2 font-bold whitespace-nowrap">المخزون</th>
                  <th className="py-3 px-1.5 font-bold text-center whitespace-nowrap">مميز</th>
                  <th className="py-3 px-1.5 font-bold text-center whitespace-nowrap">الحالة</th>
                  <th className="py-3 pl-3.5 pr-2 font-bold text-left whitespace-nowrap">إجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-olive/10">
                {filteredProducts.map((p) => {
                  const stockLevel = getStockLevel(p);
                  const draftStock = stockDrafts[p.id];
                  const displayedStock = draftStock !== undefined ? draftStock : p.stock;
                  const isStockDirty = draftStock !== undefined && draftStock !== p.stock;

                  return (
                    <tr
                      key={p.id}
                      className={`hover:bg-sand-white/60 transition-colors ${!p.isActive ? 'opacity-80' : ''}`}
                    >
                      <td className="py-3 pr-3.5 pl-2">
                        <div className="flex items-center gap-2.5">
                          <div className="relative h-10 w-10 shrink-0 overflow-hidden rounded-xl bg-sand-light border border-olive/10">
                            {p.primaryImageUrl ? (
                              <img
                                src={apiUrl(p.primaryImageUrl)}
                                alt={p.nameAr}
                                className="h-full w-full object-cover"
                              />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-olive/40">
                                <ShoppingBag className="h-4 w-4" />
                              </div>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="font-bold text-olive-deep truncate max-w-[165px]">
                              {p.nameAr}
                            </div>
                            <div className="flex items-center gap-1.5 text-[11px] text-ink-soft font-latin">
                              <span className="truncate max-w-[115px]">{p.sku || p.slug}</span>
                              {p.images.length > 0 && (
                                <span className="shrink-0 rounded bg-olive/10 px-1.5 py-px text-[10px] font-bold text-olive tabular-nums font-sans">
                                  {p.images.length} صور
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-2 text-ink-soft text-xs">
                        <span className="block truncate max-w-[105px]" title={p.categoryNameAr || ''}>
                          {p.categoryNameAr || '—'}
                        </span>
                      </td>

                      <td className="py-3 px-2 tabular-nums whitespace-nowrap">
                        <div className="font-bold text-olive-deep">{fmtYer(p.priceYer)}</div>
                        <div className="text-[11px] text-olive">≈ {fmtSar(p.priceSar)}</div>
                      </td>

                      <td className="py-3 px-2">
                        {p.hasVariants ? (
                          <button
                            type="button"
                            onClick={() => openVariantStockModal(p)}
                            className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold border cursor-pointer tabular-nums whitespace-nowrap ${
                              stockLevel === 'OUT'
                                ? 'bg-rose-100 text-rose-800 border-rose-300 hover:bg-rose-200'
                                : stockLevel === 'LOW'
                                  ? 'bg-amber-200 text-amber-950 border-amber-400 hover:bg-amber-300'
                                  : 'bg-olive/10 text-olive-deep border-olive/25 hover:bg-olive/20'
                            }`}
                          >
                            <Layers className="h-3 w-3 shrink-0" />
                            <span>
                              {p.totalAvailableStock} ({p.variants.length})
                            </span>
                          </button>
                        ) : (
                          <div className="flex flex-col items-start gap-0.5">
                            <div className="inline-flex items-center gap-0.5 rounded-lg bg-sand-white border border-olive/20 p-0.5">
                              <button
                                type="button"
                                disabled={busyKey === `${p.id}:stock` || displayedStock <= 0}
                                onClick={() =>
                                  setStockDrafts((prev) => ({
                                    ...prev,
                                    [p.id]: Math.max(0, displayedStock - 1),
                                  }))
                                }
                                aria-label="إنقاص المخزون"
                                className="flex h-5 w-5 items-center justify-center rounded-md bg-sand-light text-olive-deep hover:bg-olive/15 disabled:opacity-40 cursor-pointer"
                              >
                                <Minus className="h-2.5 w-2.5" />
                              </button>
                              <input
                                type="number"
                                min={0}
                                value={displayedStock}
                                onChange={(e) => {
                                  const raw = e.target.value;
                                  const parsed = raw === '' ? 0 : Math.max(0, parseInt(raw, 10) || 0);
                                  setStockDrafts((prev) => ({ ...prev, [p.id]: parsed }));
                                }}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter' && isStockDirty) {
                                    e.preventDefault();
                                    void handleSaveSimpleStock(p, displayedStock);
                                  }
                                }}
                                aria-label={`مخزون ${p.nameAr}`}
                                className="w-9 bg-transparent text-center text-xs font-bold text-olive-deep tabular-nums outline-none"
                              />
                              <button
                                type="button"
                                disabled={busyKey === `${p.id}:stock`}
                                onClick={() =>
                                  setStockDrafts((prev) => ({
                                    ...prev,
                                    [p.id]: displayedStock + 1,
                                  }))
                                }
                                aria-label="زيادة المخزون"
                                className="flex h-5 w-5 items-center justify-center rounded-md bg-sand-light text-olive-deep hover:bg-olive/15 disabled:opacity-40 cursor-pointer"
                              >
                                <Plus className="h-2.5 w-2.5" />
                              </button>
                              {isStockDirty && (
                                <button
                                  type="button"
                                  disabled={busyKey === `${p.id}:stock`}
                                  onClick={() => void handleSaveSimpleStock(p, displayedStock)}
                                  title="حفظ المخزون"
                                  aria-label="حفظ المخزون"
                                  className="flex h-5 w-5 items-center justify-center rounded-md bg-sun text-ink-deep hover:bg-sun-hover cursor-pointer"
                                >
                                  <Check className="h-3 w-3" />
                                </button>
                              )}
                            </div>
                            <span
                              className={`text-[10px] font-bold tabular-nums px-1.5 py-px rounded-full whitespace-nowrap ${
                                stockLevel === 'OUT'
                                  ? 'bg-rose-100 text-rose-800'
                                  : stockLevel === 'LOW'
                                    ? 'bg-amber-200 text-amber-950'
                                    : 'text-olive'
                              }`}
                            >
                              {stockLevel === 'OUT'
                                ? 'نافد'
                                : stockLevel === 'LOW'
                                  ? `منخفض (≤${p.lowStockThreshold})`
                                  : 'متوفر'}
                            </span>
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-1.5 text-center">
                        <button
                          type="button"
                          disabled={busyKey === `${p.id}:isFeatured`}
                          onClick={() => void handleToggleField(p, 'isFeatured')}
                          title={p.isFeatured ? 'إزالة من المميزة' : 'تحديد كمنتج مميز'}
                          aria-label={p.isFeatured ? 'إزالة من المميزة' : 'تحديد كمنتج مميز'}
                          aria-pressed={p.isFeatured}
                          className={`inline-flex h-7 w-7 items-center justify-center rounded-lg border cursor-pointer disabled:opacity-50 ${
                            p.isFeatured
                              ? 'bg-sun/90 border-sun-hover text-ink-deep shadow-xs'
                              : 'bg-sand-white border-olive/15 text-olive/45 hover:text-olive hover:border-olive/40'
                          }`}
                        >
                          <Star className={`h-3.5 w-3.5 ${p.isFeatured ? 'fill-ink-deep' : ''}`} />
                        </button>
                      </td>

                      <td className="py-3 px-1.5 text-center">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={p.isActive}
                          aria-label={p.isActive ? 'إخفاء المنتج' : 'تفعيل المنتج'}
                          disabled={busyKey === `${p.id}:isActive`}
                          onClick={() => void handleToggleField(p, 'isActive')}
                          className="inline-flex flex-col items-center gap-0.5 cursor-pointer disabled:opacity-50"
                        >
                          <span
                            className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors ${
                              p.isActive
                                ? 'bg-olive border-olive-dark'
                                : 'bg-sand-border/60 border-olive/20'
                            }`}
                          >
                            <span
                              className={`inline-block h-3.5 w-3.5 rounded-full bg-sand-white shadow-xs transition-transform ${
                                p.isActive ? '-translate-x-[18px]' : '-translate-x-0.5'
                              }`}
                            />
                          </span>
                          <span
                            className={`text-[10px] font-bold ${
                              p.isActive ? 'text-olive-deep' : 'text-ink-soft'
                            }`}
                          >
                            {p.isActive ? 'نشط' : 'مخفي'}
                          </span>
                        </button>
                      </td>

                      <td className="py-3 pl-3.5 pr-2 whitespace-nowrap">
                        <div className="flex items-center justify-end gap-1">
                          <Link
                            to={`/products/${p.slug}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            title="عرض في المتجر"
                            aria-label="عرض في المتجر"
                            className="shrink-0 rounded-lg p-1.5 bg-sand-white border border-olive/15 hover:border-olive text-olive-deep"
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Link>
                          <button
                            type="button"
                            disabled={busyKey === `${p.id}:duplicate`}
                            onClick={() => void handleDuplicate(p)}
                            title="نسخ المنتج"
                            aria-label="نسخ المنتج"
                            className="shrink-0 rounded-lg p-1.5 bg-sand-white border border-olive/15 hover:bg-olive/10 text-olive-deep cursor-pointer disabled:opacity-50"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                          <Link
                            to={`/admin/products/${p.id}`}
                            title="تعديل"
                            aria-label="تعديل"
                            className="shrink-0 rounded-lg p-1.5 bg-sand-white border border-olive/15 hover:bg-sun text-olive-deep"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </Link>
                          <button
                            type="button"
                            disabled={busyKey === `${p.id}:delete`}
                            onClick={() => void handleDelete(p)}
                            title="حذف"
                            aria-label="حذف"
                            className="shrink-0 rounded-lg p-1.5 bg-rose-100 hover:bg-rose-200 text-rose-800 cursor-pointer disabled:opacity-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Quick Variant Stock Editor Modal */}
      {variantModalProduct && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-ink-deep/45 p-4 backdrop-blur-xs"
          onClick={() => setVariantModalProductId(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="variant-stock-title"
            onClick={(e) => e.stopPropagation()}
            className="surface-plinth w-full max-w-lg rounded-[1.75rem] p-6 space-y-4 max-h-[85vh] overflow-y-auto"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 id="variant-stock-title" className="text-lg font-bold text-olive-deep">
                  تعديل مخزون الخيارات
                </h2>
                <p className="text-xs text-ink-soft mt-0.5">{variantModalProduct.nameAr}</p>
              </div>
              <button
                type="button"
                onClick={() => setVariantModalProductId(null)}
                aria-label="إغلاق"
                className="rounded-xl p-1.5 bg-sand-white text-olive-deep hover:bg-olive/10 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-2.5">
              {variantModalProduct.variants.map((v) => {
                const draft = variantDrafts[v.id] ?? v.stock;
                const isDirty = draft !== v.stock;
                const isSavingVar = busyKey === `variant:${v.id}`;

                return (
                  <div
                    key={v.id}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-sand-white/90 border border-olive/15 p-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-olive-deep">{v.labelAr}</span>
                        {!v.isActive && (
                          <span className="rounded-full bg-sand-border/60 px-2 py-0.5 text-[10px] font-bold text-ink-soft">
                            مخفي
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-ink-soft tabular-nums flex items-center gap-2 mt-0.5">
                        {v.sku && <span className="font-latin">{v.sku}</span>}
                        <span>{fmtYer(v.effectivePriceYer)}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="inline-flex items-center gap-1 rounded-xl bg-sand-light/70 border border-olive/20 p-1">
                        <button
                          type="button"
                          disabled={isSavingVar || draft <= 0}
                          onClick={() =>
                            setVariantDrafts((prev) => ({
                              ...prev,
                              [v.id]: Math.max(0, draft - 1),
                            }))
                          }
                          aria-label="إنقاص"
                          className="flex h-7 w-7 items-center justify-center rounded-lg bg-sand-white text-olive-deep hover:bg-olive/15 disabled:opacity-40 cursor-pointer"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <input
                          type="number"
                          min={0}
                          value={draft}
                          onChange={(e) => {
                            const val =
                              e.target.value === ''
                                ? 0
                                : Math.max(0, parseInt(e.target.value, 10) || 0);
                            setVariantDrafts((prev) => ({ ...prev, [v.id]: val }));
                          }}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && isDirty) {
                              e.preventDefault();
                              void handleSaveVariantStock(variantModalProduct, v.id, draft);
                            }
                          }}
                          aria-label={`مخزون خيار ${v.labelAr}`}
                          className="w-14 bg-transparent text-center text-sm font-bold text-olive-deep tabular-nums outline-none"
                        />
                        <button
                          type="button"
                          disabled={isSavingVar}
                          onClick={() =>
                            setVariantDrafts((prev) => ({
                              ...prev,
                              [v.id]: draft + 1,
                            }))
                          }
                          aria-label="زيادة"
                          className="flex h-7 w-7 items-center justify-center rounded-lg bg-sand-white text-olive-deep hover:bg-olive/15 disabled:opacity-40 cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={!isDirty || isSavingVar}
                        onClick={() => void handleSaveVariantStock(variantModalProduct, v.id, draft)}
                        className={`rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-40 ${
                          isDirty ? 'btn-sun' : 'bg-olive/10 text-olive-deep'
                        }`}
                      >
                        {isSavingVar ? '...' : 'حفظ'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-olive/15">
              <span className="text-xs font-bold text-olive tabular-nums">
                الإجمالي المتاح: {variantModalProduct.totalAvailableStock} قطعة
              </span>
              <div className="flex items-center gap-2">
                {variantModalProduct.variants.some(
                  (v) => variantDrafts[v.id] !== undefined && variantDrafts[v.id] !== v.stock
                ) && (
                  <button
                    type="button"
                    disabled={busyKey === `variants-all:${variantModalProduct.id}`}
                    onClick={() => void handleSaveAllVariantStocks(variantModalProduct)}
                    className="rounded-xl px-4 py-2 text-xs btn-sun cursor-pointer"
                  >
                    {busyKey === `variants-all:${variantModalProduct.id}`
                      ? 'جاري الحفظ...'
                      : 'حفظ كل التغييرات'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setVariantModalProductId(null)}
                  className="rounded-xl px-4 py-2 text-xs btn-outline-olive cursor-pointer"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
