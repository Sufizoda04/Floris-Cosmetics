/**
 * Savat: Zustand + persist (localStorage). Har bir bozor uchun ALOHIDA savat.
 * Narx savatda saqlanmaydi: u har doim serverdan (/cart/quote) olinadi.
 * Mahsulot nomi va rasmi faqat ko'rsatish uchun saqlanadi.
 */

import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type { LocalizedText, Market, Product } from '@/lib/api';

export const MAX_QUANTITY = 99;

export interface CartLine {
  productId: number;
  quantity: number;
  name: LocalizedText;
  brand: string;
  image: string | null;
  stock: number;
  addedAt: number;
}

type MarketCart = Record<string, CartLine>;

interface CartState {
  carts: Record<Market, MarketCart>;
  add: (market: Market, product: Product, quantity: number) => void;
  setQuantity: (market: Market, productId: number, quantity: number) => void;
  remove: (market: Market, productId: number) => void;
  clear: (market: Market) => void;
}

const clamp = (quantity: number, stock: number) => Math.max(1, Math.min(quantity, MAX_QUANTITY, Math.max(stock, 1)));

export const useCartStore = create<CartState>()(
  persist(
    (set) => ({
      carts: { KR: {}, UZ: {} },

      add: (market, product, quantity) =>
        set((state) => {
          const cart = state.carts[market];
          const existing = cart[product.id];
          const line: CartLine = {
            productId: product.id,
            quantity: clamp(quantity, product.stock),
            name: product.name,
            brand: product.brand,
            image: product.images[0] ?? null,
            stock: product.stock,
            addedAt: existing?.addedAt ?? Date.now(),
          };
          return { carts: { ...state.carts, [market]: { ...cart, [product.id]: line } } };
        }),

      setQuantity: (market, productId, quantity) =>
        set((state) => {
          const cart = state.carts[market];
          const line = cart[productId];
          if (!line) return state;
          return {
            carts: { ...state.carts, [market]: { ...cart, [productId]: { ...line, quantity: Math.max(1, Math.min(quantity, MAX_QUANTITY)) } } },
          };
        }),

      remove: (market, productId) =>
        set((state) => {
          const { [productId]: _removed, ...rest } = state.carts[market];
          return { carts: { ...state.carts, [market]: rest } };
        }),

      clear: (market) => set((state) => ({ carts: { ...state.carts, [market]: {} } })),
    }),
    {
      name: 'floris-cart',
      version: 1,
      // Serverda (prerender) window yo'q: zustand bunda saqlashni o'tkazib yuboradi
      storage: createJSONStorage(() => window.localStorage),
      partialize: (state) => ({ carts: state.carts }),
    }
  )
);
