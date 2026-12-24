import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search, SlidersHorizontal, X, Grid2x2, LayoutGrid } from 'lucide-react';
import { toast } from 'sonner';
import { apiFetch, type CategoryDTO, type ProductListResponse } from '../../lib/api';
import { ProductCard3D } from '../../components/store/ProductCard3D';

const GRID_STORAGE_KEY = 'paradise_product_grid_cols';

function readInitialGridCols(): 2 | 4 {
  try {
    return window.localStorage.getItem(GRID_STORAGE_KEY) === '4' ? 4 : 2;
  } catch {
    return 2;
  }
}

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
  const [gridCols, setGridCols] = useState<2 | 4>(readInitialGridCols);

  const handleGridColsChange = (cols: 2 | 4) => {
    setGridCols(cols);
    try {
      window.localStorage.setItem(GRID_STORAGE_KEY, String(cols));
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    setSearchDraft(urlSearch);
  }, [urlSearch]);

  useEffect(() => {
    setMinDraft(urlMin);
    setMaxDraft(urlMax);
  }, [urlMin, urlMax]);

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
  const gridClass =
    gridCols === 4
      ? 'grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4'
      : 'grid grid-cols-2 gap-3 sm:gap-5 lg:gap-6';

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:py-8 sm:px-6 space-y-5 sm:space-y-6">
      <div className="surface-glass rounded-[1.5rem] sm:rounded-[1.75rem] p-4 sm:p-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-olive-deep">جميع المنتجات</h1>
            <p className="text-sm text-ink-soft mt-1 tabular-nums">
              {pagination ? `${pagination.total} منتج متاح للتصفح` : 'تصفح تشكيلة بارادايس'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
            <div className="relative flex-1 min-w-[200px] sm:w-64 lg:w-72">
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

            {/* Grid Column Switcher (default ×2, toggleable ×4 on tablet/desktop) */}
            <div
              role="group"
              aria-label="تخطيط شبكة المنتجات"
              className="hidden md:inline-flex items-center rounded-xl bg-sand-white/90 border border-olive/20 p-1 shadow-sm"
            >
              <button
                type="button"
                onClick={() => handleGridColsChange(2)}
                aria-pressed={gridCols === 2}
                title="شبكة ×2"
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold cursor-pointer ${
                  gridCols === 2
                    ? 'bg-olive text-sand-white shadow-sm'
                    : 'text-olive-deep hover:bg-olive/10'
                }`}
              >
                <Grid2x2 className="h-3.5 w-3.5" />
                <span className="tabular-nums">شبكة ×2</span>
              </button>
              <button
                type="button"
                onClick={() => handleGridColsChange(4)}
                aria-pressed={gridCols === 4}
                title="شبكة ×4"
                className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold cursor-pointer ${
                  gridCols === 4
                    ? 'bg-olive text-sand-white shadow-sm'
                    : 'text-olive-deep hover:bg-olive/10'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                <span className="tabular-nums">شبكة ×4</span>
              </button>
            </div>
          </div>
        </div>

        {/* Category Filter Chips — RTL-friendly horizontal scroll on narrow phones */}
        <div className="mt-4 sm:mt-5 flex items-center gap-2 border-t border-olive/10 pt-3.5 sm:pt-4">
          <SlidersHorizontal className="h-4 w-4 shrink-0 text-olive ml-0.5" />
          <div className="flex flex-1 min-w-0 items-center gap-2 overflow-x-auto pb-1 sm:pb-0 sm:flex-wrap [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            <button
              type="button"
              onClick={() => updateParams({ category: null })}
              className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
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
                className={`shrink-0 whitespace-nowrap rounded-full px-3.5 py-1.5 text-xs font-bold cursor-pointer ${
                  urlCategory === cat.slug
                    ? 'bg-olive text-sand-white'
                    : 'bg-sand-white text-olive-deep hover:bg-olive/10'
                }`}
              >
                {cat.nameAr}
              </button>
            ))}
          </div>
        </div>

        {/* Price range YER + In-stock toggle */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const minVal = minDraft ? Number(minDraft) : null;
            const maxVal = maxDraft ? Number(maxDraft) : null;
            if (minVal !== null && maxVal !== null && minVal > maxVal) {
              toast.warning('الحد الأدنى للسعر يجب أن يكون أقل من أو يساوي الحد الأعلى');
              return;
            }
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
            className="input-paradise w-24 sm:w-28 py-1.5 text-xs tabular-nums"
          />
          <span className="text-xs text-ink-soft">—</span>
          <input
            type="number"
            min="0"
            value={maxDraft}
            onChange={(e) => setMaxDraft(e.target.value)}
            placeholder="إلى"
            className="input-paradise w-24 sm:w-28 py-1.5 text-xs tabular-nums"
          />
          <button type="submit" className="rounded-xl px-3.5 py-1.5 text-xs btn-olive cursor-pointer">
            تطبيق
          </button>

          <label className="inline-flex items-center gap-2 text-xs font-bold text-olive-deep cursor-pointer bg-sand-white/75 rounded-full px-3 py-1.5 border border-olive/15 sm:mr-auto">
            <input
              type="checkbox"
              checked={urlInStock}
              onChange={(e) => updateParams({ inStock: e.target.checked ? 'true' : null })}
              className="accent-olive h-4 w-4 rounded"
            />
            المتوفر فقط
          </label>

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
        <div className={gridClass}>
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-64 sm:h-96 animate-pulse rounded-[1.25rem] sm:rounded-[1.5rem] bg-sand-light/80" />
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
          <div className={gridClass}>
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
