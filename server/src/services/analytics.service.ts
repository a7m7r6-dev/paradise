import {
  ORDER_STATUSES,
  normalizeDigits,
  normalizePhoneNumber,
  type AccountStatus,
  type OrderStatus,
  type VerificationMethod,
} from '@paradise/shared';
import { prisma } from '../config/prisma.js';

export const CONFIRMED_ORDER_STATUSES = [
  'CONFIRMED',
  'PREPARING',
  'SHIPPED',
  'DELIVERED',
] as const satisfies readonly OrderStatus[];

export type DashboardWindowDays = 7 | 30;

export interface SalesSeriesPoint {
  date: string;
  label: string;
  revenueYer: number;
  revenueSar: number;
  ordersCount: number;
}

export interface OrdersByStatusPoint {
  status: OrderStatus;
  count: number;
}

export interface RevenueByCategoryPoint {
  categoryId: string;
  nameAr: string;
  revenueYer: number;
  revenueSar: number;
  unitsSold: number;
}

export interface TopProductPoint {
  productId: string | null;
  nameAr: string;
  imageUrl: string | null;
  unitsSold: number;
  revenueYer: number;
}

export interface AdminCustomerSummary {
  id: string | null;
  name: string;
  phone: string;
  isRegistered: boolean;
  status: AccountStatus | null;
  verificationMethod: VerificationMethod;
  verifiedAt: string | null;
  telegramLinked: boolean;
  telegramUsername: string | null;
  whatsappVerificationCode: string | null;
  ordersCount: number;
  totalSpentYer: number;
  totalSpentSar: number;
  lastOrderAt: string | null;
  createdAt: string | null;
}

export interface AdminAnalyticsPayload {
  windowDays: DashboardWindowDays;
  stats: {
    customersCount: number;
    registeredCustomersCount: number;
    guestBuyersCount: number;
    pendingUsersCount: number;
    repeatCustomersCount: number;
    averageOrderValueYer: number;
    averageOrderValueSar: number;
    cancelledOrdersCount: number;
    categoriesCount: number;
    activeBannersCount: number;
  };
  salesSeries: SalesSeriesPoint[];
  ordersByStatus: OrdersByStatusPoint[];
  revenueByCategory: RevenueByCategoryPoint[];
  topProducts: TopProductPoint[];
}

const CONFIRMED_STATUS_SET = new Set<string>(CONFIRMED_ORDER_STATUSES);

function roundCurrency2(value: number): number {
  return Number(value.toFixed(2));
}

function formatUtcDateKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function formatUtcLabel(date: Date): string {
  const day = String(date.getUTCDate()).padStart(2, '0');
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  return `${day}/${month}`;
}

function normalizeCustomerKey(phone: string): string {
  return normalizePhoneNumber(phone) ?? phone.trim();
}

export function normalizeDashboardDays(raw: unknown): DashboardWindowDays {
  const parsed = Number(raw);
  return parsed === 7 ? 7 : 30;
}

async function buildCustomerDirectoryInternal(): Promise<{
  customers: AdminCustomerSummary[];
  registeredCustomersCount: number;
  guestBuyersCount: number;
  pendingUsersCount: number;
  repeatCustomersCount: number;
}> {
  const [registeredUsers, orders] = await Promise.all([
    prisma.user.findMany({
      where: { role: 'CUSTOMER' },
      select: {
        id: true,
        name: true,
        phone: true,
        status: true,
        verificationMethod: true,
        verifiedAt: true,
        telegramUserId: true,
        telegramUsername: true,
        whatsappVerificationCode: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.order.findMany({
      select: {
        userId: true,
        customerName: true,
        customerPhone: true,
        status: true,
        totalYer: true,
        totalSarSnapshot: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'desc' },
    }),
  ]);

  const byPhone = new Map<string, AdminCustomerSummary>();
  const phoneByUserId = new Map<string, string>();
  const nonCancelledCountByKey = new Map<string, number>();

  let pendingUsersCount = 0;

  for (const user of registeredUsers) {
    const phoneKey = normalizeCustomerKey(user.phone);
    phoneByUserId.set(user.id, phoneKey);
    if (user.status === 'PENDING_APPROVAL') pendingUsersCount += 1;
    byPhone.set(phoneKey, {
      id: user.id,
      name: user.name,
      phone: phoneKey,
      isRegistered: true,
      status: user.status,
      verificationMethod: user.verificationMethod,
      verifiedAt: user.verifiedAt ? user.verifiedAt.toISOString() : null,
      telegramLinked: Boolean(user.telegramUserId),
      telegramUsername: user.telegramUsername,
      whatsappVerificationCode: user.whatsappVerificationCode,
      ordersCount: 0,
      totalSpentYer: 0,
      totalSpentSar: 0,
      lastOrderAt: null,
      createdAt: user.createdAt.toISOString(),
    });
  }

  for (const order of orders) {
    const orderPhoneKey = normalizeCustomerKey(order.customerPhone);
    const key = (order.userId && phoneByUserId.get(order.userId)) || orderPhoneKey;

    let entry = byPhone.get(key);
    if (!entry) {
      entry = {
        id: null,
        name: order.customerName,
        phone: orderPhoneKey,
        isRegistered: false,
        status: null,
        verificationMethod: 'NONE',
        verifiedAt: null,
        telegramLinked: false,
        telegramUsername: null,
        whatsappVerificationCode: null,
        ordersCount: 0,
        totalSpentYer: 0,
        totalSpentSar: 0,
        lastOrderAt: null,
        createdAt: null,
      };
      byPhone.set(key, entry);
    }

    if (!entry.lastOrderAt) {
      entry.lastOrderAt = order.createdAt.toISOString();
    }

    if (order.status !== 'CANCELLED') {
      entry.ordersCount += 1;
      nonCancelledCountByKey.set(key, (nonCancelledCountByKey.get(key) ?? 0) + 1);
    }

    if (CONFIRMED_STATUS_SET.has(order.status)) {
      entry.totalSpentYer += order.totalYer;
      entry.totalSpentSar = roundCurrency2(entry.totalSpentSar + Number(order.totalSarSnapshot));
    }
  }

  const customers = [...byPhone.values()].sort((a, b) => {
    if (a.status === 'PENDING_APPROVAL' && b.status !== 'PENDING_APPROVAL') return -1;
    if (b.status === 'PENDING_APPROVAL' && a.status !== 'PENDING_APPROVAL') return 1;
    if (b.totalSpentYer !== a.totalSpentYer) return b.totalSpentYer - a.totalSpentYer;
    if (b.ordersCount !== a.ordersCount) return b.ordersCount - a.ordersCount;
    const aTime = a.lastOrderAt ?? a.createdAt ?? '';
    const bTime = b.lastOrderAt ?? b.createdAt ?? '';
    return bTime.localeCompare(aTime);
  });

  let registeredCustomersCount = 0;
  let guestBuyersCount = 0;
  for (const customer of customers) {
    if (customer.isRegistered) registeredCustomersCount += 1;
    else guestBuyersCount += 1;
  }

  let repeatCustomersCount = 0;
  for (const count of nonCancelledCountByKey.values()) {
    if (count >= 2) repeatCustomersCount += 1;
  }

  return {
    customers,
    registeredCustomersCount,
    guestBuyersCount,
    pendingUsersCount,
    repeatCustomersCount,
  };
}

/**
 * Merges registered CUSTOMER accounts and legacy guest buyers by normalized phone.
 * Supports case-insensitive name, phone/digits, WhatsApp verification code (WA-XXXXXX), and Telegram username search.
 */
export async function getAdminCustomers(search = ''): Promise<AdminCustomerSummary[]> {
  const { customers } = await buildCustomerDirectoryInternal();
  const trimmed = search.trim();
  if (!trimmed) return customers;

  const queryLower = trimmed.toLowerCase();
  const queryDigits = normalizeDigits(trimmed).replace(/[\s\-().+]/g, '');

  return customers.filter((customer) => {
    if (customer.name.toLowerCase().includes(queryLower)) return true;
    if (customer.phone.toLowerCase().includes(queryLower)) return true;
    if (customer.whatsappVerificationCode?.toLowerCase().includes(queryLower)) return true;
    if (customer.telegramUsername?.toLowerCase().includes(queryLower)) return true;
    if (queryDigits.length > 0) {
      const phoneDigits = normalizeDigits(customer.phone).replace(/[\s\-().+]/g, '');
      if (phoneDigits.includes(queryDigits)) return true;
    }
    return false;
  });
}

/**
 * Computes extended dashboard analytics for the requested trailing UTC day window.
 * `salesSeries` is scoped to `days`; status, category, product, and customer totals are all-time.
 */
export async function getAdminDashboardAnalytics(
  days: DashboardWindowDays,
  confirmedSummary: { count: number; revenueYer: number; revenueSar: number }
): Promise<AdminAnalyticsPayload> {
  const now = new Date();
  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const windowStart = new Date(todayUtc);
  windowStart.setUTCDate(todayUtc.getUTCDate() - (days - 1));

  const seriesMap = new Map<string, SalesSeriesPoint>();
  for (let i = 0; i < days; i += 1) {
    const dayDate = new Date(windowStart);
    dayDate.setUTCDate(windowStart.getUTCDate() + i);
    const key = formatUtcDateKey(dayDate);
    seriesMap.set(key, {
      date: key,
      label: formatUtcLabel(dayDate),
      revenueYer: 0,
      revenueSar: 0,
      ordersCount: 0,
    });
  }

  const [
    customerDirectory,
    statusGroups,
    categoriesCount,
    activeBannersCount,
    windowOrders,
    confirmedItems,
  ] = await Promise.all([
    buildCustomerDirectoryInternal(),
    prisma.order.groupBy({
      by: ['status'],
      _count: { _all: true },
    }),
    prisma.category.count(),
    prisma.banner.count({ where: { isActive: true } }),
    prisma.order.findMany({
      where: { createdAt: { gte: windowStart } },
      select: {
        createdAt: true,
        status: true,
        totalYer: true,
        totalSarSnapshot: true,
      },
    }),
    prisma.orderItem.findMany({
      where: {
        order: { status: { in: [...CONFIRMED_ORDER_STATUSES] } },
      },
      select: {
        productId: true,
        productNameAr: true,
        imageUrl: true,
        quantity: true,
        lineTotalYer: true,
        lineTotalSar: true,
        product: {
          select: {
            category: { select: { id: true, nameAr: true } },
            images: {
              select: { url: true, isPrimary: true, sortOrder: true },
            },
          },
        },
      },
    }),
  ]);

  const statusCountMap = new Map<string, number>();
  for (const group of statusGroups) {
    statusCountMap.set(group.status, group._count._all);
  }
  const ordersByStatus: OrdersByStatusPoint[] = ORDER_STATUSES.map((status) => ({
    status,
    count: statusCountMap.get(status) ?? 0,
  }));
  const cancelledOrdersCount = statusCountMap.get('CANCELLED') ?? 0;

  for (const order of windowOrders) {
    if (order.status === 'CANCELLED') continue;
    const key = formatUtcDateKey(order.createdAt);
    const bucket = seriesMap.get(key);
    if (!bucket) continue;

    bucket.ordersCount += 1;
    if (CONFIRMED_STATUS_SET.has(order.status)) {
      bucket.revenueYer += order.totalYer;
      bucket.revenueSar = roundCurrency2(bucket.revenueSar + Number(order.totalSarSnapshot));
    }
  }

  const categoryTotals = new Map<string, RevenueByCategoryPoint>();
  const productTotals = new Map<string, TopProductPoint>();

  for (const item of confirmedItems) {
    const categoryId = item.product?.category.id ?? 'uncategorized';
    const categoryNameAr = item.product?.category.nameAr ?? 'منتجات أخرى';
    const existingCat = categoryTotals.get(categoryId) ?? {
      categoryId,
      nameAr: categoryNameAr,
      revenueYer: 0,
      revenueSar: 0,
      unitsSold: 0,
    };
    existingCat.revenueYer += item.lineTotalYer;
    existingCat.revenueSar = roundCurrency2(existingCat.revenueSar + Number(item.lineTotalSar));
    existingCat.unitsSold += item.quantity;
    categoryTotals.set(categoryId, existingCat);

    const productKey = item.productId ?? `name:${item.productNameAr}`;
    const sortedProductImages = item.product
      ? [...item.product.images].sort((a, b) => {
          if (a.isPrimary !== b.isPrimary) return a.isPrimary ? -1 : 1;
          return a.sortOrder - b.sortOrder;
        })
      : [];
    const resolvedImage = sortedProductImages[0]?.url ?? item.imageUrl ?? null;

    const existingProd = productTotals.get(productKey) ?? {
      productId: item.productId,
      nameAr: item.productNameAr,
      imageUrl: resolvedImage,
      unitsSold: 0,
      revenueYer: 0,
    };
    if (!existingProd.imageUrl && resolvedImage) {
      existingProd.imageUrl = resolvedImage;
    }
    existingProd.unitsSold += item.quantity;
    existingProd.revenueYer += item.lineTotalYer;
    productTotals.set(productKey, existingProd);
  }

  const revenueByCategory = [...categoryTotals.values()].sort((a, b) => {
    if (b.revenueYer !== a.revenueYer) return b.revenueYer - a.revenueYer;
    return b.unitsSold - a.unitsSold;
  });

  const topProducts = [...productTotals.values()]
    .sort((a, b) => {
      if (b.revenueYer !== a.revenueYer) return b.revenueYer - a.revenueYer;
      return b.unitsSold - a.unitsSold;
    })
    .slice(0, 6);

  const averageOrderValueYer =
    confirmedSummary.count > 0 ? Math.round(confirmedSummary.revenueYer / confirmedSummary.count) : 0;
  const averageOrderValueSar =
    confirmedSummary.count > 0 ? roundCurrency2(confirmedSummary.revenueSar / confirmedSummary.count) : 0;

  return {
    windowDays: days,
    stats: {
      customersCount: customerDirectory.customers.length,
      registeredCustomersCount: customerDirectory.registeredCustomersCount,
      guestBuyersCount: customerDirectory.guestBuyersCount,
      pendingUsersCount: customerDirectory.pendingUsersCount,
      repeatCustomersCount: customerDirectory.repeatCustomersCount,
      averageOrderValueYer,
      averageOrderValueSar,
      cancelledOrdersCount,
      categoriesCount,
      activeBannersCount,
    },
    salesSeries: [...seriesMap.values()],
    ordersByStatus,
    revenueByCategory,
    topProducts,
  };
}
