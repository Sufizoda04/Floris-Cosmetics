'use client';

import { useMarket } from '@/hooks/useMarket';
import { useTranslation } from '@/hooks/useTranslation';
import { haptic } from '@/hooks/useTelegram';
import type { Market } from '@/lib/api';
import { cn } from '@/lib/utils';

const MARKETS: Market[] = ['KR', 'UZ'];
const FLAGS: Record<Market, string> = { KR: '🇰🇷', UZ: '🇺🇿' };

/** Header'dagi ixcham almashtirgich. Bozor o'zgarsa savat ham o'sha bozorniki bo'ladi. */
export function MarketSwitcher() {
  const { market, setMarket } = useMarket();
  const { t } = useTranslation();

  return (
    <div role="radiogroup" aria-label={t('market.label')} className="flex rounded-full bg-rose-soft p-0.5">
      {MARKETS.map((option) => (
        <button
          key={option}
          type="button"
          role="radio"
          aria-checked={market === option}
          aria-label={t(`market.${option}`)}
          onClick={() => {
            if (option === market) return;
            haptic('light');
            setMarket(option);
          }}
          className={cn(
            'flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-semibold transition',
            market === option ? 'bg-surface text-ink shadow-sm' : 'text-muted'
          )}
        >
          <span aria-hidden>{FLAGS[option]}</span>
          {option}
        </button>
      ))}
    </div>
  );
}

/** Bozor hali tanlanmagan foydalanuvchi uchun to'liq ekran. */
export function MarketChoiceScreen() {
  const { setMarket } = useMarket();
  const { t } = useTranslation();

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-6 text-center">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/images/logo.jpg" alt={t('common.brand')} className="h-24 w-24 rounded-full shadow-sm" />
      <div className="flex flex-col gap-2">
        <h1 className="font-serif text-3xl font-semibold">{t('market.chooseTitle')}</h1>
        <p className="text-sm text-muted">{t('market.chooseHint')}</p>
      </div>
      <div className="flex w-full max-w-sm flex-col gap-3">
        {MARKETS.map((option) => (
          <button
            key={option}
            type="button"
            onClick={() => {
              haptic('success');
              setMarket(option);
            }}
            className="flex flex-col items-start gap-1 rounded-3xl border border-line bg-surface px-5 py-4 text-left transition active:scale-[0.99]"
          >
            <span className="text-base font-semibold">{t(`market.${option}`)}</span>
            <span className="text-xs text-muted">{t(`market.hint${option}`)}</span>
          </button>
        ))}
      </div>
    </main>
  );
}
