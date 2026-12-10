'use strict';

require('./setup-env');

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { verifyInitData } = require('../src/middlewares/telegramAuth.middleware');
const { AppError } = require('../src/middlewares/error.middleware');
const { signInitData } = require('./telegram-init-data');

const TOKEN = '123456:TEST_TOKEN_not_real_xxxxxxxxxxxxxxxx';
const NOW = 1_800_000_000;
const USER = { id: 1001, first_name: 'Dilnoza', language_code: 'ru' };
const OPTIONS = { maxAgeSec: 86400, nowSec: NOW };

const failsWith = (code) => (err) => err instanceof AppError && err.code === code && err.status === 401;

test("to'g'ri imzolangan initData qabul qilinadi (signature hash ichida ham, tashqarida ham)", () => {
  for (const signatureInHash of [true, false]) {
    const initData = signInitData(TOKEN, { user: USER, authDate: NOW - 60, signatureInHash });
    const { user, authDate } = verifyInitData(initData, TOKEN, OPTIONS);
    assert.equal(user.id, 1001);
    assert.equal(user.language_code, 'ru');
    assert.equal(authDate, NOW - 60);
  }
});

test("o'zgartirilgan user (boshqa id) rad etiladi", () => {
  const initData = signInitData(TOKEN, { user: USER, authDate: NOW });
  const tampered = initData.replace(encodeURIComponent('"id":1001'), encodeURIComponent('"id":1002'));
  assert.notEqual(tampered, initData);
  assert.throws(() => verifyInitData(tampered, TOKEN, OPTIONS), failsWith('INIT_DATA_INVALID'));
});

test('boshqa bot tokeni bilan imzolangan initData rad etiladi', () => {
  const initData = signInitData('999999:OTHER_TOKEN_xxxxxxxxxxxxxxxxxxxxxxx', { user: USER, authDate: NOW });
  assert.throws(() => verifyInitData(initData, TOKEN, OPTIONS), failsWith('INIT_DATA_INVALID'));
});

test('eskirgan va kelajakdagi auth_date rad etiladi', () => {
  const old = signInitData(TOKEN, { user: USER, authDate: NOW - 86401 });
  assert.throws(() => verifyInitData(old, TOKEN, OPTIONS), failsWith('INIT_DATA_EXPIRED'));
  const future = signInitData(TOKEN, { user: USER, authDate: NOW + 3600 });
  assert.throws(() => verifyInitData(future, TOKEN, OPTIONS), failsWith('INIT_DATA_EXPIRED'));
  const edge = signInitData(TOKEN, { user: USER, authDate: NOW - 86400 });
  assert.equal(verifyInitData(edge, TOKEN, OPTIONS).user.id, 1001);
});

test("bo'sh, hash'siz, buzilgan hash va user'siz initData rad etiladi", () => {
  assert.throws(() => verifyInitData('', TOKEN, OPTIONS), failsWith('INIT_DATA_MISSING'));
  assert.throws(() => verifyInitData(undefined, TOKEN, OPTIONS), failsWith('INIT_DATA_MISSING'));
  assert.throws(() => verifyInitData('x'.repeat(9000), TOKEN, OPTIONS), failsWith('INIT_DATA_MISSING'));

  const initData = signInitData(TOKEN, { user: USER, authDate: NOW });
  const params = new URLSearchParams(initData);
  params.delete('hash');
  assert.throws(() => verifyInitData(params.toString(), TOKEN, OPTIONS), failsWith('INIT_DATA_INVALID'));
  params.set('hash', 'zz');
  assert.throws(() => verifyInitData(params.toString(), TOKEN, OPTIONS), failsWith('INIT_DATA_INVALID'));

  const noUser = signInitData(TOKEN, { user: USER, authDate: NOW, extra: { user: 'not-json' } });
  assert.throws(() => verifyInitData(noUser, TOKEN, OPTIONS), failsWith('INIT_DATA_INVALID'));
  const badId = signInitData(TOKEN, { user: { id: -5 }, authDate: NOW });
  assert.throws(() => verifyInitData(badId, TOKEN, OPTIONS), failsWith('INIT_DATA_INVALID'));
});
