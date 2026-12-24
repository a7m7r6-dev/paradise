import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Settings,
  ShoppingCart,
  Users,
  Package,
  FolderTree,
  Image as ImageIcon,
  ExternalLink,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { BrandLogo } from '../common/BrandLogo';
import { useAuth } from '../../context/AuthContext';

const NAV_ITEMS = [
  { to: '/admin', label: 'نظرة عامة', icon: LayoutDashboard, end: true },
  { to: '/admin/orders', label: 'الطلبات والإيصالات', icon: ShoppingCart },
  { to: '/admin/customers', label: 'العملاء', icon: Users },
  { to: '/admin/products', label: 'المنتجات والمخزون', icon: Package },
  { to: '/admin/categories', label: 'الأقسام', icon: FolderTree },
  { to: '/admin/banners', label: 'البانرات والعروض', icon: ImageIcon },
  { to: '/admin/settings', label: 'تهيئة الموقع والإعدادات', icon: Settings },
];

export function AdminLayout() {
  const { user, isAdmin, isLoading, logout } = useAuth();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="surface-glass rounded-2xl px-8 py-6 text-sm font-bold text-olive-deep">
          جاري التحقق من صلاحيات الإدارة...
        </div>
      </div>
    );
  }

  if (!user || !isAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center p-4">
        <div className="surface-plinth max-w-md w-full rounded-[2rem] p-8 text-center space-y-4">
          <BrandLogo />
          <h1 className="text-xl font-bold text-olive-deep">منطقة خاصة بالإدارة</h1>
          <p className="text-sm text-ink-soft">يرجى تسجيل الدخول بحساب مدير المتجر للوصول إلى لوحة التحكم.</p>
          <div className="flex justify-center gap-3 pt-2">
            <Link to="/auth" className="rounded-xl px-5 py-2.5 text-sm btn-sun">تسجيل الدخول</Link>
            <Link to="/" className="rounded-xl px-5 py-2.5 text-sm btn-outline-olive">العودة للمتجر</Link>
          </div>
        </div>
      </div>
    );
  }

  const linkClass = ({ isActive }: { isActive: boolean }) =>
    `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition-colors ${
      isActive
        ? 'bg-sun text-ink-deep shadow-sm'
        : 'text-sand-light/90 hover:bg-white/10 hover:text-sand-white'
    }`;

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-6">
        <div className="flex items-center justify-between px-1 pt-1">
          <Link to="/admin" onClick={() => setSidebarOpen(false)}>
            <BrandLogo inverted />
          </Link>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden rounded-lg p-1.5 text-sand-light hover:bg-white/10 cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="space-y-1.5">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setSidebarOpen(false)}
              className={linkClass}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>
      </div>

      <div className="space-y-2 border-t border-white/15 pt-4">
        <div className="px-2 pb-2 text-xs text-sand-light/75">
          <div className="font-bold text-sand-white">{user.name}</div>
          <div dir="ltr" className="text-right tabular-nums">{user.phone}</div>
        </div>
        <Link
          to="/"
          target="_blank"
          className="flex items-center gap-2.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-sand-light hover:bg-white/10"
        >
          <ExternalLink className="h-4 w-4 text-sun" />
          معاينة المتجر الحي
        </Link>
        <button
          type="button"
          onClick={async () => {
            await logout();
            navigate('/');
          }}
          className="w-full flex items-center gap-2.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/20 cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          تسجيل الخروج
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-sand-soft/75">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:block w-68 shrink-0 bg-olive sticky top-0 h-screen shadow-float">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 max-w-[85vw] bg-olive h-full shadow-float">{sidebarContent}</div>
          <div className="flex-1 bg-olive-deep/50 backdrop-blur-sm" onClick={() => setSidebarOpen(false)} />
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="sticky top-0 z-30 flex items-center justify-between border-b border-olive/10 bg-sand-card/90 backdrop-blur-md px-4 py-3 sm:px-6 lg:hidden">
          <button
            type="button"
            onClick={() => setSidebarOpen(true)}
            className="flex h-10 w-10 items-center justify-center rounded-xl bg-olive text-sun cursor-pointer"
            aria-label="فتح القائمة"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="font-bold text-olive-deep">لوحة إدارة بارادايس</span>
          <Link to="/" className="text-xs font-bold text-olive hover:underline">المتجر</Link>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
