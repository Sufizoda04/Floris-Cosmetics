'use client';

/**
 * Checkout: bozorga qarab forma -> buyurtma -> rekvizitlar va chek yuklash.
 * KR: ism, telefon, Koreyadagi manzil, 택배 sharti. UZ: ism, telefon, shahar, manzil, reys sanasi.
 */

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ApiError, appApi, type CheckoutInfo, type Order } from '@/lib/api';
import { useCart, useQuote } from '@/hooks/useCart';
import { useMarket } from '@/hooks/useMarket';
import { useTranslation } from '@/hooks/useTranslation';
import { haptic, useBackButton } from '@/hooks/useTelegram';
import { useTelegramContext } from '@/providers/TelegramProvider';
import { Header } from '@/components/layout/Header';
import { MainButton } from '@/components/layout/MainButton';
import { PaymentDetails } from '@/components/features/PaymentDetails';
import { ReceiptUpload } from '@/components/features/ReceiptUpload';
import { Input, Textarea } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';
import { formatDate } from '@/lib/utils';

type Field = 'customer_name' | 'phone' | 'city' | 'address';
type Step = 'form' | 'payment' | 'done';

const PHONE_PATTERN = /^\+?[0-9][0-9\s\-()]{6,19}$/;

const FIELD_ERROR_KEYS: Record<Field, string> = {
  customer_name: 'checkout.errorName',
  phone: 'checkout.errorPhone',
  city: 'checkout.errorCity',
  address: 'checkout.errorAddress',
};

export default function CheckoutPage() {
  const router = useRouter();
  const { t, pick, money, errorText } = useTranslation();
  const { market } = useMarket();
  const { user } = useTelegramContext();
  const cart = useCart();
  const { quote } = useQuote();

  const [step, setStep] = useState<Step>('form');
  const [info, setInfo] = useState<CheckoutInfo | null>(null);
  const [order, setOrder] = useState<Order | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<Field, string>>>({});
  const [form, setForm] = useState({
    customer_name: [user?.first_name, user?.last_name].filter(Boolean).join(' '),
    phone: user?.phone ?? '',
    city: '',
    address: '',
    comment: '',
  });

  useBackButton(step === 'form' ? () => router.push('/cart') : null);

  useEffect(() => {
    appApi.checkoutInfo(market).then(setInfo).catch(() => undefined);
  }, [market]);

  // Savat bo'sh bo'lsa (masalan sahifa qayta ochilganda) savatga qaytamiz
  useEffect(() => {
    if (step === 'form' && cart.lines.length === 0) router.replace('/cart');
  }, [step, cart.lines.length, router]);

  const update = (field: keyof typeof form) => (event: { target: { value: string } }) => {
    setForm((previous) => ({ ...previous, [field]: event.target.value }));
    setFieldErrors((previous) => ({ ...previous, [field]: undefined }));
  };

  function validate(): boolean {
    const errors: Partial<Record<Field, string>> = {};
    if (form.customer_name.trim().length < 2) errors.customer_name = t(FIELD_ERROR_KEYS.customer_name);
    if (!PHONE_PATTERN.test(form.phone.trim())) errors.phone = t(FIELD_ERROR_KEYS.phone);
    if (market === 'UZ' && form.city.trim().length < 2) errors.city = t(FIELD_ERROR_KEYS.city);
    if (form.address.trim().length < 5) errors.address = t(FIELD_ERROR_KEYS.address);
    setFieldErrors(errors);
    return Object.keys(errors).length === 0;
  }

  async function placeOrder() {
    setErrorCode(null);
    if (!validate()) {
      haptic('error');
      return;
    }
    setSubmitting(true);
    try {
      const created = await appApi.createOrder({
        market,
        items: cart.items,
        customer_name: form.customer_name.trim(),
        phone: form.phone.trim(),
        city: market === 'UZ' ? form.city.trim() : undefined,
        address: form.address.trim(),
        comment: form.comment.trim() || undefined,
      });
      haptic('success');
      setOrder(created);
      setStep('payment');
      cart.clear();
      window.scrollTo({ top: 0 });
    } catch (err) {
      haptic('error');
      if (err instanceof ApiError && err.code === 'VALIDATION_ERROR') {
        const errors: Partial<Record<Field, string>> = {};
        for (const detail of err.fieldErrors) {
          if (detail.path in FIELD_ERROR_KEYS) errors[detail.path as Field] = t(FIELD_ERROR_KEYS[detail.path as Field]);
        }
        setFieldErrors(errors);
      }
      setErrorCode(err instanceof ApiError ? err.code : 'generic');
    } finally {
      setSubmitting(false);
    }
  }

  /* ------------------------------ To'lov qadami ------------------------------ */
  if (step !== 'form' && order) {
    return (
      <>
        <Header title={t('payment.title')} />
        <main className="flex flex-col gap-4 px-4 pb-32">
          <section className="flex flex-col items-center gap-2 rounded-3xl bg-success-soft px-5 py-6 text-center">
            <span className="text-4xl" aria-hidden>
              🌸
            </span>
            <p className="font-serif text-2xl font-semibold text-ink">{t('payment.orderCreated', { orderNumber: order.order_number })}</p>
            {step === 'payment' && (
              <p className="text-sm text-ink/80">{t('payment.instruction', { total: money(order.total, order.currency) })}</p>
            )}
          </section>

          {step === 'payment' ? (
            <>
              {info ? <PaymentDetails requisites={info.requisites} /> : <Skeleton className="h-32 w-full rounded-3xl" />}
              <ReceiptUpload
                orderId={order.id}
                onUploaded={(updated) => {
                  setOrder(updated);
                  setStep('done');
                }}
              />
            </>
          ) : (
            <p role="status" className="rounded-3xl bg-surface px-5 py-4 text-center text-sm">
              ✓ {t('receipt.sent')}. {t('payment.done')}
            </p>
          )}
        </main>
        <MainButton
          aboveNavigation={false}
          text={step === 'payment' ? t('payment.later') : t('nav.orders')}
          onClick={() => router.push('/orders')}
        />
      </>
    );
  }

  /* ------------------------------- Forma qadami ------------------------------- */
  const cartInvalid = errorCode === 'CART_INVALID';

  return (
    <>
      <Header title={t('checkout.title')} />
      <main className="flex flex-col gap-5 px-4 pb-32">
        <section className="flex flex-col gap-3">
          <h2 className="px-1 text-sm font-semibold">{t('checkout.contact')}</h2>
          <Input
            label={t('checkout.name')}
            value={form.customer_name}
            onChange={update('customer_name')}
            autoComplete="name"
            error={fieldErrors.customer_name}
          />
          <Input
            label={t('checkout.phone')}
            value={form.phone}
            onChange={update('phone')}
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            placeholder={t(market === 'KR' ? 'checkout.phonePlaceholderKR' : 'checkout.phonePlaceholderUZ')}
            error={fieldErrors.phone}
          />
          {market === 'UZ' && (
            <Input
              label={t('checkout.city')}
              value={form.city}
              onChange={update('city')}
              autoComplete="address-level2"
              placeholder={t('checkout.cityPlaceholder')}
              error={fieldErrors.city}
            />
          )}
          <Textarea
            label={t('checkout.address')}
            value={form.address}
            onChange={update('address')}
            autoComplete="street-address"
            placeholder={t(market === 'KR' ? 'checkout.addressPlaceholderKR' : 'checkout.addressPlaceholderUZ')}
            error={fieldErrors.address}
          />
          <Textarea label={t('checkout.comment')} value={form.comment} onChange={update('comment')} rows={2} />
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="px-1 text-sm font-semibold">{t('checkout.delivery')}</h2>
          <div className="rounded-3xl bg-surface px-4 py-3 text-sm">
            {!info ? (
              <Skeleton className="h-4 w-full" />
            ) : market === 'KR' ? (
              <p>
                {t('checkout.tekpeInfo', {
                  fee: money(info.tekpe_fee ?? 0, 'KRW'),
                  threshold: money(info.tekpe_free_threshold ?? 0, 'KRW'),
                })}
              </p>
            ) : (
              <div className="flex flex-col gap-1">
                <p>
                  {info.batch
                    ? t('checkout.batchInfo', {
                        name: info.batch.name,
                        departure: formatDate(info.batch.departure_date),
                        eta: formatDate(info.batch.eta_date),
                      })
                    : t('checkout.batchNone')}
                </p>
                <p className="text-xs text-muted">✈︎ {t('price.cargoIncluded')}</p>
              </div>
            )}
          </div>
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="px-1 text-sm font-semibold">{t('checkout.summary')}</h2>
          <div className="flex flex-col gap-2 rounded-3xl bg-surface p-4 text-sm">
            {cart.lines.map((line) => {
              const item = quote?.items.find((entry) => entry.product_id === line.productId);
              return (
                <div key={line.productId} className="flex justify-between gap-3">
                  <span className="min-w-0 truncate text-ink/80">
                    {pick(line.name)} × {line.quantity}
                  </span>
                  <span className="shrink-0 tabular-nums">{item ? money(item.line_total, quote!.currency) : '…'}</span>
                </div>
              );
            })}
            {quote && quote.market === 'KR' && (
              <div className="flex justify-between gap-3">
                <span className="text-muted">{t('cart.delivery')}</span>
                <span className="tabular-nums">{quote.delivery_fee === 0 ? t('cart.deliveryFree') : money(quote.delivery_fee, quote.currency)}</span>
              </div>
            )}
            <div className="mt-1 flex justify-between border-t border-line pt-3 text-base font-bold">
              <span>{t('cart.total')}</span>
              <span className="tabular-nums">{quote ? money(quote.total, quote.currency) : '…'}</span>
            </div>
          </div>
        </section>

        {errorCode && (
          <div role="alert" className="flex flex-col items-start gap-2 rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">
            <p>{errorText(errorCode)}</p>
            {cartInvalid && (
              <Link href="/cart">
                <Button size="sm" variant="danger">
                  {t('checkout.backToCart')}
                </Button>
              </Link>
            )}
          </div>
        )}
      </main>

      <MainButton
        aboveNavigation={false}
        text={t('checkout.placeOrder', { total: quote ? money(quote.total, quote.currency) : '…' })}
        disabled={!quote || quote.problems.length > 0 || cart.lines.length === 0}
        loading={submitting}
        onClick={() => void placeOrder()}
      />
    </>
  );
}
