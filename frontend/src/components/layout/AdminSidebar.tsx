'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAdmin } from '@/providers/AdminProvider';
import { adminText, cn } from '@/lib/utils';

const ICONS = {
  dashboard: 'M4 13h6V4H4v9Zm0 7h6v-5H4v5Zm10 0h6v-9h-6v9Zm0-16v5h6V4h-6Z',
  orders: 'M7 4h10a1 1 0 0 1 1 1v15l-3-2-3 2-3-2-3 2V5a1 1 0 0 1 1-1Zm2 5h6m-6 4h6',
  products: 'M4 7l8-4 8 4v10l-8 4-8-4V7Zm0 0l8 4 8-4M12 11v10',
  batches: 'M2.5 15.5 21 10 2.5 4.5 5 10l-2.5 5.5ZM5 10h16',
  settings:
    'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7.4-3c0-.4 0-.8-.1-1.2l2-1.6-2-3.4-2.4 1a7.6 7.6 0 0 0-2-1.2L14.5 2h-5l-.4 2.6a7.6 7.6 0 0 0-2 1.2l-2.4-1-2 3.4 2 1.6a7.4 7.4 0 0 0 0 2.4l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 0 0 2 1.2l.4 2.6h5l.4-2.6a7.6 7.6 0 0 0 2-1.2l2.4 1 2-3.4-2-1.6c.1-.4.1-.8.1-1.2Z',
} as const;

type LinkKey = keyof typeof ICONS;

const LINKS: Array<{ href: string; key: LinkKey; ownerOnly?: boolean }> = [
  { href: '/admin', key: 'dashboard' },
  { href: '/admin/orders', key: 'orders' },
  { href: '/admin/products', key: 'products' },
  { href: '/admin/batches', key: 'batches' },
  { href: '/admin/settings', key: 'settings', ownerOnly: true },
];

function NavIcon({ path }: { path: string }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d={path} />
    </svg>
  );
}

/** Kompyuterda chap panel, telefonda pastki panel. Sozlamalar faqat egasiga ko'rinadi. */
export function AdminSidebar() {
  const pathname = usePathname();
  const { admin, logout } = useAdmin();
  const links = LINKS.filter((link) => !link.ownerOnly || admin.role === 'owner');
  const isActive = (href: string) => (href === '/admin' ? pathname === '/admin' : pathname.startsWith(href));

  return (
    <>
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line bg-surface p-4 md:flex">
        <Link href="/admin" className="mb-6 flex items-center gap-2">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/logo.jpg" alt="" className="h-10 w-10 rounded-full" />
          <div className="leading-tight">
            <p className="font-serif text-lg font-semibold">{adminText('common.brand')}</p>
            <p className="text-[11px] text-muted">{adminText('common.adminPanel')}</p>
          </div>
        </Link>
        <nav className="flex flex-1 flex-col gap-1">
          {links.map((link) => (
            <Link
              key={link.key}
              href={link.href}
              aria-current={isActive(link.href) ? 'page' : undefined}
              className={cn(
                'flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-medium transition',
                isActive(link.href) ? 'bg-rose-soft text-rose' : 'text-ink hover:bg-bg'
              )}
            >
              <NavIcon path={ICONS[link.key]} />
              {adminText(`nav.${link.key}`)}
            </Link>
          ))}
        </nav>
        <div className="border-t border-line pt-3 text-sm">
          <p className="font-semibold">{admin.login}</p>
          <p className="text-xs text-muted">{adminText(`roles.${admin.role}`)}</p>
          <button type="button" onClick={logout} className="mt-2 text-xs font-semibold text-rose hover:underline">
            {adminText('common.logout')}
          </button>
        </div>
      </aside>

      <nav className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 backdrop-blur md:hidden">
        <ul className="flex justify-around pt-1.5">
          {links.map((link) => (
            <li key={link.key}>
              <Link
                href={link.href}
                aria-current={isActive(link.href) ? 'page' : undefined}
                className={cn('flex w-16 flex-col items-center gap-0.5 py-1 text-[10px] font-medium', isActive(link.href) ? 'text-rose' : 'text-muted')}
              >
                <NavIcon path={ICONS[link.key]} />
                <span className="w-full truncate text-center">{adminText(`nav.${link.key}`)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
