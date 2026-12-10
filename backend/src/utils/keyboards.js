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

/* --------------------- Buyruqlar ro'yxati va menyu tugmasi --------------------- */

const BOT_COMMANDS = ['start', 'language', 'market'];

function commandsFor(lang) {
  return BOT_COMMANDS.map((command) => ({ command, description: t(lang, `commands.${command}`) }));
}

/**
 * Bitta chat uchun buyruqlar ro'yxati va "Do'kon" menyu tugmasini foydalanuvchi TANLAGAN tilga o'rnatadi.
 * Chat darajasidagi buyruqlar Telegram ilovasi tiliga qarab o'rnatilganlaridan ustun turadi.
 * @param {import('grammy').Api} api
 * @param {number|string} chatId shaxsiy chat = foydalanuvchining telegram_id si
 * @param {string} lang
 * @param {string} webAppUrl Mini App manzili (https bo'lmasa menyu tugmasi o'zgartirilmaydi)
 */
async function applyChatLanguage(api, chatId, lang, webAppUrl) {
  await api.setMyCommands(commandsFor(lang), { scope: { type: 'chat', chat_id: chatId } });
  if (isHttpsUrl(webAppUrl)) {
    await api.setChatMenuButton({
      chat_id: chatId,
      menu_button: { type: 'web_app', text: t(lang, 'menu.menuButton'), web_app: { url: webAppUrl } },
    });
  }
}

module.exports = {
  CALLBACK_PATTERNS,
  isHttpsUrl,
  orderedLanguages,
  languageKeyboard,
  marketKeyboard,
  mainMenuKeyboard,
  adminLinkKeyboard,
  commandsFor,
  applyChatLanguage,
};
