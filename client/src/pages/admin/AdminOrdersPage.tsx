import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search, Eye } from 'lucide-react';
import { ORDER_STATUSES, ORDER_STATUS_LABELS } from '@paradise/shared';
import { apiFetch, type OrderDTO } from '../../lib/api';
import { useSiteConfig } from '../../context/SiteConfigContext';
import { OrderStatusBadge } from '../../components/common/OrderStatusBadge';

export function AdminOrdersPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const status = searchParams.get('status') ?? 'ALL';
  const [search, setSearch] = useState('');
  const { fmtYer, fmtSar } = useSiteConfig();

  const { data, isLoading } = useQuery<{ orders: OrderDTO[] }>({
    queryKey: ['admin-orders', status, search],
    queryFn: () =>
      apiFetch(
        `/api/admin/orders?status=${encodeURIComponent(status)}&search=${encodeURIComponent(search.trim())}`
      ),
  });

  const orders = data?.orders ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold text-olive-deep">الطلبات ومراجعة الإيصالات</h1>
        <p className="text-sm text-ink-soft mt-1">راجع إيصالات التحويل الخاصة وأدِر حالات التجهيز والشحن.</p>
      </div>

      <div className="surface-glass rounded-[1.5rem] p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="absolute right-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-olive/70" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث برقم الطلب أو الاسم أو الهاتف..."
            className="input-paradise pr-10 py-2 text-sm"
          />
        </div>
        <select
          value={status}
          onChange={(e) => {
            const next = new URLSearchParams(searchParams);
            if (e.target.value === 'ALL') next.delete('status');
            else next.set('status', e.target.value);
            setSearchParams(next);
          }}
          className="input-paradise w-auto py-2 text-sm font-semibold"
        >
          <option value="ALL">جميع الحالات</option>
          {ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>{ORDER_STATUS_LABELS[s]}</option>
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
                    <td className="p-4 font-latin font-bold text-olive-deep">{order.orderNumber}</td>
                    <td className="p-4">
                      <div className="font-bold text-olive-deep">{order.customerName}</div>
                      <div dir="ltr" className="text-xs text-ink-soft text-right tabular-nums">{order.customerPhone}</div>
                    </td>
                    <td className="p-4">
                      <div className="font-semibold">{order.cityNameSnapshot}</div>
                      <div className="text-xs text-ink-soft">{order.paymentMethodNameSnapshot}</div>
                    </td>
                    <td className="p-4 tabular-nums">
                      <div className="font-bold text-olive-deep">{fmtYer(order.totalYer)}</div>
                      <div className="text-xs text-olive font-semibold">{fmtSar(order.totalSarSnapshot)}</div>
                    </td>
                    <td className="p-4"><OrderStatusBadge status={order.status} /></td>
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
