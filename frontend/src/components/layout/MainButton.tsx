'use client';

/**
 * [Yangi fayl] Sahifaning asosiy amali bitta joyda:
 *  - Telegram ichida: Telegram MainButton (ekran pastidagi tizim tugmasi);
 *  - oddiy brauzerda (sinov va zaxira): pastki navigatsiya ustida turadigan tugma.
 */

import { isInsideTelegram, useMainButton } from '@/hooks/useTelegram';
import { Button } from '@/components/ui/Button';
import { useEffect, useState } from 'react';

interface MainButtonProps {
  text: string;
  onClick: () => void;
  visible?: boolean;
  disabled?: boolean;
  loading?: boolean;
  /** Pastki navigatsiya bor sahifalarda tugma undan yuqorida turadi */
  aboveNavigation?: boolean;
}

export function MainButton({ text, onClick, visible = true, disabled = false, loading = false, aboveNavigation = true }: MainButtonProps) {
  useMainButton({ text, onClick, visible, disabled, loading });
  const [native, setNative] = useState(true);

  useEffect(() => {
    setNative(isInsideTelegram());
  }, []);

  if (native || !visible) return null;

  return (
    <div className={`fixed inset-x-0 z-40 px-4 ${aboveNavigation ? 'bottom-[76px]' : 'pb-safe bottom-0'}`}>
      <Button block size="lg" onClick={onClick} disabled={disabled} loading={loading} className="mx-auto max-w-md shadow-lg">
        {text}
      </Button>
    </div>
  );
}
