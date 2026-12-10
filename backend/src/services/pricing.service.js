'use strict';

/**
 * Narx va kargo hisoblashning YAGONA manbasi.
 * Katalog, savat, buyurtma va admin panel narxni faqat shu yerdan oladi.
 *
 * UZ (auto):
 *   UZS = round_up_1000((price_krw * fx + (weight_g / 1000) * cargo_1kg) * (1 + markup% / 100))
 * UZ (manual): manual_price_uzs
 * KR: price_krw (narx rejimidan qat'i nazar)
 *
 * Kasr sozlamalar butun son sifatida keladi: fx_krw_uzs_x10000 (×10000), markup_pct_x100 (×100).
 * Hisob BigInt'da, umumiy maxrajga keltirib bajariladi; float ishlatilmaydi.
 */

const { z } = require('zod');
const { ENUMS, SCALES, SETTING_KEYS } = require('../config/default');
const { Setting } = require('../models');
const { AppError } = require('../middlewares/error.middleware');
const money = require('../utils/money');

const UZS_ROUND_STEP = 1000;

const FX_SCALE = BigInt(SCALES.FX); // 10000
const FULL_PERCENT = BigInt(100 * SCALES.PERCENT); // 100% = 10000
const GRAMS_PER_KG = 1000n;

const PARSED = Symbol('pricingSettings');

/* ------------------------------- Sozlamalar ------------------------------- */

const pricingSettingsSchema = z.object({
  [SETTING_KEYS.FX_KRW_UZS]: z.number().int().positive(),
  [SETTING_KEYS.CARGO_1KG_UZS]: z.number().int().nonnegative(),
  // 1000% dan katta ustama deyarli aniq xato kiritish
  [SETTING_KEYS.MARKUP_PCT]: z.number().int().nonnegative().max(1000 * SCALES.PERCENT),
  [SETTING_KEYS.TEKPE_FEE_KRW]: z.number().int().nonnegative(),
  [SETTING_KEYS.TEKPE_FREE_THRESHOLD_KRW]: z.number().int().nonnegative(),
});

/**
 * @typedef {Readonly<{
 *   fx_krw_uzs_x10000: number,
 *   cargo_1kg_uzs: number,
 *   markup_pct_x100: number,
 *   tekpe_fee_krw: number,
 *   tekpe_free_threshold_krw: number,
 * }>} PricingSettings
 */

/**
 * Xom sozlamalarni (Setting jadvalidan) tekshiradi. Boshqa kalitlar (rekvizitlar va h.k.) tashlab yuboriladi.
 * @param {Record<string, unknown>} raw
 * @returns {PricingSettings}
 */
function parsePricingSettings(raw) {
  const result = pricingSettingsSchema.safeParse(raw ?? {});
  if (!result.success) {
    const fields = result.error.issues.map((issue) => issue.path.join('.')).join(', ');
    throw new AppError('PRICING_SETTINGS_INVALID', `Narx sozlamalari noto'g'ri yoki to'liq emas: ${fields}`, 500);
  }
  const settings = { ...result.data };
  Object.defineProperty(settings, PARSED, { value: true });
  return Object.freeze(settings);
}

/** @param {unknown} settings */
function ensureSettings(settings) {
  return settings && settings[PARSED] === true ? settings : parsePricingSettings(settings);
}

/**
 * Joriy sozlamalarni bazadan o'qiydi.
 * @param {{ transaction?: import('sequelize').Transaction }} [options]
 */
async function loadPricingSettings(options = {}) {
  return parsePricingSettings(await Setting.getMap({ transaction: options.transaction }));
}

/* ------------------------------ Yordamchilar ------------------------------ */

function assertMarket(market) {
  if (!ENUMS.MARKETS.includes(market)) {
    throw new AppError('INVALID_MARKET', "Bozor noto'g'ri (KR yoki UZ bo'lishi kerak)", 400);
  }
}

function assertQuantity(quantity) {
  if (!Number.isSafeInteger(quantity) || quantity < 1) {
    throw new AppError('INVALID_QUANTITY', "Miqdor musbat butun son bo'lishi kerak", 400);
  }
}

/* ------------------------------ Narx hisobi ------------------------------ */

/**
 * UZ bozori uchun avtomatik narx (UZS), 1000 ga yuqoriga yaxlitlangan.
 * @param {{ priceKrw: number, weightG: number }} input
 * @param {PricingSettings} settings
 */
function calcAutoPriceUzs({ priceKrw, weightG }, settings) {
  const s = ensureSettings(settings);
  money.assertNonNegativeInt(priceKrw, 'KRW narx');
  money.assertNonNegativeInt(weightG, "Og'irlik (g)");

  // Umumiy maxraj: FX_SCALE * GRAMS_PER_KG * FULL_PERCENT = 10^11
  const goodsPart = BigInt(priceKrw) * BigInt(s.fx_krw_uzs_x10000) * GRAMS_PER_KG;
  const cargoPart = BigInt(weightG) * BigInt(s.cargo_1kg_uzs) * FX_SCALE;
  const numerator = (goodsPart + cargoPart) * (FULL_PERCENT + BigInt(s.markup_pct_x100));
  const denominator = FX_SCALE * GRAMS_PER_KG * FULL_PERCENT;

  const step = BigInt(UZS_ROUND_STEP);
  return money.toDbInt(money.ceilDiv(numerator, denominator * step) * step, 'UZS narx');
}

/**
 * Bitta mahsulotning tanlangan bozordagi narxi (bozor valyutasida).
 * @param {{ price_krw: number, weight_g: number, price_mode: 'auto'|'manual', manual_price_uzs?: number|null }} product
 * @param {'KR'|'UZ'} market
 * @param {PricingSettings} settings
 */
function getUnitPrice(product, market, settings) {
  assertMarket(market);

  if (market === 'KR') {
    money.assertNonNegativeInt(product.price_krw, 'KRW narx');
    return product.price_krw;
  }

  if (product.price_mode === 'manual') {
    if (product.manual_price_uzs === null || product.manual_price_uzs === undefined) {
      throw new AppError('PRICE_NOT_SET', "Mahsulot uchun UZS narx kiritilmagan", 422);
    }
    money.assertNonNegativeInt(product.manual_price_uzs, 'UZS narx');
    return product.manual_price_uzs;
  }

  if (product.price_mode !== 'auto') {
    throw new AppError('INVALID_PRICE_MODE', "Narx rejimi noto'g'ri", 422);
  }

  return calcAutoPriceUzs({ priceKrw: product.price_krw, weightG: product.weight_g }, settings);
}

/**
 * Savatni hisoblaydi. Frontend yuborgan narxlarga ishonilmaydi: hammasi shu yerda qayta hisoblanadi.
 * Mavjudlik (is_active, qoldiq) bu yerda tekshirilmaydi: bu savat/buyurtma logikasining ishi.
 *
 * @param {Array<{ product: { id: number, price_krw: number, weight_g: number, price_mode: string, manual_price_uzs?: number|null }, quantity: number }>} lines
 * @param {'KR'|'UZ'} market
 * @param {PricingSettings} settings
 */
function calcCart(lines, market, settings) {
  assertMarket(market);
  const s = ensureSettings(settings);

  if (!Array.isArray(lines) || lines.length === 0) {
    throw new AppError('CART_EMPTY', "Savat bo'sh", 400);
  }

  const items = lines.map(({ product, quantity }) => {
    assertQuantity(quantity);
    money.assertNonNegativeInt(product.weight_g, "Og'irlik (g)");
    const unitPrice = getUnitPrice(product, market, s);
    return {
      product_id: product.id,
      quantity,
      unit_price: unitPrice,
      line_total: money.multiplyInts(unitPrice, quantity, 'Qator summasi'),
      weight_g: product.weight_g,
      line_weight_g: money.multiplyInts(product.weight_g, quantity, "Qator og'irligi"),
    };
  });

  const subtotal = money.sumInts(items.map((item) => item.line_total), 'Mahsulotlar summasi');
  const totalWeightG = money.sumInts(items.map((item) => item.line_weight_g), "Umumiy og'irlik");

  // UZ: kargo narxga kiritilgan, alohida yetkazish haqi yo'q.
  // KR: 택배 narxi, summa chegaraga yetsa (>=) bepul.
  let deliveryFee = 0;
  let freeDeliveryThreshold = null;
  let amountToFreeDelivery = null;
  if (market === 'KR') {
    freeDeliveryThreshold = s.tekpe_free_threshold_krw;
    deliveryFee = subtotal >= freeDeliveryThreshold ? 0 : s.tekpe_fee_krw;
    amountToFreeDelivery = Math.max(0, freeDeliveryThreshold - subtotal);
  }

  return {
    market,
    currency: ENUMS.MARKET_CURRENCY[market],
    items,
    subtotal,
    delivery_fee: deliveryFee,
    total: money.sumInts([subtotal, deliveryFee], 'Umumiy summa'),
    total_weight_g: totalWeightG,
    free_delivery_threshold: freeDeliveryThreshold,
    amount_to_free_delivery: amountToFreeDelivery,
  };
}

/* -------------------------------- Snapshot -------------------------------- */

/**
 * Order jadvaliga yoziladigan sozlamalar nusxasi (keyin sozlama o'zgarsa ham buyurtma o'zgarmaydi).
 * @param {'KR'|'UZ'} market
 * @param {PricingSettings} settings
 */
function buildOrderSnapshot(market, settings) {
  assertMarket(market);
  const s = ensureSettings(settings);
  if (market === 'UZ') {
    return {
      fx_krw_uzs_x10000: s.fx_krw_uzs_x10000,
      cargo_1kg_uzs: s.cargo_1kg_uzs,
      markup_pct_x100: s.markup_pct_x100,
    };
  }
  return {
    tekpe_fee_krw: s.tekpe_fee_krw,
    tekpe_free_threshold_krw: s.tekpe_free_threshold_krw,
  };
}

/**
 * OrderItem jadvaliga yoziladigan mahsulot nusxasi.
 * @param {{ name: object, brand: string, price_krw: number, price_mode: string, manual_price_uzs?: number|null, weight_g: number }} product
 */
function buildOrderItemSnapshot(product) {
  return {
    product_name: { ...product.name },
    brand: product.brand,
    price_krw: product.price_krw,
    price_mode: product.price_mode,
    manual_price_uzs: product.manual_price_uzs ?? null,
    weight_g: product.weight_g,
  };
}

module.exports = {
  UZS_ROUND_STEP,
  parsePricingSettings,
  loadPricingSettings,
  calcAutoPriceUzs,
  getUnitPrice,
  calcCart,
  buildOrderSnapshot,
  buildOrderItemSnapshot,
};
