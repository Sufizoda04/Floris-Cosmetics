'use strict';

/**
 * Bot oqimi: Telegram'ga haqiqiy so'rov yuborilmaydi (API chaqiruvlari ushlab olinadi),
 * baza o'rniga xotiradagi foydalanuvchilar ishlatiladi.
 */

require('./setup-env');
process.env.FRONTEND_URL = 'https://shop.floris.test';

const { describe, test, beforeEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const { User } = require('../src/models');
const { createBot } = require('../src/core/bot');
const keyboards = require('../src/utils/keyboards');

const BOT_INFO = {
  id: 42,
  is_bot: true,
  first_name: 'Floris',
  username: 'floris_test_bot',
  can_join_groups: false,
  can_read_all_group_messages: false,
  supports_inline_queries: false,
  can_connect_to_business: false,
  has_main_web_app: false,
};

/* ----------------------------- Soxta muhit ----------------------------- */

let users;
let calls;
let bot;
let updateId;

function fakeUser(fields) {
  return {
    language: null,
    market: null,
    ...fields,
    async update(patch) {
      Object.assign(this, patch);
      return this;
    },
  };
}

beforeEach(() => {
  users = new Map();
  calls = [];
  updateId = 1;

  mock.restoreAll();
  mock.method(User, 'findOrCreate', async ({ where, defaults }) => {
    const existing = users.get(where.telegram_id);
    if (existing) return [existing, false];
    const user = fakeUser({ telegram_id: where.telegram_id, ...defaults });
    users.set(where.telegram_id, user);
    return [user, true];
  });

  bot = createBot({ token: '123456:TEST_TOKEN_not_real_xxxxxxxxxxxxxxxx', botInfo: BOT_INFO });
  bot.api.config.use(async (prev, method, payload) => {
    calls.push({ method, payload });
    const result =
      method === 'sendMessage'
        ? { message_id: calls.length, date: 0, chat: { id: payload.chat_id, type: 'private' }, text: payload.text }
        : true;
    return { ok: true, result };
  });
});

const from = (overrides = {}) => ({ id: 1001, is_bot: false, first_name: 'Dilnoza', language_code: 'ru', ...overrides });

async function sendText(text, sender = from()) {
  const isCommand = text.startsWith('/');
  await bot.handleUpdate({
    update_id: updateId++,
    message: {
      message_id: updateId,
      date: 0,
      chat: { id: sender.id, type: 'private', first_name: sender.first_name },
      from: sender,
      text,
      ...(isCommand ? { entities: [{ type: 'bot_command', offset: 0, length: text.split(' ')[0].length }] } : {}),
    },
  });
}

async function pressButton(data, sender = from()) {
  await bot.handleUpdate({
    update_id: updateId++,
    callback_query: {
      id: String(updateId),
      from: sender,
      chat_instance: '1',
      data,
      message: { message_id: 7, date: 0, chat: { id: sender.id, type: 'private' }, text: 'eski xabar' },
    },
  });
}

const sent = () => calls.filter((c) => c.method === 'sendMessage');
const lastSent = () => sent().at(-1).payload;
const buttons = (payload) => payload.reply_markup.inline_keyboard.flat();
const callbackData = (payload) => buttons(payload).map((b) => b.callback_data).filter(Boolean);

/* -------------------------------- Testlar -------------------------------- */

describe('onboarding: til -> bozor -> bosh menyu', () => {
  test('yangi foydalanuvchi /start: 3 tilda so\'rov, Telegram tili (ru) birinchi', async () => {
    await sendText('/start');
    const msg = lastSent();
    assert.equal(msg.text, '🌐 Tilni tanlang / 🌐 Выберите язык / 🌐 Choose a language');
    assert.deepEqual(callbackData(msg), ['lang:ru', 'lang:uz', 'lang:en']);
    assert.equal(users.get('1001').language, null);
  });

  test("noma'lum Telegram tili (ko) bo'lsa standart tartib: uz, ru, en", async () => {
    await sendText('/start', from({ language_code: 'ko' }));
    assert.deepEqual(callbackData(lastSent()), ['lang:uz', 'lang:ru', 'lang:en']);
  });

  test('til tanlanadi -> saqlanadi, xabar tahrirlanadi, bozor so\'raladi (ruscha)', async () => {
    await sendText('/start');
    await pressButton('lang:ru');

    assert.equal(users.get('1001').language, 'ru');
    assert.ok(calls.some((c) => c.method === 'answerCallbackQuery'));
    const edit = calls.find((c) => c.method === 'editMessageText');
    assert.equal(edit.payload.text, '✅ Язык: Русский');

    const msg = lastSent();
    assert.equal(msg.text, '📍 Куда вы заказываете?');
    assert.deepEqual(callbackData(msg), ['market:KR', 'market:UZ']);
    assert.deepEqual(buttons(msg).map((b) => b.text), ['🇰🇷 По Корее', '🇺🇿 В Узбекистан']);
  });

  test("bozor tanlanadi -> bosh menyu: Mini App tugmasi, valyuta izohi, chat menyu tugmasi", async () => {
    await sendText('/start');
    await pressButton('lang:uz');
    await pressButton('market:UZ');

    assert.equal(users.get('1001').market, 'UZ');
    const msg = lastSent();
    assert.equal(msg.parse_mode, 'HTML');
    assert.ok(msg.text.includes('Floris Cosmetics'));
    assert.ok(msg.text.includes("🇺🇿 O'zbekistonga"));
    assert.ok(msg.text.includes("so'mda, kargo narxga kiritilgan"));

    const webApp = buttons(msg).find((b) => b.web_app);
    assert.deepEqual(webApp, { text: "🛍 Do'konni ochish", web_app: { url: 'https://shop.floris.test' } });
    assert.deepEqual(callbackData(msg), ['menu:language', 'menu:market']);

    const menuButton = calls.find((c) => c.method === 'setChatMenuButton');
    assert.equal(menuButton.payload.chat_id, 1001);
    assert.equal(menuButton.payload.menu_button.text, "Do'kon");
  });

  test("onboarding tugagan foydalanuvchi /start -> darhol bosh menyu (KR, ₩)", async () => {
    users.set('1001', fakeUser({ telegram_id: '1001', language: 'en', market: 'KR' }));
    await sendText('/start');
    assert.equal(sent().length, 1);
    assert.ok(lastSent().text.includes('Prices in won (₩), delivery via 택배.'));
  });

  test("til tanlanmagan bo'lsa oddiy xabarga ham til so'raladi", async () => {
    await sendText('salom');
    assert.deepEqual(callbackData(lastSent()), ['lang:ru', 'lang:uz', 'lang:en']);
  });
});

describe("/language, /market va menyu tugmalari", () => {
  beforeEach(() => {
    users.set('1001', fakeUser({ telegram_id: '1001', language: 'ru', market: 'UZ' }));
  });

  test('/language: joriy til ✓ bilan va birinchi', async () => {
    await sendText('/language');
    const msg = lastSent();
    assert.deepEqual(callbackData(msg), ['lang:ru', 'lang:uz', 'lang:en']);
    assert.equal(buttons(msg)[0].text, '🇷🇺 Русский ✓');
  });

  test("tilni o'zgartirish -> bosh menyu yangi tilda (bozor saqlanadi)", async () => {
    await pressButton('lang:en');
    assert.equal(users.get('1001').language, 'en');
    assert.equal(users.get('1001').market, 'UZ');
    assert.ok(lastSent().text.includes('Welcome to'));
    assert.equal(buttons(lastSent()).find((b) => b.web_app).text, '🛍 Open the shop');
  });

  test('/market: joriy bozor ✓ bilan; KR ga o\'tish', async () => {
    await sendText('/market');
    assert.equal(buttons(lastSent())[1].text, '🇺🇿 В Узбекистан ✓');
    await pressButton('market:KR');
    assert.equal(users.get('1001').market, 'KR');
    assert.ok(lastSent().text.includes('Цены в вонах (₩)'));
  });

  test('menyu tugmalari: menu:language va menu:market', async () => {
    await pressButton('menu:market');
    assert.deepEqual(callbackData(lastSent()), ['market:KR', 'market:UZ']);
    await pressButton('menu:language');
    assert.deepEqual(callbackData(lastSent()), ['lang:ru', 'lang:uz', 'lang:en']);
  });

  test('oddiy matn -> do\'konni ochishga taklif', async () => {
    await sendText('narxlar qancha?');
    assert.equal(lastSent().text, 'Чтобы оформить заказ, откройте магазин 👇');
    assert.ok(buttons(lastSent()).some((b) => b.web_app));
  });

  test("soxta callback (lang:xx, market:US) hech narsani o'zgartirmaydi", async () => {
    await pressButton('lang:xx');
    await pressButton('market:US');
    assert.equal(users.get('1001').language, 'ru');
    assert.equal(users.get('1001').market, 'UZ');
    assert.equal(calls.filter((c) => c.method === 'answerCallbackQuery').length, 2);
    assert.equal(sent().length, 0);
  });
});

describe('himoya va chidamlilik', () => {
  test("guruh chatlari e'tiborsiz qoldiriladi", async () => {
    await bot.handleUpdate({
      update_id: updateId++,
      message: { message_id: 1, date: 0, chat: { id: -100, type: 'group', title: 'g' }, from: from(), text: '/start', entities: [{ type: 'bot_command', offset: 0, length: 6 }] },
    });
    assert.equal(calls.length, 0);
    assert.equal(users.size, 0);
  });

  test("handler xatosi update'ni yiqitmaydi (webhook 500 qaytarmaydi)", async () => {
    mock.method(User, 'findOrCreate', async () => {
      throw new Error('DB ishlamayapti');
    });
    await assert.doesNotReject(() => sendText('/start'));
  });

  test("FRONTEND_URL https bo'lmasa Mini App tugmasi qo'yilmaydi", () => {
    const keyboard = keyboards.mainMenuKeyboard('uz', 'http://localhost:3000');
    assert.ok(keyboard.inline_keyboard.flat().every((b) => !b.web_app));
  });
});
