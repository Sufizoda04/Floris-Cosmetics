'use client';

/** Mahsulotlar: qidiruv, holat filtri, inline narx/qoldiq tahriri, yashirish/ko'rsatish, tezkor qo'shish. */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, adminApi, type AdminCategory, type AdminProduct, type AdminProductStatus } from '@/lib/api';
import { adminError, adminText, cn, formatMoney, pickLocalized } from '@/lib/utils';
import { useAdmin } from '@/providers/AdminProvider';
import { ProductQuickForm } from '@/components/admin/ProductQuickForm';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';

const PAGE_SIZE = 50;
const FILTERS: Array<{ value: AdminProductStatus; key: string }> = [
  { value: 'all', key: 'filterAll' },
  { value: 'active', key: 'filterActive' },
  { value: 'hidden', key: 'filterHidden' },
  { value: 'out_of_stock', key: 'filterOutOfStock' },
];

/** Inline son maydoni: o'zgarsa fokusdan chiqqanda yoki Enter bosilganda saqlanadi. */
function InlineNumber({ value, label, onSave }: { value: number; label: string; onSave: (next: number) => Promise<void> }) {
  const [draft, setDraft] = useState(String(value));
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');

  useEffect(() => setDraft(String(value)), [value]);

  async function commit() {
    const next = Number(draft);
    if (!/^\d{1,10}$/.test(draft) || next === value) {
      setDraft(String(value));
      return;
    }
    setState('saving');
    try {
      await onSave(next);
      setState('saved');
      setTimeout(() => setState('idle'), 1200);
    } catch {
      setState('error');
      setDraft(String(value));
    }
  }

  return (
    <label className="flex flex-col gap-0.5">
      <span className="text-[10px] font-medium text-muted">{label}</span>
      <span className="relative">
        <input
          value={draft}
          inputMode="numeric"
          onChange={(event) => setDraft(event.target.value.replace(/\D/g, ''))}
          onBlur={() => void commit()}
          onKeyDown={(event) => event.key === 'Enter' && event.currentTarget.blur()}
          className={cn(
            'h-9 w-full rounded-xl border bg-bg px-2.5 text-sm font-semibold tabular-nums outline-none focus:border-rose',
            state === 'error' ? 'border-danger' : 'border-line'
          )}
        />
        {state === 'saving' && <span className="absolute right-2 top-2.5 h-4 w-4 animate-spin rounded-full border-2 border-rose border-t-transparent" />}
        {state === 'saved' && <span className="absolute right-2 top-1.5 text-success">✓</span>}
      </span>
    </label>
  );
}

function ProductRow({ product, onChange, onEdit }: { product: AdminProduct; onChange: (product: AdminProduct) => void; onEdit: () => void }) {
  const [toggling, setToggling] = useState(false);
  const save = async (patch: Parameters<typeof adminApi.updateProduct>[1]) => onChange(await adminApi.updateProduct(product.id, patch));

  return (
    <li className={cn('flex flex-col gap-3 rounded-3xl bg-surface p-3 xl:flex-row xl:items-center', !product.is_active && 'opacity-70')}>
      <button type="button" onClick={onEdit} className="flex min-w-0 flex-1 items-center gap-3 text-left">
        <span className="h-16 w-16 shrink-0 overflow-hidden rounded-2xl bg-rose-soft">
          {product.images[0] && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={product.images[0].url} alt="" loading="lazy" className="h-full w-full object-cover" />
          )}
        </span>
        <span className="min-w-0 overflow-hidden">
          <span className="block text-[10px] font-semibold uppercase tracking-wider text-rose">{product.brand}</span>
          <span className="block truncate text-sm font-medium">{pickLocalized(product.name, 'uz')}</span>
          <span className="block text-xs text-muted">
            {product.category ? pickLocalized(product.category.name, 'uz') : adminText('products.noCategory')}
            {product.stock === 0 && <span className="ml-2 font-semibold text-danger">· {adminText('products.outOfStock')}</span>}
          </span>
        </span>
      </button>

      <div className="grid grid-cols-[1fr_1fr_1.3fr_auto] items-end gap-2 xl:w-[26rem] xl:shrink-0">
        <InlineNumber label={adminText('products.priceKrw')} value={product.price_krw} onSave={(price) => save({ price_krw: price })} />
        <InlineNumber label={adminText('products.stock')} value={product.stock} onSave={(stock) => save({ stock })} />
        <div className="flex flex-col gap-0.5">
          <span className="text-[10px] font-medium text-muted">
            {adminText('products.uzPrice')} · {adminText(product.price_mode === 'auto' ? 'products.modeAuto' : 'products.modeManual')}
          </span>
          <span className="h-9 truncate py-2 text-sm font-semibold tabular-nums">
            {product.uz_price !== null ? formatMoney(product.uz_price, 'UZS', 'uz') : adminText('common.dash')}
          </span>
        </div>
        <label className="flex flex-col items-center gap-0.5" title={adminText('products.visible')}>
          <span className="sr-only">{adminText('products.visible')}</span>
          <button
            type="button"
            role="switch"
            aria-checked={product.is_active}
            aria-label={adminText('products.visible')}
            disabled={toggling}
            onClick={async () => {
              setToggling(true);
              try {
                await save({ is_active: !product.is_active });
              } finally {
                setToggling(false);
              }
            }}
            className={cn('relative mb-1.5 h-6 w-11 rounded-full transition', product.is_active ? 'bg-rose' : 'bg-line')}
          >
            <span className={cn('absolute top-0.5 h-5 w-5 rounded-full bg-surface shadow transition-all', product.is_active ? 'left-5.5' : 'left-0.5')} />
          </button>
        </label>
      </div>
    </li>
  );
}

export default function AdminProductsPage() {
  const { features } = useAdmin();
  const [status, setStatus] = useState<AdminProductStatus>('all');
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: AdminProduct[]; total: number } | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [editing, setEditing] = useState<AdminProduct | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [notice, setNotice] = useState<{ tone: 'success' | 'warn'; text: string } | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setQ(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [search]);

  const load = useCallback(() => {
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    setErrorCode(null);
    adminApi
      .products({ q: q || undefined, status, page, limit: PAGE_SIZE }, controller.signal)
      .then((result) => setData({ items: result.items, total: result.total }))
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setErrorCode(err instanceof ApiError ? err.code : 'generic');
      });
  }, [q, status, page]);

  useEffect(() => {
    load();
    return () => abortRef.current?.abort();
  }, [load]);

  useEffect(() => {
    adminApi.categories().then((result) => setCategories(result.categories)).catch(() => undefined);
  }, []);

  const brands = useMemo(() => [...new Set((data?.items ?? []).map((product) => product.brand))].sort(), [data]);

  const replace = useCallback((product: AdminProduct) => {
    setData((previous) => {
      if (!previous) return previous;
      const exists = previous.items.some((item) => item.id === product.id);
      return exists
        ? { ...previous, items: previous.items.map((item) => (item.id === product.id ? product : item)) }
        : { items: [product, ...previous.items], total: previous.total + 1 };
    });
  }, []);

  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;

  return (
    <main className="flex flex-col gap-4 px-4 py-5 md:px-8">
      <header className="flex items-center justify-between gap-3">
        <h1 className="font-serif text-3xl font-semibold">{adminText('products.title')}</h1>
        <Button
          onClick={() => {
            setEditing(null);
            setFormOpen(true);
          }}
        >
          + {adminText('products.add')}
        </Button>
      </header>

      <section className="flex flex-col gap-2 md:flex-row md:items-center">
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={adminText('products.searchPlaceholder')}
          aria-label={adminText('products.searchPlaceholder')}
          className="h-10 w-full rounded-full border border-line bg-surface px-4 text-sm outline-none focus:border-rose md:w-72"
        />
        <div className="no-scrollbar flex gap-2 overflow-x-auto">
          {FILTERS.map((filter) => (
            <button
              key={filter.value}
              type="button"
              onClick={() => {
                setStatus(filter.value);
                setPage(1);
              }}
              className={cn(
                'shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition',
                status === filter.value ? 'bg-rose text-on-rose' : 'bg-surface text-ink'
              )}
            >
              {adminText(`products.${filter.key}`)}
            </button>
          ))}
        </div>
      </section>

      {notice && (
        <p role="status" className={cn('rounded-2xl px-4 py-3 text-sm', notice.tone === 'success' ? 'bg-success-soft text-success' : 'bg-warn-soft text-warn')}>
          {notice.text}
        </p>
      )}

      {errorCode ? (
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <p className="text-sm text-muted">{adminError(errorCode)}</p>
          <Button variant="secondary" onClick={load}>
            {adminText('common.retry')}
          </Button>
        </div>
      ) : data === null ? (
        <div className="flex flex-col gap-2">
          {Array.from({ length: 6 }, (_, index) => (
            <Skeleton key={index} className="h-20 w-full rounded-3xl" />
          ))}
        </div>
      ) : data.items.length === 0 ? (
        <p className="py-16 text-center text-sm text-muted">{adminText('products.empty')}</p>
      ) : (
        <>
          <ul className="flex flex-col gap-2">
            {data.items.map((product) => (
              <ProductRow
                key={product.id}
                product={product}
                onChange={replace}
                onEdit={() => {
                  setEditing(product);
                  setFormOpen(true);
                }}
              />
            ))}
          </ul>
          <footer className="flex items-center justify-between text-sm text-muted">
            <span>{adminText('common.total', { count: data.total })}</span>
            {pages > 1 && (
              <div className="flex items-center gap-2">
                <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                  {adminText('common.prev')}
                </Button>
                <span>{adminText('common.pageOf', { page, pages })}</span>
                <Button size="sm" variant="secondary" disabled={page >= pages} onClick={() => setPage(page + 1)}>
                  {adminText('common.next')}
                </Button>
              </div>
            )}
          </footer>
        </>
      )}

      <ProductQuickForm
        open={formOpen}
        product={editing}
        categories={categories}
        brands={brands}
        features={features}
        onClose={() => setFormOpen(false)}
        onCategoryCreated={(category) => setCategories((previous) => [...previous, category])}
        onSaved={(product, { closeForm, warning }) => {
          replace(product);
          setEditing(product);
          if (closeForm) {
            setFormOpen(false);
            setNotice(warning ? { tone: 'warn', text: warning } : { tone: 'success', text: adminText('common.saved') });
          }
        }}
      />
    </main>
  );
}
