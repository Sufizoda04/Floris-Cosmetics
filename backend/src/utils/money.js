'use strict';

/**
 * Pul hisobi faqat butun sonlarda. Oraliq hisoblar BigInt'da bajariladi,
 * shuning uchun float xatoliklari (90000 * 1.1 = 99000.00000000001) bo'lmaydi.
 */

/** PostgreSQL INTEGER ustunining yuqori chegarasi. */
const MAX_DB_INT = 2_147_483_647;

/**
 * @param {unknown} value
 * @param {string} label xato xabari uchun nom
 * @returns {asserts value is number}
 */
function assertNonNegativeInt(value, label) {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new TypeError(`${label}: manfiy bo'lmagan butun son kutilgan, keldi: ${String(value)}`);
  }
}

/**
 * BigInt bo'lish, natija yuqoriga yaxlitlanadi: ceil(a / b).
 * @param {bigint} numerator   >= 0
 * @param {bigint} denominator > 0
 */
function ceilDiv(numerator, denominator) {
  if (typeof numerator !== 'bigint' || typeof denominator !== 'bigint') {
    throw new TypeError('ceilDiv: BigInt argumentlar kutilgan');
  }
  if (numerator < 0n || denominator <= 0n) {
    throw new RangeError('ceilDiv: surat >= 0 va maxraj > 0 bo\'lishi kerak');
  }
  return (numerator + denominator - 1n) / denominator;
}

/**
 * BigInt natijani bazaga yoziladigan oddiy songa aylantiradi (INTEGER chegarasi tekshiriladi).
 * @param {bigint} value
 * @param {string} label
 */
function toDbInt(value, label) {
  if (typeof value !== 'bigint') throw new TypeError(`${label}: BigInt kutilgan`);
  if (value < 0n || value > BigInt(MAX_DB_INT)) {
    throw new RangeError(`${label}: qiymat 0..${MAX_DB_INT} oralig'idan tashqarida (${value})`);
  }
  return Number(value);
}

/**
 * Butun sonni qadamga (standart 1000) yuqoriga yaxlitlaydi: 1 -> 1000, 1000 -> 1000, 1001 -> 2000.
 * @param {number} value
 * @param {number} [step]
 */
function roundUpToStep(value, step = 1000) {
  assertNonNegativeInt(value, 'Qiymat');
  assertNonNegativeInt(step, 'Qadam');
  if (step === 0) throw new RangeError("Qadam 0 bo'lishi mumkin emas");
  const big = BigInt(step);
  return toDbInt(ceilDiv(BigInt(value), big) * big, 'Yaxlitlangan qiymat');
}

/**
 * Butun sonlarni qo'shadi va INTEGER chegarasidan oshmasligini tekshiradi.
 * @param {number[]} values
 * @param {string} label
 */
function sumInts(values, label) {
  let total = 0n;
  for (const value of values) {
    assertNonNegativeInt(value, label);
    total += BigInt(value);
  }
  return toDbInt(total, label);
}

/**
 * Ikki butun sonni ko'paytiradi va INTEGER chegarasidan oshmasligini tekshiradi.
 * @param {number} a
 * @param {number} b
 * @param {string} label
 */
function multiplyInts(a, b, label) {
  assertNonNegativeInt(a, label);
  assertNonNegativeInt(b, label);
  return toDbInt(BigInt(a) * BigInt(b), label);
}

/**
 * "9.35" -> 93500 (decimals = 4). Float ishlatilmaydi: satr bo'laklarga ajratiladi.
 * @param {string} text manfiy bo'lmagan o'nli son, nuqta yoki vergul bilan
 * @param {number} decimals kasr xonalar soni (masshtab = 10^decimals)
 * @returns {number|null} noto'g'ri bo'lsa null
 */
function parseScaledDecimal(text, decimals) {
  const match = new RegExp(`^(\\d{1,9})(?:[.,](\\d{1,${decimals}}))?$`).exec(String(text ?? '').trim());
  if (!match) return null;
  const [, whole, fraction = ''] = match;
  const value = BigInt(whole) * 10n ** BigInt(decimals) + BigInt(fraction.padEnd(decimals, '0') || '0');
  return value > BigInt(MAX_DB_INT) ? null : Number(value);
}

/** 93500 (decimals = 4) -> "9.35"; ortiqcha nollar olib tashlanadi. */
function formatScaledDecimal(value, decimals) {
  assertNonNegativeInt(value, 'Qiymat');
  const scale = 10 ** decimals;
  const whole = Math.trunc(value / scale);
  const fraction = String(value % scale).padStart(decimals, '0').replace(/0+$/, '');
  return fraction ? `${whole}.${fraction}` : String(whole);
}

module.exports = {
  MAX_DB_INT,
  parseScaledDecimal,
  formatScaledDecimal,
  assertNonNegativeInt,
  ceilDiv,
  toDbInt,
  roundUpToStep,
  sumInts,
  multiplyInts,
};
