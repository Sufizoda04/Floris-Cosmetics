'use strict';

/**
 * [Yangi fayl] Javob qaytgandan keyin bajariladigan ishlar (Telegram xabarlari).
 *
 * Oddiy serverda promise shunchaki fonda tugaydi. Vercel'da esa funksiya javobdan keyin
 * to'xtatilishi mumkin: shuning uchun `waitUntil` bilan funksiya umri shu ish tugaguncha uzaytiriladi.
 * Xatolik hech qachon tashqariga chiqmaydi (faqat log qilinadi).
 */

const logger = require('./logger');

let waitUntil = null;
if (process.env.VERCEL) {
  try {
    ({ waitUntil } = require('@vercel/functions'));
  } catch {
    waitUntil = null;
  }
}

/**
 * @param {() => Promise<unknown>} task
 * @param {string} label log uchun nom
 * @returns {Promise<void>}
 */
function runInBackground(task, label) {
  const promise = Promise.resolve()
    .then(task)
    .then(() => undefined)
    .catch((err) => logger.error({ err }, `Fon vazifasida xatolik: ${label}`));
  if (waitUntil) {
    try {
      waitUntil(promise);
    } catch (err) {
      logger.warn({ err: err.message }, 'waitUntil ishlamadi');
    }
  }
  return promise;
}

module.exports = { runInBackground };
