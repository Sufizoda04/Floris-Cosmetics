'use client';

/**
 * [Yangi fayl] Admin sessiyasi: token tekshiruvi (/auth/me), admin ma'lumoti, imkoniyatlar, chiqish.
 * Alohida fayl: Next.js layout fayllaridan kontekst eksport qilib bo'lmaydi.
 * Token yo'q yoki eskirgan bo'lsa /admin/login ga yo'naltiradi.
 */

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { ADMIN_UNAUTHORIZED_EVENT, adminApi, adminSession, type AdminFeatures, type AdminInfo } from '@/lib/api';
import { adminText } from '@/lib/utils';

interface AdminContextValue {
  admin: AdminInfo;
  features: AdminFeatures;
  logout: () => void;
}

const AdminContext = createContext<AdminContextValue | null>(null);

export function useAdmin(): AdminContextValue {
  const value = useContext(AdminContext);
  if (!value) throw new Error('useAdmin AdminProvider ichida ishlatilishi kerak');
  return value;
}

export function AdminProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [session, setSession] = useState<{ admin: AdminInfo; features: AdminFeatures } | null>(null);

  const toLogin = useCallback(() => {
    adminSession.clear();
    setSession(null);
    router.replace(`/admin/login?next=${encodeURIComponent(pathname)}`);
  }, [router, pathname]);

  useEffect(() => {
    if (!adminSession.get()) {
      toLogin();
      return;
    }
    let cancelled = false;
    adminApi
      .me()
      .then((data) => !cancelled && setSession(data))
      .catch(() => !cancelled && toLogin());
    return () => {
      cancelled = true;
    };
    // Faqat birinchi ochilishda tekshiriladi; keyingi 401'lar hodisa orqali keladi
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    window.addEventListener(ADMIN_UNAUTHORIZED_EVENT, toLogin);
    return () => window.removeEventListener(ADMIN_UNAUTHORIZED_EVENT, toLogin);
  }, [toLogin]);

  const value = useMemo(
    () => (session ? { admin: session.admin, features: session.features, logout: toLogin } : null),
    [session, toLogin]
  );

  if (!value) {
    return (
      <div className="flex min-h-dvh items-center justify-center" aria-label={adminText('common.loading')}>
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-rose-soft border-t-rose" />
      </div>
    );
  }

  return <AdminContext.Provider value={value}>{children}</AdminContext.Provider>;
}
