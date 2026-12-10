'use strict';

/**
 * [Yangi fayl] Telegram'ni sozlash: webhook (secret_token bilan), 3 tildagi buyruqlar va tavsiflar, menyu tugmasi.
 *
 * Oddiy serverda bu ishni server o'zi ishga tushganda qiladi. Vercel'da "ishga tushish" bosqichi yo'q
 * (har so'rov alohida funksiya), shuning uchun deploy'dan keyin bir marta qo'lda ishga tushiriladi:
 *   BACKEND_URL, FRONTEND_URL, BOT_TOKEN, WEBHOOK_SECRET env'da production qiymatlari bilan bo'lishi kerak.
 *
 *   npm run bot:setup
 *   npm run bot:setup -- --avatar              # + bot avatari: frontend/public/images/logo.jpg
 *   npm run bot:setup -- --avatar=rasm.jpg     # + bot avatari: boshqa JPG fayl
 *
 * Avatar faqat so'ralganda qo'yiladi: har yuklash profilga yangi rasm qo'shadi.
 */

const path = require('node:path');
const fs = require('node:fs');
const { InputFile } = require('grammy');

const { config } = require('../src/config/default');
const { getBot, configureTelegram } = require('../src/core/bot');
const { sequelize } = require('../src/database/connection');

const DEFAULT_AVATAR = path.resolve(__dirname, '../../frontend/public/images/logo.jpg');

/** --avatar yoki --avatar=<fayl> bo'lsa fayl yo'lini, aks holda null qaytaradi. */
function avatarPath(argv) {
  const arg = argv.find((a) => a === '--avatar' || a.startsWith('--avatar='));
  if (!arg) return null;
  const file = arg.includes('=') ? path.resolve(arg.slice('--avatar='.length)) : DEFAULT_AVATAR;
  if (!/\.jpe?g$/i.test(file)) throw new Error('Avatar JPG formatida bo\'lishi kerak');
  if (!fs.existsSync(file)) throw new Error(`Avatar fayli topilmadi: ${file}`);
  return file;
}

async function main() {
  const bot = getBot();
  if (!bot) throw new Error("BOT_TOKEN yo'q");
  if (!config.urls.backend || !config.bot.webhookSecret) throw new Error("BACKEND_URL va WEBHOOK_SECRET kerak");
  if (!config.urls.backend.startsWith('https://')) throw new Error('BACKEND_URL https bo\'lishi kerak');

  const avatar = avatarPath(process.argv.slice(2));

  await configureTelegram(bot);
  if (avatar) {
    await bot.api.setMyProfilePhoto({ type: 'static', photo: new InputFile(avatar) });
    console.log(`Avatar o'rnatildi: ${path.basename(avatar)}`);
  }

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
