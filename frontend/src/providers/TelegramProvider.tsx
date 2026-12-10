'use client';

/**
 * Mini App tekshiruvi, ready() va expand(), tema, foydalanuvchi profili (til va bozor).
 *
 * Til: /me dagi profil -> Telegram language_code -> "uz". O'zgarsa backendga saqlanadi (bot ham shu tilga o'tadi).
 * Bozor tanlanmagan bo'lsa, ilova o'rniga bozor tanlash ekrani ko'rsatiladi.
 * /admin sahifalari brauzerda ochiladi: u yerda Telegram logikasi ishlamaydi.
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { ApiError, appApi, type Language, type Market, type PublicUser } from '@/lib/api';
import { DEFAULT_LANGUAGE, isLanguage, matchLanguage, translate, translateError } from '@/lib/utils';
import { getWebApp } from '@/hooks/useTelegram';
import { Button } from '@/components/ui/Button';
import { MarketChoiceScreen } from '@/components/features/MarketSwitcher';

type Status = 'loading' | 'ready' | 'outside' | 'error';

interface TelegramContextValue {
  user: PublicUser | null;
  language: Language;
  market: Market | null;
  setLanguage: (language: Language) => void;
  setMarket: (market: Market) => void;
}

const TelegramContext = createContext<TelegramContextValue | null>(null);

export function useTelegramContext(): TelegramContextValue {
  const value = useContext(TelegramContext);
  if (!value) throw new Error('useTelegramContext TelegramProvider ichida ishlatilishi kerak');
  return value;
}

function applyTheme(): void {
  const webApp = getWebApp();
  const scheme = webApp?.colorScheme ?? (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  document.documentElement.dataset.theme = scheme;
  if (!webApp) return;
  const background = getComputedStyle(document.documentElement).getPropertyValue('--app-bg').trim();
  if (!background) return;
  try {
    webApp.setHeaderColor(background);
    webApp.setBackgroundColor(background);
    webApp.setBottomBarColor?.(background);
  } catch {
    // Eski Telegram versiyalari bu metodlarni qo'llamaydi
  }
}

function telegramLanguage(): Language {
  return matchLanguage(getWebApp()?.initDataUnsafe.user?.language_code) ?? DEFAULT_LANGUAGE;
}

export function TelegramProvider({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isAdmin = pathname.startsWith('/admin');

  const [status, setStatus] = useState<Status>('loading');
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [user, setUser] = useState<PublicUser | null>(null);
  const [language, setLanguageState] = useState<Language>(DEFAULT_LANGUAGE);
  const [market, setMarketState] = useState<Market | null>(null);

  const load = useCallback(async () => {
    const webApp = getWebApp();
    setLanguageState(telegramLanguage());
    if (!webApp?.initData) {
      setStatus('outside');
      return;
    }
    setStatus('loading');
    try {
      const profile = await appApi.me();
      setUser(profile);
      setLanguageState(isLanguage(profile.language) ? profile.language : telegramLanguage());
      setMarketState(profile.market);
      setStatus('ready');
    } catch (error) {
      setErrorCode(error instanceof ApiError ? error.code : 'generic');
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    if (isAdmin) return;
    const webApp = getWebApp();
    webApp?.ready();
    webApp?.expand();
    applyTheme();
    webApp?.onEvent('themeChanged', applyTheme);
    void load();
    return () => webApp?.offEvent('themeChanged', applyTheme);
  }, [isAdmin, load]);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const setLanguage = useCallback((next: Language) => {
    setLanguageState(next);
    appApi.updateMe({ language: next }).then(setUser).catch(() => undefined);
  }, []);

  const setMarket = useCallback((next: Market) => {
    setMarketState(next);
    appApi.updateMe({ market: next }).then(setUser).catch(() => undefined);
  }, []);

  const value = useMemo(
    () => ({ user, language, market, setLanguage, setMarket }),
    [user, language, market, setLanguage, setMarket]
  );

  if (isAdmin) return <>{children}</>;

  const t = (key: string) => translate(language, key);

  if (status === 'loading') {
    return (
      <div className="flex min-h-dvh items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-rose-soft border-t-rose" aria-label={t('common.loading')} />
      </div>
    );
  }

  if (status === 'outside' || status === 'error') {
    const message = status === 'outside' ? t('telegram.openHint') : translateError(language, errorCode);
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-8 text-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/images/logo.jpg" alt={t('common.brand')} className="h-24 w-24 rounded-full shadow-sm" />
        <h1 className="font-serif text-2xl font-semibold">
          {status === 'outside' ? t('telegram.openTitle') : t('common.brand')}
        </h1>
        <p className="text-sm text-muted">{message}</p>
        {status === 'error' && <Button onClick={() => void load()}>{t('common.retry')}</Button>}
      </div>
    );
  }

  return (
    <TelegramContext.Provider value={value}>{market ? children : <MarketChoiceScreen />}</TelegramContext.Provider>
  );
}
