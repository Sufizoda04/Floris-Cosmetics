'use client';

/**
 * [Yangi fayl] To'lov rekvizitlari (nusxa olish tugmasi bilan).
 * Checkout'dagi to'lov qadami va "Buyurtmalarim" sahifasida bir xil ishlatiladi.
 */

import { useState } from 'react';
import { useTranslation } from '@/hooks/useTranslation';
import { haptic } from '@/hooks/useTelegram';
import type { Requisites } from '@/lib/api';

function CopyRow({ label, value }: { label: string; value: string }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      haptic('success');
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard ruxsati yo'q: foydalanuvchi matnni qo'lda belgilaydi
    }
  }

  return (
    <div className="flex items-center justify-between gap-3 py-2.5">
      <div className="min-w-0">
        <p className="text-[11px] text-muted">{label}</p>
        <p className="select-all break-all font-semibold tabular-nums">{value}</p>
      </div>
      <button type="button" onClick={() => void copy()} className="shrink-0 rounded-full bg-rose-soft px-3 py-1.5 text-xs font-semibold text-rose">
        {copied ? `✓ ${t('payment.copied')}` : t('payment.copy')}
      </button>
    </div>
  );
}

export function PaymentDetails({ requisites }: { requisites: Requisites }) {
  const { t } = useTranslation();
  const rows = [
    { label: t('payment.card'), value: requisites.card_number },
    { label: t('payment.holder'), value: requisites.holder },
    { label: t('payment.bank'), value: requisites.bank },
  ].filter((row) => row.value.trim() !== '');

  if (rows.length === 0) {
    return <p className="rounded-2xl bg-warn-soft px-4 py-3 text-sm text-warn">{t('payment.requisitesMissing')}</p>;
  }

  return (
    <div className="divide-y divide-line rounded-3xl bg-surface px-4">
      {rows.map((row) => (
        <CopyRow key={row.label} label={row.label} value={row.value} />
      ))}
      {requisites.note.trim() !== '' && <p className="py-2.5 text-xs text-muted">{requisites.note}</p>}
    </div>
  );
}
