/**
 * Tarjima, pul formati va kichik yordamchilar.
 * Matnlar faqat src/locales/*.json dan olinadi; tarjima bo'lmasa "uz" ishlatiladi.
 */

import uz from '@/locales/uz.json';
import ru from '@/locales/ru.json';
import en from '@/locales/en.json';
import adminUz from '@/locales/admin.uz.json';
import type { Currency, Language, LocalizedText } from '@/lib/api';

export const LANGUAGES: readonly Language[] = ['uz', 'ru', 'en'];
export const DEFAULT_LANGUAGE: Language = 'uz';
export const MARKET_CURRENCY = { KR: 'KRW', UZ: 'UZS' } as const;

type Dictionary = { [key: string]: string | Dictionary };
const DICTIONARIES: Record<Language, Dictionary> = { uz, ru, en };

export type TranslateParams = Record<string, string | number>;

export function isLanguage(value: unknown): value is Language {
  return typeof value === 'string' && (LANGUAGES as readonly string[]).includes(value);
}

/** Telegram language_code ('en-US' va h.k.) -> qo'llab-quvvatlanadigan til yoki null. */
export function matchLanguage(code: string | null | undefined): Language | null {
  const short = (code ?? '').slice(0, 2).toLowerCase();
  return isLanguage(short) ? short : null;
}

function lookup(dictionary: Dictionary, key: string): string | undefined {
  let node: string | Dictionary | undefined = dictionary;
  for (const part of key.split('.')) {
    if (node === undefined || typeof node === 'string') return undefined;
    node = node[part];
  }
  return typeof node === 'string' ? node : undefined;
}

export function hasTranslation(key: string): boolean {
  return lookup(DICTIONARIES[DEFAULT_LANGUAGE], key) !== undefined;
}

export function translate(lang: Language, key: string, params: TranslateParams = {}): string {
  const template = lookup(DICTIONARIES[lang], key) ?? lookup(DICTIONARIES[DEFAULT_LANGUAGE], key);
  if (template === undefined) {
    if (process.env.NODE_ENV !== 'production') console.warn(`Tarjima kaliti topilmadi: ${key}`);
    return key;
  }
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in params ? String(params[name]) : match));
}

/** Backend xato kodi -> foydalanuvchi tilidagi matn (noma'lum kod bo'lsa umumiy xabar). */
export function translateError(lang: Language, code: string | null | undefined): string {
  if (code === 'NETWORK_ERROR') return translate(lang, 'errors.network');
  const key = `errors.${code ?? ''}`;
  return hasTranslation(key) ? translate(lang, key) : translate(lang, 'errors.generic');
}

export function formatNumber(value: number, lang: Language): string {
  const separator = translate(lang, 'money.groupSeparator');
  return String(Math.trunc(value)).replace(/\B(?=(\d{3})+(?!\d))/g, separator);
}

/** 739000, 'UZS', 'uz' -> "739 000 so'm";  21000, 'KRW', 'en' -> "₩21,000" */
export function formatMoney(amount: number, currency: Currency, lang: Language): string {
  return translate(lang, `money.${currency}`, { amount: formatNumber(amount, lang) });
}

/** 'YYYY-MM-DD' yoki ISO sana -> 'DD.MM.YYYY' */
export function formatDate(value: string | null | undefined): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '');
  return match ? `${match[3]}.${match[2]}.${match[1]}` : '';
}

export function formatWeight(grams: number, lang: Language): string {
  if (grams >= 1000) {
    const kg = (Math.round(grams / 10) / 100).toFixed(2).replace(/\.?0+$/, '');
    return translate(lang, 'common.kilograms', { weight: lang === 'en' ? kg : kg.replace('.', ',') });
  }
  return translate(lang, 'common.grams', { weight: grams });
}

/** JSONB matndan kerakli tilni oladi; bo'lmasa "uz". */
export function pickLocalized(text: LocalizedText | null | undefined, lang: Language): string {
  const value = text?.[lang];
  if (value && value.trim() !== '') return value;
  return text?.uz ?? '';
}

/* -------------------------- Admin panel (faqat o'zbekcha) -------------------------- */

const ADMIN_DICTIONARY: Dictionary = adminUz;

/** Admin panel matni: src/locales/admin.uz.json dan. */
export function adminText(key: string, params: TranslateParams = {}): string {
  const template = lookup(ADMIN_DICTIONARY, key);
  if (template === undefined) {
    if (process.env.NODE_ENV !== 'production') console.warn(`Admin matn kaliti topilmadi: ${key}`);
    return key;
  }
  return template.replace(/\{(\w+)\}/g, (match, name: string) => (name in params ? String(params[name]) : match));
}

export function adminError(code: string | null | undefined): string {
  if (code === 'NETWORK_ERROR') return adminText('errors.network');
  const key = `errors.${code ?? ''}`;
  return lookup(ADMIN_DICTIONARY, key) !== undefined ? adminText(key) : adminText('errors.generic');
}

/** ISO vaqt -> 'DD.MM.YYYY HH:MM' (brauzer vaqt zonasida). */
export function formatDateTime(value: string | null | undefined): string {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}
