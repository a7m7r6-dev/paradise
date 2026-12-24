import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  Save,
  Plus,
  Trash2,
  UploadCloud,
  Star,
  Wand2,
  Images,
  PlusCircle,
} from 'lucide-react';
import { toast } from 'sonner';
import { ApiError, apiFetch, apiUrl, type CategoryDTO, type ProductDTO } from '../../lib/api';
import { useSiteConfig } from '../../context/SiteConfigContext';

interface VariantDraft {
  id?: string;
  labelAr: string;
  attributes: Record<string, string>;
  sku: string;
  priceYer: string;
  stock: number;
  isActive: boolean;
}

const ARABIC_TO_LATIN: Record<string, string> = {
  أ: 'a',
  إ: 'i',
  آ: 'a',
  ا: 'a',
  ب: 'b',
  ت: 't',
  ث: 'th',
  ج: 'j',
  ح: 'h',
  خ: 'kh',
  د: 'd',
  ذ: 'dh',
  ر: 'r',
  ز: 'z',
  س: 's',
  ش: 'sh',
  ص: 's',
  ض: 'd',
  ط: 't',
  ظ: 'z',
  ع: 'a',
  غ: 'gh',
  ف: 'f',
  ق: 'q',
  ك: 'k',
  ل: 'l',
  م: 'm',
  ن: 'n',
  ه: 'h',
  ة: 'a',
  و: 'w',
  ؤ: 'o',
  ي: 'y',
  ى: 'a',
  ئ: 'e',
  ء: '',
};

function generateSlugFromArabic(name: string): string {
  const transliterated = name
    .trim()
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '')
    .split('')
    .map((ch) => ARABIC_TO_LATIN[ch] ?? ch)
    .join('');

  const cleaned = transliterated
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60);

  if (cleaned) return cleaned;
  return `product-${Math.random().toString(36).slice(2, 7)}`;
}

const MAX_IMAGES_PER_PRODUCT = 8;

export function AdminProductFormPage() {
  const { id } = useParams<{ id: string }>();
  const isNew = !id || id === 'new';
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { settings, toSar, fmtSar } = useSiteConfig();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const saveModeRef = useRef<'default' | 'another'>('default');

  const { data: catData } = useQuery<{ categories: CategoryDTO[] }>({
    queryKey: ['admin-categories'],
    queryFn: () => apiFetch('/api/admin/categories'),
  });

  const { data: prodData, refetch: refetchProduct } = useQuery<{ product: ProductDTO }>({
    queryKey: ['admin-product', id],
    queryFn: () => apiFetch(`/api/admin/products/${id}`),
    enabled: !isNew,
  });

  const [categoryId, setCategoryId] = useState('');
  const [nameAr, setNameAr] = useState('');
  const [slug, setSlug] = useState('');
  const [sku, setSku] = useState('');
  const [shortDescriptionAr, setShortDescriptionAr] = useState('');
  const [descriptionAr, setDescriptionAr] = useState('');
  const [priceYer, setPriceYer] = useState('15000');
  const [compareAtPriceYer, setCompareAtPriceYer] = useState('');
  const [stock, setStock] = useState(10);
  const [lowStockThreshold, setLowStockThreshold] = useState(5);
  const [hasVariants, setHasVariants] = useState(false);
  const [isFeatured, setIsFeatured] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [variants, setVariants] = useState<VariantDraft[]>([]);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [imageBusyId, setImageBusyId] = useState<string | null>(null);

  useEffect(() => {
    if (isNew && !categoryId && catData?.categories.length) {
      setCategoryId(catData.categories[0].id);
    }
  }, [isNew, categoryId, catData]);

  useEffect(() => {
    const p = prodData?.product;
    if (!p || isNew) return;
    setCategoryId(p.categoryId);
    setNameAr(p.nameAr);
    setSlug(p.slug);
    setSku(p.sku ?? '');
    setShortDescriptionAr(p.shortDescriptionAr);
    setDescriptionAr(p.descriptionAr);
    setPriceYer(String(p.priceYer));
    setCompareAtPriceYer(p.compareAtPriceYer ? String(p.compareAtPriceYer) : '');
    setStock(p.stock);
    setLowStockThreshold(p.lowStockThreshold);
    setHasVariants(p.hasVariants);
    setIsFeatured(p.isFeatured);
    setIsActive(p.isActive);
    setVariants(
      p.variants.map((v) => ({
        id: v.id,
        labelAr: v.labelAr,
        attributes: v.attributes ?? {},
        sku: v.sku ?? '',
        priceYer: v.priceYer ? String(v.priceYer) : '',
        stock: v.stock,
        isActive: v.isActive,
      }))
    );
  }, [prodData?.product, isNew]);

  const invalidateStorefrontProducts = () =>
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
    });

  const resetFormForNew = () => {
    setNameAr('');
    setSlug('');
    setSku('');
    setShortDescriptionAr('');
    setDescriptionAr('');
    setPriceYer('15000');
    setCompareAtPriceYer('');
    setStock(10);
    setLowStockThreshold(5);
    setHasVariants(false);
    setIsFeatured(false);
    setIsActive(true);
    setVariants([]);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const numPrice = Number(priceYer);
    const numCompare = compareAtPriceYer ? Number(compareAtPriceYer) : null;
    if (numCompare !== null && numCompare <= numPrice) {
      toast.error('السعر قبل الخصم يجب أن يكون أكبر من السعر الحالي');
      return;
    }

    const addAnother = isNew && saveModeRef.current === 'another';
    saveModeRef.current = 'default';

    setSaving(true);
    try {
      const payload = {
        categoryId,
        nameAr: nameAr.trim(),
        slug: slug.trim().toLowerCase(),
        sku: sku.trim() || null,
        shortDescriptionAr: shortDescriptionAr.trim(),
        descriptionAr: descriptionAr.trim(),
        priceYer: numPrice,
        compareAtPriceYer: numCompare,
        stock: hasVariants ? 0 : Number(stock),
        lowStockThreshold: Number(lowStockThreshold),
        hasVariants,
        isFeatured,
        isActive,
        variants: hasVariants
          ? variants.map((v, idx) => ({
              id: v.id,
              labelAr: v.labelAr.trim(),
              attributes:
                v.attributes && Object.keys(v.attributes).length > 0
                  ? v.attributes
                  : { الخيار: v.labelAr.trim() },
              sku: v.sku.trim() || null,
              priceYer: v.priceYer ? Number(v.priceYer) : null,
              stock: Number(v.stock),
              isActive: v.isActive,
              sortOrder: idx,
            }))
          : [],
      };

      if (isNew) {
        const res = await apiFetch<{ product: ProductDTO }>('/api/admin/products', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['admin-products'] }),
          queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] }),
          invalidateStorefrontProducts(),
        ]);
        if (addAnother) {
          toast.success(`تم حفظ "${res.product.nameAr}" — النموذج جاهز لإضافة منتج جديد`);
          resetFormForNew();
        } else {
          toast.success('تم إنشاء المنتج — يمكنك الآن رفع صوره');
          navigate(`/admin/products/${res.product.id}`, { replace: true });
        }
      } else {
        await apiFetch(`/api/admin/products/${id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        await Promise.all([
          refetchProduct(),
          queryClient.invalidateQueries({ queryKey: ['admin-products'] }),
          queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] }),
          invalidateStorefrontProducts(),
        ]);
        toast.success('تم حفظ تعديلات المنتج');
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'تعذر حفظ المنتج');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadImages = async (files: FileList | File[] | null) => {
    if (!files || files.length === 0 || isNew || !id) return;
    const fileArray = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (fileArray.length === 0) {
      toast.error('يرجى اختيار ملفات صور صالحة (JPG / PNG / WebP)');
      return;
    }

    const currentCount = prodData?.product.images.length ?? 0;
    const remainingSlots = MAX_IMAGES_PER_PRODUCT - currentCount;
    if (remainingSlots <= 0) {
      toast.warning(`وصل هذا المنتج للحد الأقصى (${MAX_IMAGES_PER_PRODUCT} صور)`);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    const toUpload = fileArray.slice(0, remainingSlots);
    if (fileArray.length > remainingSlots) {
      toast.warning(
        `المتبقي المسموح به ${remainingSlots} صور فقط — سيتم رفع أول ${remainingSlots} صور`
      );
    }

    setUploading(true);
    try {
      const fd = new FormData();
      toUpload.forEach((f) => fd.append('images', f));
      await apiFetch(`/api/admin/products/${id}/images`, { method: 'POST', body: fd });
      await Promise.all([
        refetchProduct(),
        queryClient.invalidateQueries({ queryKey: ['admin-products'] }),
        invalidateStorefrontProducts(),
      ]);
      toast.success(
        toUpload.length === 1
          ? 'تم رفع الصورة بنجاح'
          : `تم رفع ${toUpload.length} صور بنجاح`
      );
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'فشل رفع الصور');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLLabelElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (uploading || isNew) return;
    void handleUploadImages(e.dataTransfer.files);
  };

  const handleSetPrimary = async (imageId: string) => {
    if (!id) return;
    setImageBusyId(imageId);
    try {
      await apiFetch(`/api/admin/products/${id}/images/${imageId}/primary`, {
        method: 'PATCH',
      });
      await Promise.all([
        refetchProduct(),
        queryClient.invalidateQueries({ queryKey: ['admin-products'] }),
        invalidateStorefrontProducts(),
      ]);
      toast.success('تم تعيين الصورة الأساسية');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'تعذر تعيين الصورة الأساسية');
    } finally {
      setImageBusyId(null);
    }
  };

  const handleDeleteImage = async (imageId: string) => {
    if (!id) return;
    if (!window.confirm('هل تريد حذف هذه الصورة؟')) return;
    setImageBusyId(imageId);
    try {
      await apiFetch(`/api/admin/products/${id}/images/${imageId}`, { method: 'DELETE' });
      await Promise.all([
        refetchProduct(),
        queryClient.invalidateQueries({ queryKey: ['admin-products'] }),
        invalidateStorefrontProducts(),
      ]);
      toast.success('تم حذف الصورة');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'تعذر حذف الصورة');
    } finally {
      setImageBusyId(null);
    }
  };

  const parsedYer = Number(priceYer) || 0;
  const images = prodData?.product.images ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link
            to="/admin/products"
            className="rounded-xl p-2 bg-sand-card hover:bg-sand-white text-olive-deep"
          >
            <ArrowRight className="h-5 w-5" />
          </Link>
          <h1 className="text-2xl font-bold text-olive-deep">
            {isNew ? 'إضافة منتج جديد' : 'تعديل المنتج'}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          {isNew && (
            <button
              type="submit"
              form="admin-product-form"
              disabled={saving}
              onClick={() => {
                saveModeRef.current = 'another';
              }}
              className="inline-flex items-center gap-2 rounded-xl px-4 py-3 text-sm btn-outline-olive cursor-pointer disabled:opacity-50"
            >
              <PlusCircle className="h-4 w-4" />
              حفظ وإضافة منتج جديد آخر
            </button>
          )}
          <button
            type="submit"
            form="admin-product-form"
            disabled={saving}
            onClick={() => {
              saveModeRef.current = 'default';
            }}
            className="inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm btn-sun cursor-pointer disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? 'جاري الحفظ...' : 'حفظ المنتج'}
          </button>
        </div>
      </div>

      <form
        id="admin-product-form"
        onSubmit={(e) => void handleSave(e)}
        className="grid grid-cols-1 lg:grid-cols-12 gap-6"
      >
        <div className="lg:col-span-8 space-y-6">
          <section className="surface-glass rounded-[1.75rem] p-6 space-y-4">
            <h2 className="text-base font-bold text-olive-deep">المعلومات الأساسية</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2 space-y-1.5">
                <label className="block text-xs font-bold text-olive-deep">
                  اسم المنتج بالعربية *
                </label>
                <input
                  required
                  value={nameAr}
                  onChange={(e) => setNameAr(e.target.value)}
                  className="input-paradise"
                />
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-bold text-olive-deep">
                    الرابط المختصر (Slug بالإنجليزية) *
                  </label>
                  {!slug.trim() && (
                    <button
                      type="button"
                      onClick={() => setSlug(generateSlugFromArabic(nameAr))}
                      className="inline-flex items-center gap-1 rounded-lg bg-olive/10 px-2 py-0.5 text-[11px] font-bold text-olive-deep hover:bg-sun/70 cursor-pointer"
                    >
                      <Wand2 className="h-3 w-3" />
                      توليد تلقائي
                    </button>
                  )}
                </div>
                <input
                  required
                  dir="ltr"
                  value={slug}
                  onChange={(e) =>
                    setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))
                  }
                  placeholder="paradise-leather-bag"
                  className="input-paradise text-left font-latin"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-olive-deep">القسم *</label>
                <select
                  required
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="input-paradise font-semibold"
                >
                  {(catData?.categories ?? []).map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nameAr}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-olive-deep">
                  رمز المنتج SKU (اختياري)
                </label>
                <input
                  dir="ltr"
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  className="input-paradise text-left font-latin"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-olive-deep">
                  حد تنبيه انخفاض المخزون
                </label>
                <input
                  type="number"
                  min="0"
                  value={lowStockThreshold}
                  onChange={(e) => setLowStockThreshold(Number(e.target.value))}
                  className="input-paradise tabular-nums"
                />
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <label className="block text-xs font-bold text-olive-deep">وصف مختصر</label>
                <input
                  value={shortDescriptionAr}
                  onChange={(e) => setShortDescriptionAr(e.target.value)}
                  className="input-paradise"
                />
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <label className="block text-xs font-bold text-olive-deep">الوصف الكامل</label>
                <textarea
                  rows={4}
                  value={descriptionAr}
                  onChange={(e) => setDescriptionAr(e.target.value)}
                  className="input-paradise"
                />
              </div>
            </div>
          </section>

          {/* Pricing & Inventory */}
          <section className="surface-glass rounded-[1.75rem] p-6 space-y-4">
            <h2 className="text-base font-bold text-olive-deep">التسعير (باليمني) والمخزون</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-olive-deep">
                  السعر بالريال اليمني *
                </label>
                <input
                  required
                  type="number"
                  min="1"
                  dir="ltr"
                  value={priceYer}
                  onChange={(e) => setPriceYer(e.target.value)}
                  className="input-paradise text-right font-bold tabular-nums"
                />
                <p className="text-xs font-bold text-olive tabular-nums">
                  يحسب تلقائياً: ≈ {fmtSar(toSar(parsedYer))} (بسعر صرف{' '}
                  {settings.exchangeRateYerPerSar})
                </p>
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-olive-deep">
                  السعر قبل الخصم (اختياري)
                </label>
                <input
                  type="number"
                  min="1"
                  dir="ltr"
                  value={compareAtPriceYer}
                  onChange={(e) => setCompareAtPriceYer(e.target.value)}
                  className="input-paradise text-right tabular-nums"
                />
              </div>
              {!hasVariants && (
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-olive-deep">
                    الكمية بالمخزون
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={stock}
                    onChange={(e) => setStock(Number(e.target.value))}
                    className="input-paradise tabular-nums"
                  />
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-5 pt-2">
              <label className="inline-flex items-center gap-2 text-sm font-bold text-olive-deep cursor-pointer">
                <input
                  type="checkbox"
                  checked={hasVariants}
                  onChange={(e) => setHasVariants(e.target.checked)}
                  className="h-4 w-4 accent-olive"
                />
                المنتج يحتوي على خيارات/متغيرات (مقاس، لون، سعة...)
              </label>
              <label className="inline-flex items-center gap-2 text-sm font-bold text-olive-deep cursor-pointer">
                <input
                  type="checkbox"
                  checked={isFeatured}
                  onChange={(e) => setIsFeatured(e.target.checked)}
                  className="h-4 w-4 accent-olive"
                />
                منتج مميز في الرئيسية
              </label>
              <label className="inline-flex items-center gap-2 text-sm font-bold text-olive-deep cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 accent-olive"
                />
                ظاهر في المتجر
              </label>
            </div>

            {hasVariants && (
              <div className="space-y-3 border-t border-olive/15 pt-4">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-olive-deep">خيارات المنتج (Variants)</h3>
                  <button
                    type="button"
                    onClick={() =>
                      setVariants((prev) => [
                        ...prev,
                        { labelAr: '', attributes: {}, sku: '', priceYer: '', stock: 5, isActive: true },
                      ])
                    }
                    className="inline-flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs btn-olive cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    إضافة خيار
                  </button>
                </div>

                {variants.map((v, idx) => (
                  <div
                    key={v.id ?? idx}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center rounded-xl bg-sand-white p-3 border border-olive/15"
                  >
                    <input
                      required
                      placeholder="اسم الخيار (مثال: مقاس L / زيتوني)"
                      value={v.labelAr}
                      onChange={(e) =>
                        setVariants((prev) =>
                          prev.map((it, i) => (i === idx ? { ...it, labelAr: e.target.value } : it))
                        )
                      }
                      className="sm:col-span-3 input-paradise py-2 text-xs"
                    />
                    <input
                      type="number"
                      min="1"
                      placeholder="سعر مخصص"
                      value={v.priceYer}
                      onChange={(e) =>
                        setVariants((prev) =>
                          prev.map((it, i) => (i === idx ? { ...it, priceYer: e.target.value } : it))
                        )
                      }
                      className="sm:col-span-2 input-paradise py-2 text-xs tabular-nums"
                    />
                    <input
                      required
                      type="number"
                      min="0"
                      placeholder="المخزون"
                      value={v.stock}
                      onChange={(e) =>
                        setVariants((prev) =>
                          prev.map((it, i) =>
                            i === idx ? { ...it, stock: Number(e.target.value) } : it
                          )
                        )
                      }
                      className="sm:col-span-2 input-paradise py-2 text-xs tabular-nums"
                    />
                    <input
                      placeholder="SKU"
                      dir="ltr"
                      value={v.sku}
                      onChange={(e) =>
                        setVariants((prev) =>
                          prev.map((it, i) => (i === idx ? { ...it, sku: e.target.value } : it))
                        )
                      }
                      className="sm:col-span-2 input-paradise py-2 text-xs font-latin"
                    />
                    <label className="sm:col-span-2 inline-flex items-center gap-1.5 text-xs font-bold text-olive-deep cursor-pointer">
                      <input
                        type="checkbox"
                        checked={v.isActive}
                        onChange={(e) =>
                          setVariants((prev) =>
                            prev.map((it, i) => (i === idx ? { ...it, isActive: e.target.checked } : it))
                          )
                        }
                        className="h-4 w-4 accent-olive"
                      />
                      {v.isActive ? 'نشط' : 'مخفي'}
                    </label>
                    <button
                      type="button"
                      onClick={() => setVariants((prev) => prev.filter((_, i) => i !== idx))}
                      aria-label="حذف الخيار"
                      className="sm:col-span-1 flex items-center justify-center rounded-lg p-2 bg-rose-100 text-rose-800 hover:bg-rose-200 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Product Images */}
        <aside className="lg:col-span-4 space-y-4">
          <section className="surface-plinth rounded-[1.75rem] p-6 space-y-4 sticky top-6">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Images className="h-4 w-4 text-olive" />
                <h2 className="text-base font-bold text-olive-deep">صور المنتج</h2>
              </div>
              {!isNew && (
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums ${
                    images.length >= 3
                      ? 'bg-olive text-sand-white'
                      : images.length > 0
                        ? 'bg-sun/60 text-ink-deep'
                        : 'bg-sand-border/50 text-ink-soft'
                  }`}
                >
                  {images.length} / {MAX_IMAGES_PER_PRODUCT} صور
                </span>
              )}
            </div>

            <p className="rounded-xl bg-olive/8 border border-olive/15 px-3.5 py-2.5 text-xs font-medium text-olive-deep leading-relaxed">
              يفضل 3-4 صور لعرض معرض متكامل في صفحة المنتج
            </p>

            {isNew ? (
              <div className="rounded-2xl border-2 border-dashed border-olive/25 bg-sand-white/75 p-5 text-center space-y-2">
                <UploadCloud className="h-7 w-7 text-olive/60 mx-auto" />
                <p className="text-xs text-ink-soft leading-relaxed">
                  اضغط <strong>حفظ المنتج</strong> أولاً لتنتقل مباشرةً لرفع صور متعددة بالسحب
                  والإفلات وتعيين الصورة الأساسية.
                </p>
              </div>
            ) : (
              <>
                <label
                  onDragEnter={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (!uploading) setIsDragging(true);
                  }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (!uploading && !isDragging) setIsDragging(true);
                  }}
                  onDragLeave={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                      setIsDragging(false);
                    }
                  }}
                  onDrop={handleDrop}
                  className={`flex flex-col items-center justify-center rounded-2xl border-2 border-dashed p-5 text-center transition-all cursor-pointer ${
                    isDragging
                      ? 'border-olive bg-sun-soft/60 scale-[1.01] shadow-inner'
                      : 'border-olive/35 bg-sand-white/80 hover:border-olive hover:bg-sand-white'
                  } ${uploading ? 'opacity-70 pointer-events-none' : ''}`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => void handleUploadImages(e.target.files)}
                    className="sr-only"
                  />
                  <span
                    className={`flex h-11 w-11 items-center justify-center rounded-2xl mb-2 ${
                      isDragging ? 'bg-sun text-ink-deep' : 'bg-olive/12 text-olive'
                    }`}
                  >
                    <UploadCloud className="h-6 w-6" />
                  </span>
                  <span className="text-xs font-bold text-olive-deep">
                    {uploading
                      ? 'جاري رفع الصور...'
                      : isDragging
                        ? 'أفلت الصور هنا للرفع الفوري'
                        : 'اسحب الصور وأفلتها هنا أو اضغط للاختيار'}
                  </span>
                  <span className="text-[11px] text-ink-soft mt-1">
                    JPG / PNG / WebP — حتى {MAX_IMAGES_PER_PRODUCT} صور في الدفعة
                  </span>
                </label>

                {images.length === 0 ? (
                  <p className="text-xs text-center text-ink-soft py-3">
                    لم تُرفع صور لهذا المنتج بعد.
                  </p>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    {images.map((img) => {
                      const busy = imageBusyId === img.id;
                      return (
                        <div
                          key={img.id}
                          className={`group relative overflow-hidden rounded-xl border bg-sand-white transition-all ${
                            img.isPrimary
                              ? 'border-sun-hover ring-2 ring-sun/45'
                              : 'border-olive/20 hover:border-olive/50'
                          } ${busy ? 'opacity-60' : ''}`}
                        >
                          <div className="relative h-28 bg-sand-light">
                            <img
                              src={apiUrl(img.url)}
                              alt={img.altAr}
                              className="h-full w-full object-cover"
                            />
                            {img.isPrimary && (
                              <span className="absolute top-1.5 right-1.5 inline-flex items-center gap-0.5 rounded-full bg-sun px-2 py-0.5 text-[10px] font-bold text-ink-deep shadow-xs">
                                <Star className="h-2.5 w-2.5 fill-ink-deep" />
                                أساسية
                              </span>
                            )}
                          </div>
                          <div className="flex items-center justify-between gap-1 p-1.5 bg-sand-light/90">
                            <button
                              type="button"
                              disabled={busy || img.isPrimary}
                              onClick={() => void handleSetPrimary(img.id)}
                              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold cursor-pointer disabled:cursor-default ${
                                img.isPrimary
                                  ? 'bg-sun/80 text-ink-deep'
                                  : 'bg-sand-white text-olive hover:bg-olive hover:text-sand-white'
                              }`}
                            >
                              <Star className={`h-3 w-3 ${img.isPrimary ? 'fill-ink-deep' : ''}`} />
                              {img.isPrimary ? 'أساسية' : 'تعيين أساسية'}
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              onClick={() => void handleDeleteImage(img.id)}
                              title="حذف الصورة"
                              aria-label="حذف الصورة"
                              className="rounded-lg p-1 text-rose-700 hover:bg-rose-100 cursor-pointer disabled:opacity-40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </section>
        </aside>
      </form>
    </div>
  );
}
