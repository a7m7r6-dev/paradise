import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { apiFetch, type CategoryDTO, type ProductListResponse } from '../../lib/api';
import { ProductCard3D } from '../../components/store/ProductCard3D';

export function CatalogPage() {
  const [searchParams, setSearchParams] = useSearchParams();

  const urlSearch = searchParams.get('search') ?? '';
  const urlCategory = searchParams.get('category') ?? '';
  const urlSort = searchParams.get('sort') ?? 'newest';
  const urlInStock = searchParams.get('inStock') === 'true';
  const urlMin = searchParams.get('minPrice') ?? '';
  const urlMax = searchParams.get('maxPrice') ?? '';
  const urlPage = Number(searchParams.get('page')) || 1;

  const [searchDraft, setSearchDraft] = useState(urlSearch);
  const [minDraft, setMinDraft] = useState(urlMin);
  const [maxDraft, setMaxDraft] = useState(urlMax);

  useEffect(() => {
    setSearchDraft(urlSearch);
  }, [urlSearch]);

  const updateParams = (updates: Record<string, string | null>) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(updates).forEach(([k, v]) => {
      if (!v) next.delete(k);
      else next.set(k, v);
    });
    if (!('page' in updates)) next.delete('page');
    setSearchParams(next);
  };

  // Debounced search update
  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchDraft.trim() !== urlSearch) {
        updateParams({ search: searchDraft.trim() || null });
      }
    }, 320);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchDraft]);

  const { data: categoriesData } = useQuery<{ categories: CategoryDTO[] }>({
    queryKey: ['categories'],
    queryFn: () => apiFetch('/api/categories'),
  });

  const queryString = searchParams.toString();
  const { data, isLoading } = useQuery<ProductListResponse>({
    queryKey: ['products-catalog', queryString],
    queryFn: () => apiFetch(`/api/products?${queryString}`),
  });

  const categories = categoriesData?.categories ?? [];
  const products = data?.products ?? [];
  const pagination = data?.pagination;

  const clearFilters = () => {
    setSearchDraft('');
    setMinDraft('');
    setMaxDraft('');
    setSearchParams({});
  };

  const hasFilters = Boolean(urlSearch || urlCategory || urlInStock || urlMin || urlMax);

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 space-y-6">
      <div className="surface-glass rounded-[1.75rem] p-5 sm:p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-olive-deep">جميع المنتجات</h1>
            <p className="text-sm text-ink-soft mt-1 tabular-nums">
              {pagination ? `${pagination.total} منتج متاح للتصفح` : 'تصفح تشكيلة بارادايس'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="relative flex-1 min-w-[220px] sm:w-72">
              <Search className="absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-olive/70" />
              <input
                type="search"
                value={searchDraft}
                onChange={(e) => setSearchDraft(e.target.value)}
                placeholder="ابحث بالاسم أو الوصف..."
                className="input-paradise pr-10 py-2.5 text-sm"
              />
            </div>

            <select
              value={urlSort}
              onChange={(e) => updateParams({ sort: e.target.value })}
              className="input-paradise w-auto py-2.5 text-sm font-semibold"
              aria-label="ترتيب المنتجات"
            >
              <option value="newest">الأحدث</option>
              <option value="featured">الأكثر تميزاً</option>
              <option value="price_asc">السعر: من الأقل للأعلى</option>
              <option value="price_desc">السعر: من الأعلى للأقل</option>
            </select>
          </div>
        </div>

        {/* Filter Chips */}
        <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-olive/10 pt-4">
          <SlidersHorizontal className="h-4 w-4 text-olive ml-1" />
          <button
            type="button"
            onClick={() => updateParams({ category: null })}
            className={`rounded-full px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
              !urlCategory ? 'bg-olive text-sand-white' : 'bg-sand-white text-olive-deep hover:bg-olive/10'
            }`}
          >
            الكل
          </button>
          {categories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              onClick={() => updateParams({ category: cat.slug })}
              className={`rounded-full px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
                urlCategory === cat.slug
                  ? 'bg-olive text-sand-white'
                  : 'bg-sand-white text-olive-deep hover:bg-olive/10'
              }`}
            >
              {cat.nameAr}
            </button>
          ))}

          <label className="mr-auto inline-flex items-center gap-2 text-xs font-bold text-olive-deep cursor-pointer bg-sand-white/75 rounded-full px-3 py-1.5 border border-olive/15">
            <input
              type="checkbox"
              checked={urlInStock}
              onChange={(e) => updateParams({ inStock: e.target.checked ? 'true' : null })}
              className="accent-olive h-4 w-4 rounded"
            />
            المتوفر فقط
          </label>
        </div>

        {/* Price range YER */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            updateParams({ minPrice: minDraft || null, maxPrice: maxDraft || null });
          }}
          className="mt-3 flex flex-wrap items-center gap-2"
        >
          <span className="text-xs font-semibold text-ink-soft">نطاق السعر (ر.ي):</span>
          <input
            type="number"
            min="0"
            value={minDraft}
            onChange={(e) => setMinDraft(e.target.value)}
            placeholder="من"
            className="input-paradise w-28 py-1.5 text-xs tabular-nums"
          />
          <span className="text-xs text-ink-soft">—</span>
          <input
            type="number"
            min="0"
            value={maxDraft}
            onChange={(e) => setMaxDraft(e.target.value)}
            placeholder="إلى"
            className="input-paradise w-28 py-1.5 text-xs tabular-nums"
          />
          <button type="submit" className="rounded-xl px-3.5 py-1.5 text-xs btn-olive cursor-pointer">
            تطبيق
          </button>
          {hasFilters && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100/70 cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
              مسح الفلاتر
            </button>
          )}
        </form>
      </div>

      {/* Product Grid */}
      {isLoading ? (
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-96 animate-pulse rounded-[1.5rem] bg-sand-light/80" />
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="surface-glass rounded-[1.75rem] p-12 text-center space-y-3">
          <p className="text-lg font-bold text-olive-deep">لم نجد منتجات تطابق بحثك</p>
          <p className="text-sm text-ink-soft">جرّب تغيير الكلمات المفتاحية أو مسح الفلاتر لعرض كل المنتجات.</p>
          <button type="button" onClick={clearFilters} className="mt-2 rounded-xl px-5 py-2.5 text-sm btn-sun cursor-pointer">
            عرض جميع المنتجات
          </button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {products.map((product) => (
              <ProductCard3D key={product.id} product={product} />
            ))}
          </div>

          {pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 pt-4">
              {Array.from({ length: pagination.totalPages }).map((_, idx) => {
                const pageNum = idx + 1;
                return (
                  <button
                    key={pageNum}
                    type="button"
                    onClick={() => updateParams({ page: String(pageNum) })}
                    className={`h-10 min-w-10 rounded-xl px-3 text-sm font-bold tabular-nums cursor-pointer ${
                      pageNum === urlPage
                        ? 'bg-olive text-sand-white shadow-sm'
                        : 'bg-sand-card text-olive-deep hover:bg-sand-white'
                    }`}
                  >
                    {pageNum}
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}
