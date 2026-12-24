import { create } from 'zustand';
import { persist } from 'zustand/middleware';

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

interface CartState {
  items: CartItem[];
  isDrawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  addItem: (item: Omit<CartItem, 'key'>) => void;
  updateQuantity: (key: string, quantity: number) => void;
  removeItem: (key: string) => void;
  clearCart: () => void;
  getSubtotalYer: () => number;
  getTotalCount: () => number;
}

export const useCartStore = create<CartState>()(
  persist(
    (set, get) => ({
      items: [],
      isDrawerOpen: false,
      openDrawer: () => set({ isDrawerOpen: true }),
      closeDrawer: () => set({ isDrawerOpen: false }),
      addItem: (incoming) => {
        const key = `${incoming.productId}:${incoming.variantId ?? 'BASE'}`;
        set((state) => {
          const existing = state.items.find((i) => i.key === key);
          if (existing) {
            const nextQty = Math.min(incoming.maxStock, existing.quantity + incoming.quantity);
            return {
              items: state.items.map((i) =>
                i.key === key
                  ? { ...i, quantity: Math.max(1, nextQty), unitPriceYer: incoming.unitPriceYer, maxStock: incoming.maxStock }
                  : i
              ),
              isDrawerOpen: true,
            };
          }
          return {
            items: [
              ...state.items,
              {
                ...incoming,
                key,
                quantity: Math.min(incoming.maxStock, Math.max(1, incoming.quantity)),
              },
            ],
            isDrawerOpen: true,
          };
        });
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
