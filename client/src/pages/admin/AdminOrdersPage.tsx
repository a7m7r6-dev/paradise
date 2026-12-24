import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search, Eye, Download } from 'lucide-react';
import { toast } from 'sonner';
import { ORDER_STATUSES, ORDER_STATUS_LABELS, type OrderStatus } from '@paradise/shared';
import { apiFetch, apiUrl, type OrderDTO } from '../../lib/api';
import { useSiteConfig } from '../../context/SiteConfigContext';
import { OrderStatusBadge } from '../../components/common/OrderStatusBadge';

export function AdminOrdersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const status = searchParams.get('status') ?? 'ALL';
  const [search, setSearch] = useState('');
  const [exporting, setExporting] = useState(false);
  const { fmtYer, fmtSar } = useSiteConfig();

  const { data, isLoading } = useQuery<{ orders: OrderDTO[] }>({
    queryKey: ['admin-orders', status, search],
    queryFn: () =>
      apiFetch(
        `/api/admin/orders?status=${encodeURIComponent(status)}&search=${encodeURIComponent(search.trim())}`
      ),
  });

  const { data: allOrdersData } = useQuery<{ orders: OrderDTO[] }>({
    queryKey: ['admin-orders', 'ALL', ''],
    queryFn: () => apiFetch('/api/admin/orders?status=ALL'),
  });

  const statusCounts = useMemo(() => {
    const counts: Record<OrderStatus, number> = {
      PENDING_PAYMENT_REVIEW: 0,
      RECEIPT_REJECTED_RETRY: 0,
      CONFIRMED: 0,
      PREPARING: 0,
      SHIPPED: 0,
      DELIVERED: 0,
      CANCELLED: 0,
    };
    const list = allOrdersData?.orders ?? [];
    for (const o of list) {
      if (o.status in counts) {
        counts[o.status] += 1;
      }
    }
    return { total: list.length, byStatus: counts };
  }, [allOrdersData]);

  const setStatusFilter = (nextStatus: string) => {
    const next = new URLSearchParams(searchParams);
    if (nextStatus === 'ALL') next.delete('status');
    else next.set('status', nextStatus);
    setSearchParams(next);
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const res = await fetch(
        apiUrl(`/api/admin/orders/export?status=${encodeURIComponent(status)}`),
        { credentials: 'include' }
      );
      if (!res.ok) {
        let message = 'تعذر تصدير ملف CSV';
        try {
          const errJson = (await res.json()) as { error?: string };
          if (errJson.error) message = errJson.error;
        } catch {
          // ignore non-JSON error body
        }
        throw new Error(message);
      }

      const blob = await res.blob();
      const disposition = res.headers.get('Content-Disposition') ?? '';
      const filenameMatch = disposition.match(/filename="?([^";]+)"?/i);
      const filename =
        filenameMatch?.[1] || `paradise-orders-${status.toLowerCase()}.csv`;

      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(objectUrl);

      toast.success('تم تصدير الطلبات إلى ملف CSV');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر تصدير الطلبات');
    } finally {
      setExporting(false);
    }
  };

  const orders = data?.orders ?? [];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-olive-deep">
            الطلبات ومراجعة الإيصالات
          </h1>
          <p className="text-sm text-ink-soft mt-1">
            راجع إيصالات التحويل الخاصة وأدِر حالات التجهيز والشحن.
          </p>
        </div>

        <button
          type="button"
          disabled={exporting}
          onClick={() => void handleExportCsv()}
          className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm btn-outline-olive cursor-pointer disabled:opacity-50"
        >
          <Download className="h-4 w-4" />
          {exporting ? 'جاري التصدير...' : 'تصدير CSV'}
        </button>
      </div>

      {/* Clickable status count summary pills */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setStatusFilter('ALL')}
          className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-bold border cursor-pointer whitespace-nowrap ${
            status === 'ALL'
              ? 'bg-olive text-sand-white border-olive-dark'
              : 'bg-sand-white/85 text-olive-deep border-olive/20 hover:border-olive'
          }`}
        >
          <span>الكل</span>
          <span
            className={`rounded-full px-2 py-0.5 tabular-nums ${
              status === 'ALL'
                ? 'bg-sand-white/20 text-sand-white'
                : 'bg-olive/10 text-olive-deep'
            }`}
          >
            {statusCounts.total}
          </span>
        </button>

        {ORDER_STATUSES.map((s) => {
          const isActive = status === s;
          const count = statusCounts.byStatus[s];
          const isPendingHighlight = s === 'PENDING_PAYMENT_REVIEW' && count > 0;

          return (
            <button
              key={s}
              type="button"
              onClick={() => setStatusFilter(isActive ? 'ALL' : s)}
              className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs font-bold border cursor-pointer whitespace-nowrap ${
                isActive
                  ? isPendingHighlight
                    ? 'bg-sun text-ink-deep border-sun-hover'
                    : 'bg-olive text-sand-white border-olive-dark'
                  : isPendingHighlight
                    ? 'bg-sun/25 text-ink-deep border-sun-hover/50 hover:bg-sun/45'
                    : 'bg-sand-white/85 text-olive-deep border-olive/20 hover:border-olive'
              }`}
            >
              <span>{ORDER_STATUS_LABELS[s]}</span>
              <span
                className={`rounded-full px-2 py-0.5 tabular-nums ${
                  isActive
                    ? isPendingHighlight
                      ? 'bg-ink-deep/10 text-ink-deep'
                      : 'bg-sand-white/20 text-sand-white'
                    : isPendingHighlight
                      ? 'bg-sun text-ink-deep'
                      : 'bg-olive/10 text-olive-deep'
                }`}
              >
                {count}
              </span>
            </button>
          );
        })}
      </div>

      <div className="surface-glass rounded-[1.5rem] p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-olive/70 pointer-events-none" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث برقم الطلب أو الاسم أو الهاتف..."
            className="input-paradise pr-10 py-2 text-sm"
          />
        </div>
        <select
          value={status}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="تصفية الطلبات حسب الحالة"
          className="input-paradise w-auto py-2 text-sm font-semibold"
        >
          <option value="ALL">جميع الحالات</option>
          {ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {ORDER_STATUS_LABELS[s]}
            </option>
          ))}
        </select>
      </div>

      <div className="surface-glass rounded-[1.75rem] overflow-hidden">
        {isLoading ? (
          <div className="p-8 text-center text-ink-soft">جاري تحميل الطلبات...</div>
        ) : orders.length === 0 ? (
          <div className="p-12 text-center text-ink-soft">لا توجد طلبات مطابقة حالياً.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead className="bg-sand-light border-b border-olive/15 text-xs text-ink-soft">
                <tr>
                  <th className="p-4 font-bold">رقم الطلب</th>
                  <th className="p-4 font-bold">العميل</th>
                  <th className="p-4 font-bold">المدينة وطريقة الدفع</th>
                  <th className="p-4 font-bold">الإجمالي</th>
                  <th className="p-4 font-bold">الحالة</th>
                  <th className="p-4 font-bold">التاريخ</th>
                  <th className="p-4 font-bold">مراجعة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-olive/10">
                {orders.map((order) => (
                  <tr key={order.id} className="hover:bg-sand-white/60">
                    <td className="p-4 font-latin font-bold text-olive-deep">
                      {order.orderNumber}
                    </td>
                    <td className="p-4">
                      <div className="font-bold text-olive-deep">{order.customerName}</div>
                      <div dir="ltr" className="text-xs text-ink-soft text-right tabular-nums">
                        {order.customerPhone}
                      </div>
                    </td>
                    <td className="p-4">
                      <div className="font-semibold">{order.cityNameSnapshot}</div>
                      <div className="text-xs text-ink-soft">
                        {order.paymentMethodNameSnapshot}
                      </div>
                    </td>
                    <td className="p-4 tabular-nums">
                      <div className="font-bold text-olive-deep">{fmtYer(order.totalYer)}</div>
                      <div className="text-xs text-olive font-semibold">
                        {fmtSar(order.totalSarSnapshot)}
                      </div>
                    </td>
                    <td className="p-4">
                      <OrderStatusBadge status={order.status} />
                    </td>
                    <td className="p-4 text-xs text-ink-soft tabular-nums">
                      {new Date(order.createdAt).toLocaleDateString('ar-YE')}
                    </td>
                    <td className="p-4">
                      <Link
                        to={`/admin/orders/${order.id}`}
                        className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs btn-olive"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        فتح
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
