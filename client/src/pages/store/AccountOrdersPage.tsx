import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { LogOut, PackageSearch } from 'lucide-react';
import { apiFetch, type OrderDTO } from '../../lib/api';
import { useAuth } from '../../context/AuthContext';
import { useSiteConfig } from '../../context/SiteConfigContext';
import { OrderStatusBadge } from '../../components/common/OrderStatusBadge';

export function AccountOrdersPage() {
  const { user, logout, isLoading: authLoading } = useAuth();
  const { fmtYer, fmtSar } = useSiteConfig();
  const navigate = useNavigate();

  const { data, isLoading } = useQuery<{ orders: OrderDTO[] }>({
    queryKey: ['account-orders'],
    queryFn: () => apiFetch('/api/account/orders'),
    enabled: Boolean(user),
  });

  if (authLoading) {
    return <div className="mx-auto max-w-4xl px-4 py-12"><div className="h-64 animate-pulse rounded-3xl bg-sand-light" /></div>;
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center space-y-4">
        <h1 className="text-2xl font-bold text-olive-deep">يرجى تسجيل الدخول أولاً</h1>
        <Link to="/auth" className="inline-flex rounded-xl px-6 py-3 text-sm btn-sun">تسجيل الدخول</Link>
      </div>
    );
  }

  const orders = data?.orders ?? [];

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 space-y-6">
      <div className="surface-glass rounded-[1.75rem] p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-olive-deep">مرحباً، {user.name}</h1>
          <p dir="ltr" className="text-sm text-ink-soft tabular-nums text-right mt-0.5">{user.phone}</p>
        </div>
        <button
          type="button"
          onClick={async () => {
            await logout();
            navigate('/');
          }}
          className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm btn-outline-olive cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          تسجيل الخروج
        </button>
      </div>

      <h2 className="text-xl font-bold text-olive-deep">طلباتي السابقة</h2>

      {isLoading ? (
        <div className="space-y-3">
          <div className="h-28 animate-pulse rounded-2xl bg-sand-light" />
          <div className="h-28 animate-pulse rounded-2xl bg-sand-light" />
        </div>
      ) : orders.length === 0 ? (
        <div className="surface-glass rounded-2xl p-10 text-center space-y-3">
          <p className="text-base font-bold text-olive-deep">لا توجد طلبات مسجلة في حسابك بعد</p>
          <Link to="/products" className="inline-flex rounded-xl px-5 py-2.5 text-sm btn-sun">ابدأ التسوق</Link>
        </div>
      ) : (
        <div className="space-y-3">
          {orders.map((order) => (
            <div key={order.id} className="surface-glass rounded-2xl p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-3">
                  <span className="font-latin font-bold text-olive-deep">{order.orderNumber}</span>
                  <OrderStatusBadge status={order.status} />
                </div>
                <p className="text-xs text-ink-soft tabular-nums">
                  {new Date(order.createdAt).toLocaleString('ar-YE')} • {order.items.length} عناصر
                </p>
              </div>
              <div className="flex items-center gap-4">
                <div className="text-left tabular-nums">
                  <div className="font-bold text-olive-deep">{fmtYer(order.totalYer)}</div>
                  <div className="text-xs font-semibold text-olive">{fmtSar(order.totalSarSnapshot)}</div>
                </div>
                <Link
                  to={`/track-order?order=${encodeURIComponent(order.orderNumber)}&phone=${encodeURIComponent(order.customerPhone)}`}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs btn-olive"
                >
                  <PackageSearch className="h-4 w-4" />
                  التفاصيل
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
