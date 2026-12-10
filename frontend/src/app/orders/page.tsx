'use client';

/** Mening buyurtmalarim: holatlar, 송장번호 (KR), reys (UZ), to'lov va chekni qayta yuklash. */

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ApiError, appApi, type CheckoutInfo, type DeliveryStatus, type Market, type Order, type PaymentStatus } from '@/lib/api';
import { useTranslation } from '@/hooks/useTranslation';
import { Header } from '@/components/layout/Header';
import { BottomNavigation } from '@/components/layout/BottomNavigation';
import { PaymentDetails } from '@/components/features/PaymentDetails';
import { ReceiptUpload } from '@/components/features/ReceiptUpload';
import { Badge, type BadgeTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { formatDate } from '@/lib/utils';

const PAYMENT_TONES: Record<PaymentStatus, BadgeTone> = {
  pending: 'warn',
  review: 'rose',
  paid: 'success',
  rejected: 'danger',
};

const DELIVERY_TONES: Record<DeliveryStatus, BadgeTone> = {
  new: 'neutral',
  packed: 'rose',
  in_batch: 'rose',
  shipped: 'rose',
  arrived: 'success',
  delivered: 'success',
  handed_over: 'success',
};

const CAN_PAY: PaymentStatus[] = ['pending', 'rejected'];

function OrderCard({
  order,
  requisites,
  onUploaded,
}: {
  order: Order;
  requisites: (market: Market) => Promise<CheckoutInfo>;
  onUploaded: (order: Order) => void;
}) {
  const { t, pick, money } = useTranslation();
  const [open, setOpen] = useState(false);
  const [info, setInfo] = useState<CheckoutInfo | null>(null);
  const itemCount = order.items.reduce((sum, item) => sum + item.quantity, 0);

  useEffect(() => {
    if (open && !info) requisites(order.market).then(setInfo).catch(() => undefined);
  }, [open, info, order.market, requisites]);

  return (
    <article className="flex flex-col gap-3 rounded-3xl bg-surface p-4">
      <header className="flex items-start justify-between gap-3">
        <div>
          <p className="font-semibold">{order.order_number}</p>
          <p className="text-xs text-muted">
            {formatDate(order.created_at)} · {t(`market.${order.market}`)}
          </p>
        </div>
        <p className="text-base font-bold tabular-nums">{money(order.total, order.currency)}</p>
      </header>

      <div className="flex flex-wrap gap-1.5">
        <Badge tone={PAYMENT_TONES[order.payment_status]}>{t(`status.payment.${order.payment_status}`)}</Badge>
        <Badge tone={DELIVERY_TONES[order.delivery_status]}>{t(`status.delivery.${order.delivery_status}`)}</Badge>
      </div>

      <p className="line-clamp-2 text-xs text-ink/80">
        {t('orders.items', { count: itemCount })}: {order.items.map((item) => `${pick(item.product_name)} × ${item.quantity}`).join(', ')}
      </p>

      {order.market === 'KR' && order.tracking_number && (
        <p className="rounded-2xl bg-rose-soft px-3 py-2 text-xs">
          {t('orders.tracking')}: <span className="select-all font-semibold tabular-nums">{order.tracking_number}</span>
        </p>
      )}
      {order.market === 'UZ' && order.batch && (
        <p className="rounded-2xl bg-rose-soft px-3 py-2 text-xs">
          {t('orders.batch', { name: order.batch.name })} · {t('orders.eta', { date: formatDate(order.batch.eta_date) })}
        </p>
      )}
      {order.payment_status === 'rejected' && order.last_payment?.reject_reason && (
        <p className="rounded-2xl bg-danger-soft px-3 py-2 text-xs text-danger">{t('orders.rejected', { reason: order.last_payment.reject_reason })}</p>
      )}

      {CAN_PAY.includes(order.payment_status) &&
        (open ? (
          <div className="flex flex-col gap-3 border-t border-line pt-3">
            {info ? <PaymentDetails requisites={info.requisites} /> : <Skeleton className="h-24 w-full rounded-3xl" />}
            <ReceiptUpload
              orderId={order.id}
              onUploaded={(updated) => {
                setOpen(false);
                onUploaded(updated);
              }}
            />
            <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>
              {t('orders.hidePayment')}
            </Button>
          </div>
        ) : (
          <Button variant="secondary" block onClick={() => setOpen(true)}>
            {t('orders.payNow')}
          </Button>
        ))}
    </article>
  );
}

export default function OrdersPage() {
  const { t, errorText } = useTranslation();
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [infoCache] = useState(() => new Map<Market, Promise<CheckoutInfo>>());

  const load = useCallback(() => {
    setErrorCode(null);
    appApi
      .orders()
      .then((data) => setOrders(data.orders))
      .catch((err: unknown) => setErrorCode(err instanceof ApiError ? err.code : 'generic'));
  }, []);

  useEffect(load, [load]);

  const requisites = useCallback(
    (market: Market) => {
      if (!infoCache.has(market)) infoCache.set(market, appApi.checkoutInfo(market));
      return infoCache.get(market)!;
    },
    [infoCache]
  );

  return (
    <>
      <Header title={t('orders.title')} />
      <main className="flex flex-col gap-3 px-4 pb-28">
        {errorCode ? (
          <div className="flex flex-col items-center gap-3 py-16 text-center">
            <p className="text-sm text-muted">{errorText(errorCode)}</p>
            <Button variant="secondary" onClick={load}>
              {t('common.retry')}
            </Button>
          </div>
        ) : orders === null ? (
          Array.from({ length: 3 }, (_, index) => <Skeleton key={index} className="h-36 w-full rounded-3xl" />)
        ) : orders.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-20 text-center">
            <span className="text-5xl" aria-hidden>
              🧾
            </span>
            <p className="font-serif text-2xl">{t('orders.empty')}</p>
            <p className="text-sm text-muted">{t('orders.emptyHint')}</p>
            <Link href="/">
              <Button variant="secondary">{t('cart.goToCatalog')}</Button>
            </Link>
          </div>
        ) : (
          orders.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              requisites={requisites}
              onUploaded={(updated) => setOrders((previous) => previous?.map((item) => (item.id === updated.id ? updated : item)) ?? null)}
            />
          ))
        )}
      </main>
      <BottomNavigation />
    </>
  );
}
