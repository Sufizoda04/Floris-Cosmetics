'use client';

/**
 * Buyurtma sahifasi: mijoz, mahsulotlar, summa va snapshot, cheklar (ko'rish, tasdiqlash, rad etish),
 * yetkazish (KR: holat va 송장번호; UZ: reys ma'lumoti, "Topshirildi").
 */

import { useCallback, useEffect, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { ApiError, adminApi, type AdminOrder, type DeliveryStatus, type StockShortage } from '@/lib/api';
import { adminError, adminText, formatDate, formatDateTime, formatMoney, pickLocalized } from '@/lib/utils';
import { StatusBadge } from '@/components/admin/StatusBadge';
import { Button } from '@/components/ui/Button';
import { Input, Textarea } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Skeleton } from '@/components/ui/Skeleton';

const KR_STATUSES: DeliveryStatus[] = ['new', 'packed', 'shipped', 'delivered'];
const REJECT_PRESETS = ['rejectPresetAmount', 'rejectPresetUnreadable', 'rejectPresetNotFound'];

function Card({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-3xl bg-surface p-5">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-muted">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

function Row({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${strong ? 'border-t border-line pt-2 text-base font-bold' : 'text-sm'}`}>
      <span className={strong ? '' : 'text-muted'}>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}

export default function AdminOrderPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);

  const [order, setOrder] = useState<AdminOrder | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const [receipt, setReceipt] = useState<{ url: string; format: string | null } | null>(null);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [shortages, setShortages] = useState<StockShortage[] | null>(null);
  const [delivery, setDelivery] = useState<{ status: DeliveryStatus; tracking: string }>({ status: 'new', tracking: '' });

  const apply = useCallback((next: AdminOrder) => {
    setOrder(next);
    setDelivery({ status: next.delivery_status, tracking: next.tracking_number ?? '' });
  }, []);

  useEffect(() => {
    adminApi
      .order(id)
      .then(apply)
      .catch((err: unknown) => setLoadError(err instanceof ApiError ? err.code : 'generic'));
  }, [id, apply]);

  async function run(key: string, action: () => Promise<AdminOrder>, successNotice: string) {
    setBusy(key);
    setActionError(null);
    setNotice(null);
    try {
      apply(await action());
      setNotice(successNotice);
      return true;
    } catch (err) {
      if (err instanceof ApiError && err.code === 'STOCK_SHORTAGE') {
        setShortages((err.details as { shortages?: StockShortage[] } | undefined)?.shortages ?? []);
      } else {
        setActionError(adminError(err instanceof ApiError ? err.code : null));
      }
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function openReceipt(paymentId: number) {
    setActionError(null);
    try {
      setReceipt(await adminApi.receiptUrl(paymentId));
    } catch (err) {
      setActionError(adminError(err instanceof ApiError ? err.code : null));
    }
  }

  if (loadError) {
    return (
      <main className="flex flex-col items-center gap-3 px-4 py-20 text-center">
        <p className="text-sm text-muted">{adminError(loadError)}</p>
        <Link href="/admin/orders" className="text-sm font-semibold text-rose">
          ← {adminText('order.back')}
        </Link>
      </main>
    );
  }

  if (!order) {
    return (
      <main className="grid gap-4 px-4 py-5 md:grid-cols-2 md:px-8">
        {Array.from({ length: 4 }, (_, index) => (
          <Skeleton key={index} className="h-48 w-full rounded-3xl" />
        ))}
      </main>
    );
  }

  const money = (amount: number | null, currency = order.currency) => formatMoney(amount ?? 0, currency, 'uz');
  const canApprove = order.payment_status !== 'paid';
  const canReject = order.payment_status === 'review';
  const isPaid = order.payment_status === 'paid';
  const deliveryChanged = delivery.status !== order.delivery_status || delivery.tracking !== (order.tracking_number ?? '');
  const snapshot = order.snapshot;

  return (
    <main className="flex flex-col gap-4 px-4 py-5 md:px-8">
      <header className="flex flex-col gap-2">
        <Link href="/admin/orders" className="text-sm font-semibold text-rose">
          ← {adminText('order.back')}
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="font-serif text-3xl font-semibold">{order.order_number}</h1>
          <StatusBadge kind="payment" status={order.payment_status} />
          <StatusBadge kind="delivery" status={order.delivery_status} />
        </div>
        <p className="text-sm text-muted">
          {formatDateTime(order.created_at)} · {adminText(`market.${order.market}`)}
        </p>
      </header>

      {notice && (
        <p role="status" className="rounded-2xl bg-success-soft px-4 py-3 text-sm text-success">
          ✓ {notice}
        </p>
      )}
      {actionError && (
        <p role="alert" className="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">
          {actionError}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card title={adminText('order.customer')}>
          <div className="flex flex-col gap-1 text-sm">
            <p className="text-base font-semibold">{order.customer_name}</p>
            <a href={`tel:${order.phone.replace(/[^\d+]/g, '')}`} className="w-fit font-medium text-rose">
              {order.phone}
            </a>
            {order.user && (
              <p className="text-muted">
                {adminText('order.telegram')}: {order.user.username ? `@${order.user.username}` : order.user.first_name} ·{' '}
                {adminText('order.language', { lang: adminText(`languages.${order.user.language ?? 'uz'}`) })}
              </p>
            )}
            {order.user?.username && (
              <a href={`https://t.me/${order.user.username}`} target="_blank" rel="noreferrer" className="w-fit text-xs font-semibold text-rose">
                {adminText('order.openTelegram')} ↗
              </a>
            )}
          </div>
          <div className="border-t border-line pt-3 text-sm">
            <p className="text-xs text-muted">{adminText('order.address')}</p>
            <p className="whitespace-pre-line">{[order.city, order.address].filter(Boolean).join(', ')}</p>
            {order.comment && (
              <>
                <p className="mt-2 text-xs text-muted">{adminText('order.comment')}</p>
                <p className="whitespace-pre-line">{order.comment}</p>
              </>
            )}
          </div>
        </Card>

        <Card title={adminText('order.items')}>
          <ul className="flex flex-col gap-2">
            {order.items.map((item, index) => (
              <li key={`${item.product_id ?? 'x'}-${index}`} className="flex justify-between gap-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium">{pickLocalized(item.product_name, 'uz')}</p>
                  <p className="text-xs text-muted">
                    {item.brand} · {item.quantity} × {money(item.unit_price)}
                    {order.market === 'UZ' && ` · ${adminText('order.itemKrw', { price: money(item.price_krw, 'KRW') })}`}
                  </p>
                </div>
                <span className="shrink-0 font-semibold tabular-nums">{money(item.line_total)}</span>
              </li>
            ))}
          </ul>
          <div className="flex flex-col gap-1.5 border-t border-line pt-3">
            <Row label={adminText('order.subtotal')} value={money(order.subtotal)} />
            {order.market === 'KR' && (
              <Row label={adminText('order.deliveryFee')} value={order.delivery_fee === 0 ? adminText('order.free') : money(order.delivery_fee)} />
            )}
            <Row label={adminText('order.weight')} value={adminText('common.grams', { weight: order.total_weight_g })} />
            <Row label={adminText('order.total')} value={money(order.total)} strong />
          </div>
          <p className="text-xs text-muted">
            {adminText('order.snapshot')}:{' '}
            {order.market === 'UZ'
              ? [
                  adminText('order.fx', { rate: ((snapshot.fx_krw_uzs_x10000 ?? 0) / 10000).toString() }),
                  adminText('order.cargo', { price: money(snapshot.cargo_1kg_uzs, 'UZS') }),
                  adminText('order.markup', { pct: ((snapshot.markup_pct_x100 ?? 0) / 100).toString() }),
                ].join(' · ')
              : adminText('order.tekpe', { fee: money(snapshot.tekpe_fee_krw, 'KRW'), threshold: money(snapshot.tekpe_free_threshold_krw, 'KRW') })}
          </p>
        </Card>

        <Card title={adminText('order.payment')}>
          {order.paid_at && <p className="text-sm text-success">{adminText('order.paidAt', { date: formatDateTime(order.paid_at) })}</p>}
          {order.payments.length === 0 ? (
            <p className="text-sm text-muted">{adminText('order.noReceipts')}</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {order.payments.map((payment) => (
                <li key={payment.id} className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-bg px-3 py-2.5 text-sm">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <StatusBadge kind="receipt" status={payment.status} />
                      <span className="text-xs text-muted">{adminText('order.receiptAt', { date: formatDateTime(payment.created_at) })}</span>
                    </div>
                    {payment.reviewed_by && (
                      <p className="mt-1 text-xs text-muted">
                        {adminText('order.reviewedBy', { admin: payment.reviewed_by, date: formatDateTime(payment.reviewed_at) })}
                      </p>
                    )}
                    {payment.reject_reason && <p className="mt-1 text-xs text-danger">{payment.reject_reason}</p>}
                  </div>
                  <Button size="sm" variant="secondary" onClick={() => void openReceipt(payment.id)}>
                    {adminText('order.viewReceipt')}
                  </Button>
                </li>
              ))}
            </ul>
          )}
          {(canApprove || canReject) && (
            <div className="flex flex-wrap gap-2 border-t border-line pt-3">
              {canApprove && (
                <Button
                  loading={busy === 'approve'}
                  onClick={() => void run('approve', () => adminApi.approvePayment(order.id), adminText('order.approvedToast'))}
                >
                  ✓ {adminText('order.approve')}
                </Button>
              )}
              {canReject && (
                <Button variant="danger" onClick={() => setRejectOpen(true)}>
                  {adminText('order.reject')}
                </Button>
              )}
            </div>
          )}
        </Card>

        <Card title={adminText('order.delivery')}>
          {order.market === 'KR' ? (
            <div className="flex flex-col gap-3">
              {!isPaid && <p className="text-xs text-warn">{adminText('order.payFirst')}</p>}
              <label className="flex flex-col gap-1.5">
                <span className="px-1 text-xs font-medium text-muted">{adminText('order.deliveryStatus')}</span>
                <select
                  value={delivery.status}
                  disabled={!isPaid}
                  onChange={(event) => setDelivery((previous) => ({ ...previous, status: event.target.value as DeliveryStatus }))}
                  className="h-12 rounded-2xl border border-line bg-surface px-4 text-[15px] outline-none focus:border-rose disabled:opacity-50"
                >
                  {KR_STATUSES.map((status) => (
                    <option key={status} value={status}>
                      {adminText(`status.delivery.${status}`)}
                    </option>
                  ))}
                </select>
              </label>
              <Input
                label={adminText('order.tracking')}
                value={delivery.tracking}
                placeholder={adminText('order.trackingPlaceholder')}
                onChange={(event) => setDelivery((previous) => ({ ...previous, tracking: event.target.value }))}
              />
              <p className="text-xs text-muted">{adminText('order.shippedHint')}</p>
              <Button
                className="self-start"
                disabled={!deliveryChanged}
                loading={busy === 'delivery'}
                onClick={() =>
                  void run(
                    'delivery',
                    () =>
                      adminApi.updateDelivery(order.id, {
                        ...(delivery.status !== order.delivery_status ? { delivery_status: delivery.status } : {}),
                        ...(delivery.tracking !== (order.tracking_number ?? '') ? { tracking_number: delivery.tracking.trim() } : {}),
                      }),
                    adminText('order.deliverySaved')
                  )
                }
              >
                {adminText('common.save')}
              </Button>
            </div>
          ) : (
            <div className="flex flex-col gap-3 text-sm">
              <p>
                {order.batch
                  ? adminText('order.batchInfo', {
                      name: order.batch.name,
                      departure: formatDate(order.batch.departure_date),
                      eta: formatDate(order.batch.eta_date),
                    })
                  : adminText('order.noBatch')}
              </p>
              <Link href="/admin/batches" className="w-fit text-xs font-semibold text-rose">
                {adminText('order.openBatches')} →
              </Link>
              {order.delivery_status === 'arrived' && (
                <Button
                  className="self-start"
                  loading={busy === 'handover'}
                  onClick={() => void run('handover', () => adminApi.updateDelivery(order.id, { delivery_status: 'handed_over' }), adminText('order.deliverySaved'))}
                >
                  ✓ {adminText('order.handOver')}
                </Button>
              )}
            </div>
          )}
        </Card>
      </div>

      <Modal open={receipt !== null} title={adminText('order.receiptTitle')} onClose={() => setReceipt(null)} closeLabel={adminText('common.close')} size="lg">
        {receipt &&
          (receipt.format === 'pdf' ? (
            <a href={receipt.url} target="_blank" rel="noreferrer" className="font-semibold text-rose">
              {adminText('order.openPdf')} ↗
            </a>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={receipt.url} alt={adminText('order.receiptTitle')} className="mx-auto max-h-[70dvh] rounded-2xl object-contain" />
          ))}
      </Modal>

      <Modal
        open={rejectOpen}
        title={adminText('order.rejectTitle')}
        onClose={() => setRejectOpen(false)}
        closeLabel={adminText('common.close')}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setRejectOpen(false)}>
              {adminText('common.cancel')}
            </Button>
            <Button
              variant="danger"
              disabled={reason.trim().length < 3}
              loading={busy === 'reject'}
              onClick={async () => {
                const ok = await run('reject', () => adminApi.rejectPayment(order.id, reason.trim()), adminText('order.rejectedToast'));
                if (ok) {
                  setRejectOpen(false);
                  setReason('');
                }
              }}
            >
              {adminText('order.confirmReject')}
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2">
            {REJECT_PRESETS.map((key) => (
              <button key={key} type="button" onClick={() => setReason(adminText(`order.${key}`))} className="rounded-full bg-rose-soft px-3 py-1.5 text-xs font-medium text-rose">
                {adminText(`order.${key}`)}
              </button>
            ))}
          </div>
          <Textarea label={adminText('order.rejectReason')} value={reason} onChange={(event) => setReason(event.target.value)} rows={3} maxLength={500} />
        </div>
      </Modal>

      <Modal
        open={shortages !== null}
        title={adminText('order.shortageTitle')}
        onClose={() => setShortages(null)}
        closeLabel={adminText('common.close')}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setShortages(null)}>
              {adminText('common.cancel')}
            </Button>
            <Button
              loading={busy === 'force'}
              onClick={async () => {
                const ok = await run('force', () => adminApi.approvePayment(order.id, true), adminText('order.approvedToast'));
                if (ok) setShortages(null);
              }}
            >
              {adminText('order.forceApprove')}
            </Button>
          </div>
        }
      >
        <p className="mb-3 text-sm">{adminText('order.shortageText')}</p>
        <ul className="flex flex-col gap-1 text-sm">
          {(shortages ?? []).map((item) => (
            <li key={item.product_id} className="rounded-2xl bg-warn-soft px-3 py-2 text-warn">
              {adminText('order.shortageRow', { name: pickLocalized(item.name, 'uz'), requested: item.requested, available: item.available })}
            </li>
          ))}
        </ul>
      </Modal>
    </main>
  );
}
