'use strict';

/**
 * [Yangi fayl] Admin sozlamalari (faqat owner): kurs, 1 kg kargo, ustama %, 택배 narxi va chegarasi,
 * har bozor uchun rekvizitlar, bildirishnoma oladigan admin Telegram ID'lari.
 *
 * Admin kasr ko'rinishida kiritadi ("9.35", "12.5"), bazada butun son saqlanadi (×10000, ×100).
 * Namuna narx pricing.service orqali hisoblanadi (yagona manba).
 */

const { SETTING_KEYS, SCALES } = require('../config/default');
const { sequelize, Setting } = require('../models');
const { AppError } = require('../middlewares/error.middleware');
const money = require('../utils/money');
const pricing = require('./pricing.service');

const FX_DECIMALS = Math.log10(SCALES.FX); // 4
const PERCENT_DECIMALS = Math.log10(SCALES.PERCENT); // 2
const REQUISITE_FIELDS = ['bank', 'card_number', 'holder', 'note'];
const PREVIEW = { price_krw: 10000, weight_g: 100 };

const asRequisites = (value) =>
  Object.fromEntries(REQUISITE_FIELDS.map((field) => [field, typeof value?.[field] === 'string' ? value[field] : '']));

async function getSettingsForAdmin() {
  const map = await Setting.getMap();
  let preview = null;
  try {
    preview = { ...PREVIEW, uz_price: pricing.calcAutoPriceUzs({ priceKrw: PREVIEW.price_krw, weightG: PREVIEW.weight_g }, map) };
  } catch {
    preview = null; // sozlamalar to'liq emas
  }
  const scaled = (key, decimals) => (Number.isInteger(map[key]) ? money.formatScaledDecimal(map[key], decimals) : '');

  return {
    fx_krw_uzs: scaled(SETTING_KEYS.FX_KRW_UZS, FX_DECIMALS),
    cargo_1kg_uzs: map[SETTING_KEYS.CARGO_1KG_UZS] ?? null,
    markup_pct: scaled(SETTING_KEYS.MARKUP_PCT, PERCENT_DECIMALS),
    tekpe_fee_krw: map[SETTING_KEYS.TEKPE_FEE_KRW] ?? null,
    tekpe_free_threshold_krw: map[SETTING_KEYS.TEKPE_FREE_THRESHOLD_KRW] ?? null,
    requisites_kr: asRequisites(map[SETTING_KEYS.REQUISITES_KR]),
    requisites_uz: asRequisites(map[SETTING_KEYS.REQUISITES_UZ]),
    admin_telegram_ids: Array.isArray(map[SETTING_KEYS.ADMIN_TELEGRAM_IDS]) ? map[SETTING_KEYS.ADMIN_TELEGRAM_IDS].map(String) : [],
    preview,
  };
}

function scaledOrFail(text, decimals, path, label) {
  const value = money.parseScaledDecimal(text, decimals);
  if (value === null) {
    throw new AppError('VALIDATION_ERROR', `${label}: son kiriting (nuqtadan keyin ${decimals} xonagacha)`, 400, [
      { path, message: `${label} noto'g'ri` },
    ]);
  }
  return value;
}

/**
 * @param {{ fx_krw_uzs?: string, cargo_1kg_uzs?: number, markup_pct?: string, tekpe_fee_krw?: number,
 *           tekpe_free_threshold_krw?: number, requisites_kr?: object, requisites_uz?: object, admin_telegram_ids?: string[] }} input
 */
async function updateSettings(input) {
  const changes = {};
  if (input.fx_krw_uzs !== undefined) changes[SETTING_KEYS.FX_KRW_UZS] = scaledOrFail(input.fx_krw_uzs, FX_DECIMALS, 'fx_krw_uzs', 'Kurs');
  if (input.markup_pct !== undefined) changes[SETTING_KEYS.MARKUP_PCT] = scaledOrFail(input.markup_pct, PERCENT_DECIMALS, 'markup_pct', 'Ustama');
  if (input.cargo_1kg_uzs !== undefined) changes[SETTING_KEYS.CARGO_1KG_UZS] = input.cargo_1kg_uzs;
  if (input.tekpe_fee_krw !== undefined) changes[SETTING_KEYS.TEKPE_FEE_KRW] = input.tekpe_fee_krw;
  if (input.tekpe_free_threshold_krw !== undefined) changes[SETTING_KEYS.TEKPE_FREE_THRESHOLD_KRW] = input.tekpe_free_threshold_krw;
  if (input.requisites_kr !== undefined) changes[SETTING_KEYS.REQUISITES_KR] = asRequisites(input.requisites_kr);
  if (input.requisites_uz !== undefined) changes[SETTING_KEYS.REQUISITES_UZ] = asRequisites(input.requisites_uz);
  if (input.admin_telegram_ids !== undefined) changes[SETTING_KEYS.ADMIN_TELEGRAM_IDS] = [...new Set(input.admin_telegram_ids)];

  await sequelize.transaction(async (transaction) => {
    // Natijaviy narx sozlamalari yaroqli bo'lishi shart (masalan kurs 0 bo'lmasin)
    const current = await Setting.getMap({ transaction });
    try {
      pricing.parsePricingSettings({ ...current, ...changes });
    } catch {
      throw new AppError('VALIDATION_ERROR', "Narx sozlamalari noto'g'ri: kurs 0 dan katta, ustama 1000% dan kichik bo'lishi kerak", 400);
    }
    for (const [key, value] of Object.entries(changes)) {
      await Setting.upsert({ key, value }, { transaction });
    }
  });

  return getSettingsForAdmin();
}

module.exports = { getSettingsForAdmin, updateSettings };
