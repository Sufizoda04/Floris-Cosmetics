'use strict';

require('./setup-env');

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { z } = require('zod');
const { ValidationError, ValidationErrorItem, UniqueConstraintError } = require('sequelize');
const { AppError, errorHandler, notFoundHandler } = require('../src/middlewares/error.middleware');

function run(handler, err) {
  const res = {
    headersSent: false,
    statusCode: 200,
    body: undefined,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  const req = { method: 'GET', originalUrl: '/test' };
  if (err === undefined) handler(req, res);
  else handler(err, req, res, () => {});
  return res;
}

test('AppError -> o\'z kodi va holati', () => {
  const res = run(errorHandler, new AppError('CART_EMPTY', "Savat bo'sh", 400));
  assert.equal(res.statusCode, 400);
  assert.deepEqual(res.body, { error: { code: 'CART_EMPTY', message: "Savat bo'sh" } });
});

test('ZodError -> 400 VALIDATION_ERROR, maydon yo\'li bilan', () => {
  const parsed = z.object({ phone: z.string().min(5, 'Telefon juda qisqa') }).safeParse({ phone: '1' });
  const res = run(errorHandler, parsed.error);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.error.code, 'VALIDATION_ERROR');
  assert.equal(res.body.error.message, 'Telefon juda qisqa');
  assert.deepEqual(res.body.error.details, [{ path: 'phone', message: 'Telefon juda qisqa' }]);
});

test('Sequelize: unikal -> 409, validatsiya -> 400', () => {
  assert.equal(run(errorHandler, new UniqueConstraintError({})).statusCode, 409);
  const validation = new ValidationError('x', [new ValidationErrorItem("O'zbekcha (uz) matn majburiy", 'Validation error', 'name')]);
  const res = run(errorHandler, validation);
  assert.equal(res.statusCode, 400);
  assert.equal(res.body.error.message, "O'zbekcha (uz) matn majburiy");
});

test("noto'g'ri JSON -> 400, noma'lum xato -> 500 (ichki tafsilot oshkor qilinmaydi)", () => {
  assert.equal(run(errorHandler, Object.assign(new SyntaxError('bad'), { type: 'entity.parse.failed' })).body.error.code, 'INVALID_JSON');
  const res = run(errorHandler, new Error('SELECT * FROM secret_table failed'));
  assert.equal(res.statusCode, 500);
  assert.deepEqual(res.body, { error: { code: 'INTERNAL_ERROR', message: 'Ichki xatolik yuz berdi' } });
});

test('404 ishlovchisi', () => {
  const res = run(notFoundHandler);
  assert.equal(res.statusCode, 404);
  assert.equal(res.body.error.code, 'NOT_FOUND');
});
