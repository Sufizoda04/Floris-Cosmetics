'use client';

import { useEffect, useId, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface ModalProps {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  /** Telefonda to'liq ekran (uzun formalar uchun) */
  fullScreenOnMobile?: boolean;
  closeLabel: string;
  size?: 'md' | 'lg';
}

/** Oddiy dialog: Esc va fon bosilganda yopiladi, ochiq paytda sahifa aylanmaydi. */
export function Modal({ open, title, onClose, children, footer, fullScreenOnMobile = false, closeLabel, size = 'md' }: ModalProps) {
  const titleId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/40 sm:items-center sm:p-4" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={cn(
          'flex max-h-dvh w-full flex-col bg-surface shadow-xl sm:max-h-[90dvh] sm:rounded-3xl',
          size === 'lg' ? 'sm:max-w-2xl' : 'sm:max-w-md',
          fullScreenOnMobile ? 'h-dvh sm:h-auto' : 'rounded-t-3xl'
        )}
      >
        <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <h2 id={titleId} className="font-serif text-xl font-semibold">
            {title}
          </h2>
          <button type="button" onClick={onClose} aria-label={closeLabel} className="flex h-9 w-9 items-center justify-center rounded-full text-muted hover:bg-bg">
            ✕
          </button>
        </header>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <footer className="pb-safe border-t border-line px-5 py-3">{footer}</footer>}
      </div>
    </div>
  );
}
