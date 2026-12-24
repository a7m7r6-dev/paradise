import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Users,
  Search,
  X,
  UserCheck,
  User,
  Repeat,
  Banknote,
  Copy,
  Check,
  Phone,
  Calendar,
  ShoppingBag,
  RefreshCw,
  Clock,
  ShieldCheck,
  Ban,
  MessageCircle,
  Send,
} from 'lucide-react';
import { toast } from 'sonner';
import { ACCOUNT_STATUS_LABELS, VERIFICATION_METHOD_LABELS } from '@paradise/shared';
import {
  ApiError,
  apiFetch,
  type AccountStatus,
  type AdminCustomerDTO,
  type AdminCustomersResponse,
  type VerificationMethod,
} from '../../lib/api';
import { useSiteConfig } from '../../context/SiteConfigContext';

type CustomerSegment = 'ALL' | 'PENDING' | 'ACTIVE' | 'SUSPENDED' | 'REPEAT';

function formatArDate(value: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('ar-YE', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(d);
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'ع';
  if (parts.length === 1) return parts[0].slice(0, 1);
  return `${parts[0].slice(0, 1)}${parts[1].slice(0, 1)}`;
}

function statusBadge(status: AccountStatus | null, method: VerificationMethod) {
  if (!status) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-sand-soft text-olive-deep border border-olive/20 px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap">
        <User className="h-3 w-3" />
        ضيف قديم
      </span>
    );
  }
  if (status === 'PENDING_APPROVAL') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-200 text-amber-950 border border-amber-400/70 px-2.5 py-1 text-[11px] font-bold whitespace-nowrap">
        <Clock className="h-3 w-3" />
        {ACCOUNT_STATUS_LABELS[status]}
      </span>
    );
  }
  if (status === 'SUSPENDED') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 text-rose-900 border border-rose-300 px-2.5 py-1 text-[11px] font-bold whitespace-nowrap">
        <Ban className="h-3 w-3" />
        {ACCOUNT_STATUS_LABELS[status]}
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-olive text-sand-white px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap">
      {method === 'TELEGRAM' ? (
        <Send className="h-3 w-3 text-sun" />
      ) : method === 'WHATSAPP' ? (
        <MessageCircle className="h-3 w-3 text-sun" />
      ) : (
        <ShieldCheck className="h-3 w-3 text-sun" />
      )}
      {ACCOUNT_STATUS_LABELS.ACTIVE} ({VERIFICATION_METHOD_LABELS[method]})
    </span>
  );
}

export function AdminCustomersPage() {
  const { fmtYer, fmtSar } = useSiteConfig();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialSegment = (searchParams.get('segment') as CustomerSegment) || 'ALL';

  const [search, setSearch] = useState('');
  const [segment, setSegment] = useState<CustomerSegment>(
    ['ALL', 'PENDING', 'ACTIVE', 'SUSPENDED', 'REPEAT'].includes(initialSegment)
      ? initialSegment
      : 'ALL'
  );
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const trimmedSearch = search.trim();

  const { data, isLoading, isError, refetch, isFetching } = useQuery<AdminCustomersResponse>({
    queryKey: ['admin-customers', trimmedSearch],
    queryFn: () =>
      apiFetch(
        trimmedSearch
          ? `/api/admin/customers?search=${encodeURIComponent(trimmedSearch)}`
          : '/api/admin/customers'
      ),
  });

  const allCustomers = data?.customers ?? [];

  const summary = useMemo(() => {
    let registeredCount = 0;
    let pendingCount = 0;
    let activeCount = 0;
    let suspendedCount = 0;
    let repeatCount = 0;
    let totalSpentYer = 0;
    let totalSpentSar = 0;

    for (const c of allCustomers) {
      if (c.isRegistered) registeredCount += 1;
      if (c.status === 'PENDING_APPROVAL') pendingCount += 1;
      if (c.status === 'ACTIVE') activeCount += 1;
      if (c.status === 'SUSPENDED') suspendedCount += 1;
      if (c.ordersCount >= 2) repeatCount += 1;
      totalSpentYer += c.totalSpentYer;
      totalSpentSar += c.totalSpentSar;
    }

    return {
      total: allCustomers.length,
      registeredCount,
      pendingCount,
      activeCount,
      suspendedCount,
      repeatCount,
      totalSpentYer,
      totalSpentSar,
    };
  }, [allCustomers]);

  const filteredCustomers = useMemo(() => {
    return allCustomers.filter((c) => {
      if (segment === 'PENDING') return c.status === 'PENDING_APPROVAL';
      if (segment === 'ACTIVE') return c.status === 'ACTIVE';
      if (segment === 'SUSPENDED') return c.status === 'SUSPENDED';
      if (segment === 'REPEAT') return c.ordersCount >= 2;
      return true;
    });
  }, [allCustomers, segment]);

  const changeSegment = (next: CustomerSegment) => {
    setSegment(next);
    const params = new URLSearchParams(searchParams);
    if (next === 'ALL') params.delete('segment');
    else params.set('segment', next);
    setSearchParams(params);
  };

  async function handleCopy(key: string, value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      toast.success(`تم نسخ ${label}`);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      toast.error(`تعذّر نسخ ${label}`);
    }
  }

  async function handleUpdateStatus(
    customer: AdminCustomerDTO,
    status: AccountStatus,
    verificationMethod?: 'WHATSAPP' | 'ADMIN'
  ) {
    if (!customer.id) return;
    if (
      status === 'SUSPENDED' &&
      !window.confirm(`هل أنت متأكد من إيقاف حساب "${customer.name}" ومنعه من الطلب؟`)
    ) {
      return;
    }

    setBusyId(customer.id);
    try {
      await apiFetch(`/api/admin/customers/${customer.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, verificationMethod }),
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-customers'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-dashboard'] }),
      ]);
      toast.success(
        status === 'ACTIVE'
          ? verificationMethod === 'WHATSAPP'
            ? `تم توثيق "${customer.name}" عبر واتساب وتفعيل حسابه`
            : `تم تفعيل حساب "${customer.name}" يدوياً`
          : `تم إيقاف حساب "${customer.name}"`
      );
    } catch (err) {
      toast.error(err instanceof ApiError ? err.message : 'تعذّر تحديث حالة الحساب');
    } finally {
      setBusyId(null);
    }
  }

  const customerKey = (c: AdminCustomerDTO, idx: number) =>
    `${c.id ?? 'guest'}-${c.phone}-${idx}`;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-olive-deep">العملاء وتوثيق الحسابات</h1>
          <p className="text-sm text-ink-soft mt-1">
            راجع الحسابات المنتظرة، طابق أكواد واتساب (WA-XXXXXX) مع رقم المرسِل، أو فعّل/أوقف الحسابات فوراً.
          </p>
        </div>

        <button
          type="button"
          onClick={() => refetch()}
          disabled={isFetching}
          className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs btn-outline-olive cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${isFetching ? 'animate-spin' : ''}`} />
          تحديث القائمة
        </button>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => changeSegment('PENDING')}
          className="surface-glass rounded-2xl p-5 text-right hover:border-amber-400 cursor-pointer"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-ink-soft">بانتظار التفعيل</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-200 text-amber-950">
              <Clock className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 text-3xl font-bold text-olive-deep tabular-nums">
            {summary.pendingCount}
          </div>
          <p className="mt-1 text-xs text-amber-900 font-semibold">ابحث بكود WA للمطابقة الفورية</p>
        </button>

        <div className="surface-glass rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-ink-soft">الحسابات المفعّلة</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-olive text-sun">
              <UserCheck className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 text-3xl font-bold text-olive-deep tabular-nums">
            {summary.activeCount}
          </div>
          <p className="mt-1 text-xs text-ink-soft tabular-nums">
            من أصل {summary.registeredCount} مسجّل
          </p>
        </div>

        <div className="surface-glass rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-ink-soft">العملاء المتكررون</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sun text-ink-deep">
              <Repeat className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 text-3xl font-bold text-olive-deep tabular-nums">
            {summary.repeatCount}
          </div>
          <p className="mt-1 text-xs text-olive font-semibold">طلبان أو أكثر</p>
        </div>

        <div className="surface-glass rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-ink-soft">إجمالي الإنفاق الظاهر</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-olive-tint text-olive-deep">
              <Banknote className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 text-2xl font-bold text-olive-deep tabular-nums">
            {fmtYer(summary.totalSpentYer)}
          </div>
          <p className="mt-1 text-xs text-olive font-semibold tabular-nums">
            المقابل: {fmtSar(summary.totalSpentSar)}
          </p>
        </div>
      </div>

      {/* Search & Segment Filter Bar */}
      <div className="surface-glass rounded-[1.5rem] p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-olive/70 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث بالاسم، رقم الهاتف، أو كود واتساب (WA-XXXXXX)..."
            className="input-paradise pr-10 pl-9 py-2.5 text-sm"
            aria-label="بحث عن عميل"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="مسح البحث"
              className="absolute left-3 top-1/2 -translate-y-1/2 rounded-lg p-1 text-ink-soft hover:bg-sand-light hover:text-olive-deep cursor-pointer"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="تصفية حالة العميل">
          {(
            [
              { id: 'ALL', label: 'الكل', count: summary.total },
              { id: 'PENDING', label: 'بانتظار التفعيل', count: summary.pendingCount },
              { id: 'ACTIVE', label: 'مفعّل', count: summary.activeCount },
              { id: 'SUSPENDED', label: 'موقوف', count: summary.suspendedCount },
              { id: 'REPEAT', label: 'متكرر', count: summary.repeatCount },
            ] as const
          ).map((tab) => {
            const active = segment === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => changeSegment(tab.id)}
                aria-pressed={active}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer transition-colors ${
                  active
                    ? tab.id === 'PENDING'
                      ? 'bg-amber-300 text-amber-950 shadow-xs'
                      : 'bg-olive text-sand-white shadow-xs'
                    : 'bg-sand-white/80 text-olive-deep border border-olive/15 hover:border-olive/40'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                    active ? 'bg-ink-deep/15' : 'bg-olive-tint text-olive-deep'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="surface-glass rounded-[1.75rem] p-6 space-y-3">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-14 animate-pulse rounded-xl bg-sand-card" />
          ))}
        </div>
      ) : isError ? (
        <div className="surface-glass rounded-[1.75rem] p-10 text-center space-y-3">
          <p className="text-sm font-bold text-rose-800">حدث خطأ أثناء تحميل قائمة العملاء.</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs btn-olive cursor-pointer"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            إعادة المحاولة
          </button>
        </div>
      ) : filteredCustomers.length === 0 ? (
        <div className="surface-glass rounded-[1.75rem] p-12 text-center space-y-2">
          <Users className="h-10 w-10 text-olive/40 mx-auto" />
          <h2 className="text-base font-bold text-olive-deep">لا يوجد عملاء مطابقون</h2>
          <p className="text-xs text-ink-soft">
            {trimmedSearch
              ? 'جرّب تعديل عبارة البحث أو كود التوثيق.'
              : 'سيظهر العملاء هنا بمجرد تسجيلهم في المتجر.'}
          </p>
        </div>
      ) : (
        <>
          {/* Desktop Table */}
          <div className="hidden md:block surface-glass rounded-[1.75rem] overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead>
                  <tr className="border-b border-olive/15 bg-sand-light/60 text-xs text-ink-soft">
                    <th className="py-3.5 pr-5 pl-3 font-semibold">العميل</th>
                    <th className="py-3.5 px-3 font-semibold">رقم الهاتف المسجّل</th>
                    <th className="py-3.5 px-3 font-semibold">الحالة / التوثيق</th>
                    <th className="py-3.5 px-3 font-semibold">كود واتساب</th>
                    <th className="py-3.5 px-3 font-semibold">الطلبات / الإنفاق</th>
                    <th className="py-3.5 pl-5 pr-3 font-semibold text-left">إجراءات التفعيل</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-olive/10">
                  {filteredCustomers.map((c, idx) => {
                    const busy = Boolean(c.id && busyId === c.id);
                    return (
                      <tr key={customerKey(c, idx)} className="hover:bg-sand-white/65 transition-colors">
                        <td className="py-3.5 pr-5 pl-3">
                          <div className="flex items-center gap-3">
                            <span
                              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${
                                c.status === 'ACTIVE'
                                  ? 'bg-olive text-sand-white'
                                  : c.status === 'PENDING_APPROVAL'
                                    ? 'bg-amber-200 text-amber-950'
                                    : 'bg-sand-soft text-olive-deep border border-olive/15'
                              }`}
                            >
                              {getInitials(c.name)}
                            </span>
                            <div className="min-w-0">
                              <div className="font-bold text-olive-deep truncate">{c.name || 'عميل'}</div>
                              <div className="text-[11px] text-ink-soft tabular-nums">
                                {c.createdAt ? `سجّل: ${formatArDate(c.createdAt)}` : 'طلب قديم'}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3.5 px-3">
                          <div className="inline-flex items-center gap-1.5">
                            <a
                              href={`tel:${c.phone}`}
                              dir="ltr"
                              className="font-latin text-xs font-bold text-olive-deep hover:underline tabular-nums"
                            >
                              {c.phone}
                            </a>
                            <button
                              type="button"
                              onClick={() => handleCopy(`phone:${c.phone}`, c.phone, 'رقم الهاتف')}
                              aria-label={`نسخ رقم ${c.phone}`}
                              className="rounded-md p-1 text-olive/70 hover:bg-sand-light hover:text-olive-deep cursor-pointer"
                            >
                              {copiedKey === `phone:${c.phone}` ? (
                                <Check className="h-3.5 w-3.5 text-emerald-700" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                        </td>

                        <td className="py-3.5 px-3">
                          {statusBadge(c.status, c.verificationMethod)}
                        </td>

                        <td className="py-3.5 px-3">
                          {c.whatsappVerificationCode ? (
                            <div className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 border border-emerald-300/80 px-2.5 py-1">
                              <span dir="ltr" className="font-latin text-xs font-bold text-emerald-950 tabular-nums">
                                {c.whatsappVerificationCode}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  handleCopy(`wa:${c.whatsappVerificationCode}`, c.whatsappVerificationCode!, 'كود واتساب')
                                }
                                className="text-emerald-800 hover:text-emerald-950 cursor-pointer"
                                aria-label="نسخ كود واتساب"
                              >
                                {copiedKey === `wa:${c.whatsappVerificationCode}` ? (
                                  <Check className="h-3 w-3" />
                                ) : (
                                  <Copy className="h-3 w-3" />
                                )}
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-ink-soft/60">—</span>
                          )}
                        </td>

                        <td className="py-3.5 px-3 tabular-nums">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center gap-1 rounded-lg bg-sun/35 px-2 py-0.5 text-xs font-bold text-ink-deep">
                              <ShoppingBag className="h-3 w-3" />
                              {c.ordersCount}
                            </span>
                            <span className="text-xs font-bold text-olive-deep">{fmtYer(c.totalSpentYer)}</span>
                          </div>
                        </td>

                        <td className="py-3.5 pl-5 pr-3">
                          {c.id ? (
                            <div className="flex items-center justify-end gap-1.5 flex-wrap">
                              {c.status !== 'ACTIVE' && (
                                <>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleUpdateStatus(c, 'ACTIVE', 'WHATSAPP')}
                                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-emerald-700 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                  >
                                    <MessageCircle className="h-3 w-3" />
                                    توثيق واتساب
                                  </button>
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleUpdateStatus(c, 'ACTIVE', 'ADMIN')}
                                    className="inline-flex items-center gap-1 rounded-lg bg-olive px-2.5 py-1.5 text-[11px] font-bold text-sand-white hover:bg-olive-hover cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                  >
                                    <UserCheck className="h-3 w-3" />
                                    تفعيل إداري
                                  </button>
                                </>
                              )}
                              {c.status !== 'SUSPENDED' && (
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleUpdateStatus(c, 'SUSPENDED')}
                                  className="inline-flex items-center gap-1 rounded-lg bg-rose-100 px-2.5 py-1.5 text-[11px] font-bold text-rose-900 hover:bg-rose-200 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                >
                                  <Ban className="h-3 w-3" />
                                  إيقاف
                                </button>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-ink-soft/60">—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Cards */}
          <div className="grid grid-cols-1 gap-3 md:hidden">
            {filteredCustomers.map((c, idx) => {
              const busy = Boolean(c.id && busyId === c.id);
              return (
                <article
                  key={customerKey(c, idx)}
                  className="surface-glass rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold bg-olive text-sand-white">
                        {getInitials(c.name)}
                      </span>
                      <div className="min-w-0">
                        <div className="font-bold text-olive-deep truncate">{c.name || 'عميل'}</div>
                        <div className="inline-flex items-center gap-1 mt-0.5">
                          <Phone className="h-3 w-3 text-olive/70" />
                          <span dir="ltr" className="font-latin text-xs font-semibold text-olive-deep tabular-nums">
                            {c.phone}
                          </span>
                        </div>
                      </div>
                    </div>
                    {statusBadge(c.status, c.verificationMethod)}
                  </div>

                  {c.whatsappVerificationCode && (
                    <div className="flex items-center justify-between rounded-xl bg-emerald-50 border border-emerald-300/80 px-3 py-2 text-xs">
                      <span className="text-emerald-900 font-semibold">كود توثيق واتساب:</span>
                      <span dir="ltr" className="font-latin font-bold text-emerald-950 tabular-nums">
                        {c.whatsappVerificationCode}
                      </span>
                    </div>
                  )}

                  {c.id && (
                    <div className="flex flex-wrap gap-2">
                      {c.status !== 'ACTIVE' && (
                        <>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleUpdateStatus(c, 'ACTIVE', 'WHATSAPP')}
                            className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                            توثيق واتساب
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleUpdateStatus(c, 'ACTIVE', 'ADMIN')}
                            className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl btn-olive px-3 py-2 text-xs"
                          >
                            تفعيل إداري
                          </button>
                        </>
                      )}
                      {c.status !== 'SUSPENDED' && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleUpdateStatus(c, 'SUSPENDED')}
                          className="rounded-xl bg-rose-100 px-3 py-2 text-xs font-bold text-rose-900"
                        >
                          إيقاف
                        </button>
                      )}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 text-[11px] text-ink-soft tabular-nums border-t border-olive/10 pt-2">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3 w-3 text-olive" />
                      آخر طلب: {c.lastOrderAt ? formatArDate(c.lastOrderAt) : 'لا توجد طلبات'}
                    </span>
                    <span className="font-bold text-olive-deep">
                      {c.ordersCount} طلب • {fmtYer(c.totalSpentYer)}
                    </span>
                  </div>
                </article>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
