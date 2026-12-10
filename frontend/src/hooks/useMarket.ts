'use client';

import { useTelegramContext } from '@/providers/TelegramProvider';
import { MARKET_CURRENCY } from '@/lib/utils';
import type { Currency, Market } from '@/lib/api';

/** Tanlangan bozor (KR | UZ) va uning valyutasi. Provider bozor tanlanmaguncha sahifalarni ko'rsatmaydi. */
export function useMarket(): { market: Market; currency: Currency; setMarket: (market: Market) => void } {
  const { market, setMarket } = useTelegramContext();
  const current: Market = market ?? 'UZ';
  return { market: current, currency: MARKET_CURRENCY[current], setMarket };
}
