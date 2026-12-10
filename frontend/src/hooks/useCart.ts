'use client';

import { useEffect, useMemo, useState } from 'react';
import { useCartStore, type CartLine } from '@/store/cartStore';
import { useMarket } from '@/hooks/useMarket';
import { ApiError, appApi, type CartItemInput, type Product, type Quote } from '@/lib/api';

/** Joriy bozor savati bilan ishlash. */
export function useCart() {
  const { market } = useMarket();
  const cart = useCartStore((state) => state.carts[market]);
  const add = useCartStore((state) => state.add);
  const setQuantity = useCartStore((state) => state.setQuantity);
  const remove = useCartStore((state) => state.remove);
  const clear = useCartStore((state) => state.clear);

  return useMemo(() => {
    const lines: CartLine[] = Object.values(cart).sort((a, b) => a.addedAt - b.addedAt);
    const items: CartItemInput[] = lines.map((line) => ({ product_id: line.productId, quantity: line.quantity }));
    return {
      market,
      lines,
      items,
      count: lines.reduce((sum, line) => sum + line.quantity, 0),
      quantityOf: (productId: number) => cart[productId]?.quantity ?? 0,
      add: (product: Product, quantity: number) => add(market, product, quantity),
      setQuantity: (productId: number, quantity: number) => setQuantity(market, productId, quantity),
      remove: (productId: number) => remove(market, productId),
      clear: () => clear(market),
    };
  }, [cart, market, add, setQuantity, remove, clear]);
}

/** Server hisoblagan savat (narx, yetkazish, og'irlik). Savat o'zgarsa qisqa kechikish bilan qayta hisoblanadi. */
export function useQuote(): { quote: Quote | null; errorCode: string | null } {
  const { market } = useMarket();
  const { items } = useCart();
  const [quote, setQuote] = useState<Quote | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const key = JSON.stringify(items);

  useEffect(() => {
    const parsed = JSON.parse(key) as typeof items;
    if (parsed.length === 0) {
      setQuote(null);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      appApi
        .quote(market, parsed, controller.signal)
        .then((data) => {
          setQuote(data);
          setErrorCode(null);
        })
        .catch((err: unknown) => {
          if (!controller.signal.aborted) setErrorCode(err instanceof ApiError ? err.code : 'generic');
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [market, key]);

  return { quote, errorCode };
}
