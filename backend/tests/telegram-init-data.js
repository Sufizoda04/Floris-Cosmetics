'use strict';

/**
 * Testlar uchun: Telegram kabi initData yaratadi va bot tokeni bilan imzolaydi.
 * (Faqat test va lokal sinov uchun; production kodi bundan foydalanmaydi.)
 */

const crypto = require('node:crypto');

/**
 * @param {string} botToken
 * @param {{ user: object, authDate?: number, extra?: Record<string, string>, signatureInHash?: boolean }} options
 * @returns {string} URL-encoded initData
 */
function signInitData(botToken, { user, authDate = Math.floor(Date.now() / 1000), extra = {}, signatureInHash = true }) {
  const fields = {
    query_id: 'AAHdF6IQAAAAAN0XohDhrOrc',
    user: JSON.stringify(user),
    auth_date: String(authDate),
    signature: 'dGVzdC1zaWduYXR1cmU',
    ...extra,
  };
  const checked = Object.entries(fields)
    .filter(([key]) => signatureInHash || key !== 'signature')
    .map(([key, value]) => `${key}=${value}`)
    .sort()
    .join('\n');
  const secretKey = crypto.createHmac('sha256', 'WebAppData').update(botToken).digest();
  const hash = crypto.createHmac('sha256', secretKey).update(checked).digest('hex');
  return new URLSearchParams({ ...fields, hash }).toString();
}

module.exports = { signInitData };
