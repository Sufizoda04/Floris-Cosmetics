'use strict';

require('./setup-env');

const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const pricing = require('../src/services/pricing.service');
const { AppError } = require('../src/middlewares/error.middleware');

/** Standart sozlamalar: 1 KRW = 9 so'm, 1 kg = 120 000 so'm, ustama 10%, 택배 3500 ₩, 50 000 ₩ dan bepul. */
const RAW_SETTINGS = {
  fx_krw_uzs_x10000: 90000,
  cargo_1kg_uzs: 120000,
  markup_pct_x100: 1000,
  tekpe_fee_krw: 3500,
  tekpe_free_threshold_krw: 50000,
};
const SETTINGS = pricing.parsePricingSettings(RAW_SETTINGS);
const withSettings = (patch) => pricing.parsePricingSettings({ ...RAW_SETTINGS, ...patch });

const COSRX = { id: 1, name: { uz: 'Essensiya' }, brand: 'COSRX', price_krw: 21000, weight_g: 180, price_mode: 'auto', manual_price_uzs: null };
const LANEIGE = { id: 3, name: { uz: 'Lab niqobi', ru: 'Маска' }, brand: 'Laneige', price_krw: 24000, weight_g: 50, price_mode: 'manual', manual_price_uzs: 275000 };

const auto = (priceKrw, weightG, settings = SETTINGS) => pricing.calcAutoPriceUzs({ priceKrw, weightG }, settings);

const isAppError = (code) => (err) => err instanceof AppError && err.code === code;

describe('auto narx (UZ, UZS)', () => {
  test('formula: (21000 × 9 + 0.18 kg × 120000) × 1.10 = 231 660 -> 232 000', () => {
    assert.equal(auto(21000, 180), 232000);
  });

  test("natija 1000 ga karrali bo'lsa, yuqoriga oshirilmaydi", () => {
    const noExtras = withSettings({ cargo_1kg_uzs: 0, markup_pct_x100: 0 });
    assert.equal(auto(10000, 0, noExtras), 90000);
    assert.equal(auto(0, 0), 0);
  });

  test("float tuzog'i: 90 000 × 1.1 aniq 99 000 (float'da 99000.00000000001 -> 100 000 bo'lardi)", () => {
    assert.equal(auto(10000, 0), 99000);
  });

  test('kargo: og\'irlikka proporsional, keyin yaxlitlanadi', () => {
    const cargoOnly = withSettings({ markup_pct_x100: 0 });
    assert.equal(auto(0, 1000, cargoOnly), 120000);
    assert.equal(auto(0, 250, cargoOnly), 30000);
    assert.equal(auto(0, 1, cargoOnly), 1000); // 120 so'm -> 1000
    assert.equal(auto(0, 0, cargoOnly), 0);
  });

  test('ustama kargoga ham qo\'llanadi: 120 000 × 1.10 = 132 000', () => {
    assert.equal(auto(0, 1000), 132000);
  });

  test('kasrli ustama: 12.50% -> 90 000 × 1.125 = 101 250 -> 102 000', () => {
    assert.equal(auto(10000, 0, withSettings({ markup_pct_x100: 1250 })), 102000);
  });

  test('kasrli kurs: 12 345 × 9.3456 = 115 371.432 -> 116 000', () => {
    const s = withSettings({ fx_krw_uzs_x10000: 93456, cargo_1kg_uzs: 0, markup_pct_x100: 0 });
    assert.equal(auto(12345, 0, s), 116000);
  });

  test("hammasi birga: (21000 × 9.3456 + 0.18 × 115000) × 1.125 = 244 077.3 -> 245 000", () => {
    const s = withSettings({ fx_krw_uzs_x10000: 93456, cargo_1kg_uzs: 115000, markup_pct_x100: 1250 });
    assert.equal(auto(21000, 180, s), 245000);
  });

  test('tasodifiy 2000 holat: karrali 1000, aniq qiymatdan kichik emas, farq < 1000', () => {
    let seed = 20261210;
    const rand = (max) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % (max + 1);
    };
    for (let i = 0; i < 2000; i += 1) {
      const settings = withSettings({
        fx_krw_uzs_x10000: 50000 + rand(100000),
        cargo_1kg_uzs: rand(300000),
        markup_pct_x100: rand(5000),
      });
      const priceKrw = rand(500000);
      const weightG = rand(5000);
      const result = auto(priceKrw, weightG, settings);
      const exact =
        (priceKrw * (settings.fx_krw_uzs_x10000 / 10000) + (weightG / 1000) * settings.cargo_1kg_uzs) *
        (1 + settings.markup_pct_x100 / 10000);
      const ctx = JSON.stringify({ priceKrw, weightG, ...settings, result, exact });
      assert.ok(Number.isSafeInteger(result), ctx);
      assert.equal(result % 1000, 0, ctx);
      assert.ok(result >= exact - 1e-6, ctx);
      assert.ok(result - exact < 1000 + 1e-6, ctx);
      assert.ok(auto(priceKrw, weightG + 1, settings) >= result, `og'irlik oshsa narx kamaymaydi: ${ctx}`);
    }
  });

  test("INTEGER chegarasidan oshadigan narx rad etiladi", () => {
    assert.equal(auto(200_000_000, 0, withSettings({ markup_pct_x100: 0, cargo_1kg_uzs: 0 })), 1_800_000_000);
    assert.throws(() => auto(300_000_000, 0), RangeError);
  });

  test("noto'g'ri kirish qiymatlari", () => {
    assert.throws(() => auto(-1, 0), TypeError);
    assert.throws(() => auto(100.5, 0), TypeError);
    assert.throws(() => auto(100, '50'), TypeError);
  });
});

describe('getUnitPrice: bozor va narx rejimi', () => {
  test('KR: har doim price_krw (manual rejimda ham)', () => {
    assert.equal(pricing.getUnitPrice(COSRX, 'KR', SETTINGS), 21000);
    assert.equal(pricing.getUnitPrice(LANEIGE, 'KR', SETTINGS), 24000);
  });

  test('UZ auto: formula bo\'yicha', () => {
    assert.equal(pricing.getUnitPrice(COSRX, 'UZ', SETTINGS), 232000);
  });

  test("UZ manual: admin kiritgan narx, kurs o'zgarsa ham o'zgarmaydi", () => {
    assert.equal(pricing.getUnitPrice(LANEIGE, 'UZ', SETTINGS), 275000);
    assert.equal(pricing.getUnitPrice(LANEIGE, 'UZ', withSettings({ fx_krw_uzs_x10000: 120000 })), 275000);
  });

  test("UZ manual, lekin narx kiritilmagan -> PRICE_NOT_SET", () => {
    assert.throws(
      () => pricing.getUnitPrice({ ...LANEIGE, manual_price_uzs: null }, 'UZ', SETTINGS),
      isAppError('PRICE_NOT_SET')
    );
  });

  test("noto'g'ri bozor va narx rejimi", () => {
    assert.throws(() => pricing.getUnitPrice(COSRX, 'US', SETTINGS), isAppError('INVALID_MARKET'));
    assert.throws(() => pricing.getUnitPrice({ ...COSRX, price_mode: 'x' }, 'UZ', SETTINGS), isAppError('INVALID_PRICE_MODE'));
  });
});

describe('calcCart', () => {
  test('KR: chegaradan kam -> 택배 3500 ₩ qo\'shiladi', () => {
    const cart = pricing.calcCart(
      [
        { product: COSRX, quantity: 1 },
        { product: LANEIGE, quantity: 1 },
      ],
      'KR',
      SETTINGS
    );
    assert.equal(cart.currency, 'KRW');
    assert.equal(cart.subtotal, 45000);
    assert.equal(cart.delivery_fee, 3500);
    assert.equal(cart.total, 48500);
    assert.equal(cart.total_weight_g, 230);
    assert.equal(cart.free_delivery_threshold, 50000);
    assert.equal(cart.amount_to_free_delivery, 5000);
  });

  test('KR: aynan chegarada va undan yuqori -> 택배 bepul', () => {
    const at = pricing.calcCart([{ product: { ...COSRX, price_krw: 25000 }, quantity: 2 }], 'KR', SETTINGS);
    assert.equal(at.subtotal, 50000);
    assert.equal(at.delivery_fee, 0);
    assert.equal(at.amount_to_free_delivery, 0);

    const above = pricing.calcCart([{ product: COSRX, quantity: 3 }], 'KR', SETTINGS);
    assert.equal(above.subtotal, 63000);
    assert.equal(above.delivery_fee, 0);
    assert.equal(above.total, 63000);
  });

  test('UZ: auto + manual aralash, yetkazish haqi 0 (kargo narxda)', () => {
    const cart = pricing.calcCart(
      [
        { product: COSRX, quantity: 2 },
        { product: LANEIGE, quantity: 1 },
      ],
      'UZ',
      SETTINGS
    );
    assert.equal(cart.currency, 'UZS');
    assert.deepEqual(
      cart.items.map(({ product_id, unit_price, line_total, line_weight_g }) => ({ product_id, unit_price, line_total, line_weight_g })),
      [
        { product_id: 1, unit_price: 232000, line_total: 464000, line_weight_g: 360 },
        { product_id: 3, unit_price: 275000, line_total: 275000, line_weight_g: 50 },
      ]
    );
    assert.equal(cart.subtotal, 739000);
    assert.equal(cart.delivery_fee, 0);
    assert.equal(cart.total, 739000);
    assert.equal(cart.total_weight_g, 410);
    assert.equal(cart.free_delivery_threshold, null);
    assert.equal(cart.amount_to_free_delivery, null);
  });

  test('barcha summalar butun son', () => {
    const cart = pricing.calcCart([{ product: COSRX, quantity: 7 }], 'UZ', withSettings({ fx_krw_uzs_x10000: 93456 }));
    for (const value of [cart.subtotal, cart.total, cart.delivery_fee, cart.total_weight_g, ...cart.items.flatMap((i) => [i.unit_price, i.line_total])]) {
      assert.ok(Number.isSafeInteger(value), String(value));
    }
  });

  test("bo'sh savat va noto'g'ri miqdor rad etiladi", () => {
    assert.throws(() => pricing.calcCart([], 'UZ', SETTINGS), isAppError('CART_EMPTY'));
    assert.throws(() => pricing.calcCart(null, 'UZ', SETTINGS), isAppError('CART_EMPTY'));
    for (const quantity of [0, -1, 1.5, '2', undefined]) {
      assert.throws(() => pricing.calcCart([{ product: COSRX, quantity }], 'KR', SETTINGS), isAppError('INVALID_QUANTITY'), `miqdor: ${String(quantity)}`);
    }
    assert.throws(() => pricing.calcCart([{ product: COSRX, quantity: 1 }], 'XX', SETTINGS), isAppError('INVALID_MARKET'));
  });
});

describe('sozlamalar', () => {
  test('ortiqcha kalitlar tashlanadi, natija o\'zgarmas (frozen)', () => {
    const s = pricing.parsePricingSettings({ ...RAW_SETTINGS, requisites_kr: { bank: 'x' }, admin_telegram_ids: ['1'] });
    assert.deepEqual(Object.keys(s).sort(), Object.keys(RAW_SETTINGS).sort());
    assert.throws(() => {
      s.fx_krw_uzs_x10000 = 1;
    }, TypeError);
  });

  test("xom (tekshirilmagan) obyekt berilsa ham avtomatik tekshiriladi", () => {
    assert.equal(pricing.calcAutoPriceUzs({ priceKrw: 21000, weightG: 180 }, RAW_SETTINGS), 232000);
  });

  test("noto'g'ri yoki to'liq bo'lmagan sozlamalar -> PRICING_SETTINGS_INVALID (500)", () => {
    const cases = [
      { fx_krw_uzs_x10000: 0 },
      { fx_krw_uzs_x10000: 9.35 },
      { cargo_1kg_uzs: -1 },
      { markup_pct_x100: '1000' },
      { markup_pct_x100: 100_001 },
      { tekpe_fee_krw: undefined },
    ];
    for (const patch of cases) {
      assert.throws(
        () => pricing.parsePricingSettings({ ...RAW_SETTINGS, ...patch }),
        (err) => isAppError('PRICING_SETTINGS_INVALID')(err) && err.status === 500,
        JSON.stringify(patch)
      );
    }
    assert.throws(() => pricing.parsePricingSettings(undefined), isAppError('PRICING_SETTINGS_INVALID'));
  });
});

describe('snapshot', () => {
  test('UZ buyurtma: kurs, kargo, ustama', () => {
    assert.deepEqual(pricing.buildOrderSnapshot('UZ', SETTINGS), {
      fx_krw_uzs_x10000: 90000,
      cargo_1kg_uzs: 120000,
      markup_pct_x100: 1000,
    });
  });

  test('KR buyurtma: 택배 narxi va chegarasi', () => {
    assert.deepEqual(pricing.buildOrderSnapshot('KR', SETTINGS), {
      tekpe_fee_krw: 3500,
      tekpe_free_threshold_krw: 50000,
    });
  });

  test("snapshot mustaqil nusxa: keyingi sozlama o'zgarishi eski buyurtmaga ta'sir qilmaydi", () => {
    const snapshot = pricing.buildOrderSnapshot('UZ', SETTINGS);
    pricing.buildOrderSnapshot('UZ', withSettings({ fx_krw_uzs_x10000: 100000 }));
    assert.equal(snapshot.fx_krw_uzs_x10000, 90000);
  });

  test('OrderItem uchun mahsulot nusxasi', () => {
    const snap = pricing.buildOrderItemSnapshot(COSRX);
    assert.deepEqual(snap, {
      product_name: { uz: 'Essensiya' },
      brand: 'COSRX',
      price_krw: 21000,
      price_mode: 'auto',
      manual_price_uzs: null,
      weight_g: 180,
    });
    assert.notEqual(snap.product_name, COSRX.name, 'nom obyekti nusxalanadi, havola emas');
    assert.equal(pricing.buildOrderItemSnapshot(LANEIGE).manual_price_uzs, 275000);
  });
});
