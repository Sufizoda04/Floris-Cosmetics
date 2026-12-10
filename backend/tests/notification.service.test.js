'use strict';

/**
 * Bildirishnomalar: Telegram API chaqiruvlari ushlab olinadi, haqiqiy xabar yuborilmaydi.
 */

require('./setup-env');
process.env.BOT_TOKEN = '123456:TEST_TOKEN_not_real_xxxxxxxxxxxxxxxx';
process.env.FRONTEND_URL = 'https://shop.floris.test';

const { describe, test, beforeEach, mock } = require('node:test');
const assert = require('node:assert/strict');
const { Setting } = require('../src/models');
const { getBot } = require('../src/core/bot');
const notify = require('../src/services/notification.service');

const NBSP = ' ';

let calls;
let failFor; // shu chat_id'larga yuborish 403 bilan tugaydi

getBot().api.config.use(async (prev, method, payload) => {
  calls.push({ method, payload });
  if (failFor.has(String(payload.chat_id))) {
    return { ok: false, error_code: 403, description: 'Forbidden: bot was blocked by the user' };
  }
  return { ok: true, result: { message_id: 1, date: 0, chat: { id: payload.chat_id, type: 'private' } } };
});

beforeEach(() => {
  calls = [];
  failFor = new Set();
  mock.restoreAll();
  mock.method(Setting, 'getMap', async () => ({ admin_telegram_ids: ['900', '901'] }));
});

const ORDER_UZ = { id: 12, order_number: 'FC-000012', market: 'UZ', currency: 'UZS', total: 739000, customer_name: 'Dilnoza', phone: '+998901234567' };
const ORDER_KR = { id: 13, order_number: 'FC-000013', market: 'KR', currency: 'KRW', total: 48500, customer_name: '김민지', phone: '010-1234-5678', tracking_number: '1234-5678-9012' };
const userRu = { telegram_id: '1001', language: 'ru' };
const userEn = { telegram_id: '1002', language: 'en' };
const userNoLang = { telegram_id: '1003', language: null };

describe('mijozga xabarlar (mijoz tilida)', () => {
  test('buyurtma qabul qilindi: raqam va summa ruscha formatda', async () => {
    assert.equal(await notify.notifyOrderCreated(ORDER_UZ, userRu), true);
    const { payload } = calls[0];
    assert.equal(payload.chat_id, '1001');
    assert.equal(payload.parse_mode, 'HTML');
    assert.ok(payload.text.includes('Ваш заказ FC-000012 принят'));
    assert.ok(payload.text.includes(`739${NBSP}000 сум`));
  });

  test('KR inglizcha: ₩48,500', async () => {
    await notify.notifyOrderCreated(ORDER_KR, userEn);
    assert.ok(calls[0].payload.text.includes('₩48,500'));
  });

  test('tili tanlanmagan mijozga o\'zbekcha', async () => {
    await notify.notifyPaymentApproved(ORDER_UZ, userNoLang);
    assert.equal(calls[0].payload.text, "✅ <b>FC-000012</b>: to'lov tasdiqlandi. Rahmat!");
  });

  test('rad etish sababi HTML-escape qilinadi', async () => {
    await notify.notifyPaymentRejected(ORDER_UZ, userRu, 'Сумма <неверная> & чек размыт');
    const { text } = calls[0].payload;
    assert.ok(text.includes('Причина: Сумма &lt;неверная&gt; &amp; чек размыт'));
  });

  test("KR jo'natildi: 송장번호 bilan", async () => {
    await notify.notifyOrderShipped(ORDER_KR, userEn);
    assert.ok(calls[0].payload.text.includes('송장번호: <code>1234-5678-9012</code>'));
  });

  test("UZ reysga qo'shildi: sanalar DD.MM.YYYY", async () => {
    await notify.notifyBatchAssigned({ name: 'Dekabr #1', departure_date: '2026-12-20', eta_date: '2026-12-27' }, ORDER_UZ, userRu);
    const { text } = calls[0].payload;
    assert.ok(text.includes('«Dekabr #1»'));
    assert.ok(text.includes('20.12.2026'));
    assert.ok(text.includes('27.12.2026'));
  });

  test("mijoz botni bloklagan (403) -> xato tashlanmaydi, false qaytadi", async () => {
    failFor.add('1001');
    assert.equal(await notify.notifyOrderCreated(ORDER_UZ, userRu), false);
  });

  test("telegram_id bo'lmasa hech narsa yuborilmaydi", async () => {
    assert.equal(await notify.notifyOrderCreated(ORDER_UZ, null), false);
    assert.equal(calls.length, 0);
  });
});

describe('reys holati (UZ)', () => {
  const batch = { name: 'Dekabr #1', status: 'shipped', departure_date: '2026-12-20', eta_date: '2026-12-27' };
  const orders = [
    { order_number: 'FC-000012', user: userRu },
    { order_number: 'FC-000014', user: userEn },
    { order_number: 'FC-000015', user: userNoLang },
  ];

  test("jo'natildi: har bir mijozga o'z tilida, bloklagani hisobga olinadi", async () => {
    failFor.add('1003');
    const result = await notify.notifyBatchStatus(batch, orders);
    assert.deepEqual(result, { sent: 2, failed: 1 });
    assert.ok(calls[0].payload.text.includes('отправлен рейсом «Dekabr #1»'));
    assert.ok(calls[1].payload.text.includes('has been shipped with the «Dekabr #1» flight'));
    assert.ok(calls[2].payload.text.includes("reysi bilan jo'natildi"));
  });

  test('yetib keldi va topshirildi', async () => {
    await notify.notifyBatchStatus({ ...batch, status: 'arrived' }, orders.slice(0, 1));
    await notify.notifyBatchStatus({ ...batch, status: 'distributed' }, orders.slice(1, 2));
    assert.ok(calls[0].payload.text.includes('прибыл в Узбекистан'));
    assert.ok(calls[1].payload.text.includes('has been handed over'));
  });

  test("'collecting' holatida xabar yuborilmaydi", async () => {
    assert.deepEqual(await notify.notifyBatchStatus({ ...batch, status: 'collecting' }, orders), { sent: 0, failed: 0 });
    assert.equal(calls.length, 0);
  });
});

describe('adminlarga xabarlar (o\'zbekcha, panelga havola)', () => {
  test("yangi buyurtma: har bir admin ID'ga, havola tugmasi bilan", async () => {
    assert.equal(await notify.notifyAdminsNewOrder(ORDER_KR), 2);
    assert.deepEqual(calls.map((c) => c.payload.chat_id), ['900', '901']);
    const { text, reply_markup: markup } = calls[0].payload;
    assert.ok(text.includes('Yangi buyurtma FC-000013'));
    assert.ok(text.includes('Bozor: 🇰🇷 Koreya ichida'));
    assert.ok(text.includes('김민지, 010-1234-5678'));
    assert.ok(text.includes(`48${NBSP}500 ₩`));
    assert.deepEqual(markup.inline_keyboard[0][0], {
      text: 'Admin panelda ochish',
      url: 'https://shop.floris.test/admin/orders/13',
    });
  });

  test('yangi chek', async () => {
    await notify.notifyAdminsNewReceipt(ORDER_UZ);
    assert.ok(calls[0].payload.text.includes('FC-000012</b>: yangi chek yuklandi'));
  });

  test("syncChatLanguage: chat buyruqlari va menyu tugmasi foydalanuvchi tilida; xato yiqitmaydi", async () => {
    assert.equal(await notify.syncChatLanguage(userRu), true);
    const commands = calls.find((c) => c.method === 'setMyCommands').payload;
    assert.deepEqual(commands.scope, { type: 'chat', chat_id: '1001' });
    assert.equal(commands.commands[0].description, 'Главное меню');
    assert.equal(calls.find((c) => c.method === 'setChatMenuButton').payload.menu_button.text, 'Магазин');

    calls = [];
    assert.equal(await notify.syncChatLanguage(userNoLang), false);
    assert.equal(calls.length, 0);

    failFor.add('1001');
    assert.equal(await notify.syncChatLanguage(userRu), false);
  });

  test("admin ID'lari sozlanmagan yoki noto'g'ri -> 0, xato yo'q", async () => {
    mock.method(Setting, 'getMap', async () => ({ admin_telegram_ids: [] }));
    assert.equal(await notify.notifyAdminsNewOrder(ORDER_UZ), 0);
    mock.method(Setting, 'getMap', async () => ({ admin_telegram_ids: ['abc', '902'] }));
    assert.equal(await notify.notifyAdminsNewOrder(ORDER_UZ), 1);
    mock.method(Setting, 'getMap', async () => {
      throw new Error('DB yo\'q');
    });
    assert.equal(await notify.notifyAdminsNewOrder(ORDER_UZ), 0);
  });
});
