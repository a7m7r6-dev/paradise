import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { apiFetch, type CartValidatedItemDTO } from '../lib/api';

export interface CartItem {
  key: string; // `${productId}:${variantId ?? 'BASE'}`
  productId: string;
  variantId: string | null;
  slug: string;
  nameAr: string;
  variantLabelAr: string | null;
  imageUrl: string | null;
  unitPriceYer: number;
  maxStock: number;
  quantity: number;
}

export interface AddItemResult {
  added: number;
  reachedMaxStock: boolean;
}

export interface SyncCartResult {
  removedCount: number;
  adjustedCount: number;
  priceChangedCount: number;
}

interface CartState {
  items: CartItem[];
  isDrawerOpen: boolean;
  isSyncing: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  addItem: (item: Omit<CartItem, 'key'>) => AddItemResult;
  updateQuantity: (key: string, quantity: number) => void;
  removeItem: (key: string) => void;
  clearCart: () => void;
  syncWithServer: () => Promise<SyncCartResult>;
  getSubtotalYer: () => number;
  getTotalCount: () => number;
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      isDrawerOpen: false,
      isSyncing: false,
      openDrawer: () => set({ isDrawerOpen: true }),
      closeDrawer: () => set({ isDrawerOpen: false }),
      addItem: (incoming) => {
        const key = `${incoming.productId}:${incoming.variantId ?? 'BASE'}`;
        if (incoming.maxStock <= 0) {
          return { added: 0, reachedMaxStock: true };
        }
        const state = get();
        const existing = state.items.find((i) => i.key === key);
        if (existing) {
          const allowedQty = Math.min(incoming.maxStock, existing.quantity + incoming.quantity);
          const added = Math.max(0, allowedQty - existing.quantity);
          set({
            items: state.items.map((i) =>
              i.key === key
                ? {
                    ...i,
                    quantity: Math.max(1, allowedQty),
                    unitPriceYer: incoming.unitPriceYer,
                    maxStock: incoming.maxStock,
                    imageUrl: incoming.imageUrl ?? i.imageUrl,
                  }
                : i
            ),
            isDrawerOpen: true,
          });
          return { added, reachedMaxStock: added === 0 };
        }

        const clamped = Math.min(incoming.maxStock, Math.max(1, incoming.quantity));
        set({
          items: [
            ...state.items,
            {
              ...incoming,
              key,
              quantity: clamped,
            },
          ],
          isDrawerOpen: true,
        });
        return { added: clamped, reachedMaxStock: clamped < incoming.quantity };
      },
      updateQuantity: (key, quantity) =>
        set((state) => {
          if (quantity <= 0) {
            return { items: state.items.filter((i) => i.key !== key) };
          }
          return {
            items: state.items.map((i) =>
              i.key === key ? { ...i, quantity: Math.min(i.maxStock, quantity) } : i
            ),
          };
        }),
      removeItem: (key) =>
        set((state) => ({
          items: state.items.filter((i) => i.key !== key),
        })),
      clearCart: () => set({ items: [] }),
      syncWithServer: async () => {
        const currentItems = get().items;
        if (currentItems.length === 0) {
          return { removedCount: 0, adjustedCount: 0, priceChangedCount: 0 };
        }
        set({ isSyncing: true });
        try {
          const res = await apiFetch<{ items: CartValidatedItemDTO[] }>('/api/cart/validate', {
            method: 'POST',
            body: JSON.stringify({
              items: currentItems.map((i) => ({
                productId: i.productId,
                variantId: i.variantId,
              })),
            }),
          });
          const byKey = new Map<string, CartValidatedItemDTO>();
          for (const v of res.items) {
            byKey.set(`${v.productId}:${v.variantId ?? 'BASE'}`, v);
          }

          let removedCount = 0;
          let adjustedCount = 0;
          let priceChangedCount = 0;
          const nextItems: CartItem[] = [];

          for (const item of currentItems) {
            const latest = byKey.get(item.key);
            if (!latest || !latest.isAvailable || latest.maxStock <= 0) {
              removedCount += 1;
              continue;
            }
            const nextQty = Math.min(item.quantity, latest.maxStock);
            if (nextQty !== item.quantity) adjustedCount += 1;
            if (latest.unitPriceYer !== item.unitPriceYer) priceChangedCount += 1;
            nextItems.push({
              ...item,
              slug: latest.slug ?? item.slug,
              nameAr: latest.nameAr ?? item.nameAr,
              variantLabelAr: latest.variantLabelAr !== undefined ? latest.variantLabelAr : item.variantLabelAr,
              imageUrl: latest.imageUrl !== undefined ? latest.imageUrl : item.imageUrl,
              unitPriceYer: latest.unitPriceYer,
              maxStock: latest.maxStock,
              quantity: nextQty,
            });
          }

          set({ items: nextItems });
          return { removedCount, adjustedCount, priceChangedCount };
        } catch {
          return { removedCount: 0, adjustedCount: 0, priceChangedCount: 0 };
        } finally {
          set({ isSyncing: false });
        }
      },
      getSubtotalYer: () =>
        get().items.reduce((sum, item) => sum + item.unitPriceYer * item.quantity, 0),
      getTotalCount: () => get().items.reduce((sum, item) => sum + item.quantity, 0),
    }),
    {
      name: 'paradise-cart-v1',
      partialize: (state) => ({ items: state.items }),
    }
  )
);
