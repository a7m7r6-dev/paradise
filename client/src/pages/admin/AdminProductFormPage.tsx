import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Save, Plus, Trash2, UploadCloud, Star } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError, apiFetch, apiUrl, type CategoryDTO, type ProductDTO } from '../../lib/api';
import { useSiteConfig } from '../../context/SiteConfigContext';

interface VariantDraft {
  id?: string;
  labelAr: string;
  sku: string;
  priceYer: string;
  stock: number;
  isActive: boolean;
}

export function AdminProductFormPage() {
  const { id } = useParams<{ id: string }>();
  const isNew = !id || id === 'new';
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { settings, toSar, fmtSar } = useSiteConfig();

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

  useEffect(() => {
    if (isNew && !categoryId && catData?.categories.length) {
      setCategoryId(catData.categories[0].id);
    }
  }, [isNew, categoryId, catData]);

  useEffect(() => {
    const p = prodData?.product;
    if (!p) return;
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
        sku: v.sku ?? '',
        priceYer: v.priceYer ? String(v.priceYer) : '',
        stock: v.stock,
        isActive: v.isActive,
      }))
    );
  }, [prodData?.product]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        categoryId,
        nameAr: nameAr.trim(),
        slug: slug.trim().toLowerCase(),
        sku: sku.trim() || null,
        shortDescriptionAr: shortDescriptionAr.trim(),
        descriptionAr: descriptionAr.trim(),
        priceYer: Number(priceYer),
        compareAtPriceYer: compareAtPriceYer ? Number(compareAtPriceYer) : null,
        stock: hasVariants ? 0 : Number(stock),
        lowStockThreshold: Number(lowStockThreshold),
        hasVariants,
        isFeatured,
        isActive,
        variants: hasVariants
          ? variants.map((v, idx) => ({
              id: v.id,
              labelAr: v.labelAr.trim(),
              attributes: { الخيار: v.labelAr.trim() },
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
        toast.success('تم إنشاء المنتج — يمكنك الآن رفع صوره');
        navigate(`/admin/products/${res.product.id}`, { replace: true });
      } else {
        await apiFetch(`/api/admin/products/${id}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        });
        await Promise.all([
          refetchProduct(),
          queryClient.invalidateQueries({ queryKey: ['admin-products'] }),
        ]);
        toast.success('تم حفظ تعديلات المنتج');
      }
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'تعذر حفظ المنتج');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadImages = async (files: FileList | null) => {
    if (!files || files.length === 0 || isNew || !id) return;
    setUploading(true);
    try {
      const fd = new FormData();
      Array.from(files).forEach((f) => fd.append('images', f));
      await apiFetch(`/api/admin/products/${id}/images`, { method: 'POST', body: fd });
      await refetchProduct();
      toast.success('تم رفع صور المنتج بنجاح');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'فشل رفع الصور');
    } finally {
      setUploading(false);
    }
  };

  const handleSetPrimary = async (imageId: string) => {
    if (!id) return;
    await apiFetch(`/api/admin/products/${id}/images/${imageId}/primary`, { method: 'PATCH' });
    await refetchProduct();
    toast.success('تم تعيين الصورة الأساسية');
  };

  const handleDeleteImage = async (imageId: string) => {
    if (!id) return;
    await apiFetch(`/api/admin/products/${id}/images/${imageId}`, { method: 'DELETE' });
    await refetchProduct();
    toast.success('تم حذف الصورة');
  };

  const parsedYer = Number(priceYer) || 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <Link to="/admin/products" className="rounded-xl p-2 bg-sand-card hover:bg-sand-white text-olive-deep">
            <ArrowRight className="h-5 w-5" />
          </Link>
          <h1 className="text-2xl font-bold text-olive-deep">
            {isNew ? 'إضافة منتج جديد' : 'تعديل المنتج'}
          </h1>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={(e) => void handleSave(e)}
          className="inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm btn-sun cursor-pointer"
        >
          <Save className="h-4 w-4" />
          {saving ? 'جاري الحفظ...' : 'حفظ المنتج'}
        </button>
      </div>

      <form onSubmit={handleSave} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8 space-y-6">
          <section className="surface-glass rounded-[1.75rem] p-6 space-y-4">
            <h2 className="text-base font-bold text-olive-deep">المعلومات الأساسية</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2 space-y-1.5">
                <label className="block text-xs font-bold text-olive-deep">اسم المنتج بالعربية *</label>
                <input required value={nameAr} onChange={(e) => setNameAr(e.target.value)} className="input-paradise" />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-olive-deep">الرابط المختصر (Slug بالإنجليزية) *</label>
                <input
                  required
                  dir="ltr"
                  value={slug}
                  onChange={(e) => setSlug(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'))}
                  placeholder="paradise-leather-bag"
                  className="input-paradise text-left font-latin"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-olive-deep">القسم *</label>
                <select required value={categoryId} onChange={(e) => setCategoryId(e.target.value)} className="input-paradise font-semibold">
                  {(catData?.categories ?? []).map((c) => (
                    <option key={c.id} value={c.id}>{c.nameAr}</option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-olive-deep">رمز المنتج SKU (اختياري)</label>
                <input dir="ltr" value={sku} onChange={(e) => setSku(e.target.value)} className="input-paradise text-left font-latin" />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-olive-deep">حد تنبيه انخفاض المخزون</label>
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
                <input value={shortDescriptionAr} onChange={(e) => setShortDescriptionAr(e.target.value)} className="input-paradise" />
              </div>
              <div className="sm:col-span-2 space-y-1.5">
                <label className="block text-xs font-bold text-olive-deep">الوصف الكامل</label>
                <textarea rows={4} value={descriptionAr} onChange={(e) => setDescriptionAr(e.target.value)} className="input-paradise" />
              </div>
            </div>
          </section>

          {/* Pricing & Inventory */}
          <section className="surface-glass rounded-[1.75rem] p-6 space-y-4">
            <h2 className="text-base font-bold text-olive-deep">التسعير (باليمني) والمخزون</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-olive-deep">السعر بالريال اليمني *</label>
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
                  يحسب تلقائياً: ≈ {fmtSar(toSar(parsedYer))} (بسعر صرف {settings.exchangeRateYerPerSar})
                </p>
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-olive-deep">السعر قبل الخصم (اختياري)</label>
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
                  <label className="block text-xs font-bold text-olive-deep">الكمية بالمخزون</label>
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
                <input type="checkbox" checked={isFeatured} onChange={(e) => setIsFeatured(e.target.checked)} className="h-4 w-4 accent-olive" />
                منتج مميز في الرئيسية
              </label>
              <label className="inline-flex items-center gap-2 text-sm font-bold text-olive-deep cursor-pointer">
                <input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} className="h-4 w-4 accent-olive" />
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
                        { labelAr: '', sku: '', priceYer: '', stock: 5, isActive: true },
                      ])
                    }
                    className="inline-flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs btn-olive cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    إضافة خيار
                  </button>
                </div>

                {variants.map((v, idx) => (
                  <div key={idx} className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center rounded-xl bg-sand-white p-3 border border-olive/15">
                    <input
                      required
                      placeholder="اسم الخيار (مثال: مقاس L / زيتوني)"
                      value={v.labelAr}
                      onChange={(e) =>
                        setVariants((prev) => prev.map((it, i) => (i === idx ? { ...it, labelAr: e.target.value } : it)))
                      }
                      className="sm:col-span-4 input-paradise py-2 text-xs"
                    />
                    <input
                      type="number"
                      min="1"
                      placeholder="سعر مخصص (اختياري)"
                      value={v.priceYer}
                      onChange={(e) =>
                        setVariants((prev) => prev.map((it, i) => (i === idx ? { ...it, priceYer: e.target.value } : it)))
                      }
                      className="sm:col-span-3 input-paradise py-2 text-xs tabular-nums"
                    />
                    <input
                      required
                      type="number"
                      min="0"
                      placeholder="المخزون"
                      value={v.stock}
                      onChange={(e) =>
                        setVariants((prev) =>
                          prev.map((it, i) => (i === idx ? { ...it, stock: Number(e.target.value) } : it))
                        )
                      }
                      className="sm:col-span-2 input-paradise py-2 text-xs tabular-nums"
                    />
                    <input
                      placeholder="SKU"
                      dir="ltr"
                      value={v.sku}
                      onChange={(e) =>
                        setVariants((prev) => prev.map((it, i) => (i === idx ? { ...it, sku: e.target.value } : it)))
                      }
                      className="sm:col-span-2 input-paradise py-2 text-xs font-latin"
                    />
                    <button
                      type="button"
                      onClick={() => setVariants((prev) => prev.filter((_, i) => i !== idx))}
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
            <h2 className="text-base font-bold text-olive-deep">صور المنتج</h2>

            {isNew ? (
              <p className="rounded-xl bg-sand-white/80 p-4 text-xs text-ink-soft leading-relaxed">
                احفظ معلومات المنتج أولاً، ثم ستتمكن مباشرةً من رفع صور متعددة وتحديد الصورة الأساسية.
              </p>
            ) : (
              <>
                <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-olive/35 bg-sand-white/80 p-5 text-center cursor-pointer hover:border-olive">
                  <input
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => void handleUploadImages(e.target.files)}
                    className="sr-only"
                  />
                  <UploadCloud className="h-6 w-6 text-olive mb-1" />
                  <span className="text-xs font-bold text-olive-deep">
                    {uploading ? 'جاري رفع الصور...' : 'اضغط لرفع صور المنتج (حتى 8 صور)'}
                  </span>
                </label>

                <div className="grid grid-cols-2 gap-3">
                  {(prodData?.product.images ?? []).map((img) => (
                    <div key={img.id} className="relative overflow-hidden rounded-xl border border-olive/20 bg-sand-white">
                      <img src={apiUrl(img.url)} alt={img.altAr} className="h-28 w-full object-cover" />
                      <div className="flex items-center justify-between p-1.5 bg-sand-light/90">
                        <button
                          type="button"
                          onClick={() => void handleSetPrimary(img.id)}
                          className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[10px] font-bold cursor-pointer ${
                            img.isPrimary ? 'bg-sun text-ink-deep' : 'bg-sand-white text-olive'
                          }`}
                        >
                          <Star className="h-3 w-3" />
                          {img.isPrimary ? 'أساسية' : 'تعيين'}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteImage(img.id)}
                          className="rounded-lg p-1 text-rose-700 hover:bg-rose-100 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>
        </aside>
      </form>
    </div>
  );
}
