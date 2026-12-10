'use client';

/** Katalog: kategoriyalar, qidiruv, brend filtri, lazy-load rasmlar, skeleton va avtomatik "yana yuklash". */

import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, appApi, type Category, type Product } from '@/lib/api';
import { useMarket } from '@/hooks/useMarket';
import { useTranslation } from '@/hooks/useTranslation';
import { Header } from '@/components/layout/Header';
import { BottomNavigation } from '@/components/layout/BottomNavigation';
import { ProductCard } from '@/components/features/ProductCard';
import { ProductCardSkeleton } from '@/components/ui/Skeleton';
import { Button } from '@/components/ui/Button';
import { cn } from '@/lib/utils';

const PAGE_SIZE = 20;

function useDebounced<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delayMs);
    return () => clearTimeout(timer);
  }, [value, delayMs]);
  return debounced;
}

export default function CatalogPage() {
  const { t, pick, errorText } = useTranslation();
  const { market } = useMarket();

  const [categories, setCategories] = useState<Category[]>([]);
  const [brands, setBrands] = useState<string[]>([]);
  const [category, setCategory] = useState('');
  const [brand, setBrand] = useState('');
  const [search, setSearch] = useState('');
  const q = useDebounced(search.trim(), 300);

  const [items, setItems] = useState<Product[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    appApi.categories().then((data) => setCategories(data.categories)).catch(() => undefined);
    appApi.brands().then((data) => setBrands(data.brands)).catch(() => undefined);
  }, []);

  const load = useCallback(
    async (nextPage: number) => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setLoading(true);
      setError(null);
      try {
        const data = await appApi.products(
          { market, category: category || undefined, brand: brand || undefined, q: q || undefined, page: nextPage, limit: PAGE_SIZE },
          controller.signal
        );
        setItems((previous) => (nextPage === 1 ? data.items : [...previous, ...data.items]));
        setPage(nextPage);
        setHasMore(data.has_more);
      } catch (err) {
        if (controller.signal.aborted) return;
        setError(err instanceof ApiError ? err.code : 'generic');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    },
    [market, category, brand, q]
  );

  // Filtr yoki bozor o'zgarsa birinchi sahifadan boshlaymiz
  useEffect(() => {
    void load(1);
    return () => abortRef.current?.abort();
  }, [load]);

  // Ro'yxat oxiriga yetganda keyingi sahifa
  useEffect(() => {
    const sentinel = sentinelRef.current;
    if (!sentinel || !hasMore || loading) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting) void load(page + 1);
    }, { rootMargin: '400px' });
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, loading, page, load]);

  const chip = (active: boolean) =>
    cn(
      'shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition',
      active ? 'bg-rose text-on-rose' : 'bg-surface text-ink'
    );

  return (
    <>
      <Header />
      <main className="flex flex-col gap-3 px-4 pb-28">
        <div className="relative">
          <svg viewBox="0 0 24 24" className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden>
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t('catalog.searchPlaceholder')}
            aria-label={t('catalog.searchPlaceholder')}
            className="h-11 w-full rounded-full border border-line bg-surface pl-10 pr-4 text-sm outline-none focus:border-rose"
          />
        </div>

        <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4">
          <button type="button" className={chip(category === '')} onClick={() => setCategory('')}>
            {t('catalog.allCategories')}
          </button>
          {categories.map((item) => (
            <button key={item.id} type="button" className={chip(category === item.slug)} onClick={() => setCategory(item.slug)}>
              {pick(item.name)}
            </button>
          ))}
        </div>

        {brands.length > 1 && (
          <select
            value={brand}
            onChange={(event) => setBrand(event.target.value)}
            aria-label={t('catalog.allBrands')}
            className="h-10 w-full rounded-full border border-line bg-surface px-4 text-xs font-semibold text-ink outline-none focus:border-rose"
          >
            <option value="">{t('catalog.allBrands')}</option>
            {brands.map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        )}

        {error && items.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-16 text-center">
            <p className="text-sm text-muted">{errorText(error)}</p>
            <Button variant="secondary" onClick={() => void load(1)}>
              {t('common.retry')}
            </Button>
          </div>
        ) : !loading && items.length === 0 ? (
          <div className="flex flex-col items-center gap-1 py-16 text-center">
            <p className="font-serif text-xl">{t('catalog.empty')}</p>
            <p className="text-sm text-muted">{t('catalog.emptyHint')}</p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {items.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
            {loading && Array.from({ length: items.length === 0 ? 6 : 2 }, (_, index) => <ProductCardSkeleton key={`skeleton-${index}`} />)}
          </div>
        )}

        {hasMore && !loading && (
          <div ref={sentinelRef} className="flex justify-center py-4">
            <Button variant="secondary" onClick={() => void load(page + 1)}>
              {t('catalog.loadMore')}
            </Button>
          </div>
        )}
      </main>
      <BottomNavigation />
    </>
  );
}
