'use client';

import Link from 'next/link';
import { useTranslation } from '@/hooks/useTranslation';
import { LanguageSwitcher } from '@/components/features/LanguageSwitcher';
import { MarketSwitcher } from '@/components/features/MarketSwitcher';

/** Yuqori panel: logo, til va bozor almashtirgichlari. title berilsa logo o'rnida sarlavha. */
export function Header({ title }: { title?: string }) {
  const { t } = useTranslation();

  return (
    <header className="sticky top-0 z-20 flex items-center justify-between gap-3 bg-bg/90 px-4 py-3 backdrop-blur">
      {title ? (
        <h1 className="truncate font-serif text-2xl font-semibold">{title}</h1>
      ) : (
        <Link href="/" className="flex min-w-0 items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/logo.jpg" alt="" className="h-10 w-10 shrink-0 rounded-full" />
          {/* Tor ekranda "Floris / Cosmetics" ikki qatorga chiroyli bo'linadi */}
          <span className="max-w-[6.5rem] font-serif text-[17px] leading-[1.05] font-semibold tracking-wide">{t('common.brand')}</span>
        </Link>
      )}
      <div className="flex shrink-0 items-center gap-2">
        <LanguageSwitcher />
        <MarketSwitcher />
      </div>
    </header>
  );
}
