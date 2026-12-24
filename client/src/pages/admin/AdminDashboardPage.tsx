import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import {
  Clock,
  Banknote,
  AlertTriangle,
  Package,
  CheckCircle2,
  Circle,
  ArrowLeft,
  HardDrive,
  Plus,
  Download,
  Settings,
  Users,
  TrendingUp,
  Layers,
  XCircle,
  BarChart3,
  FolderTree,
  Award,
  Loader2,
} from 'lucide-react';
import { toast } from 'sonner';
import { ORDER_STATUSES, ORDER_STATUS_LABELS, type OrderStatus } from '@paradise/shared';
import {
  apiFetch,
  apiUrl,
  type AdminDashboardDTO,
  type DashboardCategoryRevenueDTO,
  type DashboardSalesPointDTO,
  type DashboardStatusCountDTO,
  type DashboardTopProductDTO,
} from '../../lib/api';
import { useSiteConfig } from '../../context/SiteConfigContext';
import { OrderStatusBadge } from '../../components/common/OrderStatusBadge';

type SalesWindow = 7 | 30;

const STATUS_BAR_COLORS: Record<OrderStatus, string> = {
  PENDING_PAYMENT_REVIEW: '#FFD21F',
  RECEIPT_REJECTED_RETRY: '#D97706',
  CONFIRMED: '#5B5E3C',
  PREPARING: '#6E714D',
  SHIPPED: '#0284C7',
  DELIVERED: '#059669',
  CANCELLED: '#E11D48',
};

const CATEGORY_BAR_COLORS = ['#5B5E3C', '#FFD21F', '#6E714D', '#B5996F', '#3B3E25', '#C4AC85'];

function compactYer(value: number): string {
  if (value >= 1_000_000) {
    const m = value / 1_000_000;
    return `${m % 1 === 0 ? m.toFixed(0) : m.toFixed(1)}M`;
  }
  if (value >= 1_000) {
    const k = value / 1_000;
    return `${k % 1 === 0 ? k.toFixed(0) : k.toFixed(1)}k`;
  }
  return String(Math.round(value));
}

function SalesTrendChart({
  series,
  days,
  isFetching,
  fmtYer,
  fmtSar,
}: {
  series: DashboardSalesPointDTO[];
  days: SalesWindow;
  isFetching: boolean;
  fmtYer: (v: number) => string;
  fmtSar: (v: number) => string;
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  const totalPeriodYer = useMemo(
    () => series.reduce((sum, pt) => sum + pt.revenueYer, 0),
    [series]
  );
  const totalPeriodSar = useMemo(
    () => series.reduce((sum, pt) => sum + pt.revenueSar, 0),
    [series]
  );
  const totalPeriodOrders = useMemo(
    () => series.reduce((sum, pt) => sum + pt.ordersCount, 0),
    [series]
  );

  const defaultIdx = useMemo(() => {
    for (let i = series.length - 1; i >= 0; i -= 1) {
      if (series[i].revenueYer > 0 || series[i].ordersCount > 0) return i;
    }
    return series.length > 0 ? series.length - 1 : null;
  }, [series]);

  const activeIdx =
    hoveredIdx !== null && hoveredIdx >= 0 && hoveredIdx < series.length ? hoveredIdx : defaultIdx;
  const activePoint = activeIdx !== null ? series[activeIdx] : null;

  // SVG geometry
  const W = 760;
  const H = 250;
  const PAD = { top: 22, right: 20, bottom: 38, left: 56 };
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;

  const rawMax = Math.max(0, ...series.map((p) => p.revenueYer));
  const yMax = rawMax > 0 ? Math.ceil(rawMax * 1.15) : 100_000;
  const gridSteps = [0, 0.25, 0.5, 0.75, 1];

  const count = Math.max(1, series.length);
  const slotW = plotW / count;
  const barW = Math.max(days === 30 ? 7 : 18, Math.min(days === 30 ? 15 : 42, slotW * 0.58));

  const points = series.map((pt, i) => {
    const cx = PAD.left + slotW * i + slotW / 2;
    const ratio = yMax > 0 ? pt.revenueYer / yMax : 0;
    const y = PAD.top + plotH - ratio * plotH;
    return { cx, y, barH: Math.max(0, ratio * plotH), pt };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.cx.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');

  const areaPath =
    points.length > 0
      ? `${linePath} L ${points[points.length - 1].cx.toFixed(1)} ${(PAD.top + plotH).toFixed(1)} L ${points[0].cx.toFixed(1)} ${(PAD.top + plotH).toFixed(1)} Z`
      : '';

  const showLabel = (idx: number) => {
    if (days === 7) return true;
    return idx === 0 || idx === series.length - 1 || idx % 5 === 0;
  };

  return (
    <section className="lg:col-span-8 surface-glass rounded-[1.75rem] p-5 sm:p-6 flex flex-col gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-olive text-sun">
              <BarChart3 className="h-4 w-4" />
            </span>
            <h2 className="text-lg font-bold text-olive-deep">
              مؤشر المبيعات ({days === 7 ? 'آخر 7 أيام' : 'آخر 30 يوماً'})
            </h2>
            {isFetching && <Loader2 className="h-4 w-4 animate-spin text-olive/70" />}
          </div>
          <p className="text-xs text-ink-soft mt-1 tabular-nums">
            إجمالي الفترة: <strong className="text-olive-deep">{fmtYer(totalPeriodYer)}</strong>{' '}
            <span className="text-olive">({fmtSar(totalPeriodSar)})</span> • {totalPeriodOrders} طلب
          </p>
        </div>

        {/* Live Readout Strip */}
        <div
          className="rounded-xl border border-olive/15 bg-sand-white/90 px-3.5 py-2 text-xs min-w-[205px]"
          aria-live="polite"
        >
          {activePoint ? (
            <div className="space-y-0.5 tabular-nums">
              <div className="flex items-center justify-between gap-3">
                <span className="font-bold text-olive-deep">{activePoint.label}</span>
                <span className="font-latin text-[11px] text-ink-soft">{activePoint.date}</span>
              </div>
              <div className="flex items-center justify-between gap-3">
                <span className="font-bold text-olive">{fmtYer(activePoint.revenueYer)}</span>
                <span className="rounded-full bg-sun/45 px-2 py-0.5 text-[11px] font-bold text-ink-deep">
                  {activePoint.ordersCount} طلب
                </span>
              </div>
            </div>
          ) : (
            <span className="text-ink-soft">لا توجد بيانات للفترة المحددة</span>
          )}
        </div>
      </div>

      {series.length === 0 ? (
        <div className="flex h-56 items-center justify-center rounded-2xl border border-dashed border-olive/20 bg-sand-white/50 text-sm text-ink-soft">
          لا توجد بيانات مبيعات لعرضها في هذه الفترة.
        </div>
      ) : (
        <div className="relative">
          <div className="w-full overflow-x-auto" dir="ltr">
            <svg
              viewBox={`0 0 ${W} ${H}`}
              className="w-full h-auto min-w-[460px] select-none"
              role="img"
              aria-label={`رسم بياني للمبيعات خلال آخر ${days} يوم`}
              onMouseLeave={() => setHoveredIdx(null)}
            >
              <defs>
                <linearGradient id="paradiseAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#FFD21F" stopOpacity="0.34" />
                  <stop offset="60%" stopColor="#5B5E3C" stopOpacity="0.14" />
                  <stop offset="100%" stopColor="#5B5E3C" stopOpacity="0.02" />
                </linearGradient>
                <linearGradient id="paradiseBarActive" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#FFD21F" />
                  <stop offset="100%" stopColor="#EBC00C" />
                </linearGradient>
                <linearGradient id="paradiseBarDefault" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#5B5E3C" stopOpacity="0.88" />
                  <stop offset="100%" stopColor="#3B3E25" stopOpacity="0.72" />
                </linearGradient>
              </defs>

              {/* Horizontal gridlines + Y labels */}
              {gridSteps.map((step) => {
                const y = PAD.top + plotH - step * plotH;
                const val = yMax * step;
                return (
                  <g key={step}>
                    <line
                      x1={PAD.left}
                      y1={y}
                      x2={W - PAD.right}
                      y2={y}
                      stroke="#5B5E3C"
                      strokeOpacity={step === 0 ? 0.28 : 0.12}
                      strokeDasharray={step === 0 ? undefined : '4 5'}
                    />
                    <text
                      x={PAD.left - 10}
                      y={y + 4}
                      textAnchor="end"
                      fontSize="11"
                      fill="#4A4D33"
                      className="font-latin tabular-nums"
                    >
                      {compactYer(val)}
                    </text>
                  </g>
                );
              })}

              {/* Area fill */}
              {rawMax > 0 && areaPath && <path d={areaPath} fill="url(#paradiseAreaGrad)" />}

              {/* Guide line on active column */}
              {activeIdx !== null && points[activeIdx] && (
                <line
                  x1={points[activeIdx].cx}
                  y1={PAD.top}
                  x2={points[activeIdx].cx}
                  y2={PAD.top + plotH}
                  stroke="#FFD21F"
                  strokeOpacity="0.75"
                  strokeWidth="1.5"
                  strokeDasharray="3 3"
                />
              )}

              {/* Bars */}
              {points.map(({ cx, y, barH, pt }, idx) => {
                const isActive = idx === activeIdx;
                const visualH = pt.revenueYer > 0 ? Math.max(4, barH) : 2;
                const visualY = pt.revenueYer > 0 ? PAD.top + plotH - visualH : PAD.top + plotH - 2;
                return (
                  <g key={pt.date}>
                    <rect
                      x={cx - barW / 2}
                      y={visualY}
                      width={barW}
                      height={visualH}
                      rx={Math.min(6, barW / 2)}
                      fill={
                        pt.revenueYer === 0
                          ? '#C4AC85'
                          : isActive
                            ? 'url(#paradiseBarActive)'
                            : 'url(#paradiseBarDefault)'
                      }
                      fillOpacity={pt.revenueYer === 0 ? (isActive ? 0.85 : 0.38) : 1}
                      stroke={isActive ? '#3B3E25' : 'none'}
                      strokeWidth={isActive ? 1.5 : 0}
                    />
                    {/* Invisible interactive hit target */}
                    <rect
                      x={cx - slotW / 2}
                      y={PAD.top}
                      width={slotW}
                      height={plotH + 28}
                      fill="transparent"
                      className="cursor-pointer outline-none"
                      tabIndex={0}
                      role="button"
                      aria-label={`${pt.label}: ${fmtYer(pt.revenueYer)} (${pt.ordersCount} طلب)`}
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onFocus={() => setHoveredIdx(idx)}
                      onBlur={() => setHoveredIdx(null)}
                      onClick={() => setHoveredIdx(idx)}
                    />
                    {/* Keep y referenced cleanly */}
                    {isActive && rawMax > 0 && (
                      <circle
                        cx={cx}
                        cy={y}
                        r={4.5}
                        fill="#FFD21F"
                        stroke="#262818"
                        strokeWidth={2}
                      />
                    )}
                  </g>
                );
              })}

              {/* Trend polyline */}
              {rawMax > 0 && (
                <path
                  d={linePath}
                  fill="none"
                  stroke="#262818"
                  strokeOpacity="0.65"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  pointerEvents="none"
                />
              )}

              {/* X-axis labels */}
              {points.map(({ cx, pt }, idx) =>
                showLabel(idx) ? (
                  <text
                    key={`lbl-${pt.date}`}
                    x={cx}
                    y={H - 12}
                    textAnchor="middle"
                    fontSize="11"
                    fontWeight={idx === activeIdx ? 700 : 500}
                    fill={idx === activeIdx ? '#262818' : '#4A4D33'}
                    className="font-latin tabular-nums"
                  >
                    {pt.label}
                  </text>
                ) : null
              )}
            </svg>
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-ink-soft">
            <div className="flex items-center gap-4">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-olive inline-block" />
                إيرادات اليوم (ر.ي)
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-sun border border-olive-dark inline-block" />
                اليوم المحدد
              </span>
            </div>
            <span>
              {rawMax === 0
                ? 'لا توجد مبيعات مؤكدة مسجلة ضمن هذه النافذة الزمنية بعد'
                : 'مرّر أو ركّز على أي عمود لعرض المبيعات وعدد الطلبات'}
            </span>
          </div>
        </div>
      )}
    </section>
  );
}

function OrdersByStatusCard({
  ordersByStatus,
  totalOrdersCount,
}: {
  ordersByStatus: DashboardStatusCountDTO[];
  totalOrdersCount: number;
}) {
  const countsMap = useMemo(() => {
    const map = new Map<OrderStatus, number>();
    for (const item of ordersByStatus) {
      map.set(item.status, item.count);
    }
    return map;
  }, [ordersByStatus]);

  const orderedRows = ORDER_STATUSES.map((status) => ({
    status,
    count: countsMap.get(status) ?? 0,
  }));

  const sumFromRows = orderedRows.reduce((s, r) => s + r.count, 0);
  const denom = Math.max(1, sumFromRows || totalOrdersCount);

  return (
    <section className="lg:col-span-4 surface-glass rounded-[1.75rem] p-5 sm:p-6 flex flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-olive-deep">الطلبات حسب الحالة</h2>
        <Link to="/admin/orders" className="text-xs font-bold text-olive hover:underline">
          عرض الكل
        </Link>
      </div>

      <div className="space-y-3 flex-1 flex flex-col justify-center">
        {orderedRows.map(({ status, count }) => {
          const pct = Math.round((count / denom) * 100);
          return (
            <Link
              key={status}
              to={`/admin/orders?status=${status}`}
              className="group block rounded-xl p-2 -mx-2 hover:bg-sand-white/75 transition-colors"
            >
              <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                <span className="flex items-center gap-2 font-semibold text-olive-deep min-w-0">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0 border border-olive-deep/15"
                    style={{ backgroundColor: STATUS_BAR_COLORS[status] }}
                  />
                  <span className="truncate group-hover:text-olive">{ORDER_STATUS_LABELS[status]}</span>
                </span>
                <span className="shrink-0 tabular-nums text-ink-soft">
                  <strong className="text-olive-deep">{count}</strong>{' '}
                  <span className="text-[11px]">({sumFromRows > 0 ? pct : 0}%)</span>
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-sand-border/35">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${count > 0 ? Math.max(4, pct) : 0}%`,
                    backgroundColor: STATUS_BAR_COLORS[status],
                  }}
                />
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
}

function RevenueByCategoryCard({
  categories,
  fmtYer,
  fmtSar,
}: {
  categories: DashboardCategoryRevenueDTO[];
  fmtYer: (v: number) => string;
  fmtSar: (v: number) => string;
}) {
  const totalRevenue = categories.reduce((s, c) => s + c.revenueYer, 0);
  const maxRevenue = Math.max(1, ...categories.map((c) => c.revenueYer));

  return (
    <section className="lg:col-span-6 surface-glass rounded-[1.75rem] p-5 sm:p-6 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-olive/15 text-olive-deep">
            <FolderTree className="h-4 w-4" />
          </span>
          <h2 className="text-lg font-bold text-olive-deep">الإيرادات حسب القسم</h2>
        </div>
        <Link to="/admin/categories" className="text-xs font-bold text-olive hover:underline">
          إدارة الأقسام
        </Link>
      </div>

      {categories.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-olive/20 bg-sand-white/50 py-10 text-center text-sm text-ink-soft">
          لا توجد مبيعات مؤكدة مصنّفة حسب الأقسام حتى الآن.
        </div>
      ) : (
        <ul className="space-y-3.5">
          {categories.map((cat, idx) => {
            const sharePct = totalRevenue > 0 ? Math.round((cat.revenueYer / totalRevenue) * 100) : 0;
            const barWidth = Math.max(4, Math.round((cat.revenueYer / maxRevenue) * 100));
            const color = CATEGORY_BAR_COLORS[idx % CATEGORY_BAR_COLORS.length];

            return (
              <li key={cat.categoryId} className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-3">
                  <div className="min-w-0">
                    <span className="text-sm font-bold text-olive-deep truncate block">{cat.nameAr}</span>
                    <span className="text-[11px] text-ink-soft tabular-nums">
                      {cat.unitsSold} قطعة مباعة • حصة {sharePct}%
                    </span>
                  </div>
                  <div className="text-left shrink-0 tabular-nums">
                    <div className="text-sm font-bold text-olive-deep">{fmtYer(cat.revenueYer)}</div>
                    <div className="text-[11px] text-olive">{fmtSar(cat.revenueSar)}</div>
                  </div>
                </div>
                <div className="h-2.5 w-full overflow-hidden rounded-full bg-sand-border/35">
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{ width: `${cat.revenueYer > 0 ? barWidth : 0}%`, backgroundColor: color }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function TopProductsCard({
  products,
  fmtYer,
}: {
  products: DashboardTopProductDTO[];
  fmtYer: (v: number) => string;
}) {
  return (
    <section className="lg:col-span-6 surface-glass rounded-[1.75rem] p-5 sm:p-6 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-sun text-ink-deep">
            <Award className="h-4 w-4" />
          </span>
          <h2 className="text-lg font-bold text-olive-deep">المنتجات الأكثر مبيعاً</h2>
        </div>
        <Link to="/admin/products" className="text-xs font-bold text-olive hover:underline">
          إدارة المنتجات
        </Link>
      </div>

      {products.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-olive/20 bg-sand-white/50 py-10 text-center text-sm text-ink-soft">
          ستظهر المنتجات الأكثر مبيعاً هنا فور تأكيد الطلبات.
        </div>
      ) : (
        <ul className="space-y-2.5">
          {products.map((prod, idx) => {
            const content = (
              <>
                <span
                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-bold tabular-nums ${
                    idx === 0
                      ? 'bg-sun text-ink-deep shadow-xs'
                      : 'bg-olive-tint text-olive-deep'
                  }`}
                >
                  {idx + 1}
                </span>

                <div className="h-11 w-11 shrink-0 overflow-hidden rounded-xl border border-olive/15 bg-sand-light flex items-center justify-center">
                  {prod.imageUrl ? (
                    <img
                      src={apiUrl(prod.imageUrl)}
                      alt={prod.nameAr}
                      className="h-full w-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <Package className="h-5 w-5 text-olive/50" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="text-sm font-bold text-olive-deep truncate">{prod.nameAr}</div>
                  <div className="text-xs text-ink-soft tabular-nums">{prod.unitsSold} قطعة مباعة</div>
                </div>

                <div className="shrink-0 text-left tabular-nums">
                  <div className="text-sm font-bold text-olive">{fmtYer(prod.revenueYer)}</div>
                </div>
              </>
            );

            return (
              <li key={prod.productId ?? `${prod.nameAr}-${idx}`}>
                {prod.productId ? (
                  <Link
                    to={`/admin/products/${prod.productId}`}
                    className="flex items-center gap-3 rounded-xl border border-olive/10 bg-sand-white/80 p-2.5 hover:border-olive transition-colors"
                  >
                    {content}
                  </Link>
                ) : (
                  <div className="flex items-center gap-3 rounded-xl border border-olive/10 bg-sand-white/80 p-2.5">
                    {content}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

export function AdminDashboardPage() {
  const { fmtYer, fmtSar, settings } = useSiteConfig();
  const [days, setDays] = useState<SalesWindow>(30);
  const [exportingCsv, setExportingCsv] = useState(false);

  const { data, isLoading, isFetching } = useQuery<AdminDashboardDTO>({
    queryKey: ['admin-dashboard', days],
    queryFn: () => apiFetch(`/api/admin/dashboard?days=${days}`),
    placeholderData: keepPreviousData,
  });

  async function handleExportOrdersCsv() {
    if (exportingCsv) return;
    setExportingCsv(true);
    try {
      const res = await fetch(apiUrl('/api/admin/orders/export?status=ALL'), {
        method: 'GET',
        credentials: 'include',
      });
      if (!res.ok) {
        let message = 'تعذّر تصدير ملف الطلبات';
        try {
          const errData = (await res.json()) as { error?: string };
          if (errData?.error) message = errData.error;
        } catch {
          // ignore non-JSON error body
        }
        throw new Error(message);
      }
      const blob = await res.blob();
      const disposition = res.headers.get('Content-Disposition') || '';
      const match = disposition.match(/filename="?([^";]+)"?/i);
      const filename = match?.[1] || `paradise-orders-${new Date().toISOString().slice(0, 10)}.csv`;
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
      toast.success('تم تصدير الطلبات إلى ملف CSV بنجاح');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذّر تصدير ملف الطلبات');
    } finally {
      setExportingCsv(false);
    }
  }

  if (isLoading || !data) {
    return (
      <div className="space-y-4">
        <div className="h-24 animate-pulse rounded-2xl bg-sand-card" />
        <div className="h-14 animate-pulse rounded-2xl bg-sand-card" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-32 animate-pulse rounded-2xl bg-sand-card" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 h-72 animate-pulse rounded-2xl bg-sand-card" />
          <div className="lg:col-span-4 h-72 animate-pulse rounded-2xl bg-sand-card" />
        </div>
      </div>
    );
  }

  const {
    stats,
    salesSeries = [],
    ordersByStatus = [],
    revenueByCategory = [],
    topProducts = [],
    setupChecklist,
    setupProgress,
    lowStockProducts,
    recentOrders,
    storageDriver,
  } = data;

  const setupPercent = Math.round((setupProgress.completed / Math.max(1, setupProgress.total)) * 100);

  return (
    <div className="space-y-6">
      {/* Header + Window Switcher + Storage Badge */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-olive-deep">لوحة تحكم {settings.storeNameAr}</h1>
          <p className="text-sm text-ink-soft mt-1">
            ملخص الأداء، مؤشرات المبيعات، الطلبات بانتظار المراجعة، وجاهزية تهيئة الموقع.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Interactive 7 | 30 Days Switcher */}
          <div
            className="inline-flex items-center rounded-xl border border-olive/20 bg-sand-card p-1"
            role="group"
            aria-label="الفترة الزمنية للإحصائيات"
          >
            {([7, 30] as const).map((w) => (
              <button
                key={w}
                type="button"
                onClick={() => setDays(w)}
                aria-pressed={days === w}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-bold cursor-pointer transition-colors ${
                  days === w
                    ? 'bg-olive text-sand-white shadow-xs'
                    : 'text-olive-deep hover:bg-sand-light'
                }`}
              >
                {w === 7 ? '7 أيام' : '30 يوماً'}
              </button>
            ))}
          </div>

          <div className="inline-flex items-center gap-2 rounded-xl bg-sand-card border border-olive/20 px-3.5 py-2 text-xs font-semibold text-olive-deep">
            <HardDrive className="h-4 w-4 text-olive" />
            <span>
              التخزين النشط:{' '}
              <strong>{storageDriver === 'cloudinary' ? 'Cloudinary (سحابي)' : 'محلي (وضع التطوير)'}</strong>
            </span>
          </div>
        </div>
      </div>

      {/* Quick-Action Shortcut Bar */}
      <nav
        aria-label="اختصارات سريعة"
        className="surface-glass rounded-2xl p-3 flex flex-wrap items-center gap-2.5"
      >
        <Link
          to="/admin/products/new"
          className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs btn-sun"
        >
          <Plus className="h-4 w-4" />
          إضافة منتج
        </Link>
        <Link
          to="/admin/categories"
          className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs btn-olive"
        >
          <Plus className="h-4 w-4" />
          إضافة قسم
        </Link>
        <Link
          to="/admin/banners"
          className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs btn-outline-olive"
        >
          <Plus className="h-4 w-4" />
          إضافة بانر
        </Link>
        <button
          type="button"
          onClick={handleExportOrdersCsv}
          disabled={exportingCsv}
          className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs btn-outline-olive cursor-pointer disabled:opacity-60"
        >
          {exportingCsv ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Download className="h-4 w-4 text-olive" />
          )}
          تصدير الطلبات CSV
        </button>
        <Link
          to="/admin/settings"
          className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs btn-outline-olive sm:mr-auto"
        >
          <Settings className="h-4 w-4 text-olive" />
          إعدادات الموقع
        </Link>
      </nav>

      {/* Primary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Link
          to="/admin/orders?status=PENDING_PAYMENT_REVIEW"
          className="surface-glass rounded-2xl p-5 hover:border-sun transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-ink-soft">بانتظار مراجعة الإيصال</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sun text-ink-deep">
              <Clock className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 text-3xl font-bold text-olive-deep tabular-nums">{stats.pendingReviewCount}</div>
          <p className="mt-1 text-xs text-olive font-semibold tabular-nums">
            {stats.retryCount > 0 ? `+ ${stats.retryCount} بانتظار إعادة الرفع` : 'اضغط للمراجعة الفورية'}
          </p>
        </Link>

        <div className="surface-glass rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-ink-soft">المبيعات المؤكدة (يمني)</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-olive text-sun">
              <Banknote className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 text-2xl font-bold text-olive-deep tabular-nums">{fmtYer(stats.revenueYer)}</div>
          <p className="mt-1 text-xs text-olive font-semibold tabular-nums">
            المقابل المثبّت: {fmtSar(stats.revenueSar)}
          </p>
        </div>

        <div className="surface-glass rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-ink-soft">المنتجات النشطة</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-olive/15 text-olive-deep">
              <Package className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 text-3xl font-bold text-olive-deep tabular-nums">{stats.activeProductsCount}</div>
          <p className="mt-1 text-xs text-ink-soft tabular-nums">إجمالي الطلبات: {stats.totalOrdersCount}</p>
        </div>

        <div className="surface-glass rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-ink-soft">تنبيهات انخفاض المخزون</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-200 text-amber-950">
              <AlertTriangle className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 text-3xl font-bold text-olive-deep tabular-nums">{stats.lowStockCount}</div>
          <p className="mt-1 text-xs text-ink-soft">منتجات قاربت على النفاد</p>
        </div>
      </div>

      {/* Extra Analytics KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-glass rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-ink-soft">متوسط قيمة الطلب (AOV)</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-sun/40 text-ink-deep">
              <TrendingUp className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 text-2xl font-bold text-olive-deep tabular-nums">
            {fmtYer(stats.averageOrderValueYer ?? 0)}
          </div>
          <p className="mt-1 text-xs text-olive font-semibold tabular-nums">
            المقابل: {fmtSar(stats.averageOrderValueSar ?? 0)}
          </p>
        </div>

        <Link
          to={
            (stats.pendingUsersCount ?? 0) > 0
              ? '/admin/customers?segment=PENDING'
              : '/admin/customers'
          }
          className={`surface-glass rounded-2xl p-5 transition-colors ${
            (stats.pendingUsersCount ?? 0) > 0 ? 'border-amber-400 hover:border-amber-500' : 'hover:border-olive'
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-ink-soft">العملاء والحسابات المنتظرة</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-olive text-sand-white">
              <Users className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 text-3xl font-bold text-olive-deep tabular-nums">
            {stats.customersCount ?? 0}
          </div>
          <p
            className={`mt-1 text-xs font-semibold tabular-nums ${
              (stats.pendingUsersCount ?? 0) > 0 ? 'text-amber-900' : 'text-olive'
            }`}
          >
            {(stats.pendingUsersCount ?? 0) > 0
              ? `${stats.pendingUsersCount} حساب بانتظار التفعيل!`
              : `العملاء المتكررون: ${stats.repeatCustomersCount ?? 0}`}
          </p>
        </Link>

        <div className="surface-glass rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-ink-soft">الأقسام والبانرات النشطة</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-olive-tint text-olive-deep">
              <Layers className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 text-3xl font-bold text-olive-deep tabular-nums">
            {stats.categoriesCount ?? 0}
            <span className="mr-1.5 text-sm font-semibold text-ink-soft">قسم</span>
          </div>
          <p className="mt-1 text-xs text-ink-soft tabular-nums">
            البانرات النشطة: {stats.activeBannersCount ?? 0}
          </p>
        </div>

        <Link
          to="/admin/orders?status=CANCELLED"
          className="surface-glass rounded-2xl p-5 hover:border-rose-400 transition-colors"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-ink-soft">الطلبات الملغية</span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-100 text-rose-800">
              <XCircle className="h-4 w-4" />
            </span>
          </div>
          <div className="mt-3 text-3xl font-bold text-olive-deep tabular-nums">
            {stats.cancelledOrdersCount ?? 0}
          </div>
          <p className="mt-1 text-xs text-ink-soft tabular-nums">
            المؤكدة: {stats.confirmedOrdersCount} طلب
          </p>
        </Link>
      </div>

      {/* Charts Row: Sales Trend & Orders By Status */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <SalesTrendChart
          series={salesSeries}
          days={days}
          isFetching={isFetching}
          fmtYer={fmtYer}
          fmtSar={fmtSar}
        />
        <OrdersByStatusCard
          ordersByStatus={ordersByStatus}
          totalOrdersCount={stats.totalOrdersCount}
        />
      </div>

      {/* Breakdown Row: Revenue by Category & Top Products */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <RevenueByCategoryCard
          categories={revenueByCategory}
          fmtYer={fmtYer}
          fmtSar={fmtSar}
        />
        <TopProductsCard products={topProducts} fmtYer={fmtYer} />
      </div>

      {/* Site Setup Readiness Checklist */}
      <section className="surface-plinth rounded-[1.75rem] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-olive-deep">جاهزية تهيئة بيانات الموقع</h2>
            <p className="text-xs text-ink-soft mt-0.5 tabular-nums">
              مكتمل {setupProgress.completed} من {setupProgress.total} عناصر أساسية ({setupPercent}%)
            </p>
          </div>
          <Link to="/admin/settings" className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs btn-sun">
            فتح واجهة تهيئة الموقع
            <ArrowLeft className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="h-2.5 w-full overflow-hidden rounded-full bg-sand-border/40">
          <div
            className="h-full rounded-full bg-olive transition-all duration-500"
            style={{ width: `${setupPercent}%` }}
          />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {setupChecklist.map((item) => (
            <Link
              key={item.key}
              to={item.href}
              className="flex items-start gap-3 rounded-xl bg-sand-white/85 border border-olive/15 p-3.5 hover:border-olive"
            >
              {item.done ? (
                <CheckCircle2 className="h-5 w-5 text-olive shrink-0 mt-0.5" />
              ) : (
                <Circle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
              )}
              <div className="min-w-0">
                <div className="text-sm font-bold text-olive-deep">{item.labelAr}</div>
                <div className="text-xs text-ink-soft mt-0.5">{item.hintAr}</div>
              </div>
            </Link>
          ))}
        </div>
      </section>

      {/* Recent Orders & Low Stock */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-8 surface-glass rounded-[1.75rem] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-olive-deep">أحدث الطلبات</h2>
            <Link to="/admin/orders" className="text-xs font-bold text-olive hover:underline">عرض الكل</Link>
          </div>

          {recentOrders.length === 0 ? (
            <p className="text-sm text-ink-soft py-8 text-center">لا توجد طلبات حتى الآن.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-right">
                <thead>
                  <tr className="border-b border-olive/15 text-xs text-ink-soft">
                    <th className="py-2.5 pl-3 font-semibold">رقم الطلب</th>
                    <th className="py-2.5 px-3 font-semibold">العميل</th>
                    <th className="py-2.5 px-3 font-semibold">الإجمالي</th>
                    <th className="py-2.5 px-3 font-semibold">الحالة</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-olive/10">
                  {recentOrders.map((o) => (
                    <tr key={o.id} className="hover:bg-sand-white/60">
                      <td className="py-3 pl-3">
                        <Link to={`/admin/orders/${o.id}`} className="font-latin font-bold text-olive-deep hover:underline">
                          {o.orderNumber}
                        </Link>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold text-olive-deep">{o.customerName}</div>
                        <div dir="ltr" className="text-xs text-ink-soft text-right tabular-nums">{o.customerPhone}</div>
                      </td>
                      <td className="py-3 px-3 tabular-nums">
                        <div className="font-bold">{fmtYer(o.totalYer)}</div>
                        <div className="text-xs text-olive">{fmtSar(o.totalSarSnapshot)}</div>
                      </td>
                      <td className="py-3 px-3">
                        <OrderStatusBadge status={o.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="lg:col-span-4 surface-glass rounded-[1.75rem] p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-olive-deep">مخزون منخفض</h2>
            <Link to="/admin/products" className="text-xs font-bold text-olive hover:underline">إدارة</Link>
          </div>

          {lowStockProducts.length === 0 ? (
            <p className="text-sm text-ink-soft py-8 text-center">المخزون جيد لجميع المنتجات</p>
          ) : (
            <ul className="space-y-2.5">
              {lowStockProducts.map((p) => (
                <li key={p.id}>
                  <Link
                    to={`/admin/products/${p.id}`}
                    className="flex items-center justify-between gap-2 rounded-xl bg-sand-white/80 p-3 border border-amber-300/60 hover:border-olive"
                  >
                    <span className="text-sm font-bold text-olive-deep truncate">{p.nameAr}</span>
                    <span className="shrink-0 rounded-full bg-amber-200 px-2.5 py-0.5 text-xs font-bold text-amber-950 tabular-nums">
                      {p.totalAvailableStock} متبقي
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
