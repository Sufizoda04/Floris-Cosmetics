'use strict';

/**
 * Bot uchun ko'p tillilik: t(lang, key, params), pul va sana formati, JSONB matnlar ({ uz, ru, en }).
 * Matnlar faqat src/locales/*.json dan olinadi. Tarjima topilmasa "uz" ishlatiladi.
 *
 * Bot xabarlari parse_mode: 'HTML' bilan yuboriladi. Shablon (locale) ishonchli HTML,
 * params esa foydalanuvchi kiritgan bo'lishi mumkin, shuning uchun t() ularni HTML-escape qiladi.
 */

const { ENUMS } = require('../config/default');

const SUPPORTED_LANGUAGES = ENUMS.LANGUAGES;
const DEFAULT_LANGUAGE = ENUMS.DEFAULT_LANGUAGE;

const LOCALES = Object.freeze({
  uz: require('../locales/uz.json'),
  ru: require('../locales/ru.json'),
  en: require('../locales/en.json'),
});

function isSupportedLanguage(code) {
  return typeof code === 'string' && SUPPORTED_LANGUAGES.includes(code);
}

/** Telegram language_code ('ru', 'en-US', ...) -> qo'llab-quvvatlanadigan til yoki null. */
function matchLanguage(code) {
  if (typeof code !== 'string' || code.length < 2) return null;
  const short = code.slice(0, 2).toLowerCase();
  return isSupportedLanguage(short) ? short : null;
}

/** Foydalanuvchi tanlagan til, bo'lmasa Telegram tili, u ham bo'lmasa "uz". */
function resolveLanguage(savedLanguage, telegramLanguageCode) {
  if (isSupportedLanguage(savedLanguage)) return savedLanguage;
  return matchLanguage(telegramLanguageCode) ?? DEFAULT_LANGUAGE;
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function lookup(dictionary, key) {
  let node = dictionary;
  for (const part of key.split('.')) {
    if (node === null || typeof node !== 'object' || !(part in node)) return undefined;
    node = node[part];
  }
  return node;
}

/**
 * @param {string} lang
 * @param {string} key  masalan 'menu.welcome'
 * @param {Record<string, string|number>} [params] {name} o'rniga qo'yiladi (HTML-escape qilinadi)
 */
function t(lang, key, params = {}) {
  const language = isSupportedLanguage(lang) ? lang : DEFAULT_LANGUAGE;
  let template = lookup(LOCALES[language], key);
  if (typeof template !== 'string') template = lookup(LOCALES[DEFAULT_LANGUAGE], key);
  if (typeof template !== 'string') {
    throw new Error(`Tarjima kaliti topilmadi: ${key}`);
  }
  return template.replace(/\{(\w+)\}/g, (match, name) =>
    Object.prototype.hasOwnProperty.call(params, name) ? escapeHtml(params[name]) : match
  );
}

/** Raqamni guruhlaydi (uz/ru: 739 000, en: 739,000). */
function formatNumber(value, lang) {
  const separator = t(lang, 'money.groupSeparator');
  return String(Math.trunc(value)).replace(/\B(?=(\d{3})+(?!\d))/g, separator);
}

/**
 * @param {number} amount butun son
 * @param {'KRW'|'UZS'} currency
 * @param {string} lang
 * @returns {string} masalan "739 000 so'm", "₩21,000"
 */
function formatMoney(amount, currency, lang) {
  if (!ENUMS.CURRENCIES.includes(currency)) throw new Error(`Noma'lum valyuta: ${currency}`);
  return t(lang, `money.${currency}`, { amount: formatNumber(amount, lang) });
}

/** 'YYYY-MM-DD' -> 'DD.MM.YYYY' */
function formatDate(dateOnly) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dateOnly ?? ''));
  return match ? `${match[3]}.${match[2]}.${match[1]}` : String(dateOnly ?? '');
}

/** JSONB matndan kerakli tilni oladi; tarjima bo'lmasa "uz". */
function pickLocalized(text, lang) {
  if (!text || typeof text !== 'object') return '';
  const value = text[lang];
  if (typeof value === 'string' && value.trim() !== '') return value;
  return typeof text.uz === 'string' ? text.uz : '';
}

/**
 * JSONB matnni tekshiradi. Xato bo'lsa Error tashlaydi (Sequelize validator sifatida ishlatiladi).
 * @param {unknown} value
 * @param {{ requireUz?: boolean, maxLength?: number }} [options]
 */
function validateLocalizedText(value, { requireUz = true, maxLength = 5000 } = {}) {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error("Matn { uz, ru, en } ko'rinishidagi obyekt bo'lishi kerak");
  }
  for (const [key, text] of Object.entries(value)) {
    if (!isSupportedLanguage(key)) {
      throw new Error(`Noma'lum til kaliti: ${key}`);
    }
    if (typeof text !== 'string') {
      throw new Error(`"${key}" matni satr bo'lishi kerak`);
    }
    if (text.length > maxLength) {
      throw new Error(`"${key}" matni ${maxLength} belgidan oshmasligi kerak`);
    }
  }
  if (requireUz && !(typeof value.uz === 'string' && value.uz.trim() !== '')) {
    throw new Error("O'zbekcha (uz) matn majburiy");
  }
}

module.exports = {
  SUPPORTED_LANGUAGES,
  DEFAULT_LANGUAGE,
  LOCALES,
  isSupportedLanguage,
  matchLanguage,
  resolveLanguage,
  escapeHtml,
  t,
  formatNumber,
  formatMoney,
  formatDate,
  pickLocalized,
  validateLocalizedText,
};
