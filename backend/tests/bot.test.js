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
const { createBot, configureTelegram } = require('../src/core/bot');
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
let failPhoto;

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
  failPhoto = false;

  mock.restoreAll();
  mock.method(User, 'findOne', async ({ where }) => users.get(where.telegram_id) ?? null);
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
    if (method === 'sendPhoto' && failPhoto) {
      return { ok: false, error_code: 400, description: 'Bad Request: wrong file identifier/HTTP URL specified' };
    }
    const chat = { id: payload.chat_id, type: 'private' };
    const result =
      method === 'sendMessage'
        ? { message_id: calls.length, date: 0, chat, text: payload.text }
        : method === 'sendPhoto'
          ? { message_id: calls.length, date: 0, chat, caption: payload.caption, photo: [{ file_id: 'SMALL' }, { file_id: 'WELCOME_FILE_ID' }] }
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

/** Foydalanuvchiga yuborilgan xabarlar (matn yoki rasm); rasm izohi `text` sifatida qaytadi. */
const sent = () => calls.filter((c) => c.method === 'sendMessage' || c.method === 'sendPhoto');
const lastSent = () => {
  const { payload } = sent().at(-1);
  return { ...payload, text: payload.text ?? payload.caption };
};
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

  test("bozor tanlanadi -> bosh menyu: Mini App tugmasi, valyuta izohi, chat menyusi tanlangan tilda", async () => {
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

    // Telegram ilovasi ruscha (language_code: ru), lekin o'zbekcha tanlangan: buyruqlar shu chat uchun o'zbekcha
    const commands = calls.find((c) => c.method === 'setMyCommands').payload;
    assert.deepEqual(commands.scope, { type: 'chat', chat_id: 1001 });
    assert.deepEqual(
      commands.commands.map((c) => c.description),
      ['Bosh menyu', "Tilni o'zgartirish", "Bozorni o'zgartirish"]
    );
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
    // Chat buyruqlari va menyu tugmasi ham yangi tilga o'tadi
    const commands = calls.findLast((c) => c.method === 'setMyCommands').payload;
    assert.deepEqual(commands.scope, { type: 'chat', chat_id: 1001 });
    assert.equal(commands.commands[0].description, 'Main menu');
    assert.equal(calls.findLast((c) => c.method === 'setChatMenuButton').payload.menu_button.text, 'Shop');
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

  test("bosh menyu kutib olish rasmi bilan: URL, keyin file_id; rasm o'tmasa matn yuboriladi", async () => {
    users.set('1001', fakeUser({ telegram_id: '1001', language: 'uz', market: 'UZ' }));

    // Rasm yuborilmasa: xuddi shu matn oddiy xabar bo'lib ketadi, kesh tozalanadi
    failPhoto = true;
    await sendText('/start');
    const failed = calls.find((c) => c.method === 'sendPhoto');
    const fallback = calls.find((c) => c.method === 'sendMessage');
    assert.ok(fallback, 'matnli xabar yuborilishi kerak');
    assert.equal(fallback.payload.text, failed.payload.caption);
    assert.ok(buttons(fallback.payload).some((b) => b.web_app));

    // Kesh bo'sh: rasm URL orqali, izohda kutib olish matni va chaqiruv
    failPhoto = false;
    calls = [];
    await sendText('/start');
    const first = calls.find((c) => c.method === 'sendPhoto').payload;
    assert.equal(first.photo, 'https://shop.floris.test/images/welcome.jpg');
    assert.equal(first.parse_mode, 'HTML');
    assert.ok(first.caption.includes('Floris Cosmetics'));
    assert.ok(first.caption.endsWith('Xarid qilish uchun pastdagi tugmani bosing 👇'));
    assert.ok(buttons(first).some((b) => b.web_app));
    assert.equal(calls.filter((c) => c.method === 'sendMessage').length, 0);

    // Keyingi safar Telegram'dagi file_id ishlatiladi (rasm qayta yuklab olinmaydi)
    calls = [];
    await sendText('/start');
    assert.equal(calls.find((c) => c.method === 'sendPhoto').payload.photo, 'WELCOME_FILE_ID');
  });

  test("configureTelegram: tavsif (≤512) va qisqa tavsif (≤120) hamma uchun o'zbekcha", async () => {
    await configureTelegram(bot);
    const descriptions = calls.filter((c) => c.method === 'setMyDescription').map((c) => c.payload);
    const shorts = calls.filter((c) => c.method === 'setMyShortDescription').map((c) => c.payload);
    assert.deepEqual(descriptions.map((d) => d.language_code), [undefined, 'uz', 'ru', 'en']);
    assert.deepEqual(shorts.map((d) => d.language_code), [undefined, 'uz', 'ru', 'en']);

    // Standart (tilsiz) tavsif o'zbekcha; Telegram uzunlikni UTF-16 birliklarida sanaydi (JS length ham shunday)
    const [main, ...perLanguage] = descriptions;
    const [mainShort, ...perLanguageShort] = shorts;
    assert.ok(main.description.includes("Koreya kosmetikasi do'koni") && main.description.length <= 512);
    assert.ok(mainShort.short_description.length > 0 && mainShort.short_description.length <= 120);
    // Tilga xos tavsiflar o'chiriladi: ruscha/inglizcha Telegram'da ham o'zbekcha matn ko'rinadi
    assert.ok(perLanguage.every((d) => d.description === ''));
    assert.ok(perLanguageShort.every((d) => d.short_description === ''));
    assert.equal(calls.filter((c) => c.method === 'setMyProfilePhoto').length, 0, "avatar faqat bot:setup -- --avatar bilan");
  });

  test("FRONTEND_URL https bo'lmasa Mini App tugmasi qo'yilmaydi", () => {
    const keyboard = keyboards.mainMenuKeyboard('uz', 'http://localhost:3000');
    assert.ok(keyboard.inline_keyboard.flat().every((b) => !b.web_app));
  });
});

describe('tezlik: ortiqcha so\'rovlar yo\'q', () => {
  test("mavjud foydalanuvchi /start: bitta SELECT, tranzaksiyali findOrCreate yo'q, menyu qayta o'rnatilmaydi", async () => {
    users.set('1001', fakeUser({ telegram_id: '1001', language: 'uz', market: 'UZ', first_name: 'Dilnoza', last_name: null, username: null }));
    await sendText('/start');
    assert.equal(User.findOne.mock.callCount(), 1);
    assert.equal(User.findOrCreate.mock.callCount(), 0);
    assert.equal(sent().length, 1);
    assert.equal(calls.filter((c) => c.method === 'setMyCommands' || c.method === 'setChatMenuButton').length, 0);
  });

  test("til tugmasi: Telegram'ga birinchi bo'lib javob beriladi, keyin buyruqlar yangi tilga o'tadi", async () => {
    users.set('1001', fakeUser({ telegram_id: '1001', language: 'uz', market: 'KR', first_name: 'Dilnoza', last_name: null, username: null }));
    await pressButton('lang:ru');
    assert.equal(calls[0].method, 'answerCallbackQuery');
    assert.equal(users.get('1001').language, 'ru');
    assert.equal(calls.findLast((c) => c.method === 'setMyCommands').payload.commands[0].description, 'Главное меню');
  });

  test("bozor tugmasi: birinchi javob, buyruqlar menyusiga tegilmaydi", async () => {
    users.set('1001', fakeUser({ telegram_id: '1001', language: 'en', market: 'KR', first_name: 'Dilnoza', last_name: null, username: null }));
    await pressButton('market:UZ');
    assert.equal(calls[0].method, 'answerCallbackQuery');
    assert.equal(users.get('1001').market, 'UZ');
    assert.equal(calls.filter((c) => c.method === 'setMyCommands').length, 0);
  });
});
