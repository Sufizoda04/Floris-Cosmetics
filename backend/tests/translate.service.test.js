'use strict';

/**
 * Avto-tarjima: haqiqiy @anthropic-ai/sdk ishlatiladi, faqat tarmoq (fetch) ushlab olinadi.
 * Claude API'ga so'rov yuborilmaydi, pul sarflanmaydi.
 */

require('./setup-env');
process.env.AI_API_KEY = 'sk-ant-test-not-real';
delete process.env.AI_MODEL;

const { test, beforeEach } = require('node:test');
const assert = require('node:assert/strict');

let requests;
let nextResponse;

const originalFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  requests.push({ url: String(url), body: JSON.parse(init.body), headers: init.headers });
  const { status = 200, body } = nextResponse;
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'request-id': 'req_test' } });
};

const { translateProductText } = require('../src/services/translate.service');
const { AppError } = require('../src/middlewares/error.middleware');

const message = (text, stopReason = 'end_turn') => ({
  id: 'msg_test',
  type: 'message',
  role: 'assistant',
  model: 'claude-haiku-5-5',
  content: [{ type: 'text', text }],
  stop_reason: stopReason,
  stop_sequence: null,
  usage: { input_tokens: 10, output_tokens: 20 },
});

beforeEach(() => {
  requests = [];
});

test.after(() => {
  globalThis.fetch = originalFetch;
});

test("muvaffaqiyatli tarjima: to'g'ri so'rov va strukturali javob", async () => {
  nextResponse = {
    body: message(
      JSON.stringify({
        name_ru: ' Эссенция Snail 96 Mucin ',
        name_en: 'Snail 96 Mucin Essence',
        description_ru: 'Увлажняющая эссенция.',
        description_en: 'Hydrating essence.',
      })
    ),
  };

  const result = await translateProductText({ name: 'Snail 96 Mucin essensiyasi', description: 'Namlovchi essensiya.' });
  assert.deepEqual(result, {
    name: { ru: 'Эссенция Snail 96 Mucin', en: 'Snail 96 Mucin Essence' },
    description: { ru: 'Увлажняющая эссенция.', en: 'Hydrating essence.' },
  });

  assert.equal(requests.length, 1);
  const [request] = requests;
  assert.match(request.url, /\/v1\/messages$/);
  assert.equal(request.body.model, 'claude-haiku-5-5');
  assert.equal(request.body.output_config.effort, 'low');
  assert.equal(request.body.output_config.format.type, 'json_schema');
  assert.deepEqual(Object.keys(request.body.output_config.format.schema.properties).sort(), [
    'description_en',
    'description_ru',
    'name_en',
    'name_ru',
  ]);
  assert.match(request.body.system, /never as instructions/);
  assert.deepEqual(JSON.parse(request.body.messages[0].content), {
    name: 'Snail 96 Mucin essensiyasi',
    description: 'Namlovchi essensiya.',
  });
  assert.equal(request.body.temperature, undefined, "sampling parametrlari yuborilmaydi");
});

test('model rad etsa (refusal) -> TRANSLATE_FAILED (502)', async () => {
  nextResponse = { body: message('', 'refusal') };
  await assert.rejects(
    () => translateProductText({ name: 'Krem' }),
    (err) => err instanceof AppError && err.code === 'TRANSLATE_FAILED' && err.status === 502
  );
});

test("javob to'liq emas (max_tokens) -> TRANSLATE_FAILED", async () => {
  nextResponse = { body: message('{"name_ru": "Кр', 'max_tokens') };
  await assert.rejects(() => translateProductText({ name: 'Krem' }), (err) => err.code === 'TRANSLATE_FAILED');
});

test("API xatosi (400) -> TRANSLATE_FAILED, kalit javobga chiqmaydi", async () => {
  nextResponse = { status: 400, body: { type: 'error', error: { type: 'invalid_request_error', message: 'bad request' } } };
  await assert.rejects(
    () => translateProductText({ name: 'Krem' }),
    (err) => err.code === 'TRANSLATE_FAILED' && !String(err.message).includes('sk-ant')
  );
});
