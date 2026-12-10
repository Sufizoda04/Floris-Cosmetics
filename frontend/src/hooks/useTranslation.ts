'use client';

import { useCallback, useMemo } from 'react';
import { useTelegramContext } from '@/providers/TelegramProvider';
import type { Currency, LocalizedText } from '@/lib/api';
import {
  formatMoney,
  formatWeight,
  pickLocalized,
  translate,
  translateError,
  type TranslateParams,
} from '@/lib/utils';

/** t(key, params), joriy til, tilni almashtirish va formatlash yordamchilari. */
export function useTranslation() {
  const { language, setLanguage } = useTelegramContext();

  const t = useCallback((key: string, params?: TranslateParams) => translate(language, key, params), [language]);

  return useMemo(
    () => ({
      t,
      language,
      setLanguage,
      money: (amount: number, currency: Currency) => formatMoney(amount, currency, language),
      weight: (grams: number) => formatWeight(grams, language),
      pick: (text: LocalizedText | null | undefined) => pickLocalized(text, language),
      errorText: (code: string | null | undefined) => translateError(language, code),
    }),
    [t, language, setLanguage]
  );
}
