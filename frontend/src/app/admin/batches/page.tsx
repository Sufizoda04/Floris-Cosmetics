'use client';

/** Reyslar ro'yxati va yangi reys yaratish (nomi, jo'nash, taxminiy yetib borish). */

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ApiError, adminBatchApi, type AdminBatch } from '@/lib/api';
import { adminError, adminText, formatDate } from '@/lib/utils';
import { StatusBadge } from '@/components/admin/StatusBadge';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Modal } from '@/components/ui/Modal';
import { Skeleton } from '@/components/ui/Skeleton';

const today = () => new Date().toISOString().slice(0, 10);

export default function AdminBatchesPage() {
  const router = useRouter();
  const [batches, setBatches] = useState<AdminBatch[] | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ name: '', departure_date: today(), eta_date: today() });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(() => {
    setErrorCode(null);
    adminBatchApi
      .list()
      .then((data) => setBatches(data.batches))
      .catch((err: unknown) => setErrorCode(err instanceof ApiError ? err.code : 'generic'));
  }, []);

  useEffect(load, [load]);

  async function create() {
    setSaving(true);
    setFormError(null);
    try {
      const batch = await adminBatchApi.create({ ...form, name: form.name.trim() });
      router.push(`/admin/batches/${batch.id}`);
    } catch (err) {
      setFormError(adminError(err instanceof ApiError ? err.code : null));
      setSaving(false);
    }
  }

  return (
    <main className="flex flex-col gap-4 px-4 py-5 md:px-8">
      <header className="flex items-center justify-between gap-3">
        <h1 className="font-serif text-3xl font-semibold">{adminText('batches.title')}</h1>
        <Button onClick={() => setOpen(true)}>{adminText('batches.add')}</Button>
      </header>

      {errorCode ? (
        <div className="flex flex-col items-center gap-3 py-16 text-center">
          <p className="text-sm text-muted">{adminError(errorCode)}</p>
          <Button variant="secondary" onClick={load}>
            {adminText('common.retry')}
          </Button>
        </div>
      ) : batches === null ? (
        <div className="grid gap-3 md:grid-cols-2">
          {Array.from({ length: 4 }, (_, index) => (
            <Skeleton key={index} className="h-28 w-full rounded-3xl" />
          ))}
        </div>
      ) : batches.length === 0 ? (
        <p className="py-16 text-center text-sm text-muted">{adminText('batches.empty')}</p>
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {batches.map((batch) => (
            <li key={batch.id}>
              <Link href={`/admin/batches/${batch.id}`} className="flex flex-col gap-2 rounded-3xl bg-surface p-5 transition hover:shadow-sm">
                <div className="flex items-start justify-between gap-3">
                  <p className="font-serif text-xl font-semibold">{batch.name}</p>
                  <StatusBadge kind="batch" status={batch.status} />
                </div>
                <p className="text-xs text-muted">
                  {adminText('batches.dates', { departure: formatDate(batch.departure_date), eta: formatDate(batch.eta_date) })}
                </p>
                <p className="text-sm font-medium">
                  {adminText('batches.ordersCount', { count: batch.orders_count })} ·{' '}
                  {adminText('batches.kg', { kg: (Math.round(batch.total_weight_g / 10) / 100).toString() })}
                </p>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <Modal
        open={open}
        title={adminText('batches.newTitle')}
        onClose={() => setOpen(false)}
        closeLabel={adminText('common.close')}
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setOpen(false)}>
              {adminText('common.cancel')}
            </Button>
            <Button loading={saving} disabled={!form.name.trim()} onClick={() => void create()}>
              {adminText('batches.create')}
            </Button>
          </div>
        }
      >
        <div className="flex flex-col gap-3">
          <Input
            label={adminText('batches.name')}
            placeholder={adminText('batches.namePlaceholder')}
            value={form.name}
            onChange={(event) => setForm((previous) => ({ ...previous, name: event.target.value }))}
            maxLength={120}
            autoFocus
          />
          <div className="grid grid-cols-2 gap-3">
            <Input
              type="date"
              label={adminText('batches.departure')}
              value={form.departure_date}
              onChange={(event) => setForm((previous) => ({ ...previous, departure_date: event.target.value }))}
            />
            <Input
              type="date"
              label={adminText('batches.eta')}
              value={form.eta_date}
              min={form.departure_date}
              onChange={(event) => setForm((previous) => ({ ...previous, eta_date: event.target.value }))}
            />
          </div>
          {formError && <p className="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{formError}</p>}
        </div>
      </Modal>
    </main>
  );
}
