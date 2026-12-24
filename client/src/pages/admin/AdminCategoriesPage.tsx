import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Edit3, Trash2, UploadCloud } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError, apiFetch, apiUrl, type CategoryDTO } from '../../lib/api';

export function AdminCategoriesPage() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery<{ categories: CategoryDTO[] }>({
    queryKey: ['admin-categories'],
    queryFn: () => apiFetch('/api/admin/categories'),
  });

  const [draft, setDraft] = useState<{
    id?: string;
    nameAr: string;
    slug: string;
    descriptionAr: string;
    sortOrder: number;
    isActive: boolean;
  } | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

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
      await queryClient.invalidateQueries({ queryKey: ['admin-categories'] });
      await queryClient.invalidateQueries({ queryKey: ['categories'] });
      toast.success('تم حفظ القسم بنجاح');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'تعذر حفظ القسم');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('هل تريد حذف هذا القسم؟')) return;
    try {
      await apiFetch(`/api/admin/categories/${id}`, { method: 'DELETE' });
      await queryClient.invalidateQueries({ queryKey: ['admin-categories'] });
      await queryClient.invalidateQueries({ queryKey: ['categories'] });
      toast.success('تم حذف القسم');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'تعذر الحذف');
    }
  };

  const categories = data?.categories ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-olive-deep">الأقسام والتصنيفات</h1>
          <p className="text-sm text-ink-soft mt-1">نظّم منتجات متجر بارادايس ضمن أقسام واضحة بصور جذابة.</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setImageFile(null);
            setDraft({ nameAr: '', slug: '', descriptionAr: '', sortOrder: categories.length + 1, isActive: true });
          }}
          className="inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-sm btn-sun cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          إضافة قسم
        </button>
      </div>

      {draft && (
        <form onSubmit={handleSave} className="surface-plinth rounded-[1.75rem] p-6 space-y-4">
          <h2 className="text-base font-bold text-olive-deep">{draft.id ? 'تعديل القسم' : 'إضافة قسم جديد'}</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <input
              required
              placeholder="اسم القسم بالعربية"
              value={draft.nameAr}
              onChange={(e) => setDraft({ ...draft, nameAr: e.target.value })}
              className="input-paradise"
            />
            <input
              required
              dir="ltr"
              placeholder="category-slug"
              value={draft.slug}
              onChange={(e) => setDraft({ ...draft, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '-') })}
              className="input-paradise text-left font-latin"
            />
            <input
              type="number"
              min="0"
              placeholder="الترتيب"
              value={draft.sortOrder}
              onChange={(e) => setDraft({ ...draft, sortOrder: Number(e.target.value) })}
              className="input-paradise tabular-nums"
            />
          </div>
          <input
            placeholder="وصف قصير للقسم"
            value={draft.descriptionAr}
            onChange={(e) => setDraft({ ...draft, descriptionAr: e.target.value })}
            className="input-paradise"
          />
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs btn-olive cursor-pointer">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
                className="sr-only"
              />
              <UploadCloud className="h-4 w-4" />
              {imageFile ? imageFile.name : 'رفع صورة القسم (اختياري)'}
            </label>
            <label className="inline-flex items-center gap-2 text-sm font-bold text-olive-deep cursor-pointer">
              <input
                type="checkbox"
                checked={draft.isActive}
                onChange={(e) => setDraft({ ...draft, isActive: e.target.checked })}
                className="h-4 w-4 accent-olive"
              />
              نشط في المتجر
            </label>
          </div>
          <div className="flex gap-2">
            <button type="submit" disabled={saving} className="rounded-xl px-5 py-2 text-sm btn-sun cursor-pointer">
              {saving ? 'جاري الحفظ...' : 'حفظ'}
            </button>
            <button type="button" onClick={() => setDraft(null)} className="rounded-xl px-5 py-2 text-sm btn-outline-olive cursor-pointer">
              إلغاء
            </button>
          </div>
        </form>
      )}

      {isLoading ? (
        <div className="h-48 animate-pulse rounded-2xl bg-sand-card" />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {categories.map((cat) => (
            <div key={cat.id} className="surface-glass rounded-2xl overflow-hidden flex flex-col">
              <div className="h-40 bg-sand-light">
                {cat.imageUrl && <img src={apiUrl(cat.imageUrl)} alt={cat.nameAr} className="h-full w-full object-cover" />}
              </div>
              <div className="p-4 flex-1 flex flex-col gap-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-bold text-olive-deep">{cat.nameAr}</h3>
                    <span className="text-xs text-ink-soft font-latin">{cat.slug}</span>
                  </div>
                  <span className="rounded-full bg-olive/12 px-2 py-0.5 text-[11px] font-bold text-olive-deep tabular-nums">
                    {cat.productCount ?? 0} منتج
                  </span>
                </div>
                <div className="mt-auto pt-2 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setImageFile(null);
                      setDraft({
                        id: cat.id,
                        nameAr: cat.nameAr,
                        slug: cat.slug,
                        descriptionAr: cat.descriptionAr,
                        sortOrder: cat.sortOrder,
                        isActive: cat.isActive,
                      });
                    }}
                    className="flex-1 inline-flex items-center justify-center gap-1 rounded-lg py-1.5 text-xs btn-outline-olive cursor-pointer"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    تعديل
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDelete(cat.id)}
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
