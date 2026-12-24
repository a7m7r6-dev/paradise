import { useSiteConfig } from '../../context/SiteConfigContext';
import { apiUrl } from '../../lib/api';

interface BrandLogoProps {
  inverted?: boolean;
  compact?: boolean;
}

export function BrandLogo({ inverted = false, compact = false }: BrandLogoProps) {
  const { settings } = useSiteConfig();

  if (settings.logoUrl) {
    return (
      <div className="flex items-center gap-2.5">
        <img
          src={apiUrl(settings.logoUrl)}
          alt={settings.storeNameAr}
          className="h-9 w-9 rounded-xl object-cover shadow-sm border border-white/40 bg-sand-white"
        />
        {!compact && (
          <div className="leading-tight">
            <div className={`font-bold text-lg tracking-tight ${inverted ? 'text-sand-white' : 'text-olive-deep'}`}>
              {settings.storeNameAr}
            </div>
            <div
              className={`font-latin text-[10px] font-semibold uppercase tracking-[0.22em] ${
                inverted ? 'text-sun' : 'text-olive'
              }`}
            >
              {settings.storeNameEn}
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="flex items-center gap-2.5 select-none">
      <div
        className={`relative flex h-10 w-10 items-center justify-center rounded-2xl shadow-card ${
          inverted ? 'bg-sun text-olive-deep' : 'bg-olive text-sand-white'
        }`}
      >
        <svg viewBox="0 0 36 36" className="h-6 w-6" fill="none" aria-hidden="true">
          <path
            d="M8 25V17a10 10 0 0 1 20 0v8"
            stroke="currentColor"
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <circle cx="18" cy="18" r="3.6" fill={inverted ? '#262818' : '#FFD21F'} />
        </svg>
      </div>
      {!compact && (
        <div className="leading-none">
          <div className={`font-bold text-xl tracking-tight ${inverted ? 'text-sand-white' : 'text-olive-deep'}`}>
            {settings.storeNameAr}
          </div>
          <div
            className={`font-latin mt-1 text-[10px] font-semibold uppercase tracking-[0.24em] ${
              inverted ? 'text-sun' : 'text-olive'
            }`}
          >
            {settings.storeNameEn}
          </div>
        </div>
      )}
    </div>
  );
}
