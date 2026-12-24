import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Clock,
  Banknote,
  AlertTriangle,
  Package,
  CheckCircle2,
  Circle,
  ArrowLeft,
  HardDrive,
} from 'lucide-react';
import { apiFetch, type AdminDashboardDTO } from '../../lib/api';
import { useSiteConfig } from '../../context/SiteConfigContext';
import { OrderStatusBadge } from '../../components/common/OrderStatusBadge';

export function AdminDashboardPage() {
  const { fmtYer, fmtSar, settings } = useSiteConfig();

  const { data, isLoading } = useQuery<AdminDashboardDTO>({
    queryKey: ['admin-dashboard'],
    queryFn: () => apiFetch('/api/admin/dashboard'),
  });

  if (isLoading || !data) {
    return (
      <div className="space-y-4">
        <div className="h-24 animate-pulse rounded-2xl bg-sand-card" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-32 animate-pulse rounded-2xl bg-sand-card" />
          ))}
        </div>
      </div>
    );
  }

  const { stats, setupChecklist, setupProgress, lowStockProducts, recentOrders, storageDriver } = data;
  const setupPercent = Math.round((setupProgress.completed / Math.max(1, setupProgress.total)) * 100);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-olive-deep">لوحة تحكم {settings.storeNameAr}</h1>
          <p className="text-sm text-ink-soft mt-1">
            ملخص الأداء، الطلبات بانتظار المراجعة، وجاهزية تهيئة بيانات الموقع.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 rounded-xl bg-sand-card border border-olive/20 px-3.5 py-2 text-xs font-semibold text-olive-deep">
          <HardDrive className="h-4 w-4 text-olive" />
          <span>
            التخزين النشط:{' '}
            <strong>{storageDriver === 'cloudinary' ? 'Cloudinary (سحابي)' : 'محلي (وضع التطوير)'}</strong>
          </span>
        </div>
      </div>

      {/* KPI Cards */}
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
            <p className="text-sm text-ink-soft py-8 text-center">المخزون جيد لجميع المنتجات 🎉</p>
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
