'use client';

/**
 * Reys sahifasi: holat bosqichlari (collecting -> shipped -> arrived -> distributed),
 * yig'ish ro'yxati, mijozlar ro'yxati, buyurtma qo'shish/olib tashlash, Excel eksport.
 */

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ApiError, adminBatchApi, type AdminBatchDetail, type BatchOrder, type BatchStatus } from '@/lib/api';
import { adminError, adminText, cn, formatDate, formatMoney, pickLocalized } from '@/lib/utils';
import { BatchPickList } from '@/components/admin/BatchPickList';
import { StatusBadge } from '@/components/admin/StatusBadge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Skeleton } from '@/components/ui/Skeleton';

const STEPS: BatchStatus[] = ['collecting', 'shipped', 'arrived', 'distributed'];
const kg = (grams: number) => (Math.round(grams / 10) / 100).toString();
const uzs = (amount: number) => formatMoney(amount, 'UZS', 'uz');

export default function AdminBatchPage() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const router = useRouter();

  const [detail, setDetail] = useState<AdminBatchDetail | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState({ name: '', departure_date: '', eta_date: '' });
  const [pickerOpen, setPickerOpen] = useState(false);
  const [available, setAvailable] = useState<BatchOrder[] | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());

  const load = useCallback(() => {
    adminBatchApi
      .get(id)
      .then(setDetail)
      .catch((err: unknown) => setLoadError(err instanceof ApiError ? err.code : 'generic'));
  }, [id]);

  useEffect(load, [load]);

  async function run(key: string, action: () => Promise<AdminBatchDetail | null>, success?: (result: AdminBatchDetail) => string) {
    setBusy(key);
    setMessage(null);
    try {
      const result = await action();
      if (result) {
        setDetail(result);
        if (success) setMessage({ tone: 'success', text: success(result) });
      }
      return true;
    } catch (err) {
      setMessage({ tone: 'error', text: adminError(err instanceof ApiError ? err.code : null) });
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function openPicker() {
    setPickerOpen(true);
    setSelected(new Set());
    setAvailable(null);
    try {
      setAvailable((await adminBatchApi.availableOrders()).orders);
    } catch (err) {
      setPickerOpen(false);
      setMessage({ tone: 'error', text: adminError(err instanceof ApiError ? err.code : null) });
    }
  }

  async function downloadExcel() {
    if (!detail) return;
    setBusy('export');
    setMessage(null);
    try {
      const blob = await adminBatchApi.exportExcel(id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `reys-${detail.batch.id}-${detail.batch.departure_date}.xlsx`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setMessage({ tone: 'error', text: adminError(err instanceof ApiError ? err.code : null) });
    } finally {
      setBusy(null);
    }
  }

  if (loadError) {
    return (
      <main className="flex flex-col items-center gap-3 px-4 py-20 text-center">
        <p className="text-sm text-muted">{adminError(loadError)}</p>
        <Link href="/admin/batches" className="text-sm font-semibold text-rose">
          ← {adminText('batches.back')}
        </Link>
      </main>
    );
  }

  if (!detail) {
    return (
      <main className="grid gap-4 px-4 py-5 md:px-8 lg:grid-cols-2">
        {Array.from({ length: 3 }, (_, index) => (
          <Skeleton key={index} className="h-48 w-full rounded-3xl" />
        ))}
      </main>
    );
  }

  const { batch, orders, pick_list: pickList, totals } = detail;
  const collecting = batch.status === 'collecting';
  const currentStep = STEPS.indexOf(batch.status);
  const pendingNotifications = orders.filter((order) => order.delivery_status !== 'handed_over').length;

  return (
    <main className="flex flex-col gap-4 px-4 py-5 md:px-8">
      <header className="flex flex-col gap-3">
        <Link href="/admin/batches" className="text-sm font-semibold text-rose">
          ← {adminText('batches.back')}
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="font-serif text-3xl font-semibold">{batch.name}</h1>
              <StatusBadge kind="batch" status={batch.status} />
            </div>
            <p className="mt-1 text-sm text-muted">
              {adminText('batches.dates', { departure: formatDate(batch.departure_date), eta: formatDate(batch.eta_date) })}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" size="sm" loading={busy === 'export'} disabled={orders.length === 0} onClick={() => void downloadExcel()}>
              {adminText('batches.exportExcel')}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setEditForm({ name: batch.name, departure_date: batch.departure_date, eta_date: batch.eta_date });
                setEditOpen(true);
              }}
            >
              {adminText('common.edit')}
            </Button>
            {collecting && orders.length === 0 && (
              <Button
                variant="danger"
                size="sm"
                loading={busy === 'delete'}
                onClick={async () => {
                  const ok = await run('delete', async () => {
                    await adminBatchApi.remove(batch.id);
                    return null;
                  });
                  if (ok) router.push('/admin/batches');
                }}
              >
                {adminText('batches.deleteBatch')}
              </Button>
            )}
          </div>
        </div>
      </header>

      {/* ------------------------------ Holat bosqichlari ------------------------------ */}
      <section className="flex flex-col gap-4 rounded-3xl bg-surface p-5">
        <ol className="grid grid-cols-4 gap-2">
          {STEPS.map((step, index) => (
            <li key={step} className="flex flex-col items-center gap-1.5 text-center">
              <span
                className={cn(
                  'flex h-8 w-8 items-center justify-center rounded-full text-xs font-bold',
                  index < currentStep && 'bg-success-soft text-success',
                  index === currentStep && 'bg-rose text-on-rose',
                  index > currentStep && 'bg-line text-muted'
                )}
              >
                {index < currentStep ? '✓' : index + 1}
              </span>
              <span className={cn('text-[11px] font-medium', index === currentStep ? 'text-ink' : 'text-muted')}>
                {adminText(`status.batch.${step}`)}
              </span>
            </li>
          ))}
        </ol>
        <p className="text-sm text-muted">
          {adminText('batches.totals', { orders: totals.orders, items: totals.items, kg: kg(totals.weight_g), amount: uzs(totals.amount_uzs) })}
        </p>
        {batch.next_status && (
          <Button className="self-start" disabled={orders.length === 0} onClick={() => setConfirmOpen(true)}>
            {adminText(`batches.next.${batch.next_status}`)}
          </Button>
        )}
      </section>

      {message && (
        <p role={message.tone === 'error' ? 'alert' : 'status'} className={cn('rounded-2xl px-4 py-3 text-sm', message.tone === 'error' ? 'bg-danger-soft text-danger' : 'bg-success-soft text-success')}>
          {message.text}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <section className="flex flex-col gap-3 rounded-3xl bg-surface p-5">
          <h2 className="text-sm font-semibold text-muted">{adminText('batches.pickList')}</h2>
          {pickList.length === 0 ? (
            <p className="text-sm text-muted">{adminText('batches.emptyBatch')}</p>
          ) : (
            <BatchPickList rows={pickList} totals={totals} />
          )}
        </section>

        <section className="flex flex-col gap-3 rounded-3xl bg-surface p-5">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-muted">{adminText('batches.orders')}</h2>
            {collecting && (
              <Button size="sm" onClick={() => void openPicker()}>
                {adminText('batches.addOrders')}
              </Button>
            )}
          </div>
          {!collecting && <p className="text-xs text-muted">{adminText('batches.lockedHint')}</p>}
          {orders.length === 0 ? (
            <p className="text-sm text-muted">{adminText('batches.emptyBatch')}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {orders.map((order) => (
                <li key={order.id} className="flex flex-col gap-1 py-3 text-sm">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <Link href={`/admin/orders/${order.id}`} className="font-semibold text-rose">
                        {order.order_number}
                      </Link>{' '}
                      · {order.customer_name} · <span className="whitespace-nowrap text-muted">{order.phone}</span>
                    </div>
                    <StatusBadge kind="delivery" status={order.delivery_status} />
                  </div>
                  <p className="text-xs text-muted">{[order.city, order.address].filter(Boolean).join(', ')}</p>
                  <p className="text-xs">{order.items.map((item) => `${pickLocalized(item.product_name, 'uz')} × ${item.quantity}`).join(', ')}</p>
                  <div className="flex items-center justify-between gap-3 text-xs text-muted">
                    <span>
                      {adminText('batches.kg', { kg: kg(order.total_weight_g) })} · {uzs(order.total)}
                    </span>
                    {collecting && (
                      <button
                        type="button"
                        disabled={busy !== null}
                        onClick={() => void run(`remove-${order.id}`, () => adminBatchApi.removeOrder(batch.id, order.id))}
                        className="font-semibold text-danger hover:underline"
                      >
                        {adminText('batches.remove')}
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* --------------------------- Holatni tasdiqlash --------------------------- */}
      <Modal
        open={confirmOpen}
        title={adminText('batches.confirmTitle')}
        onClose={() => setConfirmOpen(false)}
        closeLabel={adminText('common.close')}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConfirmOpen(false)}>
              {adminText('common.cancel')}
            </Button>
            <Button
              loading={busy === 'advance'}
              onClick={async () => {
                if (!batch.next_status) return;
                const ok = await run('advance', () => adminBatchApi.advance(batch.id, batch.next_status!), (result) =>
                  adminText('batches.statusChanged', { count: result.notified ?? 0 })
                );
                if (ok) setConfirmOpen(false);
              }}
            >
              {adminText('batches.confirm')}
            </Button>
          </div>
        }
      >
        {batch.next_status && (
          <p className="text-sm">
            {adminText('batches.confirmText', { name: batch.name, status: adminText(`status.batch.${batch.next_status}`), count: pendingNotifications })}
          </p>
        )}
      </Modal>

      {/* ---------------------------- Reysni tahrirlash ---------------------------- */}
      <Modal
        open={editOpen}
        title={adminText('batches.editTitle')}
        onClose={() => setEditOpen(false)}
        closeLabel={adminText('common.close')}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setEditOpen(false)}>
              {adminText('common.cancel')}
            </Button>
            <Button
              loading={busy === 'edit'}
              disabled={!editForm.name.trim()}
              onClick={async () => {
                const ok = await run('edit', () => adminBatchApi.update(batch.id, { ...editForm, name: editForm.name.trim() }), () => adminText('common.saved'));
                if (ok) setEditOpen(false);
              }}
            >
              {adminText('common.save')}
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-3">
          <Input label={adminText('batches.name')} value={editForm.name} onChange={(event) => setEditForm((previous) => ({ ...previous, name: event.target.value }))} maxLength={120} />
          <div className="grid grid-cols-2 gap-3">
            <Input
              type="date"
              label={adminText('batches.departure')}
              value={editForm.departure_date}
              onChange={(event) => setEditForm((previous) => ({ ...previous, departure_date: event.target.value }))}
            />
            <Input
              type="date"
              label={adminText('batches.eta')}
              value={editForm.eta_date}
              min={editForm.departure_date}
              onChange={(event) => setEditForm((previous) => ({ ...previous, eta_date: event.target.value }))}
            />
          </div>
        </div>
      </Modal>

      {/* -------------------------- Buyurtma qo'shish -------------------------- */}
      <Modal
        open={pickerOpen}
        title={adminText('batches.addOrdersTitle')}
        onClose={() => setPickerOpen(false)}
        closeLabel={adminText('common.close')}
        size="lg"
        fullScreenOnMobile
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setPickerOpen(false)}>
              {adminText('common.cancel')}
            </Button>
            <Button
              loading={busy === 'add'}
              disabled={selected.size === 0}
              onClick={async () => {
                const count = selected.size;
                const ok = await run('add', () => adminBatchApi.addOrders(batch.id, [...selected]), () => adminText('batches.ordersAdded', { count }));
                if (ok) setPickerOpen(false);
              }}
            >
              {adminText('batches.addSelected', { count: selected.size })}
            </Button>
          </div>
        }
      >
        {available === null ? (
          <Skeleton className="h-32 w-full rounded-2xl" />
        ) : available.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted">{adminText('batches.noAvailable')}</p>
        ) : (
          <div className="flex flex-col gap-2">
            <label className="flex items-center gap-3 px-1 text-sm font-semibold">
              <input
                type="checkbox"
                className="h-5 w-5 accent-[var(--app-rose)]"
                checked={selected.size === available.length}
                onChange={(event) => setSelected(event.target.checked ? new Set(available.map((order) => order.id)) : new Set())}
              />
              {adminText('batches.selectAll')}
            </label>
            <ul className="flex flex-col divide-y divide-line rounded-2xl border border-line">
              {available.map((order) => (
                <li key={order.id}>
                  <label className="flex cursor-pointer items-start gap-3 px-3 py-2.5 text-sm hover:bg-bg">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-5 w-5 accent-[var(--app-rose)]"
                      checked={selected.has(order.id)}
                      onChange={(event) =>
                        setSelected((previous) => {
                          const next = new Set(previous);
                          if (event.target.checked) next.add(order.id);
                          else next.delete(order.id);
                          return next;
                        })
                      }
                    />
                    <span className="min-w-0 flex-1">
                      <span className="font-semibold">{order.order_number}</span> · {order.customer_name} · {order.city}
                      <span className="block text-xs text-muted">
                        {order.items.map((item) => `${pickLocalized(item.product_name, 'uz')} × ${item.quantity}`).join(', ')}
                      </span>
                    </span>
                    <span className="shrink-0 text-right text-xs text-muted">
                      {adminText('batches.kg', { kg: kg(order.total_weight_g) })}
                      <span className="block font-semibold text-ink">{uzs(order.total)}</span>
                    </span>
                  </label>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Modal>
    </main>
  );
}
