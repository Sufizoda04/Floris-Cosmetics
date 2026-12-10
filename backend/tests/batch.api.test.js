'use strict';

/**
 * Reyslar, Excel eksport, dashboard va sozlamalar: integratsiya testi (haqiqiy PostgreSQL).
 * Faqat TEST_DATABASE_URL berilganda va baza nomida "test" bo'lganda ishlaydi (jadvallar TOZALANADI).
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
}

const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const ExcelJS = require('exceljs');

describe('Reyslar, Excel, dashboard, sozlamalar', { skip: enabled ? false : 'TEST_DATABASE_URL berilmagan' }, () => {
  let server;
  let baseUrl;
  let models;
  let telegram;
  let owner;
  let staff;
  const ids = {};

  async function api(method, path, { token = owner, body } = {}) {
    const headers = { authorization: `Bearer ${token}` };
    if (body !== undefined) headers['content-type'] = 'application/json';
    const response = await fetch(`${baseUrl}${path}`, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined });
    const type = response.headers.get('content-type') ?? '';
    if (type.includes('spreadsheetml')) return { status: response.status, headers: response.headers, buffer: Buffer.from(await response.arrayBuffer()) };
    const text = await response.text();
    return { status: response.status, body: text ? JSON.parse(text) : null };
  }

  const flush = () => new Promise((resolve) => setTimeout(resolve, 80));
  const messagesTo = (chatId) => telegram.filter((c) => c.method === 'sendMessage' && String(c.payload.chat_id) === chatId).map((c) => c.payload.text);

  async function makeOrder({ market = 'UZ', user, lines, paid = true, createdAt, paidAt }) {
    const subtotal = lines.reduce((sum, [product, qty, price]) => sum + qty * price, 0);
    const weight = lines.reduce((sum, [product, qty]) => sum + qty * product.weight_g, 0);
    const order = await models.Order.create(
      {
        user_id: user.id,
        market,
        currency: market === 'KR' ? 'KRW' : 'UZS',
        payment_status: paid ? 'paid' : 'pending',
        paid_at: paid ? paidAt ?? new Date() : null,
        customer_name: user.first_name,
        phone: '+998 90 000 00 00',
        city: market === 'UZ' ? 'Toshkent' : null,
        address: 'Manzil 1',
        subtotal,
        delivery_fee: 0,
        total: subtotal,
        total_weight_g: weight,
        ...(market === 'KR' ? { tekpe_fee_krw: 3500, tekpe_free_threshold_krw: 0 } : { fx_krw_uzs_x10000: 90000, cargo_1kg_uzs: 120000, markup_pct_x100: 1000 }),
        items: lines.map(([product, qty, price]) => ({
          product_id: product.id,
          product_name: product.name,
          brand: product.brand,
          price_krw: product.price_krw,
          price_mode: 'auto',
          weight_g: product.weight_g,
          quantity: qty,
          unit_price: price,
          line_total: qty * price,
        })),
      },
      { include: [{ association: 'items' }] }
    );
    if (createdAt) await models.sequelize.query(`UPDATE orders SET created_at = '${createdAt}' WHERE id = ${order.id}`);
    return order;
  }

  before(async () => {
    models = require('../src/models');
    const { sequelize, Setting, Admin, User, Product } = models;
    await sequelize.query('TRUNCATE payments, order_items, orders, batches, product_images, products, categories, settings, admins, users RESTART IDENTITY CASCADE');
    await Setting.bulkCreate([
      { key: 'fx_krw_uzs_x10000', value: 90000 },
      { key: 'cargo_1kg_uzs', value: 120000 },
      { key: 'markup_pct_x100', value: 1000 },
      { key: 'tekpe_fee_krw', value: 3500 },
      { key: 'tekpe_free_threshold_krw', value: 50000 },
      { key: 'requisites_kr', value: { bank: '', card_number: '', holder: '', note: '' } },
      { key: 'requisites_uz', value: { bank: '', card_number: '', holder: '', note: '' } },
      { key: 'admin_telegram_ids', value: [] },
    ]);
    await Admin.bulkCreate([
      { login: 'owner', password_hash: await bcrypt.hash('owner-pass-123', 4), role: 'owner' },
      { login: 'staff', password_hash: await bcrypt.hash('staff-pass-123', 4), role: 'staff' },
    ]);

    ids.snail = await Product.create({ name: { uz: 'Snail essensiya' }, brand: 'COSRX', price_krw: 21000, weight_g: 180, stock: 50 });
    ids.cream = await Product.create({ name: { uz: 'Quyosh kremi' }, brand: 'Beauty of Joseon', price_krw: 18000, weight_g: 90, stock: 3 });
    await Product.create({ name: { uz: 'Tint' }, brand: 'rom&nd', price_krw: 13000, weight_g: 30, stock: 0 });

    ids.a = await User.create({ telegram_id: '6001', first_name: 'Aziza', language: 'uz', market: 'UZ' });
    ids.b = await User.create({ telegram_id: '6002', first_name: 'Bobur', language: 'ru', market: 'UZ' });
    ids.c = await User.create({ telegram_id: '6003', first_name: 'Chulpon', language: 'en', market: 'UZ' });
    ids.k = await User.create({ telegram_id: '6004', first_name: 'Kim', language: 'en', market: 'KR' });

    ids.o1 = await makeOrder({ user: ids.a, lines: [[ids.snail, 2, 232000], [ids.cream, 1, 191000]] });
    ids.o2 = await makeOrder({ user: ids.b, lines: [[ids.snail, 1, 232000]] });
    ids.o3 = await makeOrder({ user: ids.c, lines: [[ids.cream, 2, 191000]] });
    ids.unpaid = await makeOrder({ user: ids.a, lines: [[ids.snail, 1, 232000]], paid: false });
    ids.kr = await makeOrder({ market: 'KR', user: ids.k, lines: [[ids.snail, 1, 21000]] });
    // Eski (2020-yil) to'lanmagan buyurtma: bugungi va oylik hisobga kirmasligi kerak
    ids.old = await makeOrder({ user: ids.c, lines: [[ids.cream, 1, 191000]], paid: false, createdAt: '2020-01-01T14:30:00Z' });

    telegram = [];
    require('../src/core/bot').getBot().api.config.use(async (prev, method, payload) => {
      telegram.push({ method, payload });
      return { ok: true, result: { message_id: 1, date: 0, chat: { id: payload.chat_id, type: 'private' } } };
    });

    const { app } = require('../src/index');
    server = app.listen(0);
    await new Promise((resolve) => server.once('listening', resolve));
    baseUrl = `http://127.0.0.1:${server.address().port}/api/admin`;

    const login = async (name, password) => {
      const response = await fetch(`${baseUrl}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ login: name, password }) });
      return (await response.json()).token;
    };
    owner = await login('owner', 'owner-pass-123');
    staff = await login('staff', 'staff-pass-123');
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    await models.sequelize.close();
  });

  /* ---------------------------------- Reyslar ---------------------------------- */

  test("reys yaratish: sanalar tartibi tekshiriladi", async () => {
    const bad = await api('POST', '/batches', { body: { name: 'X', departure_date: '2026-12-20', eta_date: '2026-12-10' } });
    assert.equal(bad.status, 400);
    const created = await api('POST', '/batches', { token: staff, body: { name: "Dekabr #1", departure_date: '2026-12-20', eta_date: '2026-12-27' } });
    assert.equal(created.status, 201);
    assert.deepEqual([created.body.status, created.body.next_status, created.body.orders_count], ['collecting', 'shipped', 0]);
    ids.batch = created.body.id;
  });

  test("biriktirish mumkin bo'lgan buyurtmalar: faqat to'langan, reyssiz UZ", async () => {
    const { body } = await api('GET', '/batches/available-orders');
    assert.deepEqual(body.orders.map((o) => o.id), [ids.o1.id, ids.o2.id, ids.o3.id]);
  });

  test("noto'g'ri buyurtmalar qo'shilmaydi (hech biri), sababi ko'rsatiladi", async () => {
    const response = await api('POST', `/batches/${ids.batch}/orders`, { body: { order_ids: [ids.o1.id, ids.unpaid.id, ids.kr.id, 99999] } });
    assert.deepEqual([response.status, response.body.error.code], [409, 'ORDERS_NOT_ASSIGNABLE']);
    assert.deepEqual(
      response.body.error.details.problems.map((p) => p.reason),
      ['NOT_PAID', 'NOT_UZ', 'NOT_FOUND']
    );
    assert.equal((await models.Order.findByPk(ids.o1.id)).batch_id, null);
  });

  test("buyurtmalarni qo'shish: yig'ish ro'yxati, og'irlik, summa; mijozlarga xabar", async () => {
    telegram.length = 0;
    const { status, body } = await api('POST', `/batches/${ids.batch}/orders`, { body: { order_ids: [ids.o1.id, ids.o2.id, ids.o3.id] } });
    assert.equal(status, 200);
    assert.deepEqual(
      body.pick_list.map((row) => [row.brand, row.quantity, row.total_weight_g]),
      [
        ['Beauty of Joseon', 3, 270],
        ['COSRX', 3, 540],
      ]
    );
    assert.deepEqual(body.totals, { orders: 3, items: 6, weight_g: 810, amount_uzs: 655000 + 232000 + 382000 });
    assert.ok(body.orders.every((o) => o.delivery_status === 'in_batch'));
    await flush();
    assert.equal(messagesTo('6002').length, 1);
    assert.ok(messagesTo('6002')[0].includes('добавлен в рейс «Dekabr #1»'));
  });

  test("buyurtmani reysdan olib tashlash va qayta qo'shish", async () => {
    const removed = await api('DELETE', `/batches/${ids.batch}/orders/${ids.o3.id}`);
    assert.equal(removed.body.totals.orders, 2);
    assert.equal((await models.Order.findByPk(ids.o3.id)).delivery_status, 'new');
    assert.equal((await api('DELETE', `/batches/${ids.batch}/orders/${ids.o3.id}`)).status, 404);
    await api('POST', `/batches/${ids.batch}/orders`, { body: { order_ids: [ids.o3.id] } });
  });

  test("holat: faqat keyingi bosqich; jo'natildi -> buyurtmalar shipped, xabarlar", async () => {
    const skip = await api('POST', `/batches/${ids.batch}/status`, { body: { status: 'arrived' } });
    assert.deepEqual([skip.status, skip.body.error.code], [409, 'INVALID_TRANSITION']);

    telegram.length = 0;
    const shipped = await api('POST', `/batches/${ids.batch}/status`, { body: { status: 'shipped' } });
    assert.equal(shipped.status, 200);
    assert.deepEqual([shipped.body.batch.status, shipped.body.notified], ['shipped', 3]);
    assert.ok(shipped.body.orders.every((o) => o.delivery_status === 'shipped'));
    await flush();
    assert.ok(messagesTo('6001')[0].includes("reysi bilan jo'natildi"));

    const twice = await api('POST', `/batches/${ids.batch}/status`, { body: { status: 'shipped' } });
    assert.equal(twice.status, 409, 'ikki marta bosish ikki qadam o\'tkazmaydi');
    const locked = await api('POST', `/batches/${ids.batch}/orders`, { body: { order_ids: [ids.o1.id] } });
    assert.equal(locked.body.error.code, 'BATCH_NOT_COLLECTING');
  });

  test("yetib keldi -> bitta buyurtma alohida topshiriladi -> tarqatildi (qolganlari)", async () => {
    await api('POST', `/batches/${ids.batch}/status`, { body: { status: 'arrived' } });
    await flush(); // "yetib keldi" xabarlari fonda yuboriladi
    const single = await api('PATCH', `/orders/${ids.o2.id}/delivery`, { body: { delivery_status: 'handed_over' } });
    assert.equal(single.body.delivery_status, 'handed_over');

    telegram.length = 0;
    const done = await api('POST', `/batches/${ids.batch}/status`, { body: { status: 'distributed' } });
    assert.deepEqual([done.body.batch.status, done.body.notified, done.body.batch.next_status], ['distributed', 2, null]);
    assert.ok(done.body.orders.every((o) => o.delivery_status === 'handed_over'));
    await flush();
    assert.equal(messagesTo('6002').length, 0, 'alohida topshirilganga qayta xabar yo\'q');
    assert.equal((await api('POST', `/batches/${ids.batch}/status`, { body: { status: 'distributed' } })).body.error.code, 'BATCH_FINISHED');
  });

  test("bo'sh reys: jo'natib bo'lmaydi, o'chirish mumkin; buyurtmali reysni o'chirib bo'lmaydi", async () => {
    const empty = await api('POST', '/batches', { body: { name: "Yanvar", departure_date: '2027-01-10', eta_date: '2027-01-17' } });
    const ship = await api('POST', `/batches/${empty.body.id}/status`, { body: { status: 'shipped' } });
    assert.equal(ship.body.error.code, 'BATCH_EMPTY');
    assert.equal((await api('DELETE', `/batches/${empty.body.id}`)).status, 204);
    assert.equal((await api('DELETE', `/batches/${ids.batch}`)).body.error.code, 'BATCH_NOT_EMPTY');
    assert.deepEqual((await api('GET', '/batches')).body.batches.map((b) => b.orders_count), [3]);
  });

  test("Excel eksport: 3 varaq, yig'ish ro'yxati va mijozlar", async () => {
    const response = await api('GET', `/batches/${ids.batch}/export`, { token: staff });
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-disposition'), /reys-dekabr-1-2026-12-20\.xlsx/);

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(response.buffer);
    assert.deepEqual(workbook.worksheets.map((sheet) => sheet.name), ["Yig'ish ro'yxati", 'Mijozlar', 'Reys']);

    const pick = workbook.getWorksheet("Yig'ish ro'yxati");
    assert.deepEqual(pick.getRow(1).values.slice(1), ['№', 'Brend', 'Mahsulot', 'Soni', '1 dona (g)', "Jami og'irlik (g)"]);
    assert.deepEqual(pick.getRow(2).values.slice(1), [1, 'Beauty of Joseon', 'Quyosh kremi', 3, 90, 270]);
    assert.deepEqual(pick.getRow(4).values.slice(1).filter((v) => v !== undefined), ['Jami', 6, 810]);

    const customers = workbook.getWorksheet('Mijozlar');
    assert.equal(customers.getRow(2).getCell(3).value, 'Aziza');
    assert.equal(customers.getRow(2).getCell(7).value, 'Snail essensiya × 2\nQuyosh kremi × 1');
    assert.equal(customers.getRow(2).getCell(11).value, 'Topshirildi');
    assert.equal(workbook.getWorksheet('Reys').getRow(7).getCell(2).value, 0.81);
  });

  /* --------------------------------- Dashboard --------------------------------- */

  test("dashboard: owner tushumni ko'radi (KRW va UZS alohida), staff ko'rmaydi", async () => {
    const own = await api('GET', '/dashboard');
    assert.equal(own.status, 200);
    assert.deepEqual(own.body.today, { total: 5, KR: 1, UZ: 4 }, "2020-yilgi buyurtma bugungi hisobga kirmaydi");
    assert.deepEqual(own.body.revenue_month, { KRW: 21000, UZS: 655000 + 232000 + 382000, paid_orders: 4 });
    assert.equal(own.body.awaiting_payment, 2);
    assert.equal(own.body.to_ship_kr, 1);
    assert.deepEqual([own.body.low_stock, own.body.out_of_stock], [1, 1]);
    assert.equal(own.body.recent_orders.length, 6);

    const staffView = await api('GET', '/dashboard', { token: staff });
    assert.equal(staffView.body.revenue_month, null);
    assert.equal(staffView.body.pending_review, 0);
  });

  /* -------------------------------- Sozlamalar -------------------------------- */

  test('sozlamalar faqat owner uchun', async () => {
    assert.equal((await api('GET', '/settings', { token: staff })).status, 403);
    assert.equal((await api('PUT', '/settings', { token: staff, body: { cargo_1kg_uzs: 1 } })).status, 403);
  });

  test("sozlamalarni o'qish: kasr ko'rinishida va namuna narx", async () => {
    const { body } = await api('GET', '/settings');
    assert.deepEqual([body.fx_krw_uzs, body.markup_pct, body.cargo_1kg_uzs], ['9', '10', 120000]);
    // (10 000 × 9 + 0.1 × 120 000) × 1.1 = 112 200 -> 113 000
    assert.deepEqual(body.preview, { price_krw: 10000, weight_g: 100, uz_price: 113000 });
  });

  test("sozlamalarni saqlash: kasr -> butun son, rekvizitlar, admin ID'lari", async () => {
    const saved = await api('PUT', '/settings', {
      body: {
        fx_krw_uzs: '9,35',
        markup_pct: 12.5,
        requisites_uz: { bank: 'Kapitalbank', card_number: '8600 1234', holder: 'Floris', note: '' },
        admin_telegram_ids: ['123456789', '123456789'],
      },
    });
    assert.equal(saved.status, 200);
    assert.deepEqual([saved.body.fx_krw_uzs, saved.body.markup_pct, saved.body.admin_telegram_ids], ['9.35', '12.5', ['123456789']]);
    const map = await models.Setting.getMap();
    assert.deepEqual([map.fx_krw_uzs_x10000, map.markup_pct_x100], [93500, 1250]);
    // (10 000 × 9.35 + 0.1 × 120 000) × 1.125 = 118 687.5 -> 119 000
    assert.equal(saved.body.preview.uz_price, 119000);
    assert.equal(saved.body.requisites_uz.bank, 'Kapitalbank');
  });

  test("noto'g'ri sozlamalar rad etiladi va hech narsa o'zgarmaydi", async () => {
    for (const body of [{ fx_krw_uzs: '0' }, { fx_krw_uzs: 'abc' }, { fx_krw_uzs: '9.12345' }, { markup_pct: '1000.01' }, { admin_telegram_ids: ['@user'] }, { foo: 1 }, {}]) {
      assert.equal((await api('PUT', '/settings', { body })).status, 400, JSON.stringify(body));
    }
    assert.equal((await models.Setting.getMap()).fx_krw_uzs_x10000, 93500);
  });
});
