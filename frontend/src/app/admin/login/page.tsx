'use client';

import { useState, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { ApiError, adminApi, adminSession } from '@/lib/api';
import { adminError, adminText } from '@/lib/utils';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';

export default function AdminLoginPage() {
  const router = useRouter();
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const result = await adminApi.login(login.trim(), password);
      adminSession.set(result.token);
      const next = new URLSearchParams(window.location.search).get('next');
      // Faqat admin ichidagi sahifaga qaytamiz (tashqi havolaga yo'naltirish mumkin emas)
      router.replace(next && next.startsWith('/admin/') && !next.startsWith('/admin/login') ? next : '/admin/orders');
    } catch (err) {
      setError(adminError(err instanceof ApiError ? err.code : null));
      setSubmitting(false);
    }
  }

  return (
    <main className="flex min-h-dvh items-center justify-center px-4">
      <form onSubmit={(event) => void submit(event)} className="flex w-full max-w-sm flex-col gap-4 rounded-3xl bg-surface p-6 shadow-sm">
        <div className="flex flex-col items-center gap-2 text-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/images/logo.jpg" alt="" className="h-20 w-20 rounded-full" />
          <h1 className="font-serif text-2xl font-semibold">{adminText('login.title')}</h1>
          <p className="text-sm text-muted">{adminText('login.subtitle')}</p>
        </div>
        <Input label={adminText('login.login')} value={login} onChange={(e) => setLogin(e.target.value)} autoComplete="username" autoCapitalize="none" required />
        <Input
          label={adminText('login.password')}
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          required
        />
        {error && (
          <p role="alert" className="rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">
            {error}
          </p>
        )}
        <Button type="submit" block size="lg" loading={submitting} disabled={!login || !password}>
          {adminText('login.submit')}
        </Button>
      </form>
    </main>
  );
}
