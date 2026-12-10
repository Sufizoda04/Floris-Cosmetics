'use client';

/** Dashboard: bugungi buyurtmalar, tasdiq kutayotgan cheklar, ish navbati, qoldiq, (owner) shu oydagi tushum. */

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { ApiError, adminBatchApi, type AdminDashboard } from '@/lib/api';
import { adminError, adminText, cn, formatDateTime, formatMoney } from '@/lib/utils';
import { useAdmin } from '@/providers/AdminProvider';
import { StatusBadge } from '@/components/admin/StatusBadge';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';

function StatCard({ href, label, value, hint, highlight = false }: { href: string; label: string; value: ReactNode; hint?: string; highlight?: boolean }) {
  return (
    <Link
      href={href}
      className={cn('flex flex-col gap-1 rounded-3xl p-5 transition hover:shadow-sm', highlight ? 'bg-rose text-on-rose' : 'bg-surface')}
    >
      <span className={cn('text-xs font-medium', highlight ? 'text-on-rose/80' : 'text-muted')}>{label}</span>
      <span className="text-3xl font-bold tabular-nums">{value}</span>
      {hint && <span className={cn('text-xs', highlight ? 'text-on-rose/80' : 'text-muted')}>{hint}</span>}
    </Link>
  );
}

export default function AdminDashboardPage() {
  const { admin, logout } = useAdmin();
  const [data, setData] = useState<AdminDashboard | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);

  const load = useCallback(() => {
    setErrorCode(null);
    adminBatchApi
      .dashboard()
      .then(setData)
      .catch((err: unknown) => setErrorCode(err instanceof ApiError ? err.code : 'generic'));
  }, []);

  useEffect(load, [load]);

  return (
    <main className="flex flex-col gap-5 px-4 py-5 md:px-8">
      <header className="flex items-start justify-between gap-3">
        <div>
          <h1 className="font-serif text-3xl font-semibold">{adminText('dashboard.title')}</h1>
          <p className="text-sm text-muted">{adminText('dashboard.greeting', { login: admin.login })}</p>
        </div>
        <Button variant="ghost" size="sm" className="md:hidden" onClick={logout}>
          {adminText('common.logout')}
        </Button>
      </header>

      {errorCode ? (
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <p className="text-sm text-muted">{adminError(errorCode)}</p>
          <Button variant="secondary" onClick={load}>
            {adminText('common.retry')}
          </Button>
        </div>
      ) : data === null ? (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 8 }, (_, index) => (
            <Skeleton key={index} className="h-28 w-full rounded-3xl" />
          ))}
        </div>
      ) : (
        <>
          {data.revenue_month && (
            <section className="grid gap-3 rounded-3xl bg-surface p-5 sm:grid-cols-[auto_1fr_1fr] sm:items-center sm:gap-8">
              <div>
                <p className="text-sm font-semibold">{adminText('dashboard.revenue')}</p>
                <p className="text-xs text-muted">{adminText('dashboard.revenueOrders', { count: data.revenue_month.paid_orders })}</p>
              </div>
              <p className="whitespace-nowrap text-2xl font-bold tabular-nums">{formatMoney(data.revenue_month.KRW, 'KRW', 'uz')}</p>
              <p className="whitespace-nowrap text-2xl font-bold tabular-nums">{formatMoney(data.revenue_month.UZS, 'UZS', 'uz')}</p>
            </section>
          )}

          <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard
              href="/admin/orders"
              label={adminText('dashboard.todayOrders')}
              value={data.today.total}
              hint={adminText('dashboard.byMarket', { kr: data.today.KR, uz: data.today.UZ })}
            />
            <StatCard href="/admin/orders?payment_status=review" label={adminText('dashboard.pendingReview')} value={data.pending_review} highlight={data.pending_review > 0} />
            <StatCard href="/admin/orders?payment_status=pending" label={adminText('dashboard.awaitingPayment')} value={data.awaiting_payment} />
            <StatCard href="/admin/orders?market=KR&payment_status=paid" label={adminText('dashboard.toShipKr')} value={data.to_ship_kr} />
            <StatCard href="/admin/batches" label={adminText('dashboard.toBatchUz')} value={data.to_batch_uz} />
            <StatCard href="/admin/batches" label={adminText('dashboard.activeBatches')} value={data.active_batches} />
            <StatCard href="/admin/products" label={adminText('dashboard.lowStock', { limit: data.low_stock_limit })} value={data.low_stock} />
            <StatCard href="/admin/products" label={adminText('dashboard.outOfStock')} value={data.out_of_stock} />
          </section>

          <section className="flex flex-col gap-2 rounded-3xl bg-surface p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-muted">{adminText('dashboard.recent')}</h2>
              <Link href="/admin/orders" className="text-xs font-semibold text-rose">
                {adminText('dashboard.viewAll')}
              </Link>
            </div>
            <ul className="flex flex-col divide-y divide-line">
              {data.recent_orders.map((order) => (
                <li key={order.id}>
                  <Link href={`/admin/orders/${order.id}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm">
                    <span>
                      <span className="font-semibold">{order.order_number}</span> · {order.customer_name}
                      <span className="block text-xs text-muted">
                        {formatDateTime(order.created_at)} · {adminText(`market.${order.market}`)}
                      </span>
                    </span>
                    <span className="flex items-center gap-2">
                      <StatusBadge kind="payment" status={order.payment_status} />
                      <span className="font-semibold tabular-nums">{formatMoney(order.total, order.currency, 'uz')}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </>
      )}
    </main>
  );
}
