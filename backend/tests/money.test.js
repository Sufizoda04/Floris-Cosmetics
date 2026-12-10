'use strict';

require('./setup-env');

const { test } = require('node:test');
const assert = require('node:assert/strict');
const money = require('../src/utils/money');

test('roundUpToStep: 1000 ga yuqoriga yaxlitlaydi', () => {
  assert.equal(money.roundUpToStep(0), 0);
  assert.equal(money.roundUpToStep(1), 1000);
  assert.equal(money.roundUpToStep(999), 1000);
  assert.equal(money.roundUpToStep(1000), 1000);
  assert.equal(money.roundUpToStep(1001), 2000);
  assert.equal(money.roundUpToStep(231660), 232000);
  assert.equal(money.roundUpToStep(999_999), 1_000_000);
  assert.equal(money.roundUpToStep(1234, 100), 1300);
});

test("roundUpToStep: noto'g'ri qiymatlarni rad etadi", () => {
  for (const bad of [-1, 1.5, Number.NaN, Infinity, '1000', null, undefined]) {
    assert.throws(() => money.roundUpToStep(bad), TypeError, `qiymat: ${String(bad)}`);
  }
  assert.throws(() => money.roundUpToStep(10, 0), RangeError);
});

test('ceilDiv: BigInt bo\'lishni yuqoriga yaxlitlaydi', () => {
  assert.equal(money.ceilDiv(0n, 7n), 0n);
  assert.equal(money.ceilDiv(7n, 7n), 1n);
  assert.equal(money.ceilDiv(8n, 7n), 2n);
  assert.throws(() => money.ceilDiv(1n, 0n), RangeError);
  assert.throws(() => money.ceilDiv(-1n, 2n), RangeError);
  assert.throws(() => money.ceilDiv(1, 2), TypeError);
});

test('toDbInt: INTEGER chegarasidan oshsa xato beradi', () => {
  assert.equal(money.toDbInt(BigInt(money.MAX_DB_INT), 'x'), money.MAX_DB_INT);
  assert.throws(() => money.toDbInt(BigInt(money.MAX_DB_INT) + 1n, 'x'), RangeError);
  assert.throws(() => money.toDbInt(-1n, 'x'), RangeError);
});

test("sumInts va multiplyInts: butun sonlar va chegara", () => {
  assert.equal(money.sumInts([1000, 2500, 0], 's'), 3500);
  assert.equal(money.sumInts([], 's'), 0);
  assert.equal(money.multiplyInts(276000, 3, 'm'), 828000);
  assert.throws(() => money.sumInts([money.MAX_DB_INT, 1], 's'), RangeError);
  assert.throws(() => money.multiplyInts(2_000_000_000, 2, 'm'), RangeError);
  assert.throws(() => money.sumInts([1.5], 's'), TypeError);
});

test("parseScaledDecimal: kursni (×10000) va ustamani (×100) floatsiz o'giradi", () => {
  assert.equal(money.parseScaledDecimal('9', 4), 90000);
  assert.equal(money.parseScaledDecimal('9.35', 4), 93500);
  assert.equal(money.parseScaledDecimal('9,3456', 4), 93456);
  assert.equal(money.parseScaledDecimal(' 0.0001 ', 4), 1);
  assert.equal(money.parseScaledDecimal('12.5', 2), 1250);
  assert.equal(money.parseScaledDecimal('0.1', 2), 10);
  for (const bad of ['', '-1', '9.12345', '1e3', 'abc', '9.', '.5', null, undefined, '999999999999']) {
    assert.equal(money.parseScaledDecimal(bad, 4), null, String(bad));
  }
});

test('formatScaledDecimal: teskari o\'girish', () => {
  assert.equal(money.formatScaledDecimal(93500, 4), '9.35');
  assert.equal(money.formatScaledDecimal(90000, 4), '9');
  assert.equal(money.formatScaledDecimal(93456, 4), '9.3456');
  assert.equal(money.formatScaledDecimal(1, 4), '0.0001');
  assert.equal(money.formatScaledDecimal(1250, 2), '12.5');
  for (const value of [0, 1, 93500, 123456789]) {
    assert.equal(money.parseScaledDecimal(money.formatScaledDecimal(value, 4), 4), value);
  }
});
