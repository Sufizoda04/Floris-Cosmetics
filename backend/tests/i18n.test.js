'use strict';

require('./setup-env');

const { test } = require('node:test');
const assert = require('node:assert/strict');
const i18n = require('../src/utils/i18n');

const NBSP = ' ';

test('t(): tanlangan til, params va noma\'lum tilda "uz"', () => {
  assert.equal(i18n.t('ru', 'market.changed', { market: 'X' }), '✅ Регион: X');
  assert.equal(i18n.t('en', 'language.prompt'), '🌐 Choose a language');
  assert.equal(i18n.t('ko', 'language.prompt'), '🌐 Tilni tanlang');
  assert.equal(i18n.t(null, 'language.prompt'), '🌐 Tilni tanlang');
});

test('t(): params HTML-escape qilinadi, shablondagi HTML saqlanadi', () => {
  const text = i18n.t('uz', 'notify.paymentRejected', { orderNumber: 'FC-000001', reason: '<b>x</b> & "y"' });
  assert.ok(text.includes('<b>FC-000001</b>'));
  assert.ok(text.includes('&lt;b&gt;x&lt;/b&gt; &amp; &quot;y&quot;'));
});

test("t(): berilmagan placeholder o'zgarishsiz qoladi, noma'lum kalit xato beradi", () => {
  assert.equal(i18n.t('uz', 'market.changed'), '✅ Bozor: {market}');
  assert.throws(() => i18n.t('uz', 'no.such.key'), /topilmadi/);
});

test('formatMoney: valyuta va til bo\'yicha', () => {
  assert.equal(i18n.formatMoney(739000, 'UZS', 'uz'), `739${NBSP}000 so'm`);
  assert.equal(i18n.formatMoney(739000, 'UZS', 'ru'), `739${NBSP}000 сум`);
  assert.equal(i18n.formatMoney(739000, 'UZS', 'en'), '739,000 sum');
  assert.equal(i18n.formatMoney(21000, 'KRW', 'uz'), `21${NBSP}000 ₩`);
  assert.equal(i18n.formatMoney(21000, 'KRW', 'en'), '₩21,000');
  assert.equal(i18n.formatMoney(1234567, 'UZS', 'en'), '1,234,567 sum');
  assert.equal(i18n.formatMoney(500, 'KRW', 'en'), '₩500');
  assert.equal(i18n.formatMoney(0, 'UZS', 'en'), '0 sum');
  assert.throws(() => i18n.formatMoney(1, 'USD', 'uz'));
});

test('formatDate va tilni aniqlash', () => {
  assert.equal(i18n.formatDate('2026-12-27'), '27.12.2026');
  assert.equal(i18n.matchLanguage('en-US'), 'en');
  assert.equal(i18n.matchLanguage('ko'), null);
  assert.equal(i18n.resolveLanguage('ru', 'en'), 'ru');
  assert.equal(i18n.resolveLanguage(null, 'en-GB'), 'en');
  assert.equal(i18n.resolveLanguage(null, 'ko'), 'uz');
});

test('pickLocalized: tarjima bo\'lmasa "uz"', () => {
  const name = { uz: 'Krem', ru: 'Крем', en: '  ' };
  assert.equal(i18n.pickLocalized(name, 'ru'), 'Крем');
  assert.equal(i18n.pickLocalized(name, 'en'), 'Krem');
  assert.equal(i18n.pickLocalized(null, 'en'), '');
});
