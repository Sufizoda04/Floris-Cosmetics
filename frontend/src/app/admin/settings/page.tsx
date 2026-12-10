'use client';

/**
 * Sozlamalar (faqat owner): KRW -> UZS kursi, 1 kg kargo, ustama %, 택배 narxi va chegarasi,
 * har bozor uchun rekvizitlar, bildirishnoma oladigan admin Telegram ID'lari.
 */

import { useEffect, useState, type ReactNode } from 'react';
import { ApiError, adminBatchApi, type AdminSettings, type Requisites } from '@/lib/api';
import { adminError, adminText, cn, formatMoney } from '@/lib/utils';
import { useAdmin } from '@/providers/AdminProvider';
import { Button } from '@/components/ui/Button';
import { Input, Textarea } from '@/components/ui/Input';
import { Skeleton } from '@/components/ui/Skeleton';

interface FormState {
  fx_krw_uzs: string;
  cargo_1kg_uzs: string;
  markup_pct: string;
  tekpe_fee_krw: string;
  tekpe_free_threshold_krw: string;
  requisites_kr: Requisites;
  requisites_uz: Requisites;
  admin_telegram_ids: string;
}

const INTEGER_FIELDS = ['cargo_1kg_uzs', 'tekpe_fee_krw', 'tekpe_free_threshold_krw'] as const;
type IntegerField = (typeof INTEGER_FIELDS)[number];

function toForm(settings: AdminSettings): FormState {
  return {
    fx_krw_uzs: settings.fx_krw_uzs,
    cargo_1kg_uzs: settings.cargo_1kg_uzs?.toString() ?? '',
    markup_pct: settings.markup_pct,
    tekpe_fee_krw: settings.tekpe_fee_krw?.toString() ?? '',
    tekpe_free_threshold_krw: settings.tekpe_free_threshold_krw?.toString() ?? '',
    requisites_kr: settings.requisites_kr,
    requisites_uz: settings.requisites_uz,
    admin_telegram_ids: settings.admin_telegram_ids.join('\n'),
  };
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 rounded-3xl bg-surface p-5">
      <h2 className="text-sm font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export default function AdminSettingsPage() {
  const { admin } = useAdmin();
  const [settings, setSettings] = useState<AdminSettings | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [errors, setErrors] = useState<Partial<Record<IntegerField, string>>>({});
  const [message, setMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const isOwner = admin.role === 'owner';

  useEffect(() => {
    if (!isOwner) return;
    adminBatchApi
      .settings()
      .then((data) => {
        setSettings(data);
        setForm(toForm(data));
      })
      .catch((err: unknown) => setMessage({ tone: 'error', text: adminError(err instanceof ApiError ? err.code : null) }));
  }, [isOwner]);

  if (!isOwner) {
    return (
      <main className="px-4 py-20 text-center text-sm text-muted md:px-8">
        <p>{adminText('settings.forbidden')}</p>
      </main>
    );
  }

  if (!form || !settings) {
    return (
      <main className="flex flex-col gap-4 px-4 py-5 md:px-8">
        {message ? <p className="text-sm text-danger">{message.text}</p> : Array.from({ length: 3 }, (_, index) => <Skeleton key={index} className="h-40 w-full rounded-3xl" />)}
      </main>
    );
  }

  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((previous) => (previous ? { ...previous, [key]: value } : previous));
    setErrors((previous) => ({ ...previous, [key]: undefined }));
  };
  const setRequisite = (market: 'requisites_kr' | 'requisites_uz', field: keyof Requisites, value: string) =>
    setForm((previous) => (previous ? { ...previous, [market]: { ...previous[market], [field]: value } } : previous));

  async function save() {
    if (!form) return;
    const integerErrors: Partial<Record<IntegerField, string>> = {};
    const integers = {} as Record<IntegerField, number>;
    for (const field of INTEGER_FIELDS) {
      if (/^\d{1,9}$/.test(form[field].trim())) integers[field] = Number(form[field].trim());
      else integerErrors[field] = adminText('settings.errorInteger');
    }
    setErrors(integerErrors);
    if (Object.keys(integerErrors).length > 0) return;

    setSaving(true);
    setMessage(null);
    try {
      const saved = await adminBatchApi.saveSettings({
        fx_krw_uzs: form.fx_krw_uzs.trim(),
        markup_pct: form.markup_pct.trim(),
        ...integers,
        requisites_kr: form.requisites_kr,
        requisites_uz: form.requisites_uz,
        admin_telegram_ids: form.admin_telegram_ids
          .split(/[\s,;]+/)
          .map((id) => id.trim())
          .filter(Boolean),
      });
      setSettings(saved);
      setForm(toForm(saved));
      setMessage({ tone: 'success', text: adminText('settings.saved') });
    } catch (err) {
      const text = err instanceof ApiError && err.code === 'VALIDATION_ERROR' && err.message ? err.message : adminError(err instanceof ApiError ? err.code : null);
      setMessage({ tone: 'error', text });
    } finally {
      setSaving(false);
    }
  }

  const requisitesFields = (market: 'requisites_kr' | 'requisites_uz') => (
    <div className="grid gap-3 sm:grid-cols-2">
      <Input label={adminText('settings.card')} value={form[market].card_number} onChange={(event) => setRequisite(market, 'card_number', event.target.value)} maxLength={64} />
      <Input label={adminText('settings.holder')} value={form[market].holder} onChange={(event) => setRequisite(market, 'holder', event.target.value)} maxLength={100} />
      <Input label={adminText('settings.bank')} value={form[market].bank} onChange={(event) => setRequisite(market, 'bank', event.target.value)} maxLength={100} />
      <Input label={adminText('settings.note')} value={form[market].note} onChange={(event) => setRequisite(market, 'note', event.target.value)} maxLength={500} />
    </div>
  );

  return (
    <main className="flex flex-col gap-4 px-4 py-5 md:px-8">
      <h1 className="font-serif text-3xl font-semibold">{adminText('settings.title')}</h1>

      <Section title={adminText('settings.pricing')}>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="flex flex-col gap-1">
            <Input label={adminText('settings.fx')} value={form.fx_krw_uzs} inputMode="decimal" onChange={(event) => setField('fx_krw_uzs', event.target.value)} />
            <span className="px-1 text-[11px] text-muted">{adminText('settings.fxHint')}</span>
          </div>
          <Input
            label={adminText('settings.cargo')}
            value={form.cargo_1kg_uzs}
            inputMode="numeric"
            onChange={(event) => setField('cargo_1kg_uzs', event.target.value.replace(/\D/g, ''))}
            error={errors.cargo_1kg_uzs}
          />
          <div className="flex flex-col gap-1">
            <Input label={adminText('settings.markup')} value={form.markup_pct} inputMode="decimal" onChange={(event) => setField('markup_pct', event.target.value)} />
            <span className="px-1 text-[11px] text-muted">{adminText('settings.markupHint')}</span>
          </div>
        </div>
        {settings.preview && (
          <p className="rounded-2xl bg-rose-soft px-4 py-3 text-sm text-ink">
            {adminText('settings.preview', {
              price: formatMoney(settings.preview.price_krw, 'KRW', 'uz'),
              weight: settings.preview.weight_g,
              uz: formatMoney(settings.preview.uz_price, 'UZS', 'uz'),
            })}
            <span className="block text-xs text-muted">{adminText('settings.previewNote')}</span>
          </p>
        )}
      </Section>

      <Section title={adminText('settings.tekpe')}>
        <div className="grid gap-3 sm:grid-cols-2">
          <Input
            label={adminText('settings.tekpeFee')}
            value={form.tekpe_fee_krw}
            inputMode="numeric"
            onChange={(event) => setField('tekpe_fee_krw', event.target.value.replace(/\D/g, ''))}
            error={errors.tekpe_fee_krw}
          />
          <Input
            label={adminText('settings.tekpeThreshold')}
            value={form.tekpe_free_threshold_krw}
            inputMode="numeric"
            onChange={(event) => setField('tekpe_free_threshold_krw', event.target.value.replace(/\D/g, ''))}
            error={errors.tekpe_free_threshold_krw}
          />
        </div>
      </Section>

      <Section title={adminText('settings.requisitesKr')}>{requisitesFields('requisites_kr')}</Section>
      <Section title={adminText('settings.requisitesUz')}>{requisitesFields('requisites_uz')}</Section>

      <Section title={adminText('settings.admins')}>
        <Textarea value={form.admin_telegram_ids} onChange={(event) => setField('admin_telegram_ids', event.target.value)} rows={3} aria-label={adminText('settings.admins')} />
        <p className="px-1 text-xs text-muted">{adminText('settings.adminsHint')}</p>
      </Section>

      {message && (
        <p role={message.tone === 'error' ? 'alert' : 'status'} className={cn('rounded-2xl px-4 py-3 text-sm', message.tone === 'error' ? 'bg-danger-soft text-danger' : 'bg-success-soft text-success')}>
          {message.text}
        </p>
      )}

      <div className="sticky bottom-20 z-10 md:bottom-4">
        <Button size="lg" loading={saving} onClick={() => void save()} className="shadow-lg">
          {adminText('common.save')}
        </Button>
      </div>
    </main>
  );
}
