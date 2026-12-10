'use client';

/**
 * [Yangi fayl] Admin panel karkasi: sessiya tekshiruvi va yon/pastki menyu.
 * /admin/login sahifasi tekshiruvsiz ochiladi.
 */

import { usePathname } from 'next/navigation';
import { AdminProvider } from '@/providers/AdminProvider';
import { AdminSidebar } from '@/components/layout/AdminSidebar';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (pathname.startsWith('/admin/login')) return <>{children}</>;

  return (
    <AdminProvider>
      <div className="flex min-h-dvh">
        <AdminSidebar />
        <div className="min-w-0 flex-1 pb-24 md:pb-8">{children}</div>
      </div>
    </AdminProvider>
  );
}
