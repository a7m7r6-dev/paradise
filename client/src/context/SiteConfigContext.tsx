import React, { createContext, useContext, useEffect } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  convertYerToSar,
  formatSar,
  formatYer,
  type PaymentAccountDTO,
  type PublicSitePayload,
  type SarRoundingMode,
  type ShippingZoneDTO,
  type SiteConfigDTO,
} from '@paradise/shared';
import { apiFetch, apiUrl } from '../lib/api';

const DEFAULT_SETTINGS: SiteConfigDTO = {
  id: 1,
  storeNameAr: 'بارادايس',
  storeNameEn: 'Paradise',
  taglineAr: 'أناقة يومية هادئة بتفاصيل منتقاة',
  descriptionAr: 'متجر بارادايس الإلكتروني',
  logoUrl: null,
  faviconUrl: null,
  ogImageUrl: null,
  announcementEnabled: false,
  announcementText: '',
  announcementLink: null,
  contactPhone: '',
  contactWhatsappDisplay: '',
  contactEmail: '',
  addressAr: '',
  workingHoursAr: '',
  socialLinks: {},
  footerAboutAr: '',
  copyrightText: '© بارادايس (Paradise)',
  shippingPolicyAr: '',
  returnPolicyAr: '',
  exchangeRateYerPerSar: 140,
  sarRoundingMode: 'CEIL_INT',
  showSarEquivalent: true,
  primaryCurrencyLabel: 'ر.ي',
  secondaryCurrencyLabel: 'ر.س',
  freeShippingThresholdYer: 50000,
  seoTitle: 'بارادايس | Paradise',
  seoDescription: 'متجر بارادايس الإلكتروني',
  heroBadgeAr: 'تشكيلة الموسم المختارة',
  heroTitleAr: 'مساحة هادئة لاقتناء كل ما يلهم يومك',
  heroSubtitleAr: 'قطع منتقاة بعناية بتسعير شفاف بالريال اليمني والسعودي.',
  heroCtaTextAr: 'استكشف المتجر',
  heroCtaLink: '/products',
  updatedAt: new Date().toISOString(),
};

interface SiteConfigContextValue {
  settings: SiteConfigDTO;
  shippingZones: ShippingZoneDTO[];
  paymentAccounts: PaymentAccountDTO[];
  isLoading: boolean;
  refetchSite: () => Promise<void>;
  toSar: (amountYer: number) => number;
  fmtYer: (amountYer: number) => string;
  fmtSar: (amountSar: number, roundingModeOverride?: SarRoundingMode) => string;
  fmtYerAsSar: (amountYer: number) => string;
}

function upsertMetaTag(attr: 'name' | 'property', key: string, content: string) {
  let meta = document.querySelector(`meta[${attr}="${key}"]`);
  if (!meta) {
    meta = document.createElement('meta');
    meta.setAttribute(attr, key);
    document.head.appendChild(meta);
  }
  meta.setAttribute('content', content);
}

const SiteConfigContext = createContext<SiteConfigContextValue | null>(null);

export function SiteConfigProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const { data, isLoading } = useQuery<PublicSitePayload>({
    queryKey: ['site-config'],
    queryFn: () => apiFetch<PublicSitePayload>('/api/site'),
    staleTime: 30_000,
  });

  const settings = data?.settings ?? DEFAULT_SETTINGS;
  const shippingZones = data?.shippingZones ?? [];
  const paymentAccounts = data?.paymentAccounts ?? [];

  // Keep document title, meta description, OpenGraph tags, and favicon synced live with Admin Settings!
  useEffect(() => {
    const title = settings.seoTitle || `${settings.storeNameAr} | ${settings.storeNameEn}`;
    const desc = settings.seoDescription || settings.descriptionAr;
    document.title = title;

    upsertMetaTag('name', 'description', desc);
    upsertMetaTag('property', 'og:title', title);
    upsertMetaTag('property', 'og:description', desc);
    if (settings.ogImageUrl) {
      upsertMetaTag('property', 'og:image', apiUrl(settings.ogImageUrl));
    }

    if (settings.faviconUrl) {
      let link = document.querySelector('link[rel="icon"]');
      if (!link) {
        link = document.createElement('link');
        link.setAttribute('rel', 'icon');
        document.head.appendChild(link);
      }
      link.setAttribute('href', apiUrl(settings.faviconUrl));
    }
  }, [
    settings.seoTitle,
    settings.seoDescription,
    settings.storeNameAr,
    settings.storeNameEn,
    settings.descriptionAr,
    settings.faviconUrl,
    settings.ogImageUrl,
  ]);

  const toSar = (amountYer: number) =>
    convertYerToSar(amountYer, settings.exchangeRateYerPerSar, settings.sarRoundingMode);

  const fmtYer = (amountYer: number) => formatYer(amountYer, settings.primaryCurrencyLabel);
  const fmtSar = (amountSar: number, roundingModeOverride?: SarRoundingMode) =>
    formatSar(
      amountSar,
      settings.secondaryCurrencyLabel,
      roundingModeOverride ?? settings.sarRoundingMode
    );
  const fmtYerAsSar = (amountYer: number) => fmtSar(toSar(amountYer));

  const refetchSite = async () => {
    await queryClient.invalidateQueries({ queryKey: ['site-config'] });
  };

  return (
    <SiteConfigContext.Provider
      value={{
        settings,
        shippingZones,
        paymentAccounts,
        isLoading,
        refetchSite,
        toSar,
        fmtYer,
        fmtSar,
        fmtYerAsSar,
      }}
    >
      {children}
    </SiteConfigContext.Provider>
  );
}

export function useSiteConfig(): SiteConfigContextValue {
  const ctx = useContext(SiteConfigContext);
  if (!ctx) throw new Error('useSiteConfig must be used inside SiteConfigProvider');
  return ctx;
}
