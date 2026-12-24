import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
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
} from 'lucide-react';
import { toast } from 'sonner';
import { apiFetch, type AdminCustomerDTO, type AdminCustomersResponse } from '../../lib/api';
import { useSiteConfig } from '../../context/SiteConfigContext';

type CustomerSegment = 'ALL' | 'REGISTERED' | 'GUEST' | 'REPEAT';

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

export function AdminCustomersPage() {
  const { fmtYer, fmtSar } = useSiteConfig();
  const [search, setSearch] = useState('');
  const [segment, setSegment] = useState<CustomerSegment>('ALL');
  const [copiedPhone, setCopiedPhone] = useState<string | null>(null);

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
    let guestCount = 0;
    let repeatCount = 0;
    let totalSpentYer = 0;
    let totalSpentSar = 0;

    for (const c of allCustomers) {
      if (c.isRegistered) registeredCount += 1;
      else guestCount += 1;
      if (c.ordersCount >= 2) repeatCount += 1;
      totalSpentYer += c.totalSpentYer;
      totalSpentSar += c.totalSpentSar;
    }

    return {
      total: allCustomers.length,
      registeredCount,
      guestCount,
      repeatCount,
      totalSpentYer,
      totalSpentSar,
    };
  }, [allCustomers]);

  const filteredCustomers = useMemo(() => {
    return allCustomers.filter((c) => {
      if (segment === 'REGISTERED') return c.isRegistered;
      if (segment === 'GUEST') return !c.isRegistered;
      if (segment === 'REPEAT') return c.ordersCount >= 2;
      return true;
    });
  }, [allCustomers, segment]);

  async function handleCopyPhone(phone: string) {
    try {
      await navigator.clipboard.writeText(phone);
      setCopiedPhone(phone);
      toast.success('تم نسخ رقم الهاتف');
      window.setTimeout(() => {
        setCopiedPhone((prev) => (prev === phone ? null : prev));
      }, 1800);
    } catch {
      toast.error('تعذّر نسخ رقم الهاتف');
    }
  }

  const customerKey = (c: AdminCustomerDTO, idx: number) =>
    `${c.id ?? 'guest'}-${c.phone}-${idx}`;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-olive-deep">العملاء</h1>
          <p className="text-sm text-ink-soft mt-1">
            استعراض العملاء المسجّلين والمشترين الضيوف مع إجمالي الطلبات والإنفاق المؤكد.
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
        <div className="surface-glass rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-ink-soft">إجمالي العملاء</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-olive text-sun">
              <Users className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 text-3xl font-bold text-olive-deep tabular-nums">{summary.total}</div>
          <p className="mt-1 text-xs text-ink-soft tabular-nums">
            {summary.registeredCount} مسجّل • {summary.guestCount} ضيف
          </p>
        </div>

        <div className="surface-glass rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-ink-soft">العملاء المسجّلون</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-olive/15 text-olive-deep">
              <UserCheck className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 text-3xl font-bold text-olive-deep tabular-nums">
            {summary.registeredCount}
          </div>
          <p className="mt-1 text-xs text-ink-soft">حسابات أنشأها العملاء</p>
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
            placeholder="بحث بالاسم أو رقم الهاتف..."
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

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="تصفية نوع العميل">
          {(
            [
              { id: 'ALL', label: 'الكل', count: summary.total },
              { id: 'REGISTERED', label: 'مسجّل', count: summary.registeredCount },
              { id: 'GUEST', label: 'ضيف', count: summary.guestCount },
              { id: 'REPEAT', label: 'متكرر', count: summary.repeatCount },
            ] as const
          ).map((tab) => {
            const active = segment === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSegment(tab.id)}
                aria-pressed={active}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer transition-colors ${
                  active
                    ? 'bg-olive text-sand-white shadow-xs'
                    : 'bg-sand-white/80 text-olive-deep border border-olive/15 hover:border-olive/40'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] tabular-nums ${
                    active ? 'bg-sun text-ink-deep' : 'bg-olive-tint text-olive-deep'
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
              ? 'جرّب تعديل عبارة البحث أو مسح الفلاتر.'
              : 'سيظهر العملاء هنا بمجرد تسجيلهم أو إتمامهم للطلبات.'}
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
                    <th className="py-3.5 px-3 font-semibold">رقم الهاتف</th>
                    <th className="py-3.5 px-3 font-semibold">الحالة</th>
                    <th className="py-3.5 px-3 font-semibold">الطلبات</th>
                    <th className="py-3.5 px-3 font-semibold">إجمالي الإنفاق</th>
                    <th className="py-3.5 px-3 font-semibold">آخر طلب</th>
                    <th className="py-3.5 pl-5 pr-3 font-semibold">تاريخ التسجيل</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-olive/10">
                  {filteredCustomers.map((c, idx) => (
                    <tr key={customerKey(c, idx)} className="hover:bg-sand-white/65 transition-colors">
                      <td className="py-3.5 pr-5 pl-3">
                        <div className="flex items-center gap-3">
                          <span
                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-xs font-bold ${
                              c.isRegistered
                                ? 'bg-olive text-sand-white'
                                : 'bg-sand-soft text-olive-deep border border-olive/15'
                            }`}
                          >
                            {getInitials(c.name)}
                          </span>
                          <div className="min-w-0">
                            <div className="font-bold text-olive-deep truncate">{c.name || 'عميل'}</div>
                            {c.ordersCount >= 2 && (
                              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-olive">
                                <Repeat className="h-3 w-3" />
                                عميل متكرر
                              </span>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-3">
                        <div className="inline-flex items-center gap-1.5">
                          <a
                            href={`tel:${c.phone}`}
                            dir="ltr"
                            className="font-latin text-xs font-semibold text-olive-deep hover:underline tabular-nums"
                          >
                            {c.phone}
                          </a>
                          <button
                            type="button"
                            onClick={() => handleCopyPhone(c.phone)}
                            aria-label={`نسخ رقم ${c.phone}`}
                            className="rounded-md p-1 text-olive/70 hover:bg-sand-light hover:text-olive-deep cursor-pointer"
                          >
                            {copiedPhone === c.phone ? (
                              <Check className="h-3.5 w-3.5 text-emerald-700" />
                            ) : (
                              <Copy className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </td>

                      <td className="py-3.5 px-3">
                        {c.isRegistered ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-olive text-sand-white px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap">
                            <UserCheck className="h-3 w-3 text-sun" />
                            مسجّل
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-sand-soft text-olive-deep border border-olive/20 px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap">
                            <User className="h-3 w-3" />
                            ضيف
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-3 tabular-nums">
                        <span className="inline-flex items-center gap-1 rounded-lg bg-sun/35 px-2.5 py-1 text-xs font-bold text-ink-deep">
                          <ShoppingBag className="h-3 w-3" />
                          {c.ordersCount}
                        </span>
                      </td>

                      <td className="py-3.5 px-3 tabular-nums">
                        <div className="font-bold text-olive-deep">{fmtYer(c.totalSpentYer)}</div>
                        <div className="text-xs text-olive">{fmtSar(c.totalSpentSar)}</div>
                      </td>

                      <td className="py-3.5 px-3 text-xs text-ink-soft whitespace-nowrap tabular-nums">
                        {c.lastOrderAt ? formatArDate(c.lastOrderAt) : 'لا توجد طلبات'}
                      </td>

                      <td className="py-3.5 pl-5 pr-3 text-xs text-ink-soft whitespace-nowrap tabular-nums">
                        {c.createdAt ? formatArDate(c.createdAt) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Mobile Cards */}
          <div className="grid grid-cols-1 gap-3 md:hidden">
            {filteredCustomers.map((c, idx) => (
              <article
                key={customerKey(c, idx)}
                className="surface-glass rounded-2xl p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sm font-bold ${
                        c.isRegistered
                          ? 'bg-olive text-sand-white'
                          : 'bg-sand-soft text-olive-deep border border-olive/15'
                      }`}
                    >
                      {getInitials(c.name)}
                    </span>
                    <div className="min-w-0">
                      <div className="font-bold text-olive-deep truncate">{c.name || 'عميل'}</div>
                      <div className="inline-flex items-center gap-1.5 mt-0.5">
                        <Phone className="h-3 w-3 text-olive/70" />
                        <a
                          href={`tel:${c.phone}`}
                          dir="ltr"
                          className="font-latin text-xs text-ink-soft tabular-nums hover:underline"
                        >
                          {c.phone}
                        </a>
                        <button
                          type="button"
                          onClick={() => handleCopyPhone(c.phone)}
                          aria-label={`نسخ رقم ${c.phone}`}
                          className="rounded p-0.5 text-olive/70 cursor-pointer"
                        >
                          {copiedPhone === c.phone ? (
                            <Check className="h-3.5 w-3.5 text-emerald-700" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>

                  {c.isRegistered ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-olive text-sand-white px-2.5 py-1 text-[11px] font-semibold shrink-0">
                      <UserCheck className="h-3 w-3 text-sun" />
                      مسجّل
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-full bg-sand-soft text-olive-deep border border-olive/20 px-2.5 py-1 text-[11px] font-semibold shrink-0">
                      <User className="h-3 w-3" />
                      ضيف
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2.5 rounded-xl bg-sand-white/75 p-3 text-xs border border-olive/10">
                  <div>
                    <span className="text-ink-soft block">عدد الطلبات</span>
                    <span className="font-bold text-olive-deep tabular-nums">
                      {c.ordersCount} {c.ordersCount >= 2 ? '• متكرر' : ''}
                    </span>
                  </div>
                  <div>
                    <span className="text-ink-soft block">إجمالي الإنفاق</span>
                    <span className="font-bold text-olive-deep tabular-nums block">
                      {fmtYer(c.totalSpentYer)}
                    </span>
                    <span className="text-[11px] text-olive tabular-nums">{fmtSar(c.totalSpentSar)}</span>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 text-[11px] text-ink-soft tabular-nums">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3 w-3 text-olive" />
                    آخر طلب: {c.lastOrderAt ? formatArDate(c.lastOrderAt) : 'لا توجد طلبات'}
                  </span>
                  {c.createdAt && <span>التسجيل: {formatArDate(c.createdAt)}</span>}
                </div>
              </article>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
