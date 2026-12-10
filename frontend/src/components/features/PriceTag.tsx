'use client';

import { useTranslation } from '@/hooks/useTranslation';
import type { Currency } from '@/lib/api';
import { cn } from '@/lib/utils';

interface PriceTagProps {
  amount: number;
  currency: Currency;
  /** UZ bozorida "kargo bilan" izohi: 'short' kartochkada, 'full' mahsulot sahifasi va checkout'da */
  cargoNote?: 'short' | 'full' | false;
  size?: 'sm' | 'lg';
  className?: string;
}

export function PriceTag({ amount, currency, cargoNote = false, size = 'sm', className }: PriceTagProps) {
  const { t, money } = useTranslation();
  const showNote = cargoNote && currency === 'UZS';

  return (
    <div className={cn('flex flex-col', className)}>
      <span className={cn('whitespace-nowrap font-bold tabular-nums text-ink', size === 'lg' ? 'text-2xl' : 'text-[15px]')}>
        {money(amount, currency)}
      </span>
      {showNote && (
        <span className={cn('text-muted', size === 'lg' ? 'text-xs' : 'text-[10px]')}>
          ✈︎ {cargoNote === 'full' ? t('price.cargoIncluded') : t('price.cargoIncludedShort')}
        </span>
      )}
    </div>
  );
}
