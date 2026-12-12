'use strict';

/**
 * Telegram foydalanuvchisini bazadan topadi yoki yaratadi.
 * Bot (grammY middleware) va Mini App (initData tekshiruvidan keyin) shu funksiyadan foydalanadi.
 */

const { User } = require('../models');

/**
 * @param {{ id: number, first_name?: string, last_name?: string, username?: string }} from Telegram user obyekti
 */
async function findOrCreateTelegramUser(from) {
  const profile = {
    first_name: from.first_name ? from.first_name.slice(0, 128) : null,
    last_name: from.last_name ? from.last_name.slice(0, 128) : null,
    username: from.username ? from.username.slice(0, 64) : null,
  };

  const where = { telegram_id: String(from.id) };

  // Odatiy holat: foydalanuvchi bor, bitta SELECT. (findOrCreate har safar tranzaksiya ochib 3 ta so'rov yuboradi.)
  let user = await User.findOne({ where });
  if (!user) {
    // Yangi foydalanuvchi: findOrCreate bir vaqtdagi ikki so'rovda ham bitta yozuv yaratadi
    [user] = await User.findOrCreate({ where, defaults: profile });
  }

  // Telegram profili o'zgargan bo'lsa yangilaymiz (til va bozorga tegilmaydi)
  const changes = Object.fromEntries(Object.entries(profile).filter(([key, value]) => user[key] !== value));
  if (Object.keys(changes).length > 0) await user.update(changes);

  return user;
}

/** grammY middleware: ctx.dbUser ga foydalanuvchini qo'yadi. Botlar va `from`siz yangilanishlar o'tkazib yuboriladi. */
function botUserMiddleware() {
  return async (ctx, next) => {
    if (!ctx.from || ctx.from.is_bot) return;
    ctx.dbUser = await findOrCreateTelegramUser(ctx.from);
    await next();
  };
}

module.exports = { findOrCreateTelegramUser, botUserMiddleware };
