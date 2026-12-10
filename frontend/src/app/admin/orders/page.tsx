'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, adminApi, type AdminOrderListItem, type AdminOrderQuery, type DeliveryStatus, type Market, type PaymentStatus } from '@/lib/api';
import { adminError, adminText, cn } from '@/lib/utils';
import { OrdersTable } from '@/components/admin/OrdersTable';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';

const PAGE_SIZE = 30;
const PAYMENT_STATUSES: PaymentStatus[] = ['pending', 'review', 'paid', 'rejected'];
const DELIVERY_STATUSES: DeliveryStatus[] = ['new', 'packed', 'shipped', 'delivered', 'in_batch', 'arrived', 'handed_over'];

const FIELD = 'h-10 rounded-full border border-line bg-surface px-4 text-sm outline-none focus:border-rose';

const EMPTY_FILTERS: AdminOrderQuery = {};

/** Dashboard havolalari: /admin/orders?payment_status=review&market=KR */
function filtersFromUrl(): AdminOrderQuery {
  if (typeof window === 'undefined') return EMPTY_FILTERS;
  const params = new URLSearchParams(window.location.search);
  const pick = <T extends string>(key: string, allowed: readonly T[]): T | undefined => {
    const value = params.get(key);
    return allowed.includes(value as T) ? (value as T) : undefined;
  };
  return {
    market: pick<Market>('market', ['KR', 'UZ']),
    payment_status: pick('payment_status', PAYMENT_STATUSES),
    delivery_status: pick('delivery_status', DELIVERY_STATUSES),
  };
}

export default function AdminOrdersPage() {
  const [filters, setFilters] = useState<AdminOrderQuery>(filtersFromUrl);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: AdminOrderListItem[]; total: number } | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Qidiruv 300 ms kechikish bilan
  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((previous) => ({ ...previous, q: search.trim() || undefined }));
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
      .orders({ ...filters, page, limit: PAGE_SIZE }, controller.signal)
      .then((result) => setData({ items: result.items, total: result.total }))
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setErrorCode(err instanceof ApiError ? err.code : 'generic');
      });
  }, [filters, page]);

  useEffect(() => {
    load();
    return () => abortRef.current?.abort();
  }, [load]);

  const update = <K extends keyof AdminOrderQuery>(key: K, value: AdminOrderQuery[K] | '') => {
    setFilters((previous) => ({ ...previous, [key]: value || undefined }));
    setPage(1);
  };

  const pages = data ? Math.max(1, Math.ceil(data.total / PAGE_SIZE)) : 1;
  const reviewOnly = filters.payment_status === 'review';

  return (
    <main className="flex flex-col gap-4 px-4 py-5 md:px-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-serif text-3xl font-semibold">{adminText('orders.title')}</h1>
        <button
          type="button"
          onClick={() => update('payment_status', reviewOnly ? '' : 'review')}
          className={cn('rounded-full px-4 py-2 text-xs font-semibold transition', reviewOnly ? 'bg-rose text-on-rose' : 'bg-rose-soft text-rose')}
        >
          {adminText('orders.awaitingReview')}
        </button>
      </header>

      <section className="flex flex-wrap gap-2">
        <input
          type="search"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder={adminText('orders.searchPlaceholder')}
          aria-label={adminText('orders.searchPlaceholder')}
          className={cn(FIELD, 'w-full md:w-72')}
        />
        <select value={filters.market ?? ''} onChange={(event) => update('market', event.target.value as Market)} className={FIELD} aria-label={adminText('orders.colMarket')}>
          <option value="">{adminText('market.all')}</option>
          <option value="KR">{adminText('market.KR')}</option>
          <option value="UZ">{adminText('market.UZ')}</option>
        </select>
        <select
          value={filters.payment_status ?? ''}
          onChange={(event) => update('payment_status', event.target.value as PaymentStatus)}
          className={FIELD}
          aria-label={adminText('orders.colPayment')}
        >
          <option value="">{adminText('orders.allPayments')}</option>
          {PAYMENT_STATUSES.map((status) => (
            <option key={status} value={status}>
              {adminText(`status.payment.${status}`)}
            </option>
          ))}
        </select>
        <select
          value={filters.delivery_status ?? ''}
          onChange={(event) => update('delivery_status', event.target.value as DeliveryStatus)}
          className={FIELD}
          aria-label={adminText('orders.colDelivery')}
        >
          <option value="">{adminText('orders.allDeliveries')}</option>
          {DELIVERY_STATUSES.map((status) => (
            <option key={status} value={status}>
              {adminText(`status.delivery.${status}`)}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-1.5 text-xs text-muted">
          {adminText('orders.from')}
          <input type="date" value={filters.from ?? ''} onChange={(event) => update('from', event.target.value)} className={FIELD} />
        </label>
        <label className="flex items-center gap-1.5 text-xs text-muted">
          {adminText('orders.to')}
          <input type="date" value={filters.to ?? ''} onChange={(event) => update('to', event.target.value)} className={FIELD} />
        </label>
        {(Object.values(filters).some(Boolean) || search) && (
          <Button
            variant="ghost"
            size="sm"
            className="h-10"
            onClick={() => {
              setSearch('');
              setFilters(EMPTY_FILTERS);
              setPage(1);
            }}
          >
            {adminText('common.clear')}
          </Button>
        )}
      </section>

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
            <Skeleton key={index} className="h-16 w-full rounded-2xl" />
          ))}
        </div>
      ) : data.items.length === 0 ? (
        <p className="py-16 text-center text-sm text-muted">{adminText('orders.empty')}</p>
      ) : (
        <>
          <OrdersTable orders={data.items} />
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
    </main>
  );
}
