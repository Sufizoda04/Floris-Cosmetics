'use strict';

/**
 * Sozlamalar (faqat owner): kurs, kargo, ustama, 택배, rekvizitlar, admin Telegram ID'lari.
 */

const { z } = require('zod');
const settings = require('../services/settings.service');

const decimalInput = z.union([z.string().trim().max(20), z.number().nonnegative()]).transform(String);
const requisitesSchema = z
  .object({
    bank: z.string().trim().max(100),
    card_number: z.string().trim().max(64),
    holder: z.string().trim().max(100),
    note: z.string().trim().max(500),
  })
  .strict();

const updateSchema = z
  .object({
    fx_krw_uzs: decimalInput,
    cargo_1kg_uzs: z.number().int().min(0).max(10_000_000),
    markup_pct: decimalInput,
    tekpe_fee_krw: z.number().int().min(0).max(1_000_000),
    tekpe_free_threshold_krw: z.number().int().min(0).max(100_000_000),
    requisites_kr: requisitesSchema,
    requisites_uz: requisitesSchema,
    admin_telegram_ids: z.array(z.string().trim().regex(/^\d{5,15}$/, "Telegram ID faqat raqamlardan iborat bo'ladi")).max(10),
  })
  .partial()
  .strict()
  .refine((body) => Object.keys(body).length > 0, { message: "O'zgartirish uchun maydon yo'q" });

async function get(req, res) {
  res.json(await settings.getSettingsForAdmin());
}

async function update(req, res) {
  res.json(await settings.updateSettings(updateSchema.parse(req.body)));
}

module.exports = { get, update };
