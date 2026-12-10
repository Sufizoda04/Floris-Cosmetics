'use client';

import Link from 'next/link';
import { useTranslation } from '@/hooks/useTranslation';
import { QuantityStepper } from '@/components/ui/QuantityStepper';
import { Skeleton } from '@/components/ui/Skeleton';
import { MAX_QUANTITY, type CartLine } from '@/store/cartStore';
import type { Currency, Quote, QuoteProblem } from '@/lib/api';

interface CartListProps {
  lines: CartLine[];
  quote: Quote | null;
  currency: Currency;
  onQuantityChange: (productId: number, quantity: number) => void;
  onRemove: (productId: number) => void;
}

/** Savat qatorlari. Narxlar faqat serverdagi hisobdan (quote) ko'rsatiladi. */
export function CartList({ lines, quote, currency, onQuantityChange, onRemove }: CartListProps) {
  const { t, pick, money } = useTranslation();
  const priced = new Map(quote?.items.map((item) => [item.product_id, item]) ?? []);
  const problems = new Map<number, QuoteProblem>(quote?.problems.map((problem) => [problem.product_id, problem]) ?? []);

  return (
    <ul className="flex flex-col gap-3">
      {lines.map((line) => {
        const item = priced.get(line.productId);
        const problem = problems.get(line.productId);
        const name = pick(line.name);
        return (
          <li key={line.productId} className="flex gap-3 rounded-3xl bg-surface p-3">
            <Link href={`/product/${line.productId}`} className="h-20 w-20 shrink-0 overflow-hidden rounded-2xl bg-rose-soft">
              {line.image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={line.image} alt={name} loading="lazy" className="h-full w-full object-cover" />
              )}
            </Link>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-rose">{line.brand}</p>
                  <p className="line-clamp-2 text-[13px] leading-tight font-medium">{name}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onRemove(line.productId)}
                  aria-label={t('common.remove')}
                  className="-mr-1 -mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted transition hover:bg-rose-soft"
                >
                  ✕
                </button>
              </div>

              {problem && (
                <div className="flex flex-wrap items-center gap-2 text-xs text-danger">
                  <span>
                    {problem.reason === 'UNAVAILABLE'
                      ? t('cart.problemUnavailable')
                      : problem.available === 0
                        ? t('cart.problemSoldOut')
                        : t('cart.problemOutOfStock', { available: problem.available })}
                  </span>
                  {problem.reason === 'OUT_OF_STOCK' && problem.available > 0 && (
                    <button
                      type="button"
                      className="font-semibold underline"
                      onClick={() => onQuantityChange(line.productId, problem.available)}
                    >
                      {t('cart.fixQuantity', { available: problem.available })}
                    </button>
                  )}
                </div>
              )}

              <div className="mt-auto flex items-center justify-between gap-2">
                <QuantityStepper
                  size="sm"
                  value={line.quantity}
                  max={Math.min(MAX_QUANTITY, Math.max(line.stock, line.quantity))}
                  onChange={(quantity) => onQuantityChange(line.productId, quantity)}
                  labels={{ decrease: t('common.decrease'), increase: t('common.increase') }}
                />
                {item ? (
                  <span className="text-sm font-bold tabular-nums">{money(item.line_total, currency)}</span>
                ) : problem ? null : (
                  <Skeleton className="h-4 w-16" />
                )}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
