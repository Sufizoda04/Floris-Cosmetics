'use strict';

/**
 * /start, /language, /market, til va bozor tanlash, Mini App tugmasi.
 *
 * Yangi foydalanuvchi oqimi: /start -> til -> bozor -> bosh menyu (🛍 Do'konni ochish).
 * Til yoki bozor tanlanmagan bo'lsa, istalgan xabarga shu qadam qayta so'raladi.
 */

const { config } = require('../config/default');
const logger = require('../utils/logger');
const { t, resolveLanguage, SUPPORTED_LANGUAGES } = require('../utils/i18n');
const keyboards = require('../utils/keyboards');

const HTML = { parse_mode: 'HTML' };

function userLanguage(ctx) {
  return resolveLanguage(ctx.dbUser?.language, ctx.from?.language_code);
}

/** Til hali noma'lum, shuning uchun so'rov 3 tilda: "🌐 Tilni tanlang / 🌐 Выберите язык / 🌐 Choose a language". */
function languagePromptText() {
  return SUPPORTED_LANGUAGES.map((lang) => t(lang, 'language.prompt')).join(' / ');
}

/** Eski xabarni tahrirlab bo'lmasa (juda eski, o'zgarmagan va h.k.) jarayonni to'xtatmaymiz. */
async function safeEditText(ctx, text) {
  try {
    await ctx.editMessageText(text, HTML);
  } catch (err) {
    logger.debug({ err: err.message }, 'Xabarni tahrirlab bo\'lmadi');
  }
}

async function askLanguage(ctx) {
  await ctx.reply(languagePromptText(), {
    reply_markup: keyboards.languageKeyboard({
      preferred: ctx.from?.language_code,
      current: ctx.dbUser.language,
    }),
  });
}

async function askMarket(ctx) {
  const lang = userLanguage(ctx);
  await ctx.reply(t(lang, 'market.prompt'), {
    reply_markup: keyboards.marketKeyboard(lang, ctx.dbUser.market),
  });
}

/** Har bir chat uchun menyu tugmasini foydalanuvchi tilida o'rnatadi (faqat https Mini App bo'lsa). */
async function updateChatMenuButton(ctx, lang) {
  try {
    await ctx.api.setChatMenuButton({
      chat_id: ctx.chat.id,
      menu_button: { type: 'web_app', text: t(lang, 'menu.menuButton'), web_app: { url: config.urls.frontend } },
    });
  } catch (err) {
    logger.warn({ err: err.message }, 'Menyu tugmasini o\'rnatib bo\'lmadi');
  }
}

async function sendMainMenu(ctx) {
  const lang = userLanguage(ctx);
  const { market } = ctx.dbUser;
  const shopReady = keyboards.isHttpsUrl(config.urls.frontend);

  let text = t(lang, 'menu.welcome', {
    market: t(lang, `market.${market}`),
    hint: t(lang, `market.hint${market}`),
  });
  if (!shopReady) text += `\n\n${t(lang, 'menu.shopUnavailable')}`;

  await ctx.reply(text, { ...HTML, reply_markup: keyboards.mainMenuKeyboard(lang, config.urls.frontend) });
  if (shopReady) await updateChatMenuButton(ctx, lang);
}

/** Onboarding'ning keyingi qadamini ko'rsatadi. */
async function continueOnboarding(ctx) {
  if (!ctx.dbUser.language) return askLanguage(ctx);
  if (!ctx.dbUser.market) return askMarket(ctx);
  return sendMainMenu(ctx);
}

/* ------------------------------- Handlerlar ------------------------------- */

async function handleStart(ctx) {
  await continueOnboarding(ctx);
}

async function handleLanguageCommand(ctx) {
  await askLanguage(ctx);
}

async function handleMarketCommand(ctx) {
  await askMarket(ctx);
}

async function handleLanguageSelected(ctx) {
  const lang = ctx.match[1];
  await ctx.dbUser.update({ language: lang });
  await ctx.answerCallbackQuery();
  await safeEditText(ctx, t(lang, 'language.changed'));
  await continueOnboarding(ctx);
}

async function handleMarketSelected(ctx) {
  const market = ctx.match[1];
  await ctx.dbUser.update({ market });
  await ctx.answerCallbackQuery();
  const lang = userLanguage(ctx);
  await safeEditText(ctx, t(lang, 'market.changed', { market: t(lang, `market.${market}`) }));
  await continueOnboarding(ctx);
}

async function handleMenuButton(ctx) {
  await ctx.answerCallbackQuery();
  if (ctx.match[1] === 'language') return askLanguage(ctx);
  return askMarket(ctx);
}

async function handleUnknownCallback(ctx) {
  await ctx.answerCallbackQuery();
}

/** Boshqa har qanday xabar: onboarding tugamagan bo'lsa davom ettiradi, aks holda do'konni taklif qiladi. */
async function handleOtherMessage(ctx) {
  if (!ctx.dbUser.language || !ctx.dbUser.market) return continueOnboarding(ctx);
  const lang = userLanguage(ctx);
  await ctx.reply(t(lang, 'menu.fallback'), {
    reply_markup: keyboards.mainMenuKeyboard(lang, config.urls.frontend),
  });
}

module.exports = {
  handleStart,
  handleLanguageCommand,
  handleMarketCommand,
  handleLanguageSelected,
  handleMarketSelected,
  handleMenuButton,
  handleUnknownCallback,
  handleOtherMessage,
};
