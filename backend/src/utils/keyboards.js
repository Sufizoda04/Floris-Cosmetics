'use strict';

/**
 * Bot tugmalari shablonlari. Tugma matnlari faqat locales/*.json dan olinadi.
 *
 * callback_data formati:
 *   lang:<uz|ru|en>       til tanlash
 *   market:<KR|UZ>        bozor tanlash
 *   menu:<language|market> bosh menyudagi tugmalar
 */

const { InlineKeyboard } = require('grammy');
const { ENUMS } = require('../config/default');
const { t, matchLanguage, SUPPORTED_LANGUAGES } = require('./i18n');

const SELECTED_MARK = ' ✓';

const CALLBACK_PATTERNS = Object.freeze({
  language: new RegExp(`^lang:(${ENUMS.LANGUAGES.join('|')})$`),
  market: new RegExp(`^market:(${ENUMS.MARKETS.join('|')})$`),
  menu: /^menu:(language|market)$/,
});

/** Telegram web_app va URL tugmalari faqat https manzilni qabul qiladi. */
function isHttpsUrl(url) {
  try {
    return new URL(url).protocol === 'https:';
  } catch {
    return false;
  }
}

/** Mos til birinchi, qolganlari standart tartibda. */
function orderedLanguages(first) {
  const preferred = matchLanguage(first);
  return preferred ? [preferred, ...SUPPORTED_LANGUAGES.filter((lang) => lang !== preferred)] : [...SUPPORTED_LANGUAGES];
}

/**
 * @param {{ preferred?: string, current?: string|null }} [options]
 *   preferred: Telegram language_code (birinchi taklif qilinadi), current: hozirgi til (✓ bilan belgilanadi)
 */
function languageKeyboard({ preferred, current } = {}) {
  const keyboard = new InlineKeyboard();
  for (const lang of orderedLanguages(current ?? preferred)) {
    const label = t(lang, 'language.name') + (lang === current ? SELECTED_MARK : '');
    keyboard.text(label, `lang:${lang}`).row();
  }
  return keyboard;
}

/**
 * @param {string} lang
 * @param {string|null} [current]
 */
function marketKeyboard(lang, current) {
  const keyboard = new InlineKeyboard();
  for (const market of ENUMS.MARKETS) {
    const label = t(lang, `market.${market}`) + (market === current ? SELECTED_MARK : '');
    keyboard.text(label, `market:${market}`).row();
  }
  return keyboard;
}

/**
 * Bosh menyu: Mini App tugmasi (faqat https bo'lsa) va til/bozor tugmalari.
 * @param {string} lang
 * @param {string} webAppUrl
 */
function mainMenuKeyboard(lang, webAppUrl) {
  const keyboard = new InlineKeyboard();
  if (isHttpsUrl(webAppUrl)) {
    keyboard.webApp(t(lang, 'menu.openShop'), webAppUrl).row();
  }
  keyboard.text(t(lang, 'menu.changeLanguage'), 'menu:language').text(t(lang, 'menu.changeMarket'), 'menu:market');
  return keyboard;
}

/**
 * Admin xabaridagi "Admin panelda ochish" tugmasi (https bo'lmasa tugma qo'yilmaydi).
 * @param {string} url
 * @returns {InlineKeyboard|undefined}
 */
function adminLinkKeyboard(url) {
  if (!isHttpsUrl(url)) return undefined;
  return new InlineKeyboard().url(t('uz', 'admin.openInPanel'), url);
}

module.exports = {
  CALLBACK_PATTERNS,
  isHttpsUrl,
  orderedLanguages,
  languageKeyboard,
  marketKeyboard,
  mainMenuKeyboard,
  adminLinkKeyboard,
};
