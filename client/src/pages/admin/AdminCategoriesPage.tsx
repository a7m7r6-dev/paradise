import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Edit3, Trash2, UploadCloud, FolderOpen, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError, apiFetch, apiUrl, type CategoryDTO } from '../../lib/api';

interface CategoryDraft {
  id?: string;
  nameAr: string;
  slug: string;
  descriptionAr: string;
  sortOrder: number;
  isActive: boolean;
  currentImageUrl: string | null;
}

export function AdminCategoriesPage() {
  const queryClient = useQueryClient();
  const formRef = useRef<HTMLFormElement | null>(null);

  const { data, isLoading } = useQuery<{ categories: CategoryDTO[] }>({
    queryKey: ['admin-categories'],
    queryFn: () => apiFetch('/api/admin/categories'),
  });

  const [draft, setDraft] = useState<CategoryDraft | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  useEffect(() => {
    if (!imageFile) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(imageFile);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

  const invalidateCategories = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['admin-categories'] }),
      queryClient.invalidateQueries({ queryKey: ['categories'] }),
      queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] }),
    ]);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    setSaving(true);
    try {
      const fd = new FormData();
      fd.set('nameAr', draft.nameAr);
      fd.set('slug', draft.slug);
      fd.set('descriptionAr', draft.descriptionAr);
      fd.set('sortOrder', String(draft.sortOrder));
      fd.set('isActive', String(draft.isActive));
      if (imageFile) fd.set('image', imageFile);

      if (draft.id) {
        await apiFetch(`/api/admin/categories/${draft.id}`, { method: 'PUT', body: fd });
      } else {
        await apiFetch('/api/admin/categories', { method: 'POST', body: fd });
      }
      setDraft(null);
      setImageFile(null);
      await invalidateCategories();
      toast.success('تم حفظ القسم بنجاح');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'تعذر حفظ القسم');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (cat: CategoryDTO) => {
    setTogglingId(cat.id);
    const nextVal = !cat.isActive;
    try {
      await apiFetch(`/api/admin/categories/${cat.id}/toggle`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: nextVal }),
      });
      await invalidateCategories();
      toast.success(nextVal ? `تم تفعيل قسم "${cat.nameAr}"` : `تم إخفاء قسم "${cat.nameAr}"`);
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'تعذر تغيير حالة القسم');
    } finally {
      setTogglingId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('هل تريد حذف هذا القسم؟')) return;
    try {
      await apiFetch(`/api/admin/categories/${id}`, { method: 'DELETE' });
      await invalidateCategories();
      toast.success('تم حذف القسم');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'تعذر الحذف');
    }
  };

  const openEditForm = (cat: CategoryDTO) => {
    setImageFile(null);
    setDraft({
      id: cat.id,
      nameAr: cat.nameAr,
      slug: cat.slug,
      descriptionAr: cat.descriptionAr,
      sortOrder: cat.sortOrder,
      isActive: cat.isActive,
      currentImageUrl: cat.imageUrl,
    });
    window.setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 30);
  };

  const categories = data?.categories ?? [];
  const formImageSrc = previewUrl ?? (draft?.currentImageUrl ? apiUrl(draft.currentImageUrl) : null);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-olive-deep">الأقسام والتصنيفات</h1>
          <p className="text-sm text-ink-soft mt-1">
            نظّم منتجات متجر بارادايس ضمن أقسام واضحة بصور جذابة.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setImageFile(null);
            setDraft({
              nameAr: '',
              slug: '',
              descriptionAr: '',
              sortOrder: categories.length + 1,
              isActive: true,
              currentImageUrl: null,
            });
          }}
          className="inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-sm btn-sun cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          إضافة قسم
        </button>
      </div>

      {draft && (
        <form
          ref={formRef}
          onSubmit={(e) => void handleSave(e)}
          className="surface-plinth rounded-[1.75rem] p-6 space-y-4"
        >
          <h2 className="text-base font-bold text-olive-deep">
            {draft.id ? 'تعديل القسم' : 'إضافة قسم جديد'}
          </h2>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
            {/* Image preview column */}
            <div className="md:col-span-3 space-y-2">
              <div className="relative h-36 w-full overflow-hidden rounded-2xl border border-olive/20 bg-sand-light flex items-center justify-center">
                {formImageSrc ? (
                  <img
                    src={formImageSrc}
                    alt={draft.nameAr || 'معاينة صورة القسم'}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-1 text-olive/45 text-xs">
                    <FolderOpen className="h-7 w-7" />
                    <span>لا توجد صورة</span>
                  </div>
                )}
                {previewUrl && (
                  <span className="absolute top-2 right-2 rounded-full bg-sun px-2 py-0.5 text-[10px] font-bold text-ink-deep">
                    جديدة
                  </span>
                )}
                {!previewUrl && draft.currentImageUrl && (
                  <span className="absolute top-2 right-2 rounded-full bg-olive/90 px-2 py-0.5 text-[10px] font-bold text-sand-white">
                    الحالية
                  </span>
                )}
              </div>
              <label className="w-full inline-flex items-center justify-center gap-2 rounded-xl px-3 py-2 text-xs btn-olive cursor-pointer">
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
                  className="sr-only"
                />
                <UploadCloud className="h-4 w-4 shrink-0" />
                <span className="truncate">
                  {imageFile
                    ? imageFile.name
                    : draft.id
                      ? 'تغيير الصورة'
                      : 'رفع صورة القسم'}
                </span>
              </label>
            </div>

            {/* Fields column */}
            <div className="md:col-span-9 space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-olive-deep">اسم القسم *</label>
                  <input
                    required
                    placeholder="اسم القسم بالعربية"
                    value={draft.nameAr}
                    onChange={(e) => setDraft({ ...draft, nameAr: e.target.value })}
                    className="input-paradise"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-olive-deep">
                    الرابط المختصر *
                  </label>
                  <input
                    required
                    dir="ltr"
                    placeholder="category-slug"
                    value={draft.slug}
                    onChange={(e) =>
                      setDraft({
                        ...draft,
                        slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-'),
                      })
                    }
                    className="input-paradise text-left font-latin"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-xs font-bold text-olive-deep">الترتيب</label>
                  <input
                    type="number"
                    min="0"
                    placeholder="الترتيب"
                    value={draft.sortOrder}
                    onChange={(e) =>
                      setDraft({ ...draft, sortOrder: Number(e.target.value) })
                    }
                    className="input-paradise tabular-nums"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-bold text-olive-deep">وصف قصير للقسم</label>
                <input
                  placeholder="وصف قصير للقسم"
                  value={draft.descriptionAr}
                  onChange={(e) => setDraft({ ...draft, descriptionAr: e.target.value })}
                  className="input-paradise"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                <label className="inline-flex items-center gap-2 text-sm font-bold text-olive-deep cursor-pointer">
                  <input
                    type="checkbox"
                    checked={draft.isActive}
                    onChange={(e) => setDraft({ ...draft, isActive: e.target.checked })}
                    className="h-4 w-4 accent-olive"
                  />
                  نشط في المتجر
                </label>
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-xl px-5 py-2 text-sm btn-sun cursor-pointer disabled:opacity-50"
                  >
                    {saving ? 'جاري الحفظ...' : 'حفظ'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDraft(null);
                      setImageFile(null);
                    }}
                    className="rounded-xl px-5 py-2 text-sm btn-outline-olive cursor-pointer"
                  >
                    إلغاء
                  </button>
                </div>
              </div>
            </div>
          </div>
        </form>
      )}

      {isLoading ? (
        <div className="h-48 animate-pulse rounded-2xl bg-sand-card" />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {categories.map((cat) => (
            <div
              key={cat.id}
              className={`surface-glass rounded-2xl overflow-hidden flex flex-col transition-opacity ${
                !cat.isActive ? 'opacity-80' : ''
              }`}
            >
              <div className="relative h-40 bg-sand-light flex items-center justify-center">
                {cat.imageUrl ? (
                  <img
                    src={apiUrl(cat.imageUrl)}
                    alt={cat.nameAr}
                    className={`h-full w-full object-cover ${!cat.isActive ? 'grayscale-[30%]' : ''}`}
                  />
                ) : (
                  <FolderOpen className="h-10 w-10 text-olive/35" />
                )}
                <button
                  type="button"
                  role="switch"
                  aria-checked={cat.isActive}
                  aria-label={cat.isActive ? `إخفاء قسم ${cat.nameAr}` : `تفعيل قسم ${cat.nameAr}`}
                  disabled={togglingId === cat.id}
                  onClick={() => void handleToggleActive(cat)}
                  className={`absolute top-2.5 right-2.5 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold shadow-xs border cursor-pointer disabled:opacity-60 ${
                    cat.isActive
                      ? 'bg-olive text-sand-white border-olive-dark/40'
                      : 'bg-sand-white/95 text-ink-soft border-olive/25'
                  }`}
                >
                  <span
                    className={`h-2 w-2 rounded-full ${
                      cat.isActive ? 'bg-sun' : 'bg-sand-border'
                    }`}
                  />
                  {cat.isActive ? 'نشط' : 'مخفي'}
                </button>
              </div>
              <div className="p-4 flex-1 flex flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-bold text-olive-deep truncate">{cat.nameAr}</h3>
                    <span className="text-xs text-ink-soft font-latin block truncate">
                      {cat.slug}
                    </span>
                  </div>
                  <Link
                    to={`/admin/products?category=${encodeURIComponent(cat.slug)}`}
                    title={`عرض منتجات قسم ${cat.nameAr}`}
                    className="shrink-0 rounded-full bg-olive/12 hover:bg-sun/70 px-2.5 py-0.5 text-[11px] font-bold text-olive-deep tabular-nums"
                  >
                    {cat.productCount ?? 0} منتج
                  </Link>
                </div>

                <div className="mt-auto pt-2 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openEditForm(cat)}
                    className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs btn-outline-olive cursor-pointer"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    تعديل
                  </button>
                  <Link
                    to={`/products?category=${encodeURIComponent(cat.slug)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="معاينة القسم في المتجر"
                    aria-label="معاينة القسم في المتجر"
                    className="rounded-lg p-1.5 bg-sand-white border border-olive/15 text-olive-deep hover:border-olive"
                  >
                    <ExternalLink className="h-4 w-4" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => void handleDelete(cat.id)}
                    aria-label={`حذف قسم ${cat.nameAr}`}
                    className="rounded-lg p-1.5 bg-rose-100 text-rose-800 hover:bg-rose-200 cursor-pointer"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
