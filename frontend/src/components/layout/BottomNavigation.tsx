'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useCart } from '@/hooks/useCart';
import { useTranslation } from '@/hooks/useTranslation';
import { cn } from '@/lib/utils';

const ICONS = {
  catalog: 'M4 6h16M4 12h16M4 18h10',
  cart: 'M6 7h12l-1 12H7L6 7Zm3 0a3 3 0 0 1 6 0',
  orders: 'M7 4h10a1 1 0 0 1 1 1v15l-3-2-3 2-3-2-3 2V5a1 1 0 0 1 1-1Zm2 5h6m-6 4h6',
} as const;

const TABS = [
  { href: '/', key: 'catalog' },
  { href: '/cart', key: 'cart' },
  { href: '/orders', key: 'orders' },
] as const;

export function BottomNavigation() {
  const pathname = usePathname();
  const { t } = useTranslation();
  const { count } = useCart();

  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur">
      <ul className="mx-auto flex max-w-md justify-around pt-1.5">
        {TABS.map((tab) => {
          const active = tab.href === '/' ? pathname === '/' : pathname.startsWith(tab.href);
          return (
            <li key={tab.key}>
              <Link
                href={tab.href}
                aria-current={active ? 'page' : undefined}
                className={cn('relative flex w-20 flex-col items-center gap-0.5 py-1 text-[11px] font-medium', active ? 'text-rose' : 'text-muted')}
              >
                <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d={ICONS[tab.key]} />
                </svg>
                {t(`nav.${tab.key}`)}
                {tab.key === 'cart' && count > 0 && (
                  <span className="absolute right-4 top-0 min-w-4 rounded-full bg-rose px-1 text-center text-[10px] font-bold leading-4 text-on-rose">
                    {count > 99 ? '99+' : count}
                  </span>
                )}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
