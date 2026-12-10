'use client';

/**
 * window.Telegram.WebApp bilan ishlash: tema, MainButton, BackButton, haptik.
 * Telegram'dan tashqarida (oddiy brauzer) ham xavfsiz ishlaydi.
 */

import { useEffect, useLayoutEffect, useRef } from 'react';

type EventHandler = () => void;

interface BottomButton {
  setParams(params: { text?: string; is_visible?: boolean; is_active?: boolean; color?: string; text_color?: string }): BottomButton;
  onClick(handler: EventHandler): BottomButton;
  offClick(handler: EventHandler): BottomButton;
  showProgress(leaveActive?: boolean): BottomButton;
  hideProgress(): BottomButton;
}

interface BackButtonApi {
  show(): void;
  hide(): void;
  onClick(handler: EventHandler): void;
  offClick(handler: EventHandler): void;
}

export interface TelegramWebApp {
  initData: string;
  initDataUnsafe: { user?: { id: number; first_name?: string; last_name?: string; username?: string; language_code?: string } };
  platform: string;
  version: string;
  colorScheme: 'light' | 'dark';
  ready(): void;
  expand(): void;
  isVersionAtLeast(version: string): boolean;
  setHeaderColor(color: string): void;
  setBackgroundColor(color: string): void;
  setBottomBarColor?(color: string): void;
  onEvent(event: 'themeChanged', handler: EventHandler): void;
  offEvent(event: 'themeChanged', handler: EventHandler): void;
  MainButton: BottomButton;
  BackButton: BackButtonApi;
  HapticFeedback?: {
    impactOccurred(style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft'): void;
    notificationOccurred(type: 'error' | 'success' | 'warning'): void;
  };
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

export function getWebApp(): TelegramWebApp | null {
  if (typeof window === 'undefined') return null;
  return window.Telegram?.WebApp ?? null;
}

/** Haqiqiy Telegram klienti ichidami (brauzerda platform = 'unknown'). */
export function isInsideTelegram(): boolean {
  const webApp = getWebApp();
  return Boolean(webApp && webApp.platform !== 'unknown');
}

export function haptic(type: 'success' | 'error' | 'light' = 'light'): void {
  const feedback = getWebApp()?.HapticFeedback;
  if (!feedback) return;
  if (type === 'light') feedback.impactOccurred('light');
  else feedback.notificationOccurred(type);
}

export function useTelegram() {
  return { webApp: getWebApp(), isTelegram: isInsideTelegram(), haptic };
}

interface MainButtonOptions {
  text: string;
  onClick: () => void;
  visible?: boolean;
  disabled?: boolean;
  loading?: boolean;
}

/** Telegram MainButton'ni boshqaradi. Telegram'dan tashqarida hech narsa qilmaydi. */
export function useMainButton({ text, onClick, visible = true, disabled = false, loading = false }: MainButtonOptions): void {
  const handlerRef = useRef(onClick);
  useLayoutEffect(() => {
    handlerRef.current = onClick;
  });

  useEffect(() => {
    if (!isInsideTelegram()) return;
    const button = getWebApp()!.MainButton;
    const handler = () => handlerRef.current();
    button.onClick(handler);
    return () => {
      button.offClick(handler);
      button.hideProgress();
      button.setParams({ is_visible: false });
    };
  }, []);

  useEffect(() => {
    if (!isInsideTelegram()) return;
    const button = getWebApp()!.MainButton;
    const styles = getComputedStyle(document.documentElement);
    button.setParams({
      text,
      is_visible: visible,
      is_active: !disabled && !loading,
      color: styles.getPropertyValue('--app-rose').trim() || undefined,
      text_color: styles.getPropertyValue('--app-on-rose').trim() || undefined,
    });
    if (loading) button.showProgress(false);
    else button.hideProgress();
  }, [text, visible, disabled, loading]);
}

/** Telegram BackButton: handler berilsa ko'rsatiladi. */
export function useBackButton(onBack: (() => void) | null): void {
  const handlerRef = useRef(onBack);
  useLayoutEffect(() => {
    handlerRef.current = onBack;
  });
  const enabled = onBack !== null;

  useEffect(() => {
    if (!isInsideTelegram() || !enabled) return;
    const backButton = getWebApp()!.BackButton;
    const handler = () => handlerRef.current?.();
    backButton.onClick(handler);
    backButton.show();
    return () => {
      backButton.offClick(handler);
      backButton.hide();
    };
  }, [enabled]);
}
