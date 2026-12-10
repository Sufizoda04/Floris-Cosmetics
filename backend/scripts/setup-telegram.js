'use strict';

/**
 * [Yangi fayl] Telegram'ni sozlash: webhook (secret_token bilan), 3 tildagi buyruqlar, menyu tugmasi.
 *
 * Oddiy serverda bu ishni server o'zi ishga tushganda qiladi. Vercel'da "ishga tushish" bosqichi yo'q
 * (har so'rov alohida funksiya), shuning uchun deploy'dan keyin bir marta qo'lda ishga tushiriladi:
 *   BACKEND_URL, FRONTEND_URL, BOT_TOKEN, WEBHOOK_SECRET env'da production qiymatlari bilan bo'lishi kerak.
 *
 *   npm run bot:setup
 */

const { config } = require('../src/config/default');
const { getBot, configureTelegram } = require('../src/core/bot');
const { sequelize } = require('../src/database/connection');

async function main() {
  const bot = getBot();
  if (!bot) throw new Error("BOT_TOKEN yo'q");
  if (!config.urls.backend || !config.bot.webhookSecret) throw new Error("BACKEND_URL va WEBHOOK_SECRET kerak");
  if (!config.urls.backend.startsWith('https://')) throw new Error('BACKEND_URL https bo\'lishi kerak');

  await configureTelegram(bot);

  const info = await bot.api.getWebhookInfo();
  console.log(`Bot: @${bot.botInfo.username}`);
  console.log(`Webhook: ${info.url}`);
  console.log(`Kutilayotgan update'lar: ${info.pending_update_count}`);
  if (info.last_error_message) console.log(`Oxirgi xato: ${info.last_error_message}`);
  console.log(`Mini App: ${config.urls.frontend}`);
}

main()
  .catch((err) => {
    console.error(`Xatolik: ${err.message}`);
    process.exitCode = 1;
  })
  .finally(() => sequelize.close());
