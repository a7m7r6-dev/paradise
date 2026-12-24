import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Palette,
  Coins,
  Truck,
  Landmark,
  Save,
  UploadCloud,
  Trash2,
  Plus,
  Edit3,
  CheckCircle2,
  Calculator,
} from 'lucide-react';
import {
  convertYerToSar,
  SAR_ROUNDING_LABELS,
  type PaymentAccountDTO,
  type SarRoundingMode,
  type SetupChecklistItem,
  type ShippingZoneDTO,
  type SiteConfigDTO,
} from '@paradise/shared';
import { toast } from 'sonner';
import { ApiError, apiFetch, apiUrl } from '../../lib/api';
import { useSiteConfig } from '../../context/SiteConfigContext';

type SettingsTab = 'identity' | 'currency' | 'shipping' | 'payments';

export function AdminSettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = (searchParams.get('tab') as SettingsTab) || 'identity';
  const [activeTab, setActiveTab] = useState<SettingsTab>(
    ['identity', 'currency', 'shipping', 'payments'].includes(initialTab) ? initialTab : 'identity'
  );

  const queryClient = useQueryClient();
  const { refetchSite } = useSiteConfig();

  const { data: settingsRes, isLoading } = useQuery<{
    settings: SiteConfigDTO;
    checklist: SetupChecklistItem[];
    storageDriver: 'cloudinary' | 'local';
  }>({
    queryKey: ['admin-settings'],
    queryFn: () => apiFetch('/api/admin/settings'),
  });

  const { data: zonesRes, refetch: refetchZones } = useQuery<{ shippingZones: ShippingZoneDTO[] }>({
    queryKey: ['admin-shipping-zones'],
    queryFn: () => apiFetch('/api/admin/shipping-zones'),
  });

  const { data: paymentsRes, refetch: refetchPayments } = useQuery<{ paymentAccounts: PaymentAccountDTO[] }>({
    queryKey: ['admin-payment-accounts'],
    queryFn: () => apiFetch('/api/admin/payment-accounts'),
  });

  const [form, setForm] = useState<SiteConfigDTO | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingAsset, setUploadingAsset] = useState<string | null>(null);
  const [previewAmountYer, setPreviewAmountYer] = useState(25000);

  // Shipping Zone modal/inline editor
  const [zoneDraft, setZoneDraft] = useState<{
    id?: string;
    nameAr: string;
    feeYer: number;
    estimatedDaysAr: string;
    isActive: boolean;
    sortOrder: number;
  } | null>(null);

  // Payment Account modal/inline editor
  const [paymentDraft, setPaymentDraft] = useState<{
    id?: string;
    nameAr: string;
    type: 'BANK' | 'WALLET';
    accountHolder: string;
    accountNumber: string;
    currency: 'YER' | 'SAR';
    instructionsAr: string;
    isActive: boolean;
    sortOrder: number;
  } | null>(null);

  useEffect(() => {
    if (settingsRes?.settings) {
      setForm(settingsRes.settings);
    }
  }, [settingsRes?.settings]);

  const switchTab = (tab: SettingsTab) => {
    setActiveTab(tab);
    setSearchParams({ tab });
  };

  const handleSaveSettings = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!form) return;
    setSaving(true);
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PUT',
        body: JSON.stringify({
          storeNameAr: form.storeNameAr,
          storeNameEn: form.storeNameEn,
          taglineAr: form.taglineAr,
          descriptionAr: form.descriptionAr,
          announcementEnabled: form.announcementEnabled,
          announcementText: form.announcementText,
          announcementLink: form.announcementLink ?? '',
          contactPhone: form.contactPhone,
          contactWhatsappDisplay: form.contactWhatsappDisplay,
          contactEmail: form.contactEmail,
          addressAr: form.addressAr,
          workingHoursAr: form.workingHoursAr,
          socialLinks: form.socialLinks ?? {},
          footerAboutAr: form.footerAboutAr,
          copyrightText: form.copyrightText,
          shippingPolicyAr: form.shippingPolicyAr,
          returnPolicyAr: form.returnPolicyAr,
          exchangeRateYerPerSar: Number(form.exchangeRateYerPerSar),
          sarRoundingMode: form.sarRoundingMode,
          showSarEquivalent: form.showSarEquivalent,
          primaryCurrencyLabel: form.primaryCurrencyLabel,
          secondaryCurrencyLabel: form.secondaryCurrencyLabel,
          freeShippingThresholdYer:
            form.freeShippingThresholdYer === null || form.freeShippingThresholdYer === undefined
              ? null
              : Number(form.freeShippingThresholdYer),
          seoTitle: form.seoTitle,
          seoDescription: form.seoDescription,
          heroBadgeAr: form.heroBadgeAr,
          heroTitleAr: form.heroTitleAr,
          heroSubtitleAr: form.heroSubtitleAr,
          heroCtaTextAr: form.heroCtaTextAr,
          heroCtaLink: form.heroCtaLink ?? '',
        }),
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-settings'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-shipping-zones'] }),
        refetchSite(),
      ]);
      toast.success('تم حفظ بيانات الموقع وتحديث المتجر فوراً!');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'تعذر حفظ الإعدادات');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadAsset = async (assetType: 'logo' | 'favicon' | 'og', file: File) => {
    setUploadingAsset(assetType);
    try {
      const fd = new FormData();
      fd.set('image', file);
      const res = await apiFetch<{ settings: SiteConfigDTO }>(`/api/admin/settings/upload/${assetType}`, {
        method: 'POST',
        body: fd,
      });
      setForm(res.settings);
      await refetchSite();
      await queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] });
      toast.success('تم رفع الصورة وتحديث الهوية بنجاح');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'فشل رفع الصورة');
    } finally {
      setUploadingAsset(null);
    }
  };

  const handleDeleteAsset = async (assetType: 'logo' | 'favicon' | 'og') => {
    try {
      const res = await apiFetch<{ settings: SiteConfigDTO }>(`/api/admin/settings/upload/${assetType}`, {
        method: 'DELETE',
      });
      setForm(res.settings);
      await refetchSite();
      toast.success('تم حذف الصورة');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'فشل حذف الصورة');
    }
  };

  const handleSaveZone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!zoneDraft) return;
    try {
      if (zoneDraft.id) {
        await apiFetch(`/api/admin/shipping-zones/${zoneDraft.id}`, {
          method: 'PUT',
          body: JSON.stringify(zoneDraft),
        });
      } else {
        await apiFetch('/api/admin/shipping-zones', {
          method: 'POST',
          body: JSON.stringify(zoneDraft),
        });
      }
      setZoneDraft(null);
      await Promise.all([refetchZones(), refetchSite(), queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] })]);
      toast.success('تم حفظ منطقة الشحن');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'تعذر حفظ منطقة الشحن');
    }
  };

  const handleDeleteZone = async (id: string) => {
    if (!window.confirm('هل أنت متأكد من حذف منطقة الشحن هذه؟')) return;
    try {
      await apiFetch(`/api/admin/shipping-zones/${id}`, { method: 'DELETE' });
      await Promise.all([refetchZones(), refetchSite()]);
      toast.success('تم حذف المنطقة');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'تعذر الحذف');
    }
  };

  const handleSavePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!paymentDraft) return;
    try {
      if (paymentDraft.id) {
        await apiFetch(`/api/admin/payment-accounts/${paymentDraft.id}`, {
          method: 'PUT',
          body: JSON.stringify(paymentDraft),
        });
      } else {
        await apiFetch('/api/admin/payment-accounts', {
          method: 'POST',
          body: JSON.stringify(paymentDraft),
        });
      }
      setPaymentDraft(null);
      await Promise.all([refetchPayments(), refetchSite(), queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] })]);
      toast.success('تم حفظ حساب الدفع');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'تعذر حفظ حساب الدفع');
    }
  };

  const handleDeletePayment = async (id: string) => {
    if (!window.confirm('هل أنت متأكد من حذف حساب الدفع هذا؟')) return;
    try {
      await apiFetch(`/api/admin/payment-accounts/${id}`, { method: 'DELETE' });
      await Promise.all([refetchPayments(), refetchSite()]);
      toast.success('تم حذف الحساب');
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'تعذر الحذف');
    }
  };

  if (isLoading || !form) {
    return <div className="h-96 animate-pulse rounded-3xl bg-sand-card" />;
  }

  const tabs = [
    { id: 'identity' as const, label: 'الهوية والتواصل وSEO', icon: Palette },
    { id: 'currency' as const, label: 'العملة وسعر الصرف', icon: Coins },
    { id: 'shipping' as const, label: 'الشحن والمناطق', icon: Truck },
    { id: 'payments' as const, label: 'حسابات الدفع والمحافظ', icon: Landmark },
  ];

  const previewSar = convertYerToSar(
    previewAmountYer,
    Math.max(0.01, Number(form.exchangeRateYerPerSar) || 140),
    form.sarRoundingMode
  );

  const zones = zonesRes?.shippingZones ?? [];
  const accounts = paymentsRes?.paymentAccounts ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-olive-deep">تهيئة بيانات الموقع الأساسية</h1>
          <p className="text-sm text-ink-soft mt-1">
            تحكّم بكل بيانات متجر <strong>{form.storeNameAr}</strong> من هنا؛ أي تعديل ينعكس فوراً في الواجهة الأمامية.
          </p>
        </div>

        {(activeTab === 'identity' || activeTab === 'currency') && (
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSaveSettings()}
            className="inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm btn-sun cursor-pointer"
          >
            <Save className="h-4 w-4" />
            {saving ? 'جاري الحفظ...' : 'حفظ التغييرات'}
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 rounded-2xl bg-sand-card p-1.5 border border-olive/15">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => switchTab(id)}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold cursor-pointer ${
              activeTab === id
                ? 'bg-olive text-sand-white shadow-sm'
                : 'text-olive-deep hover:bg-sand-light'
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {/* ==================== TAB 1: IDENTITY, HERO, CONTACT & SEO ==================== */}
      {activeTab === 'identity' && (
        <form onSubmit={handleSaveSettings} className="space-y-6">
          {/* Brand Assets Uploads */}
          <section className="surface-glass rounded-[1.75rem] p-6 space-y-4">
            <h2 className="text-lg font-bold text-olive-deep">الشعار وأصول الهوية البصرية</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {(
                [
                  { key: 'logo', label: 'شعار المتجر (Logo)', url: form.logoUrl, hint: 'يفضل PNG شفاف أو مربع' },
                  { key: 'favicon', label: 'أيقونة التبويب (Favicon)', url: form.faviconUrl, hint: 'مربعة 64x64 أو أكبر' },
                  { key: 'og', label: 'صورة المشاركة (OG Image)', url: form.ogImageUrl, hint: 'نسبة 16:9 لمواقع التواصل' },
                ] as const
              ).map((asset) => (
                <div key={asset.key} className="rounded-2xl bg-sand-white p-4 border border-olive/15 space-y-3">
                  <div>
                    <p className="text-sm font-bold text-olive-deep">{asset.label}</p>
                    <p className="text-xs text-ink-soft">{asset.hint}</p>
                  </div>
                  <div className="flex h-28 items-center justify-center rounded-xl bg-sand-light overflow-hidden border border-sand-border/40">
                    {asset.url ? (
                      <img src={apiUrl(asset.url)} alt={asset.label} className="h-full w-full object-contain p-2" />
                    ) : (
                      <span className="text-xs text-ink-soft/70">لا توجد صورة مرفوعة</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs btn-olive cursor-pointer">
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleUploadAsset(asset.key, f);
                        }}
                        className="sr-only"
                      />
                      <UploadCloud className="h-3.5 w-3.5" />
                      {uploadingAsset === asset.key ? 'جاري الرفع...' : 'رفع / تغيير'}
                    </label>
                    {asset.url && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteAsset(asset.key)}
                        className="rounded-xl p-2 bg-rose-100 text-rose-800 hover:bg-rose-200 cursor-pointer"
                        aria-label="حذف"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Store Identity & Hero */}
          <section className="surface-glass rounded-[1.75rem] p-6 space-y-4">
            <h2 className="text-lg font-bold text-olive-deep">الاسم والوصف والقسم الرئيسي (Hero)</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-olive-deep">اسم المتجر بالعربية *</label>
                <input
                  required
                  value={form.storeNameAr}
                  onChange={(e) => setForm({ ...form, storeNameAr: e.target.value })}
                  className="input-paradise"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-olive-deep">اسم المتجر بالإنجليزية *</label>
                <input
                  required
                  dir="ltr"
                  value={form.storeNameEn}
                  onChange={(e) => setForm({ ...form, storeNameEn: e.target.value })}
                  className="input-paradise text-left font-latin"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-olive-deep">الشعار اللفظي (Tagline)</label>
                <input
                  value={form.taglineAr}
                  onChange={(e) => setForm({ ...form, taglineAr: e.target.value })}
                  className="input-paradise"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-olive-deep">شارة القسم الرئيسي (Hero Badge)</label>
                <input
                  value={form.heroBadgeAr}
                  onChange={(e) => setForm({ ...form, heroBadgeAr: e.target.value })}
                  className="input-paradise"
                />
              </div>
              <div className="md:col-span-2 space-y-1.5">
                <label className="block text-xs font-bold text-olive-deep">العنوان الرئيسي في الصفحة الرئيسية</label>
                <input
                  value={form.heroTitleAr}
                  onChange={(e) => setForm({ ...form, heroTitleAr: e.target.value })}
                  className="input-paradise"
                />
              </div>
              <div className="md:col-span-2 space-y-1.5">
                <label className="block text-xs font-bold text-olive-deep">الوصف الفرعي في القسم الرئيسي</label>
                <textarea
                  rows={2}
                  value={form.heroSubtitleAr}
                  onChange={(e) => setForm({ ...form, heroSubtitleAr: e.target.value })}
                  className="input-paradise"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-olive-deep">نص زر الـ Hero</label>
                <input
                  value={form.heroCtaTextAr}
                  onChange={(e) => setForm({ ...form, heroCtaTextAr: e.target.value })}
                  className="input-paradise"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-olive-deep">رابط زر الـ Hero</label>
                <input
                  dir="ltr"
                  value={form.heroCtaLink ?? ''}
                  onChange={(e) => setForm({ ...form, heroCtaLink: e.target.value })}
                  className="input-paradise text-left"
                />
              </div>
            </div>
          </section>

          {/* Announcement Bar */}
          <section className="surface-glass rounded-[1.75rem] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-olive-deep">شريط الإعلان العلوي</h2>
              <label className="inline-flex items-center gap-2 text-sm font-bold text-olive-deep cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.announcementEnabled}
                  onChange={(e) => setForm({ ...form, announcementEnabled: e.target.checked })}
                  className="h-4 w-4 accent-olive"
                />
                تفعيل الشريط
              </label>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2 space-y-1.5">
                <label className="block text-xs font-bold text-olive-deep">نص الإعلان</label>
                <input
                  value={form.announcementText}
                  onChange={(e) => setForm({ ...form, announcementText: e.target.value })}
                  className="input-paradise"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-olive-deep">الرابط (اختياري)</label>
                <input
                  dir="ltr"
                  value={form.announcementLink ?? ''}
                  onChange={(e) => setForm({ ...form, announcementLink: e.target.value })}
                  placeholder="/products"
                  className="input-paradise text-left"
                />
              </div>
            </div>
          </section>

          {/* Contact & Socials */}
          <section className="surface-glass rounded-[1.75rem] p-6 space-y-4">
            <h2 className="text-lg font-bold text-olive-deep">بيانات التواصل وحسابات السوشيال ميديا</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-olive-deep">رقم الهاتف للعرض</label>
                <input
                  dir="ltr"
                  value={form.contactPhone}
                  onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
                  className="input-paradise text-right tabular-nums"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-emerald-900">
                  رقم واتساب المتجر (للتواصل وتوثيق الحسابات)
                </label>
                <input
                  dir="ltr"
                  value={form.contactWhatsappDisplay}
                  onChange={(e) => setForm({ ...form, contactWhatsappDisplay: e.target.value })}
                  placeholder="+967770000000"
                  className="input-paradise text-right tabular-nums"
                />
                <p className="text-[11px] text-ink-soft">
                  يُستخدم تلقائياً لإنشاء رابط إرسال كود توثيق واتساب (wa.me) في صفحة تفعيل الحساب.
                </p>
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-olive-deep">البريد الإلكتروني</label>
                <input
                  dir="ltr"
                  type="email"
                  value={form.contactEmail}
                  onChange={(e) => setForm({ ...form, contactEmail: e.target.value })}
                  className="input-paradise text-left"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-olive-deep">العنوان الفعلي</label>
                <input
                  value={form.addressAr}
                  onChange={(e) => setForm({ ...form, addressAr: e.target.value })}
                  className="input-paradise"
                />
              </div>
              <div className="space-y-1.5 md:col-span-2">
                <label className="block text-xs font-bold text-olive-deep">ساعات العمل</label>
                <input
                  value={form.workingHoursAr}
                  onChange={(e) => setForm({ ...form, workingHoursAr: e.target.value })}
                  className="input-paradise"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 pt-2">
              {(
                [
                  ['instagram', 'Instagram URL'],
                  ['facebook', 'Facebook URL'],
                  ['tiktok', 'TikTok URL'],
                  ['x', 'X (Twitter) URL'],
                  ['snapchat', 'Snapchat URL'],
                  ['telegram', 'Telegram URL'],
                  ['youtube', 'YouTube URL'],
                ] as const
              ).map(([key, placeholder]) => (
                <div key={key} className="space-y-1">
                  <label className="block text-[11px] font-bold text-olive capitalize">{key}</label>
                  <input
                    dir="ltr"
                    value={form.socialLinks?.[key] ?? ''}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        socialLinks: { ...form.socialLinks, [key]: e.target.value },
                      })
                    }
                    placeholder={placeholder}
                    className="input-paradise text-xs text-left"
                  />
                </div>
              ))}
            </div>
          </section>

          {/* Footer, Policies & SEO */}
          <section className="surface-glass rounded-[1.75rem] p-6 space-y-4">
            <h2 className="text-lg font-bold text-olive-deep">الفوتر، السياسات، ومحركات البحث (SEO)</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-olive-deep">نبذة الفوتر</label>
                <textarea
                  rows={2}
                  value={form.footerAboutAr}
                  onChange={(e) => setForm({ ...form, footerAboutAr: e.target.value })}
                  className="input-paradise"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-olive-deep">نص حقوق الملكية</label>
                <input
                  value={form.copyrightText}
                  onChange={(e) => setForm({ ...form, copyrightText: e.target.value })}
                  className="input-paradise"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-olive-deep">ملخص سياسة الشحن</label>
                <textarea
                  rows={2}
                  value={form.shippingPolicyAr}
                  onChange={(e) => setForm({ ...form, shippingPolicyAr: e.target.value })}
                  className="input-paradise"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-olive-deep">ملخص سياسة الاسترجاع والاستبدال</label>
                <textarea
                  rows={2}
                  value={form.returnPolicyAr}
                  onChange={(e) => setForm({ ...form, returnPolicyAr: e.target.value })}
                  className="input-paradise"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-olive-deep">عنوان SEO للمتصفح وجوجل</label>
                <input
                  value={form.seoTitle}
                  onChange={(e) => setForm({ ...form, seoTitle: e.target.value })}
                  className="input-paradise"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-olive-deep">وصف SEO</label>
                <input
                  value={form.seoDescription}
                  onChange={(e) => setForm({ ...form, seoDescription: e.target.value })}
                  className="input-paradise"
                />
              </div>
            </div>
          </section>
        </form>
      )}

      {/* ==================== TAB 2: CURRENCY & EXCHANGE RATE ==================== */}
      {activeTab === 'currency' && (
        <form onSubmit={handleSaveSettings} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 surface-glass rounded-[1.75rem] p-6 space-y-5">
            <h2 className="text-lg font-bold text-olive-deep">إعدادات العملة وسعر الصرف</h2>

            <div className="space-y-1.5">
              <label className="block text-sm font-bold text-olive-deep">
                سعر الصرف (كم ريال يمني يساوي 1 ريال سعودي؟) *
              </label>
              <input
                type="number"
                step="0.01"
                min="1"
                required
                dir="ltr"
                value={form.exchangeRateYerPerSar}
                onChange={(e) => setForm({ ...form, exchangeRateYerPerSar: Number(e.target.value) })}
                className="input-paradise text-xl font-bold text-right tabular-nums"
              />
              <p className="text-xs text-ink-soft">
                مثال: إذا كان 1 ريال سعودي يساوي 140 ريال يمني فاكتب <strong className="tabular-nums">140</strong> (أو 530 حسب السوق المعتمد).
                الطلبات السابقة تحتفظ بلقطة السعر القديم ولا تتأثر.
              </p>
            </div>

            <div className="space-y-1.5">
              <label className="block text-sm font-bold text-olive-deep">قاعدة تقريب السعر السعودي</label>
              <select
                value={form.sarRoundingMode}
                onChange={(e) => setForm({ ...form, sarRoundingMode: e.target.value as SarRoundingMode })}
                className="input-paradise font-semibold"
              >
                {Object.entries(SAR_ROUNDING_LABELS).map(([mode, label]) => (
                  <option key={mode} value={mode}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-olive-deep">رمز العملة الأساسية</label>
                <input
                  value={form.primaryCurrencyLabel}
                  onChange={(e) => setForm({ ...form, primaryCurrencyLabel: e.target.value })}
                  className="input-paradise"
                />
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-olive-deep">رمز العملة المقابلة</label>
                <input
                  value={form.secondaryCurrencyLabel}
                  onChange={(e) => setForm({ ...form, secondaryCurrencyLabel: e.target.value })}
                  className="input-paradise"
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2.5 text-sm font-bold text-olive-deep cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={form.showSarEquivalent}
                onChange={(e) => setForm({ ...form, showSarEquivalent: e.target.checked })}
                className="h-4 w-4 accent-olive"
              />
              عرض السعر المقابل بالريال السعودي بجانب السعر اليمني في المتجر
            </label>
          </div>

          <aside className="lg:col-span-5">
            <div className="surface-plinth rounded-[1.75rem] p-6 space-y-4 sticky top-6">
              <div className="flex items-center gap-2 text-olive-deep">
                <Calculator className="h-5 w-5 text-olive" />
                <h3 className="text-base font-bold">حاسبة المعاينة الفورية</h3>
              </div>
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-ink-soft">أدخل أي سعر بالريال اليمني للتجربة</label>
                <input
                  type="number"
                  min="0"
                  dir="ltr"
                  value={previewAmountYer}
                  onChange={(e) => setPreviewAmountYer(Number(e.target.value) || 0)}
                  className="input-paradise text-right font-bold tabular-nums"
                />
              </div>

              <div className="rounded-2xl bg-olive text-sand-white p-5 space-y-2 text-center">
                <p className="text-xs text-sand-light/80 tabular-nums">
                  {previewAmountYer.toLocaleString('en-US')} {form.primaryCurrencyLabel} ÷ {form.exchangeRateYerPerSar || 140}
                </p>
                <p className="text-3xl font-bold text-sun tabular-nums">
                  {previewSar.toLocaleString('en-US')} {form.secondaryCurrencyLabel}
                </p>
                <p className="text-[11px] text-sand-light/80">{SAR_ROUNDING_LABELS[form.sarRoundingMode]}</p>
              </div>
            </div>
          </aside>
        </form>
      )}

      {/* ==================== TAB 3: SHIPPING & ZONES ==================== */}
      {activeTab === 'shipping' && (
        <div className="space-y-6">
          <div className="surface-glass rounded-[1.75rem] p-6 flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1.5 flex-1 min-w-[240px] max-w-md">
              <label className="block text-sm font-bold text-olive-deep">
                الحد الأدنى للشحن المجاني ({form.primaryCurrencyLabel}) — اتركه فارغاً للتعطيل
              </label>
              <input
                type="number"
                min="0"
                dir="ltr"
                value={form.freeShippingThresholdYer ?? ''}
                onChange={(e) =>
                  setForm({
                    ...form,
                    freeShippingThresholdYer: e.target.value === '' ? null : Number(e.target.value),
                  })
                }
                className="input-paradise text-right tabular-nums"
              />
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleSaveSettings()}
                disabled={saving}
                className="inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm btn-olive cursor-pointer"
              >
                <Save className="h-4 w-4" />
                حفظ حد الشحن المجاني
              </button>
              <button
                type="button"
                onClick={() =>
                  setZoneDraft({
                    nameAr: '',
                    feeYer: 1500,
                    estimatedDaysAr: '1 - 3 أيام عمل',
                    isActive: true,
                    sortOrder: zones.length + 1,
                  })
                }
                className="inline-flex items-center gap-1.5 rounded-xl px-5 py-3 text-sm btn-sun cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                إضافة منطقة
              </button>
            </div>
          </div>

          {zoneDraft && (
            <form onSubmit={handleSaveZone} className="surface-plinth rounded-[1.75rem] p-6 space-y-4">
              <h3 className="text-base font-bold text-olive-deep">
                {zoneDraft.id ? 'تعديل منطقة الشحن' : 'إضافة منطقة شحن جديدة'}
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
                <input
                  required
                  placeholder="اسم المدينة / المنطقة"
                  value={zoneDraft.nameAr}
                  onChange={(e) => setZoneDraft({ ...zoneDraft, nameAr: e.target.value })}
                  className="input-paradise"
                />
                <input
                  required
                  type="number"
                  min="0"
                  placeholder="رسوم الشحن (ر.ي)"
                  value={zoneDraft.feeYer}
                  onChange={(e) => setZoneDraft({ ...zoneDraft, feeYer: Number(e.target.value) })}
                  className="input-paradise tabular-nums"
                />
                <input
                  placeholder="المدة التقديرية"
                  value={zoneDraft.estimatedDaysAr}
                  onChange={(e) => setZoneDraft({ ...zoneDraft, estimatedDaysAr: e.target.value })}
                  className="input-paradise"
                />
                <label className="inline-flex items-center gap-2 text-sm font-bold text-olive-deep px-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={zoneDraft.isActive}
                    onChange={(e) => setZoneDraft({ ...zoneDraft, isActive: e.target.checked })}
                    className="h-4 w-4 accent-olive"
                  />
                  مفعّلة
                </label>
              </div>
              <div className="flex items-center gap-2">
                <button type="submit" className="rounded-xl px-5 py-2 text-sm btn-sun cursor-pointer">حفظ</button>
                <button type="button" onClick={() => setZoneDraft(null)} className="rounded-xl px-5 py-2 text-sm btn-outline-olive cursor-pointer">إلغاء</button>
              </div>
            </form>
          )}

          <div className="surface-glass rounded-[1.75rem] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead className="bg-sand-light border-b border-olive/15 text-xs text-ink-soft">
                  <tr>
                    <th className="p-4 font-bold">المدينة / المنطقة</th>
                    <th className="p-4 font-bold">رسوم الشحن</th>
                    <th className="p-4 font-bold">المدة المتوقعة</th>
                    <th className="p-4 font-bold">الحالة</th>
                    <th className="p-4 font-bold">إجراءات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-olive/10">
                  {zones.map((z) => (
                    <tr key={z.id} className="hover:bg-sand-white/60">
                      <td className="p-4 font-bold text-olive-deep">{z.nameAr}</td>
                      <td className="p-4 tabular-nums">
                        <div className="font-bold">{z.feeYer.toLocaleString('en-US')} {form.primaryCurrencyLabel}</div>
                        <div className="text-xs text-olive">≈ {z.feeSar} {form.secondaryCurrencyLabel}</div>
                      </td>
                      <td className="p-4 text-ink-soft">{z.estimatedDaysAr}</td>
                      <td className="p-4">
                        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${z.isActive ? 'bg-olive text-sand-white' : 'bg-sand-border/50 text-ink-soft'}`}>
                          {z.isActive ? <CheckCircle2 className="h-3 w-3 text-sun" /> : null}
                          {z.isActive ? 'نشطة' : 'معطّلة'}
                        </span>
                      </td>
                      <td className="p-4">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setZoneDraft(z)}
                            className="rounded-lg p-2 bg-sand-white hover:bg-sun text-olive-deep cursor-pointer"
                            aria-label="تعديل"
                          >
                            <Edit3 className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteZone(z.id)}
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
          </div>
        </div>
      )}

      {/* ==================== TAB 4: PAYMENT ACCOUNTS ==================== */}
      {activeTab === 'payments' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between gap-4">
            <p className="text-sm text-ink-soft">
              تظهر هذه الحسابات والمحافظ للعميل في صفحة إتمام الطلب ليحوّل إليها ويرفع صورة الإيصال.
            </p>
            <button
              type="button"
              onClick={() =>
                setPaymentDraft({
                  nameAr: '',
                  type: 'BANK',
                  accountHolder: '',
                  accountNumber: '',
                  currency: 'YER',
                  instructionsAr: '',
                  isActive: true,
                  sortOrder: accounts.length + 1,
                })
              }
              className="inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-sm btn-sun shrink-0 cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              إضافة حساب / محفظة
            </button>
          </div>

          {paymentDraft && (
            <form onSubmit={handleSavePayment} className="surface-plinth rounded-[1.75rem] p-6 space-y-4">
              <h3 className="text-base font-bold text-olive-deep">
                {paymentDraft.id ? 'تعديل حساب الدفع' : 'إضافة حساب دفع جديد'}
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <input
                  required
                  placeholder="اسم البنك أو المحفظة"
                  value={paymentDraft.nameAr}
                  onChange={(e) => setPaymentDraft({ ...paymentDraft, nameAr: e.target.value })}
                  className="input-paradise"
                />
                <select
                  value={paymentDraft.type}
                  onChange={(e) => setPaymentDraft({ ...paymentDraft, type: e.target.value as 'BANK' | 'WALLET' })}
                  className="input-paradise font-semibold"
                >
                  <option value="BANK">حساب بنكي</option>
                  <option value="WALLET">محفظة إلكترونية</option>
                </select>
                <select
                  value={paymentDraft.currency}
                  onChange={(e) => setPaymentDraft({ ...paymentDraft, currency: e.target.value as 'YER' | 'SAR' })}
                  className="input-paradise font-semibold"
                >
                  <option value="YER">ريال يمني (YER)</option>
                  <option value="SAR">ريال سعودي (SAR)</option>
                </select>
                <input
                  required
                  placeholder="اسم صاحب الحساب"
                  value={paymentDraft.accountHolder}
                  onChange={(e) => setPaymentDraft({ ...paymentDraft, accountHolder: e.target.value })}
                  className="input-paradise"
                />
                <input
                  required
                  dir="ltr"
                  placeholder="رقم الحساب / المحفظة"
                  value={paymentDraft.accountNumber}
                  onChange={(e) => setPaymentDraft({ ...paymentDraft, accountNumber: e.target.value })}
                  className="input-paradise text-right tabular-nums"
                />
                <label className="inline-flex items-center gap-2 text-sm font-bold text-olive-deep px-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={paymentDraft.isActive}
                    onChange={(e) => setPaymentDraft({ ...paymentDraft, isActive: e.target.checked })}
                    className="h-4 w-4 accent-olive"
                  />
                  مفعّل للعملاء
                </label>
              </div>
              <textarea
                rows={2}
                placeholder="تعليمات إضافية للعميل عند التحويل (اختياري)"
                value={paymentDraft.instructionsAr}
                onChange={(e) => setPaymentDraft({ ...paymentDraft, instructionsAr: e.target.value })}
                className="input-paradise"
              />
              <div className="flex items-center gap-2">
                <button type="submit" className="rounded-xl px-5 py-2 text-sm btn-sun cursor-pointer">حفظ الحساب</button>
                <button type="button" onClick={() => setPaymentDraft(null)} className="rounded-xl px-5 py-2 text-sm btn-outline-olive cursor-pointer">إلغاء</button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {accounts.map((acc) => (
              <div key={acc.id} className="surface-glass rounded-2xl p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="font-bold text-olive-deep">{acc.nameAr}</h3>
                      <span className="rounded-full bg-olive/12 px-2 py-0.5 text-[11px] font-bold text-olive-deep">
                        {acc.currency}
                      </span>
                    </div>
                    <p className="text-xs text-ink-soft mt-0.5">باسم: {acc.accountHolder}</p>
                  </div>
                  <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${acc.isActive ? 'bg-olive text-sand-white' : 'bg-sand-border/60 text-ink-soft'}`}>
                    {acc.isActive ? 'نشط' : 'معطّل'}
                  </span>
                </div>

                <div dir="ltr" className="rounded-xl bg-sand-white px-4 py-2.5 text-right font-latin font-bold text-base text-olive-deep tabular-nums border border-olive/15">
                  {acc.accountNumber}
                </div>

                {acc.instructionsAr && <p className="text-xs text-ink-soft">{acc.instructionsAr}</p>}

                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setPaymentDraft(acc)}
                    className="inline-flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs btn-outline-olive cursor-pointer"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    تعديل
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDeletePayment(acc.id)}
                    className="inline-flex items-center gap-1 rounded-xl px-3.5 py-1.5 text-xs bg-rose-100 text-rose-800 font-bold hover:bg-rose-200 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    حذف
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
