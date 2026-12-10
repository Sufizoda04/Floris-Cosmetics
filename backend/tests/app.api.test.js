'use strict';

/**
 * Mini App API integratsiya testi (haqiqiy PostgreSQL bilan).
 *
 * Faqat TEST_DATABASE_URL berilganda va baza nomida "test" so'zi bo'lganda ishlaydi:
 * test barcha jadvallarni TOZALAYDI, shuning uchun production bazasiga hech qachon ulanmaydi.
 * Baza oldindan migratsiya qilingan bo'lishi kerak:
 *   DATABASE_URL=<test baza> npm run db:migrate
 *   TEST_DATABASE_URL=<test baza> npm test
 * Telegram va Cloudinary'ga so'rov yuborilmaydi (ushlab olinadi).
 */

require('./setup-env');

const TEST_DB = process.env.TEST_DATABASE_URL;
const enabled = Boolean(TEST_DB) && /test/i.test(new URL(TEST_DB ?? 'postgres://x/none').pathname);

const TOKEN = '123456:TEST_TOKEN_not_real_xxxxxxxxxxxxxxxx';
if (enabled) {
  process.env.DATABASE_URL = TEST_DB;
  process.env.BOT_TOKEN = TOKEN;
  process.env.WEBHOOK_SECRET = 'test_webhook_secret_123456';
  process.env.FRONTEND_URL = 'https://shop.floris.test';
}

const { describe, test, before, after, mock } = require('node:test');
const assert = require('node:assert/strict');
const { signInitData } = require('./telegram-init-data');

describe('Mini App API (/api/app)', { skip: enabled ? false : 'TEST_DATABASE_URL berilmagan' }, () => {
  let server;
  let baseUrl;
  let models;
  let telegramCalls;
  const ids = {};

  const ALICE = { id: 5001, first_name: 'Dilnoza', language_code: 'ru' };
  const BOB = { id: 5002, first_name: 'Bobur', language_code: 'uz' };

  async function api(method, path, { as = ALICE, body, form, auth = true } = {}) {
    const headers = {};
    if (auth) headers.authorization = `tma ${signInitData(TOKEN, { user: as })}`;
    if (body !== undefined) headers['content-type'] = 'application/json';
    const response = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: form ?? (body !== undefined ? JSON.stringify(body) : undefined),
    });
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null };
  }

  const setSetting = (key, value) => models.Setting.upsert({ key, value });

  before(async () => {
    models = require('../src/models');
    const { sequelize, Setting, Category, Product, Batch } = models;

    await sequelize.query(
      `TRUNCATE payments, order_items, orders, batches, product_images, products, categories, settings, admins, users
       RESTART IDENTITY CASCADE`
    );

    await Setting.bulkCreate([
      { key: 'fx_krw_uzs_x10000', value: 90000 },
      { key: 'cargo_1kg_uzs', value: 120000 },
      { key: 'markup_pct_x100', value: 1000 },
      { key: 'tekpe_fee_krw', value: 3500 },
      { key: 'tekpe_free_threshold_krw', value: 50000 },
      { key: 'requisites_kr', value: { bank: 'KB Kookmin', card_number: '123-45-6789', holder: 'Floris', note: '' } },
      { key: 'requisites_uz', value: { bank: 'Kapitalbank', card_number: '8600 0000 0000 0000', holder: 'Floris', note: '' } },
      { key: 'admin_telegram_ids', value: ['900'] },
    ]);

    const skincare = await Category.create({ slug: 'skincare', name: { uz: 'Teri parvarishi', ru: 'Уход' }, sort_order: 1 });
    await Category.create({ slug: 'hidden', name: { uz: 'Yashirin' }, is_active: false });
    const base = { category_id: skincare.id, description: { uz: 'Tavsif' } };
    ids.snail = (await Product.create({ ...base, name: { uz: 'Snail essensiya', en: 'Snail Essence' }, brand: 'COSRX', price_krw: 21000, weight_g: 180, stock: 5 })).id;
    ids.lip = (await Product.create({ ...base, name: { uz: 'Lab niqobi' }, brand: 'Laneige', price_krw: 24000, weight_g: 50, stock: 3, price_mode: 'manual', manual_price_uzs: 275000 })).id;
    ids.tint = (await Product.create({ ...base, name: { uz: '100% tint' }, brand: 'rom&nd', price_krw: 13000, weight_g: 30, stock: 0 })).id;
    ids.hidden = (await Product.create({ ...base, name: { uz: 'Yashirin krem' }, brand: 'Secret', price_krw: 9000, weight_g: 40, stock: 9, is_active: false })).id;
    await Batch.create({ name: 'Dekabr #1', departure_date: '2026-12-20', eta_date: '2026-12-27' });

    // Telegram API ushlab olinadi
    telegramCalls = [];
    require('../src/core/bot').getBot().api.config.use(async (prev, method, payload) => {
      telegramCalls.push({ method, payload });
      return { ok: true, result: { message_id: 1, date: 0, chat: { id: payload.chat_id, type: 'private' } } };
    });

    // Cloudinary ushlab olinadi
    const upload = require('../src/services/upload.service');
    mock.method(upload, 'uploadReceipt', async (file, { orderId }) => ({ publicId: `floris/receipts/order-${orderId}-test`, format: 'png' }));

    const app = require('../src/index');
    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}/api/app`;
  });

  after(async () => {
    mock.restoreAll();
    await new Promise((resolve) => server.close(resolve));
    await models.sequelize.close();
  });

  test('initData yo\'q yoki buzilgan -> 401', async () => {
    assert.equal((await api('GET', '/me', { auth: false })).status, 401);
    const response = await fetch(`${baseUrl}/me`, { headers: { authorization: 'tma user=%7B%22id%22%3A1%7D&hash=abc' } });
    assert.equal(response.status, 401);
  });

  test('GET /me foydalanuvchini yaratadi, PATCH /me til va bozorni saqlaydi', async () => {
    const me = await api('GET', '/me');
    assert.equal(me.status, 200);
    assert.equal(me.body.telegram_id, '5001');
    assert.equal(me.body.language, null);

    telegramCalls.length = 0;
    const updated = await api('PATCH', '/me', { body: { language: 'ru', market: 'UZ' } });
    assert.deepEqual([updated.body.language, updated.body.market], ['ru', 'UZ']);

    // Til o'zgardi: botdagi buyruqlar va menyu tugmasi shu chat uchun ruschaga o'tadi (fonda)
    await new Promise((resolve) => setTimeout(resolve, 50));
    const commands = telegramCalls.find((c) => c.method === 'setMyCommands');
    assert.deepEqual(commands?.payload.scope, { type: 'chat', chat_id: '5001' });
    assert.equal(commands.payload.commands[0].description, 'Главное меню');

    // Til o'zgarmasa Telegram'ga murojaat yo'q
    telegramCalls.length = 0;
    await api('PATCH', '/me', { body: { language: 'ru', market: 'KR' } });
    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.equal(telegramCalls.length, 0);
    await api('PATCH', '/me', { body: { market: 'UZ' } });

    assert.equal((await api('PATCH', '/me', { body: { language: 'ko' } })).status, 400);
    assert.equal((await api('PATCH', '/me', { body: { role: 'owner' } })).status, 400);
    assert.equal((await api('PATCH', '/me', { body: {} })).status, 400);
  });

  test('kategoriyalar va brendlar: faqat faollari', async () => {
    const categories = await api('GET', '/categories');
    assert.deepEqual(categories.body.categories.map((c) => c.slug), ['skincare']);
    const brands = await api('GET', '/brands');
    assert.deepEqual(brands.body.brands, ['COSRX', 'Laneige', 'rom&nd']);
  });

  test('katalog UZ: auto va manual narx, tugagan oxirida, yashirin yo\'q', async () => {
    const { status, body } = await api('GET', '/products?market=UZ');
    assert.equal(status, 200);
    assert.equal(body.total, 3);
    assert.deepEqual(body.items.map((p) => p.id), [ids.lip, ids.snail, ids.tint]);
    const byId = Object.fromEntries(body.items.map((p) => [p.id, p]));
    assert.equal(byId[ids.snail].price, 232000);
    assert.equal(byId[ids.snail].currency, 'UZS');
    assert.equal(byId[ids.lip].price, 275000);
    assert.equal(byId[ids.tint].in_stock, false);
    assert.equal(byId[ids.snail].category.slug, 'skincare');
  });

  test('katalog KR: KRW narx', async () => {
    const { body } = await api('GET', '/products?market=KR');
    const snail = body.items.find((p) => p.id === ids.snail);
    assert.deepEqual([snail.price, snail.currency], [21000, 'KRW']);
  });

  test('qidiruv, filtr, sahifalash va validatsiya', async () => {
    const search = await api('GET', '/products?market=UZ&q=SNAIL');
    assert.deepEqual(search.body.items.map((p) => p.id), [ids.snail]);
    const percent = await api('GET', `/products?market=UZ&q=${encodeURIComponent('100%')}`);
    assert.deepEqual(percent.body.items.map((p) => p.id), [ids.tint]);
    const brand = await api('GET', `/products?market=UZ&brand=${encodeURIComponent('rom&nd')}`);
    assert.deepEqual(brand.body.items.map((p) => p.id), [ids.tint]);
    assert.equal((await api('GET', '/products?market=UZ&category=hidden')).body.total, 0);
    const page = await api('GET', '/products?market=UZ&limit=2&page=1');
    assert.deepEqual([page.body.items.length, page.body.has_more], [2, true]);
    assert.equal((await api('GET', '/products?market=US')).status, 400);
    assert.equal((await api('GET', '/products')).status, 400);
  });

  test('mahsulot sahifasi; yashirin mahsulot -> 404', async () => {
    const { status, body } = await api('GET', `/products/${ids.lip}?market=UZ`);
    assert.equal(status, 200);
    assert.equal(body.price, 275000);
    assert.equal((await api('GET', `/products/${ids.hidden}?market=UZ`)).status, 404);
  });

  test('savat hisobi: takror qatorlar birlashadi, muammolar ko\'rsatiladi', async () => {
    const { status, body } = await api('POST', '/cart/quote', {
      body: {
        market: 'KR',
        items: [
          { product_id: ids.snail, quantity: 1 },
          { product_id: ids.snail, quantity: 1 },
          { product_id: ids.tint, quantity: 1 },
          { product_id: ids.hidden, quantity: 1 },
          { product_id: 99999, quantity: 1 },
        ],
      },
    });
    assert.equal(status, 200);
    assert.deepEqual(body.items.map((i) => [i.product_id, i.quantity]), [[ids.snail, 2]]);
    assert.equal(body.subtotal, 42000);
    assert.equal(body.delivery_fee, 3500);
    assert.equal(body.amount_to_free_delivery, 8000);
    assert.deepEqual(
      body.problems.map((p) => [p.product_id, p.reason]),
      [
        [ids.tint, 'OUT_OF_STOCK'],
        [ids.hidden, 'UNAVAILABLE'],
        [99999, 'UNAVAILABLE'],
      ]
    );
    assert.equal((await api('POST', '/cart/quote', { body: { market: 'KR', items: [] } })).status, 400);
    assert.equal((await api('POST', '/cart/quote', { body: { market: 'KR', items: [{ product_id: ids.snail, quantity: 100 }] } })).status, 400);
  });

  test('checkout ma\'lumoti: KR -> 택배, UZ -> rekvizitlar va reys', async () => {
    const kr = await api('GET', '/checkout/info?market=KR');
    assert.deepEqual([kr.body.tekpe_fee, kr.body.tekpe_free_threshold, kr.body.requisites.bank], [3500, 50000, 'KB Kookmin']);
    const uz = await api('GET', '/checkout/info?market=UZ');
    assert.equal(uz.body.requisites.card_number, '8600 0000 0000 0000');
    assert.deepEqual(uz.body.batch, { name: 'Dekabr #1', departure_date: '2026-12-20', eta_date: '2026-12-27' });
  });

  const orderInput = (market, items, extra = {}) => ({
    market,
    items,
    customer_name: 'Dilnoza',
    phone: '+998 90 123 45 67',
    city: 'Toshkent',
    address: 'Chilonzor 1-kvartal, 5-uy',
    ...extra,
  });

  test('UZ buyurtma: server narxni hisoblaydi, snapshot saqlanadi, xabarlar ketadi, qoldiq kamaymaydi', async () => {
    telegramCalls.length = 0;
    const { status, body } = await api('POST', '/orders', {
      body: orderInput('UZ', [
        { product_id: ids.snail, quantity: 2 },
        { product_id: ids.lip, quantity: 1 },
      ]),
    });
    assert.equal(status, 201);
    ids.orderUz = body.id;
    assert.match(body.order_number, /^FC-\d{6}$/);
    assert.deepEqual([body.subtotal, body.delivery_fee, body.total, body.total_weight_g], [739000, 0, 739000, 410]);
    assert.deepEqual([body.payment_status, body.delivery_status, body.currency], ['pending', 'new', 'UZS']);
    assert.equal(body.items[0].product_name.uz, 'Snail essensiya');

    const row = await models.Order.findByPk(body.id);
    assert.deepEqual([row.fx_krw_uzs_x10000, row.cargo_1kg_uzs, row.markup_pct_x100], [90000, 120000, 1000]);
    assert.equal((await models.Product.findByPk(ids.snail)).stock, 5, 'qoldiq faqat to\'lov tasdiqlanganda kamayadi');
    assert.equal((await models.User.findOne({ where: { telegram_id: '5001' } })).phone, '+998 90 123 45 67');

    await new Promise((resolve) => setTimeout(resolve, 50)); // xabarlar fonda yuboriladi
    const chats = telegramCalls.filter((c) => c.method === 'sendMessage').map((c) => String(c.payload.chat_id)).sort();
    assert.deepEqual(chats, ['5001', '900']);
    assert.ok(telegramCalls.some((c) => String(c.payload.chat_id) === '5001' && c.payload.text.includes('принят')));
  });

  test("sozlama keyin o'zgarsa ham eski buyurtma o'zgarmaydi", async () => {
    await setSetting('fx_krw_uzs_x10000', 100000);
    const { body } = await api('GET', `/orders/${ids.orderUz}`);
    assert.equal(body.total, 739000);
    const fresh = await api('GET', `/products/${ids.snail}?market=UZ`);
    assert.notEqual(fresh.body.price, 232000);
    await setSetting('fx_krw_uzs_x10000', 90000);
  });

  test('KR buyurtma: chegaradan kam -> 택배; shahar shart emas', async () => {
    const { status, body } = await api('POST', '/orders', {
      body: orderInput('KR', [{ product_id: ids.lip, quantity: 1 }], { city: undefined, phone: '010-1234-5678', address: '서울시 강남구 테헤란로 1' }),
    });
    assert.equal(status, 201);
    assert.deepEqual([body.subtotal, body.delivery_fee, body.total, body.city], [24000, 3500, 27500, null]);
  });

  test("noto'g'ri buyurtmalar: tugagan mahsulot (409), UZ shaharsiz (400), noto'g'ri telefon (400)", async () => {
    const outOfStock = await api('POST', '/orders', { body: orderInput('UZ', [{ product_id: ids.tint, quantity: 1 }]) });
    assert.equal(outOfStock.status, 409);
    assert.equal(outOfStock.body.error.code, 'CART_INVALID');
    assert.equal(outOfStock.body.error.details.problems[0].reason, 'OUT_OF_STOCK');

    const tooMany = await api('POST', '/orders', { body: orderInput('UZ', [{ product_id: ids.lip, quantity: 4 }]) });
    assert.equal(tooMany.body.error.details.problems[0].available, 3);

    const noCity = await api('POST', '/orders', { body: orderInput('UZ', [{ product_id: ids.snail, quantity: 1 }], { city: '' }) });
    assert.equal(noCity.status, 400);
    assert.equal(noCity.body.error.details[0].path, 'city');

    const badPhone = await api('POST', '/orders', { body: orderInput('UZ', [{ product_id: ids.snail, quantity: 1 }], { phone: 'abc' }) });
    assert.equal(badPhone.status, 400);
  });

  test("boshqa foydalanuvchi buyurtmasini ko'ra olmaydi", async () => {
    assert.equal((await api('GET', `/orders/${ids.orderUz}`, { as: BOB })).status, 404);
    assert.deepEqual((await api('GET', '/orders', { as: BOB })).body.orders, []);
    const own = await api('GET', '/orders');
    assert.equal(own.body.orders.length, 2);
    assert.equal(own.body.orders[0].market, 'KR', 'eng yangisi birinchi');
  });

  test('chek: yuklash -> review; takror -> 409; noto\'g\'ri tur -> 400; boshqa foydalanuvchi -> 404', async () => {
    const png = () => {
      const form = new FormData();
      form.append('receipt', new Blob([Buffer.from('89504e470d0a1a0a', 'hex')], { type: 'image/png' }), 'chek.png');
      return form;
    };

    assert.equal((await api('POST', `/orders/${ids.orderUz}/receipt`, { as: BOB, form: png() })).status, 404);

    const text = new FormData();
    text.append('receipt', new Blob(['salom'], { type: 'text/plain' }), 'chek.txt');
    const wrongType = await api('POST', `/orders/${ids.orderUz}/receipt`, { form: text });
    assert.deepEqual([wrongType.status, wrongType.body.error.code], [400, 'INVALID_FILE_TYPE']);

    const missing = await api('POST', `/orders/${ids.orderUz}/receipt`, { form: new FormData() });
    assert.deepEqual([missing.status, missing.body.error.code], [400, 'RECEIPT_REQUIRED']);

    telegramCalls.length = 0;
    const ok = await api('POST', `/orders/${ids.orderUz}/receipt`, { form: png() });
    assert.equal(ok.status, 200);
    assert.equal(ok.body.payment_status, 'review');
    assert.equal(ok.body.last_payment.status, 'review');
    const payment = await models.Payment.findOne({ where: { order_id: ids.orderUz } });
    assert.equal(payment.receipt_public_id, `floris/receipts/order-${ids.orderUz}-test`);

    await new Promise((resolve) => setTimeout(resolve, 50));
    assert.ok(telegramCalls.some((c) => String(c.payload.chat_id) === '900' && c.payload.text.includes('yangi chek')));

    const again = await api('POST', `/orders/${ids.orderUz}/receipt`, { form: png() });
    assert.deepEqual([again.status, again.body.error.code], [409, 'RECEIPT_NOT_ALLOWED']);
  });

  test('rad etilgan to\'lovdan keyin chek qayta yuklanadi', async () => {
    await models.Order.update({ payment_status: 'rejected' }, { where: { id: ids.orderUz } });
    const retry = await api('POST', `/orders/${ids.orderUz}/receipt`, {
      form: (() => {
        const form = new FormData();
        form.append('receipt', new Blob(['%PDF-1.4'], { type: 'application/pdf' }), 'chek.pdf');
        return form;
      })(),
    });
    assert.equal(retry.status, 200);
    assert.equal(await models.Payment.count({ where: { order_id: ids.orderUz } }), 2);
  });
});
