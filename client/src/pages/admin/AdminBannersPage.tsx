import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Edit3, Trash2, UploadCloud } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError, apiFetch, apiUrl, type BannerDTO } from '../../lib/api';

export function AdminBannersPage() {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery<{ banners: BannerDTO[] }>({
    queryKey: ['admin-banners'],
    queryFn: () => apiFetch('/api/admin/banners'),
  });

  const [draft, setDraft] = useState<{
    id?: string;
    titleAr: string;
    subtitleAr: string;
    badgeAr: string;
    ctaTextAr: string;
    ctaLink: string;
    sortOrder: number;
    isActive: boolean;
  } | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    if (!draft.id && !imageFile) {
      toast.error('يرجى اختيار صورة للبانر الجديد');
      return;
    }

    setSaving(true);
    try {
      const fd = new FormData();
      fd.set('titleAr', draft.titleAr);
      fd.set('subtitleAr', draft.subtitleAr);
      fd.set('badgeAr', draft.badgeAr);
      fd.set('ctaTextAr', draft.ctaTextAr);
      fd.set('ctaLink', draft.ctaLink);
      fd.set('sortOrder', String(draft.sortOrder));
      fd.set('isActive', String(draft.isActive));
      if (imageFile) fd.set('image', imageFile);

      if (draft.id) {
        await apiFetch(`/api/admin/banners/${draft.id}`, { method: 'PUT', body: fd });
      } else {
        await apiFetch('/api/admin/banners', { method: 'POST', body: fd });
      }

      setDraft(null);
      setImageFile(null);
      await queryClient.invalidateQueries({ queryKey: ['admin-banners'] });
      await queryClient.invalidateQueries({ queryKey: ['banners'] });
      await queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
      toast.success('تم حفظ البانر الترويجي');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'تعذر حفظ البانر');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('هل أنت متأكد من حذف هذا البانر؟')) return;
    try {
      await apiFetch(`/api/admin/banners/${id}`, { method: 'DELETE' });
      await queryClient.invalidateQueries({ queryKey: ['admin-banners'] });
      await queryClient.invalidateQueries({ queryKey: ['banners'] });
      toast.success('تم حذف البانر');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'تعذر الحذف');
    }
  };

  const banners = data?.banners ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-olive-deep">البانرات والعروض</h1>
          <p className="text-sm text-ink-soft mt-1">أدِر بانرات الصفحة الرئيسية لتسليط الضوء على العروض والمجموعات الجديدة.</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setImageFile(null);
            setDraft({
              titleAr: '',
              subtitleAr: '',
              badgeAr: 'عرض خاص',
              ctaTextAr: 'اكتشف الآن',
              ctaLink: '/products',
              sortOrder: banners.length + 1,
              isActive: true,
            });
          }}
          className="inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-sm btn-sun cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          إضافة بانر
        </button>
      </div>

      {draft && (
        <form onSubmit={handleSave} className="surface-plinth rounded-[1.75rem] p-6 space-y-4">
          <h2 className="text-base font-bold text-olive-deep">{draft.id ? 'تعديل البانر' : 'إضافة بانر جديد'}</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <input
              required
              placeholder="عنوان البانر"
              value={draft.titleAr}
              onChange={(e) => setDraft({ ...draft, titleAr: e.target.value })}
              className="input-paradise"
            />
            <input
              placeholder="شارة صغيرة (مثال: إصدار حصري)"
              value={draft.badgeAr}
              onChange={(e) => setDraft({ ...draft, badgeAr: e.target.value })}
              className="input-paradise"
            />
            <input
              placeholder="النص الفرعي"
              value={draft.subtitleAr}
              onChange={(e) => setDraft({ ...draft, subtitleAr: e.target.value })}
              className="input-paradise md:col-span-2"
            />
            <input
              placeholder="نص الزر"
              value={draft.ctaTextAr}
              onChange={(e) => setDraft({ ...draft, ctaTextAr: e.target.value })}
              className="input-paradise"
            />
            <input
              dir="ltr"
              placeholder="/products"
              value={draft.ctaLink}
              onChange={(e) => setDraft({ ...draft, ctaLink: e.target.value })}
              className="input-paradise text-left"
            />
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs btn-olive cursor-pointer">
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setImageFile(e.target.files?.[0] ?? null)}
                className="sr-only"
              />
              <UploadCloud className="h-4 w-4" />
              {imageFile ? imageFile.name : draft.id ? 'تغيير الصورة (اختياري)' : 'اختيار صورة البانر *'}
            </label>
            <label className="inline-flex items-center gap-2 text-sm font-bold text-olive-deep cursor-pointer">
              <input
                type="checkbox"
                checked={draft.isActive}
                onChange={(e) => setDraft({ ...draft, isActive: e.target.checked })}
                className="h-4 w-4 accent-olive"
              />
              نشط
            </label>
          </div>
          <div className="flex gap-2">
            <button type="submit" disabled={saving} className="rounded-xl px-5 py-2 text-sm btn-sun cursor-pointer">
              {saving ? 'جاري الحفظ...' : 'حفظ البانر'}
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
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {banners.map((b) => (
            <div key={b.id} className="surface-glass rounded-2xl overflow-hidden flex flex-col">
              <div className="relative h-48 bg-sand-light">
                <img src={apiUrl(b.imageUrl)} alt={b.titleAr} className="h-full w-full object-cover" />
                {b.badgeAr && (
                  <span className="absolute top-3 right-3 rounded-full bg-sun px-3 py-1 text-xs font-bold text-ink-deep">
                    {b.badgeAr}
                  </span>
                )}
              </div>
              <div className="p-5 flex-1 flex flex-col gap-2">
                <h3 className="text-lg font-bold text-olive-deep">{b.titleAr}</h3>
                {b.subtitleAr && <p className="text-xs text-ink-soft">{b.subtitleAr}</p>}
                <div className="mt-auto pt-3 flex items-center justify-between gap-2">
                  <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${b.isActive ? 'bg-olive text-sand-white' : 'bg-sand-border/60 text-ink-soft'}`}>
                    {b.isActive ? 'نشط' : 'مخفي'}
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setImageFile(null);
                        setDraft({
                          id: b.id,
                          titleAr: b.titleAr,
                          subtitleAr: b.subtitleAr,
                          badgeAr: b.badgeAr,
                          ctaTextAr: b.ctaTextAr,
                          ctaLink: b.ctaLink ?? '/products',
                          sortOrder: b.sortOrder,
                          isActive: b.isActive,
                        });
                      }}
                      className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-xs btn-outline-olive cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      تعديل
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleDelete(b.id)}
                      className="rounded-lg p-1.5 bg-rose-100 text-rose-800 hover:bg-rose-200 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
