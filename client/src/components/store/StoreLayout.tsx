import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  ShoppingBag,
  Search,
  User,
  Menu,
  X,
  PackageSearch,
  ShieldCheck,
  MapPin,
  Phone,
  Mail,
  Clock,
} from 'lucide-react';
import { BrandLogo } from '../common/BrandLogo';
import { CartDrawer } from './CartDrawer';
import { useSiteConfig } from '../../context/SiteConfigContext';
import { useAuth } from '../../context/AuthContext';
import { useCartStore } from '../../store/cartStore';

export function StoreLayout() {
  const { settings } = useSiteConfig();
  const { user, isAdmin } = useAuth();
  const openDrawer = useCartStore((s) => s.openDrawer);
  const totalCount = useCartStore((s) => s.items.reduce((sum, i) => sum + i.quantity, 0));
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const navigate = useNavigate();

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const q = searchQuery.trim();
    navigate(q ? `/products?search=${encodeURIComponent(q)}` : '/products');
    setMobileMenuOpen(false);
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm font-semibold px-3 py-2 rounded-xl transition-colors ${
      isActive ? 'bg-olive text-sand-white' : 'text-olive-deep hover:bg-sand-white/60'
    }`;

  const socialEntries = Object.entries(settings.socialLinks ?? {}).filter(
    ([, url]) => typeof url === 'string' && url.trim().length > 0
  );

  const socialLabels: Record<string, string> = {
    instagram: 'إنستغرام',
    facebook: 'فيسبوك',
    tiktok: 'تيك توك',
    x: 'إكس (X)',
    snapchat: 'سناب شات',
    telegram: 'تيليجرام',
    youtube: 'يوتيوب',
  };

  return (
    <div className="flex min-h-screen flex-col">
      {/* Announcement Bar (configured from Admin Settings) */}
      {settings.announcementEnabled && settings.announcementText && (
        <div className="bg-olive text-sand-white text-xs sm:text-[13px] font-medium py-2 px-4 text-center">
          {settings.announcementLink ? (
            <Link to={settings.announcementLink} className="hover:underline inline-flex items-center gap-2">
              <span className="inline-block h-1.5 w-1.5 rounded-full bg-sun" />
              {settings.announcementText}
            </Link>
          ) : (
            <span>{settings.announcementText}</span>
          )}
        </div>
      )}

      {/* Header */}
      <header className="sticky top-0 z-40 border-b border-white/50 bg-sand-light/85 backdrop-blur-xl shadow-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="flex h-10 w-10 items-center justify-center rounded-xl bg-sand-white/70 text-olive-deep lg:hidden cursor-pointer"
              aria-label="القائمة"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
            <Link to="/" aria-label={settings.storeNameAr}>
              <BrandLogo />
            </Link>
          </div>

          <nav className="hidden lg:flex items-center gap-1.5">
            <NavLink to="/" end className={navLinkClass}>
              الرئيسية
            </NavLink>
            <NavLink to="/products" className={navLinkClass}>
              المنتجات
            </NavLink>
            <NavLink to="/track-order" className={navLinkClass}>
              تتبع الطلب
            </NavLink>
            {isAdmin && (
              <NavLink to="/admin" className={navLinkClass}>
                لوحة الإدارة
              </NavLink>
            )}
          </nav>

          <form onSubmit={handleSearch} className="hidden md:flex flex-1 max-w-xs items-center relative">
            <Search className="absolute right-3.5 h-4 w-4 text-olive/70 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث عن منتج..."
              className="w-full rounded-xl border border-olive/20 bg-sand-white/90 py-2 pr-10 pl-3 text-sm text-ink outline-none focus:border-olive focus:ring-3 focus:ring-sun/30"
            />
          </form>

          <div className="flex items-center gap-2">
            {settings.showSarEquivalent && (
              <span
                className="hidden xl:inline-flex items-center rounded-xl bg-sand-white/80 border border-olive/15 px-3 py-1.5 text-[11px] font-semibold text-olive-deep tabular-nums"
                title="سعر الصرف المعتمد"
              >
                1 {settings.secondaryCurrencyLabel} = {settings.exchangeRateYerPerSar} {settings.primaryCurrencyLabel}
              </span>
            )}

            <Link
              to={user ? (isAdmin ? '/admin' : '/account/orders') : '/auth'}
              className="flex h-10 items-center gap-1.5 rounded-xl bg-sand-white/80 border border-olive/15 px-3 text-sm font-semibold text-olive-deep hover:bg-sand-white"
              title={user ? user.name : 'تسجيل الدخول'}
            >
              {isAdmin ? <ShieldCheck className="h-4 w-4 text-olive" /> : <User className="h-4 w-4 text-olive" />}
              <span className="hidden sm:inline">{user ? user.name.split(' ')[0] : 'حسابي'}</span>
            </Link>

            <button
              type="button"
              onClick={openDrawer}
              className="relative flex h-10 items-center gap-2 rounded-xl px-3.5 text-sm btn-sun cursor-pointer"
              aria-label="فتح سلة التسوق"
            >
              <ShoppingBag className="h-4 w-4" />
              <span className="hidden sm:inline">السلة</span>
              {totalCount > 0 && (
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-olive-deep px-1 text-[11px] font-bold text-sun tabular-nums">
                  {totalCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Mobile Menu */}
        {mobileMenuOpen && (
          <div className="border-t border-olive/10 bg-sand-card px-4 py-4 lg:hidden space-y-3">
            <form onSubmit={handleSearch} className="relative flex items-center">
              <Search className="absolute right-3.5 h-4 w-4 text-olive/70" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="ابحث عن منتج..."
                className="input-paradise pr-10"
              />
            </form>
            <div className="flex flex-col gap-1">
              <NavLink to="/" end onClick={() => setMobileMenuOpen(false)} className={navLinkClass}>
                الرئيسية
              </NavLink>
              <NavLink to="/products" onClick={() => setMobileMenuOpen(false)} className={navLinkClass}>
                المنتجات
              </NavLink>
              <NavLink to="/track-order" onClick={() => setMobileMenuOpen(false)} className={navLinkClass}>
                تتبع الطلب
              </NavLink>
              <NavLink to="/cart" onClick={() => setMobileMenuOpen(false)} className={navLinkClass}>
                سلة التسوق
              </NavLink>
              {isAdmin && (
                <NavLink to="/admin" onClick={() => setMobileMenuOpen(false)} className={navLinkClass}>
                  لوحة الإدارة
                </NavLink>
              )}
            </div>
          </div>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      {/* Rich Footer powered entirely by Admin Site Settings */}
      <footer className="mt-16 bg-olive text-sand-light">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-4">
            <div className="space-y-4">
              <BrandLogo inverted />
              <p className="text-sm leading-relaxed text-sand-light/85">
                {settings.footerAboutAr || settings.descriptionAr}
              </p>
              {socialEntries.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {socialEntries.map(([key, url]) => (
                    <a
                      key={key}
                      href={url!}
                      target="_blank"
                      rel="noreferrer"
                      className="rounded-lg bg-olive-dark/60 px-2.5 py-1 text-xs font-medium text-sand-white hover:bg-sun hover:text-ink-deep"
                    >
                      {socialLabels[key] ?? key}
                    </a>
                  ))}
                </div>
              )}
            </div>

            <div>
              <h3 className="text-sm font-bold text-sun mb-4">روابط سريعة</h3>
              <ul className="space-y-2.5 text-sm text-sand-light/85">
                <li><Link to="/" className="hover:text-sun">الرئيسية</Link></li>
                <li><Link to="/products" className="hover:text-sun">جميع المنتجات</Link></li>
                <li>
                  <Link to="/track-order" className="inline-flex items-center gap-1.5 hover:text-sun">
                    <PackageSearch className="h-4 w-4" />
                    تتبع طلبك وإعادة رفع الإيصال
                  </Link>
                </li>
                <li><Link to="/auth" className="hover:text-sun">حسابي / طلباتي</Link></li>
              </ul>
            </div>

            <div>
              <h3 className="text-sm font-bold text-sun mb-4">التواصل والموقع</h3>
              <ul className="space-y-2.5 text-sm text-sand-light/85">
                {settings.contactPhone && (
                  <li className="flex items-center gap-2">
                    <Phone className="h-4 w-4 text-sun shrink-0" />
                    <span dir="ltr" className="tabular-nums">{settings.contactPhone}</span>
                  </li>
                )}
                {settings.contactEmail && (
                  <li className="flex items-center gap-2">
                    <Mail className="h-4 w-4 text-sun shrink-0" />
                    <span className="truncate">{settings.contactEmail}</span>
                  </li>
                )}
                {settings.addressAr && (
                  <li className="flex items-start gap-2">
                    <MapPin className="h-4 w-4 text-sun shrink-0 mt-0.5" />
                    <span>{settings.addressAr}</span>
                  </li>
                )}
                {settings.workingHoursAr && (
                  <li className="flex items-center gap-2">
                    <Clock className="h-4 w-4 text-sun shrink-0" />
                    <span>{settings.workingHoursAr}</span>
                  </li>
                )}
              </ul>
            </div>

            <div className="space-y-3">
              <h3 className="text-sm font-bold text-sun mb-4">الشحن والاسترجاع</h3>
              {settings.shippingPolicyAr && (
                <p className="text-xs leading-relaxed text-sand-light/80">{settings.shippingPolicyAr}</p>
              )}
              {settings.returnPolicyAr && (
                <p className="text-xs leading-relaxed text-sand-light/80 border-t border-white/15 pt-3">
                  {settings.returnPolicyAr}
                </p>
              )}
            </div>
          </div>

          <div className="mt-10 flex flex-col sm:flex-row items-center justify-between gap-3 border-t border-white/15 pt-6 text-xs text-sand-light/75">
            <p>{settings.copyrightText || `© ${new Date().getFullYear()} ${settings.storeNameAr}`}</p>
            <p className="tabular-nums">
              الأسعار بالريال اليمني ({settings.primaryCurrencyLabel}) مع حساب تلقائي بالريال السعودي ({settings.secondaryCurrencyLabel})
            </p>
          </div>
        </div>
      </footer>

      <CartDrawer />
    </div>
  );
}
