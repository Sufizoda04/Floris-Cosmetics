'use strict';

/**
 * Mini App so'rovlarini tekshirish: Authorization: tma <initData>
 *
 * Telegram qoidasi: secret_key = HMAC_SHA256(key="WebAppData", msg=bot_token)
 *                   hash       = hex(HMAC_SHA256(key=secret_key, msg=data_check_string))
 * data_check_string: hash'dan boshqa barcha maydonlar, alifbo tartibida, "key=value", "\n" bilan.
 * Bot API 8.0+ dagi `signature` maydoni bilan ham, usiz ham tekshiriladi (ikkalasi ham bot tokeni bilan imzolangan).
 * Qo'shimcha: auth_date eskirmagan bo'lishi kerak (INITDATA_MAX_AGE_SEC).
 */

const crypto = require('node:crypto');
const { config } = require('../config/default');
const { AppError } = require('./error.middleware');
const { findOrCreateTelegramUser } = require('./auth.middleware');

const MAX_INIT_DATA_LENGTH = 8192;
const FUTURE_SKEW_SEC = 60;

const unauthorized = (code, message) => new AppError(code, message, 401);

function hmac(key, data) {
  return crypto.createHmac('sha256', key).update(data).digest();
}

function dataCheckString(params, excluded) {
  return [...params.entries()]
    .filter(([key]) => !excluded.includes(key))
    .map(([key, value]) => `${key}=${value}`)
    .sort()
    .join('\n');
}

function safeEqualHex(expectedBuffer, hexHash) {
  if (!/^[0-9a-f]{64}$/i.test(hexHash)) return false;
  const actual = Buffer.from(hexHash, 'hex');
  return actual.length === expectedBuffer.length && crypto.timingSafeEqual(actual, expectedBuffer);
}

/**
 * @param {string} initData
 * @param {string} botToken
 * @param {{ maxAgeSec: number, nowSec?: number }} options
 * @returns {{ user: { id: number, first_name?: string, last_name?: string, username?: string, language_code?: string }, authDate: number }}
 */
function verifyInitData(initData, botToken, { maxAgeSec, nowSec = Math.floor(Date.now() / 1000) }) {
  if (typeof initData !== 'string' || initData.length === 0 || initData.length > MAX_INIT_DATA_LENGTH) {
    throw unauthorized('INIT_DATA_MISSING', "Telegram ma'lumotlari yo'q");
  }

  const params = new URLSearchParams(initData);
  const hash = params.get('hash') ?? '';
  const secretKey = hmac('WebAppData', botToken);

  const valid = [['hash'], ['hash', 'signature']].some((excluded) =>
    safeEqualHex(hmac(secretKey, dataCheckString(params, excluded)), hash)
  );
  if (!valid) throw unauthorized('INIT_DATA_INVALID', "Telegram ma'lumotlari tasdiqlanmadi");

  const authDate = Number(params.get('auth_date'));
  if (!Number.isInteger(authDate) || authDate <= 0) {
    throw unauthorized('INIT_DATA_INVALID', "Telegram ma'lumotlari tasdiqlanmadi");
  }
  if (nowSec - authDate > maxAgeSec || authDate - nowSec > FUTURE_SKEW_SEC) {
    throw unauthorized('INIT_DATA_EXPIRED', "Sessiya eskirgan, Mini App'ni qayta oching");
  }

  let user;
  try {
    user = JSON.parse(params.get('user') ?? '');
  } catch {
    user = null;
  }
  if (!user || !Number.isSafeInteger(user.id) || user.id <= 0) {
    throw unauthorized('INIT_DATA_INVALID', "Telegram ma'lumotlari tasdiqlanmadi");
  }

  return { user, authDate };
}

/** Express middleware: req.user (bazadagi foydalanuvchi) va req.telegramUser (initData'dagi user). */
function telegramAuth() {
  return async (req, res, next) => {
    if (!config.bot.token) {
      throw new AppError('BOT_NOT_CONFIGURED', 'Bot sozlanmagan', 503);
    }
    const header = req.get('authorization') ?? '';
    const [scheme, ...rest] = header.split(' ');
    if (scheme !== 'tma' || rest.length === 0) {
      throw unauthorized('INIT_DATA_MISSING', "Telegram ma'lumotlari yo'q");
    }

    const { user } = verifyInitData(rest.join(' '), config.bot.token, {
      maxAgeSec: config.telegram.initDataMaxAgeSec,
    });

    req.telegramUser = user;
    req.user = await findOrCreateTelegramUser(user);
    next();
  };
}

module.exports = { verifyInitData, telegramAuth };
