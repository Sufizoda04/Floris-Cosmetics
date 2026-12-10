'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCart, useQuote } from '@/hooks/useCart';
import { useMarket } from '@/hooks/useMarket';
import { useTranslation } from '@/hooks/useTranslation';
import { Header } from '@/components/layout/Header';
import { BottomNavigation } from '@/components/layout/BottomNavigation';
import { MainButton } from '@/components/layout/MainButton';
import { CartList } from '@/components/features/CartList';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Skeleton';

export default function CartPage() {
  const router = useRouter();
  const { t, money, weight, errorText } = useTranslation();
  const { currency } = useMarket();
  const cart = useCart();
  const { quote, errorCode } = useQuote();

  const hasProblems = (quote?.problems.length ?? 0) > 0;
  const ready = quote !== null && quote.items.length === cart.lines.length && !hasProblems;

  return (
    <>
      <Header title={t('cart.title')} />
      <main className="flex flex-col gap-4 px-4 pb-44">
        {cart.lines.length === 0 ? (
          <div className="flex flex-col items-center gap-3 py-20 text-center">
            <span className="text-5xl" aria-hidden>
              🛍
            </span>
            <p className="font-serif text-2xl">{t('cart.empty')}</p>
            <p className="text-sm text-muted">{t('cart.emptyHint')}</p>
            <Link href="/">
              <Button variant="secondary">{t('cart.goToCatalog')}</Button>
            </Link>
          </div>
        ) : (
          <>
            <CartList lines={cart.lines} quote={quote} currency={currency} onQuantityChange={cart.setQuantity} onRemove={cart.remove} />

            {errorCode && <p className="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">{errorText(errorCode)}</p>}
            {hasProblems && <p className="rounded-2xl bg-warn-soft px-4 py-3 text-sm text-warn">{t('cart.fixProblems')}</p>}

            <section className="flex flex-col gap-2 rounded-3xl bg-surface p-4 text-sm">
              {quote ? (
                <>
                  <div className="flex justify-between">
                    <span className="text-muted">{t('cart.subtotal')}</span>
                    <span className="tabular-nums">{money(quote.subtotal, quote.currency)}</span>
                  </div>
                  {quote.market === 'KR' ? (
                    <div className="flex justify-between">
                      <span className="text-muted">{t('cart.delivery')}</span>
                      <span className="tabular-nums">
                        {quote.delivery_fee === 0 ? t('cart.deliveryFree') : money(quote.delivery_fee, quote.currency)}
                      </span>
                    </div>
                  ) : (
                    <div className="flex justify-between">
                      <span className="text-muted">{t('cart.weight')}</span>
                      <span className="tabular-nums">{weight(quote.total_weight_g)}</span>
                    </div>
                  )}
                  <div className="mt-1 flex justify-between border-t border-line pt-3 text-base font-bold">
                    <span>{t('cart.total')}</span>
                    <span className="tabular-nums">{money(quote.total, quote.currency)}</span>
                  </div>
                  {quote.market === 'UZ' && <p className="text-xs text-muted">✈︎ {t('cart.cargoIncluded')}</p>}
                  {quote.market === 'KR' && (quote.amount_to_free_delivery ?? 0) > 0 && (
                    <p className="text-xs text-rose">
                      {t('cart.freeDeliveryLeft', { amount: money(quote.amount_to_free_delivery ?? 0, quote.currency) })}
                    </p>
                  )}
                </>
              ) : (
                <>
                  <Skeleton className="h-4 w-full" />
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-6 w-full" />
                </>
              )}
            </section>
          </>
        )}
      </main>

      <MainButton
        visible={cart.lines.length > 0}
        disabled={!ready}
        text={t('cart.checkout', { total: quote ? money(quote.total, quote.currency) : '…' })}
        onClick={() => router.push('/checkout')}
      />
      <BottomNavigation />
    </>
  );
}
