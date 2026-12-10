'use strict';

/**
 * grammY bot instansiyasi (faqat webhook rejimi, polling ishlatilmaydi).
 */

const { Bot } = require('grammy');
const { config } = require('../config/default');
const logger = require('../utils/logger');
const { t, SUPPORTED_LANGUAGES } = require('../utils/i18n');
const { isHttpsUrl } = require('../utils/keyboards');
const { registerBotRoutes } = require('../routes/bot.routes');

const BOT_COMMANDS = ['start', 'language', 'market'];
const ALLOWED_UPDATES = ['message', 'callback_query'];

/**
 * @param {{ token: string, botInfo?: import('grammy/types').UserFromGetMe }} options
 *   botInfo testlarda beriladi (getMe chaqirilmasligi uchun)
 */
function createBot({ token, botInfo }) {
  const bot = new Bot(token, { botInfo });

  // Handler xatosi webhook'ga 500 qaytarmasin: aks holda Telegram bitta update'ni qayta-qayta yuboradi
  const safe = bot.errorBoundary((err) => {
    logger.error({ err: err.error, updateId: err.ctx?.update?.update_id }, 'Bot handlerida xatolik');
  });
  registerBotRoutes(safe);

  return bot;
}

let instance = null;

/** BOT_TOKEN bo'lsa yagona bot instansiyasini qaytaradi, bo'lmasa null. */
function getBot() {
  if (!config.bot.token) return null;
  if (!instance) instance = createBot({ token: config.bot.token });
  return instance;
}

function commandsFor(lang) {
  return BOT_COMMANDS.map((command) => ({ command, description: t(lang, `commands.${command}`) }));
}

/**
 * Server ishga tushganda: buyruqlar ro'yxati (3 tilda), bot tavsiflari (o'zbekcha), standart menyu tugmasi va webhook.
 * Webhook faqat BACKEND_URL va WEBHOOK_SECRET bo'lsa o'rnatiladi.
 * @param {Bot} bot
 */
async function configureTelegram(bot) {
  await bot.init();
  logger.info(`Bot: @${bot.botInfo.username}`);

  await bot.api.setMyCommands(commandsFor('uz'));
  // Bo'sh chatda (Start bosilishidan oldin) va profil sahifasida ko'rinadigan matnlar.
  // Do'kon egasi talabi: hamma uchun o'zbekcha. Tilga xos tavsiflar o'chiriladi (bo'sh satr),
  // shunda Telegram ilovasi ruscha/inglizcha bo'lsa ham standart (o'zbekcha) matn ko'rinadi.
  await bot.api.setMyDescription(t('uz', 'botProfile.description'));
  await bot.api.setMyShortDescription(t('uz', 'botProfile.shortDescription'));
  for (const lang of SUPPORTED_LANGUAGES) {
    await bot.api.setMyCommands(commandsFor(lang), { language_code: lang });
    await bot.api.setMyDescription('', { language_code: lang });
    await bot.api.setMyShortDescription('', { language_code: lang });
  }

  if (isHttpsUrl(config.urls.frontend)) {
    await bot.api.setChatMenuButton({
      menu_button: { type: 'web_app', text: t('uz', 'menu.menuButton'), web_app: { url: config.urls.frontend } },
    });
  } else {
    logger.warn("FRONTEND_URL https emas: Mini App tugmasi o'rnatilmadi");
  }

  if (config.urls.backend && config.bot.webhookSecret) {
    const url = `${config.urls.backend}${config.bot.webhookPath}`;
    await bot.api.setWebhook(url, {
      secret_token: config.bot.webhookSecret,
      allowed_updates: ALLOWED_UPDATES,
    });
    logger.info(`Webhook o'rnatildi: ${url}`);
  } else {
    logger.warn("BACKEND_URL yoki WEBHOOK_SECRET yo'q: webhook o'rnatilmadi (bot xabarlarni qabul qilmaydi)");
  }
}

module.exports = { createBot, getBot, configureTelegram, ALLOWED_UPDATES };
