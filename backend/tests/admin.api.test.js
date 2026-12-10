'use strict';

/**
 * Admin API integratsiya testi (haqiqiy PostgreSQL bilan).
 * Faqat TEST_DATABASE_URL berilganda va baza nomida "test" bo'lganda ishlaydi (jadvallar TOZALANADI).
 * Telegram, Cloudinary va Claude API'ga so'rov yuborilmaydi.
 */

require('./setup-env');

const TEST_DB = process.env.TEST_DATABASE_URL;
const enabled = Boolean(TEST_DB) && /test/i.test(new URL(TEST_DB ?? 'postgres://x/none').pathname);

if (enabled) {
  process.env.DATABASE_URL = TEST_DB;
  process.env.BOT_TOKEN = '123456:TEST_TOKEN_not_real_xxxxxxxxxxxxxxxx';
  process.env.FRONTEND_URL = 'https://shop.floris.test';
  process.env.JWT_SECRET = 'test-jwt-secret-that-is-long-enough-1234567890';
  process.env.APP_TIMEZONE = 'Asia/Seoul';
  process.env.AI_API_KEY = ''; // bo'sh = tarjima o'chiq (.env dagi kalit o'tmaydi)
}

const { describe, test, before, after, mock } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

describe('Admin API (/api/admin)', { skip: enabled ? false : 'TEST_DATABASE_URL berilmagan' }, () => {
  let server;
  let baseUrl;
  let models;
  let telegram;
  let ownerToken;
  let staffToken;
  const ids = {};

  async function api(method, path, { token = ownerToken, body, form } = {}) {
    const headers = {};
    if (token) headers.authorization = `Bearer ${token}`;
    if (body !== undefined) headers['content-type'] = 'application/json';
    const response = await fetch(`${baseUrl}${path}`, { method, headers, body: form ?? (body !== undefined ? JSON.stringify(body) : undefined) });
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null };
  }

  const login = (loginName, password) => api('POST', '/auth/login', { token: null, body: { login: loginName, password } });
  const sentTo = (chatId) => telegram.filter((call) => call.method === 'sendMessage' && String(call.payload.chat_id) === chatId);
  const flush = () => new Promise((resolve) => setTimeout(resolve, 60));

  async function makeOrder({ market, user, items, paymentStatus = 'pending', withReceipt = false }) {
    const { Order } = models;
    const subtotal = items.reduce((sum, item) => sum + item.unit_price * item.quantity, 0);
    const deliveryFee = market === 'KR' && subtotal < 50000 ? 3500 : 0;
    const order = await Order.create(
      {
        user_id: user.id,
        market,
        currency: market === 'KR' ? 'KRW' : 'UZS',
        payment_status: paymentStatus,
        customer_name: user.first_name,
        phone: market === 'KR' ? '010-1234-5678' : '+998 90 123 45 67',
        city: market === 'UZ' ? 'Toshkent' : null,
        address: 'Test manzil 1',
        subtotal,
        delivery_fee: deliveryFee,
        total: subtotal + deliveryFee,
        total_weight_g: 100,
        ...(market === 'KR' ? { tekpe_fee_krw: 3500, tekpe_free_threshold_krw: 50000 } : { fx_krw_uzs_x10000: 90000, cargo_1kg_uzs: 120000, markup_pct_x100: 1000 }),
        items: items.map((item) => ({
          product_id: item.product.id,
          product_name: item.product.name,
          brand: item.product.brand,
          price_krw: item.product.price_krw,
          price_mode: item.product.price_mode,
          weight_g: item.product.weight_g,
          quantity: item.quantity,
          unit_price: item.unit_price,
          line_total: item.unit_price * item.quantity,
        })),
      },
      { include: [{ association: 'items' }] }
    );
    if (withReceipt) await models.Payment.create({ order_id: order.id, receipt_public_id: `floris/receipts/order-${order.id}`, receipt_format: 'jpg' });
    return order;
  }

  before(async () => {
    models = require('../src/models');
    const { sequelize, Setting, Admin, User, Category, Product } = models;
    await sequelize.query(
      'TRUNCATE payments, order_items, orders, batches, product_images, products, categories, settings, admins, users RESTART IDENTITY CASCADE'
    );
    await Setting.bulkCreate([
      { key: 'fx_krw_uzs_x10000', value: 90000 },
      { key: 'cargo_1kg_uzs', value: 120000 },
      { key: 'markup_pct_x100', value: 1000 },
      { key: 'tekpe_fee_krw', value: 3500 },
      { key: 'tekpe_free_threshold_krw', value: 50000 },
      { key: 'admin_telegram_ids', value: ['900'] },
    ]);

    const hash = await bcrypt.hash('owner-pass-123', 4);
    await Admin.bulkCreate([
      { login: 'owner', password_hash: hash, role: 'owner' },
      { login: 'staff', password_hash: await bcrypt.hash('staff-pass-123', 4), role: 'staff' },
      { login: 'oldstaff', password_hash: hash, role: 'staff', is_active: false },
    ]);

    ids.category = (await Category.create({ slug: 'skincare', name: { uz: 'Teri parvarishi' } })).id;
    ids.snail = await Product.create({ category_id: ids.category, name: { uz: 'Snail essensiya' }, brand: 'COSRX', price_krw: 21000, weight_g: 180, stock: 5 });
    ids.lip = await Product.create({ category_id: ids.category, name: { uz: 'Lab niqobi' }, brand: 'Laneige', price_krw: 24000, weight_g: 50, stock: 1 });

    ids.alice = await User.create({ telegram_id: '5001', first_name: 'Dilnoza', language: 'ru', market: 'UZ' });
    ids.kim = await User.create({ telegram_id: '5002', first_name: '김민지', language: 'en', market: 'KR' });

    telegram = [];
    require('../src/core/bot').getBot().api.config.use(async (prev, method, payload) => {
      telegram.push({ method, payload });
      return { ok: true, result: { message_id: 1, date: 0, chat: { id: payload.chat_id, type: 'private' } } };
    });

    const upload = require('../src/services/upload.service');
    let imageCounter = 0;
    mock.method(upload, 'uploadProductImage', async () => {
      imageCounter += 1;
      return { publicId: `floris/products/test-${imageCounter}`, url: `https://res.cloudinary.com/demo/image/upload/test-${imageCounter}.jpg` };
    });
    mock.method(upload, 'deleteProductImage', async () => undefined);
    mock.method(upload, 'getReceiptUrl', (publicId, format) => `https://api.cloudinary.com/v1_1/demo/image/download?public_id=${publicId}&format=${format}&signed=1`);

    const app = require('../src/index');
    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}/api/admin`;
  });

  after(async () => {
    mock.restoreAll();
    await new Promise((resolve) => server.close(resolve));
    await models.sequelize.close();
  });

  /* --------------------------------- Auth --------------------------------- */

  test("login: noto'g'ri parol, noma'lum login va o'chirilgan admin -> bir xil 401", async () => {
    for (const [name, password] of [
      ['owner', 'wrong-password'],
      ['nobody', 'owner-pass-123'],
      ['oldstaff', 'owner-pass-123'],
    ]) {
      const response = await login(name, password);
      assert.deepEqual([response.status, response.body.error.code], [401, 'INVALID_CREDENTIALS'], name);
    }
  });

  test("login muvaffaqiyatli: token, rol va imkoniyatlar; parol hash'i qaytmaydi", async () => {
    const owner = await login('owner', 'owner-pass-123');
    assert.equal(owner.status, 200);
    assert.equal(owner.body.admin.role, 'owner');
    assert.equal(owner.body.admin.password_hash, undefined);
    assert.deepEqual(owner.body.features, { translate: false, uploads: false });
    assert.ok(Date.parse(owner.body.expires_at) > Date.now() + 7 * 3600 * 1000);
    ownerToken = owner.body.token;

    staffToken = (await login('staff', 'staff-pass-123')).body.token;
    assert.equal((await api('GET', '/auth/me', { token: staffToken })).body.admin.role, 'staff');
  });

  test("token yo'q, buzilgan, eskirgan, boshqa kalit bilan yoki admin o'chirilgan -> 401", async () => {
    assert.equal((await api('GET', '/auth/me', { token: null })).status, 401);
    assert.equal((await api('GET', '/auth/me', { token: 'abc.def.ghi' })).status, 401);
    const expired = jwt.sign({ role: 'owner' }, process.env.JWT_SECRET, { subject: '1', issuer: 'floris-admin', expiresIn: -10 });
    assert.equal((await api('GET', '/auth/me', { token: expired })).status, 401);
    const forged = jwt.sign({ role: 'owner' }, 'some-other-secret-that-is-long-enough-12345', { subject: '1', issuer: 'floris-admin', expiresIn: 600 });
    assert.equal((await api('GET', '/auth/me', { token: forged })).status, 401);
    const none = jwt.sign({ role: 'owner' }, '', { subject: '1', issuer: 'floris-admin', algorithm: 'none' });
    assert.equal((await api('GET', '/auth/me', { token: none })).status, 401);

    const tempHash = await bcrypt.hash('temp-pass-123', 4);
    const temp = await models.Admin.create({ login: 'temp', password_hash: tempHash, role: 'staff' });
    const tempToken = (await login('temp', 'temp-pass-123')).body.token;
    await temp.update({ is_active: false });
    assert.equal((await api('GET', '/orders', { token: tempToken })).status, 401);
  });

  /* ------------------------------- Buyurtmalar ------------------------------- */

  test("buyurtmalar ro'yxati: filtrlar, qidiruv (ism, telefon raqamlari, FC-raqam), sahifalash", async () => {
    ids.orderUz = await makeOrder({ market: 'UZ', user: ids.alice, items: [{ product: ids.snail, quantity: 2, unit_price: 232000 }], paymentStatus: 'review', withReceipt: true });
    ids.orderKr = await makeOrder({ market: 'KR', user: ids.kim, items: [{ product: ids.lip, quantity: 2, unit_price: 24000 }], paymentStatus: 'review', withReceipt: true });
    ids.orderKr2 = await makeOrder({ market: 'KR', user: ids.kim, items: [{ product: ids.snail, quantity: 1, unit_price: 21000 }] });

    const all = await api('GET', '/orders');
    assert.equal(all.status, 200);
    assert.deepEqual(all.body.items.map((o) => o.id), [ids.orderKr2.id, ids.orderKr.id, ids.orderUz.id]);
    assert.equal(all.body.items[2].items_count, 2);

    assert.deepEqual((await api('GET', '/orders?market=UZ')).body.items.map((o) => o.id), [ids.orderUz.id]);
    assert.equal((await api('GET', '/orders?payment_status=review')).body.total, 2);
    assert.deepEqual((await api('GET', `/orders?q=${encodeURIComponent('Dilnoza')}`)).body.items.map((o) => o.id), [ids.orderUz.id]);
    assert.deepEqual((await api('GET', '/orders?q=901234567')).body.items.map((o) => o.id), [ids.orderUz.id]);
    assert.deepEqual((await api('GET', `/orders?q=FC-${String(ids.orderKr.id).padStart(6, '0')}`)).body.items.map((o) => o.id), [ids.orderKr.id]);
    const page = await api('GET', '/orders?limit=2&page=2');
    assert.deepEqual([page.body.items.length, page.body.total], [1, 3]);
    assert.equal((await api('GET', '/orders?market=US')).status, 400);
    assert.equal((await api('GET', '/orders', { token: staffToken })).status, 200, 'staff ham ko\'radi');
  });

  test("sana filtri APP_TIMEZONE (Asia/Seoul) bo'yicha", async () => {
    // 2026-12-09 16:30 UTC = 2026-12-10 01:30 Seoul
    await models.sequelize.query(`UPDATE orders SET created_at = '2026-12-09T16:30:00Z' WHERE id = ${ids.orderKr2.id}`);
    const day10 = await api('GET', '/orders?from=2026-12-10&to=2026-12-10&market=KR');
    assert.ok(day10.body.items.some((o) => o.id === ids.orderKr2.id));
    const day9 = await api('GET', '/orders?from=2026-12-09&to=2026-12-09');
    assert.ok(!day9.body.items.some((o) => o.id === ids.orderKr2.id));
    assert.equal((await api('GET', '/orders?from=10.12.2026')).status, 400);
  });

  test("buyurtma sahifasi: mijoz, cheklar, snapshot; chek havolasi", async () => {
    const { status, body } = await api('GET', `/orders/${ids.orderUz.id}`);
    assert.equal(status, 200);
    assert.deepEqual(body.user, { id: ids.alice.id, telegram_id: '5001', username: null, first_name: 'Dilnoza', language: 'ru' });
    assert.equal(body.snapshot.fx_krw_uzs_x10000, 90000);
    assert.equal(body.payments.length, 1);
    assert.equal(body.payments[0].status, 'review');

    const receipt = await api('GET', `/payments/${body.payments[0].id}/receipt`);
    assert.match(receipt.body.url, /signed=1/);
    assert.equal((await api('GET', '/orders/99999')).status, 404);
  });

  test("to'lovni tasdiqlash: qoldiq yetmasa STOCK_SHORTAGE, force bilan qoldiq 0 da to'xtaydi", async () => {
    const shortage = await api('POST', `/orders/${ids.orderKr.id}/payment/approve`, { body: {} });
    assert.deepEqual([shortage.status, shortage.body.error.code], [409, 'STOCK_SHORTAGE']);
    assert.deepEqual(shortage.body.error.details.shortages, [{ product_id: ids.lip.id, name: { uz: 'Lab niqobi' }, requested: 2, available: 1 }]);
    assert.equal((await models.Order.findByPk(ids.orderKr.id)).payment_status, 'review', "o'zgarish bo'lmadi");

    telegram.length = 0;
    const forced = await api('POST', `/orders/${ids.orderKr.id}/payment/approve`, { body: { force: true }, token: staffToken });
    assert.equal(forced.status, 200);
    assert.equal(forced.body.payment_status, 'paid');
    assert.ok(forced.body.paid_at);
    assert.deepEqual([forced.body.payments[0].status, forced.body.payments[0].reviewed_by], ['approved', 'staff']);
    assert.equal((await models.Product.findByPk(ids.lip.id)).stock, 0);
    await flush();
    assert.equal(sentTo('5002').length, 1);
    assert.ok(sentTo('5002')[0].payload.text.includes('payment confirmed'));

    const again = await api('POST', `/orders/${ids.orderKr.id}/payment/approve`, { body: {} });
    assert.deepEqual([again.status, again.body.error.code], [409, 'ALREADY_PAID']);
  });

  test("rad etish: sabab majburiy; holat rejected; mijozga sabab bilan xabar; qoldiq o'zgarmaydi", async () => {
    assert.equal((await api('POST', `/orders/${ids.orderUz.id}/payment/reject`, { body: { reason: 'x' } })).status, 400);
    telegram.length = 0;
    const rejected = await api('POST', `/orders/${ids.orderUz.id}/payment/reject`, { body: { reason: "Summa noto'g'ri <b>" } });
    assert.equal(rejected.status, 200);
    assert.equal(rejected.body.payment_status, 'rejected');
    assert.equal(rejected.body.payments[0].reject_reason, "Summa noto'g'ri <b>");
    assert.equal((await models.Product.findByPk(ids.snail.id)).stock, 5);
    await flush();
    assert.ok(sentTo('5001')[0].payload.text.includes('Summa noto&#39;g&#39;ri &lt;b&gt;') || sentTo('5001')[0].payload.text.includes("Summa noto'g'ri &lt;b&gt;"));

    const twice = await api('POST', `/orders/${ids.orderUz.id}/payment/reject`, { body: { reason: 'Yana bir sabab' } });
    assert.deepEqual([twice.status, twice.body.error.code], [409, 'NOTHING_TO_REJECT']);
  });

  test("oddiy tasdiqlash qoldiqni aniq kamaytiradi (rad etilgandan keyin ham mumkin)", async () => {
    const approved = await api('POST', `/orders/${ids.orderUz.id}/payment/approve`, { body: {} });
    assert.equal(approved.status, 200);
    assert.equal((await models.Product.findByPk(ids.snail.id)).stock, 3);
  });

  test("KR yetkazish: to'lanmagan -> 409, 송장번호 siz jo'natish -> 400, to'g'ri -> mijozga xabar", async () => {
    const notPaid = await api('PATCH', `/orders/${ids.orderKr2.id}/delivery`, { body: { delivery_status: 'packed' } });
    assert.deepEqual([notPaid.status, notPaid.body.error.code], [409, 'NOT_PAID']);

    const noTracking = await api('PATCH', `/orders/${ids.orderKr.id}/delivery`, { body: { delivery_status: 'shipped' } });
    assert.deepEqual([noTracking.status, noTracking.body.error.code], [400, 'TRACKING_REQUIRED']);

    telegram.length = 0;
    const shipped = await api('PATCH', `/orders/${ids.orderKr.id}/delivery`, { body: { delivery_status: 'shipped', tracking_number: '6123-4567-8901' } });
    assert.equal(shipped.status, 200);
    assert.deepEqual([shipped.body.delivery_status, shipped.body.tracking_number], ['shipped', '6123-4567-8901']);
    await flush();
    assert.ok(sentTo('5002')[0].payload.text.includes('<code>6123-4567-8901</code>'));

    const wrongMarket = await api('PATCH', `/orders/${ids.orderKr.id}/delivery`, { body: { delivery_status: 'in_batch' } });
    assert.equal(wrongMarket.status, 400);
  });

  test("UZ yetkazish holati reys orqali; 송장번호 faqat KR uchun", async () => {
    const response = await api('PATCH', `/orders/${ids.orderUz.id}/delivery`, { body: { delivery_status: 'shipped' } });
    assert.deepEqual([response.status, response.body.error.code], [409, 'USE_BATCHES']);
    const tracking = await api('PATCH', `/orders/${ids.orderUz.id}/delivery`, { body: { tracking_number: '123' } });
    assert.deepEqual([tracking.status, tracking.body.error.code], [400, 'TRACKING_KR_ONLY']);
  });

  /* -------------------------------- Mahsulotlar -------------------------------- */

  test("mahsulot yaratish: bo'sh tarjimalar tashlanadi, UZ narx hisoblanadi", async () => {
    const created = await api('POST', '/products', {
      body: {
        name: { uz: 'Centella krem', ru: 'Крем Centella', en: '' },
        description: { uz: 'Tinchlantiruvchi krem', ru: '', en: '' },
        brand: 'SKIN1004',
        category_id: ids.category,
        price_krw: 18000,
        weight_g: 100,
        stock: 12,
      },
    });
    assert.equal(created.status, 201);
    ids.centella = created.body.id;
    assert.deepEqual(created.body.name, { uz: 'Centella krem', ru: 'Крем Centella' });
    assert.deepEqual(created.body.description, { uz: 'Tinchlantiruvchi krem' });
    // (18000 × 9 + 0.1 × 120000) × 1.1 = 191 400 -> 192 000
    assert.deepEqual([created.body.uz_price, created.body.price_mode, created.body.is_active], [192000, 'auto', true]);
  });

  test("mahsulot validatsiyasi: uz nomsiz, manual narxsiz, noma'lum kategoriya, ortiqcha maydon", async () => {
    const base = { name: { uz: 'X' }, brand: 'B', price_krw: 1000, weight_g: 10 };
    assert.equal((await api('POST', '/products', { body: { ...base, name: { ru: 'Икс' } } })).status, 400);
    const manual = await api('POST', '/products', { body: { ...base, price_mode: 'manual' } });
    assert.deepEqual([manual.status, manual.body.error.details[0].path], [400, 'manual_price_uzs']);
    assert.equal((await api('POST', '/products', { body: { ...base, category_id: 999 } })).body.error.code, 'CATEGORY_NOT_FOUND');
    assert.equal((await api('POST', '/products', { body: { ...base, uz_price: 1 } })).status, 400);
  });

  test("inline tahrir: narx, qoldiq, manual narx, yashirish", async () => {
    const price = await api('PATCH', `/products/${ids.centella}`, { body: { price_krw: 20000, stock: 0 } });
    assert.deepEqual([price.body.price_krw, price.body.stock, price.body.uz_price], [20000, 0, 212000]);
    const manual = await api('PATCH', `/products/${ids.centella}`, { body: { price_mode: 'manual', manual_price_uzs: 199000 } });
    assert.equal(manual.body.uz_price, 199000);
    const hidden = await api('PATCH', `/products/${ids.centella}`, { body: { is_active: false } });
    assert.equal(hidden.body.is_active, false);
    assert.equal((await api('PATCH', `/products/${ids.centella}`, { body: {} })).status, 400);
  });

  test("ro'yxat filtrlari: yashirin, tugagan, qidiruv", async () => {
    assert.deepEqual((await api('GET', '/products?status=hidden')).body.items.map((p) => p.id), [ids.centella]);
    assert.deepEqual((await api('GET', '/products?status=out_of_stock')).body.items.map((p) => p.id).sort(), [ids.lip.id, ids.centella].sort());
    assert.deepEqual((await api('GET', '/products?q=laneige')).body.items.map((p) => p.id), [ids.lip.id]);
    assert.equal((await api('GET', '/products')).body.total, 3);
  });

  test("rasmlar: yuklash, asosiy qilish, o'chirish, cheklovlar", async () => {
    const png = (name) => new Blob([Buffer.from('89504e470d0a1a0a', 'hex')], { type: 'image/png' });
    const form = new FormData();
    form.append('images', png(), 'a.png');
    form.append('images', png(), 'b.png');
    const uploaded = await api('POST', `/products/${ids.centella}/images`, { form });
    assert.equal(uploaded.status, 200);
    assert.equal(uploaded.body.images.length, 2);
    const [first, second] = uploaded.body.images;

    const main = await api('POST', `/products/${ids.centella}/images/${second.id}/main`);
    assert.deepEqual(main.body.images.map((image) => image.id), [second.id, first.id]);

    const removed = await api('DELETE', `/products/${ids.centella}/images/${first.id}`);
    assert.deepEqual(removed.body.images.map((image) => image.id), [second.id]);
    assert.equal((await api('DELETE', `/products/${ids.snail.id}/images/${second.id}`)).status, 404, 'boshqa mahsulot rasmi');

    const text = new FormData();
    text.append('images', new Blob(['x'], { type: 'text/plain' }), 'x.txt');
    assert.equal((await api('POST', `/products/${ids.centella}/images`, { form: text })).body.error.code, 'INVALID_FILE_TYPE');
    assert.equal((await api('POST', `/products/${ids.centella}/images`, { form: new FormData() })).body.error.code, 'IMAGES_REQUIRED');
  });

  test("kategoriyalar: avtomatik slug, takroriy slug -> 409, tahrir", async () => {
    const created = await api('POST', '/categories', { body: { name: { uz: "Soch parvarishi", ru: 'Уход за волосами' } } });
    assert.equal(created.status, 201);
    assert.equal(created.body.slug, 'soch-parvarishi');
    assert.equal((await api('POST', '/categories', { body: { name: { uz: 'Soch parvarishi' } } })).status, 409);
    const updated = await api('PATCH', `/categories/${created.body.id}`, { body: { is_active: false, sort_order: 5 } });
    assert.deepEqual([updated.body.is_active, updated.body.sort_order], [false, 5]);
    const list = await api('GET', '/categories');
    assert.equal(list.body.categories.find((c) => c.slug === 'skincare').products_count, 3);
  });

  test("avto-tarjima: AI_API_KEY yo'q -> 503", async () => {
    const response = await api('POST', '/translate', { body: { name: 'Krem' } });
    assert.deepEqual([response.status, response.body.error.code], [503, 'TRANSLATE_NOT_CONFIGURED']);
  });

  test("login urinishlari cheklovi: 10 ta xatodan keyin 429", async () => {
    let last;
    for (let attempt = 0; attempt < 11; attempt += 1) last = await login('owner', `wrong-${attempt}`);
    assert.deepEqual([last.status, last.body.error.code], [429, 'TOO_MANY_ATTEMPTS']);
  });
});
