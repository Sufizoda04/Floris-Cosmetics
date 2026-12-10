'use strict';

/**
 * Barcha sozlamalar va env o'zgaruvchilar shu yerda yig'iladi va Zod bilan tekshiriladi.
 * Boshqa fayllar process.env ni to'g'ridan-to'g'ri o'qimaydi, faqat `config` dan oladi.
 */

const path = require('node:path');

require('dotenv').config({ path: path.resolve(__dirname, '../../.env'), quiet: true });

const { z } = require('zod');

/* ----------------------------- Domen konstantalari ----------------------------- */

const ENUMS = Object.freeze({
  LANGUAGES: Object.freeze(['uz', 'ru', 'en']),
  DEFAULT_LANGUAGE: 'uz',
  MARKETS: Object.freeze(['KR', 'UZ']),
  CURRENCIES: Object.freeze(['KRW', 'UZS']),
  MARKET_CURRENCY: Object.freeze({ KR: 'KRW', UZ: 'UZS' }),
  PRICE_MODES: Object.freeze(['auto', 'manual']),
  PAYMENT_STATUSES: Object.freeze(['pending', 'review', 'paid', 'rejected']),
  RECEIPT_STATUSES: Object.freeze(['review', 'approved', 'rejected']),
  DELIVERY_STATUSES: Object.freeze({
    KR: Object.freeze(['new', 'packed', 'shipped', 'delivered']),
    UZ: Object.freeze(['new', 'in_batch', 'shipped', 'arrived', 'handed_over']),
  }),
  ALL_DELIVERY_STATUSES: Object.freeze([
    'new',
    'packed',
    'shipped',
    'delivered',
    'in_batch',
    'arrived',
    'handed_over',
  ]),
  BATCH_STATUSES: Object.freeze(['collecting', 'shipped', 'arrived', 'distributed']),
  ADMIN_ROLES: Object.freeze(['owner', 'staff']),
});

/**
 * Kasr qiymatlar butun son sifatida saqlanadi (float ishlatilmaydi):
 *  - kurs:   fx_krw_uzs_x10000 = 93500  ->  1 KRW = 9.3500 UZS
 *  - ustama: markup_pct_x100   = 1250   ->  12.50 %
 */
const SCALES = Object.freeze({
  FX: 10000,
  PERCENT: 100,
});

/** Setting jadvalidagi kalitlar. */
const SETTING_KEYS = Object.freeze({
  FX_KRW_UZS: 'fx_krw_uzs_x10000',
  CARGO_1KG_UZS: 'cargo_1kg_uzs',
  MARKUP_PCT: 'markup_pct_x100',
  TEKPE_FEE_KRW: 'tekpe_fee_krw',
  TEKPE_FREE_THRESHOLD_KRW: 'tekpe_free_threshold_krw',
  REQUISITES_KR: 'requisites_kr',
  REQUISITES_UZ: 'requisites_uz',
  ADMIN_TELEGRAM_IDS: 'admin_telegram_ids',
});

/* ------------------------------- Env sxemasi ------------------------------- */

const emptyToUndefined = (value) =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

const optional = (schema) => z.preprocess(emptyToUndefined, schema.optional());

const telegramIdList = z.preprocess(
  emptyToUndefined,
  z
    .string()
    .regex(/^\s*\d+(\s*,\s*\d+)*\s*$/, "Vergul bilan ajratilgan Telegram ID'lar bo'lishi kerak")
    .transform((value) => value.split(',').map((id) => id.trim()))
    .optional()
);

/** Production'da bo'lishi shart bo'lgan o'zgaruvchilar (dev'da bo'lmasa, tegishli funksiya ishlamaydi). */
// Cloudinary ixtiyoriy: bo'lmasa rasm va chek yuklash "sozlanmagan" xabarini beradi, qolgani ishlaydi
const REQUIRED_IN_PRODUCTION = ['BACKEND_URL', 'BOT_TOKEN', 'WEBHOOK_SECRET', 'JWT_SECRET'];

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),

    DATABASE_URL: z
      .string({ error: 'DATABASE_URL majburiy' })
      .regex(/^postgres(ql)?:\/\//, 'DATABASE_URL postgres:// bilan boshlanishi kerak'),
    DATABASE_SSL: z.stringbool().default(false),

    BACKEND_URL: optional(z.url()),
    FRONTEND_URL: z.url().default('http://localhost:3000'),

    // Admin paneldagi sana filtrlari va "bugun" shu vaqt zonasida hisoblanadi
    APP_TIMEZONE: z
      .string()
      .default('Asia/Seoul')
      .refine((zone) => {
        try {
          new Intl.DateTimeFormat('en', { timeZone: zone });
          return true;
        } catch {
          return false;
        }
      }, "APP_TIMEZONE noto'g'ri (masalan Asia/Seoul yoki Asia/Tashkent)"),

    BOT_TOKEN: optional(z.string().regex(/^\d+:[\w-]{30,}$/, "BOT_TOKEN formati noto'g'ri")),
    WEBHOOK_SECRET: optional(
      z
        .string()
        .regex(/^[A-Za-z0-9_-]{16,256}$/, 'WEBHOOK_SECRET: 16-256 belgi, faqat A-Z a-z 0-9 _ -')
    ),
    INITDATA_MAX_AGE_SEC: z.coerce.number().int().positive().default(86400),

    JWT_SECRET: optional(z.string().min(32, 'JWT_SECRET kamida 32 belgi bo\'lishi kerak')),
    JWT_EXPIRES_IN: z.string().default('8h'),

    CLOUDINARY_CLOUD_NAME: optional(z.string()),
    CLOUDINARY_API_KEY: optional(z.string()),
    CLOUDINARY_API_SECRET: optional(z.string()),

    AI_API_KEY: optional(z.string()),
    AI_MODEL: z.string().default('claude-haiku-5-5'),

    // Faqat seed uchun (birinchi owner va bildirishnoma oladigan adminlar)
    ADMIN_LOGIN: optional(z.string().regex(/^[a-zA-Z0-9_.-]{3,64}$/, "ADMIN_LOGIN: 3-64 belgi")),
    ADMIN_PASSWORD: optional(z.string().min(8, "ADMIN_PASSWORD kamida 8 belgi bo'lishi kerak")),
    ADMIN_TELEGRAM_IDS: telegramIdList,
  })
  .superRefine((env, ctx) => {
    if (env.NODE_ENV !== 'production') return;
    for (const key of REQUIRED_IN_PRODUCTION) {
      if (!env[key]) {
        ctx.addIssue({ code: 'custom', path: [key], message: `${key} production rejimida majburiy` });
      }
    }
  });

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  throw new Error(`Env o'zgaruvchilarda xatolik:\n${z.prettifyError(parsed.error)}`);
}

const env = parsed.data;

const config = Object.freeze({
  env: env.NODE_ENV,
  isProduction: env.NODE_ENV === 'production',
  isTest: env.NODE_ENV === 'test',
  // Vercel funksiyasi ichida (har so'rov alohida ishga tushadi)
  serverless: Boolean(process.env.VERCEL),
  port: env.PORT,
  logLevel: env.LOG_LEVEL,
  timezone: env.APP_TIMEZONE,

  db: Object.freeze({
    url: env.DATABASE_URL,
    ssl: env.DATABASE_SSL,
  }),

  urls: Object.freeze({
    backend: env.BACKEND_URL ? env.BACKEND_URL.replace(/\/+$/, '') : undefined,
    frontend: env.FRONTEND_URL.replace(/\/+$/, ''),
  }),

  bot: Object.freeze({
    token: env.BOT_TOKEN,
    webhookSecret: env.WEBHOOK_SECRET,
    webhookPath: '/webhook/telegram',
  }),

  telegram: Object.freeze({
    initDataMaxAgeSec: env.INITDATA_MAX_AGE_SEC,
  }),

  jwt: Object.freeze({
    secret: env.JWT_SECRET,
    expiresIn: env.JWT_EXPIRES_IN,
  }),

  cloudinary: Object.freeze({
    cloudName: env.CLOUDINARY_CLOUD_NAME,
    apiKey: env.CLOUDINARY_API_KEY,
    apiSecret: env.CLOUDINARY_API_SECRET,
  }),

  ai: Object.freeze({
    apiKey: env.AI_API_KEY,
    model: env.AI_MODEL,
  }),

  seed: Object.freeze({
    adminLogin: env.ADMIN_LOGIN,
    adminPassword: env.ADMIN_PASSWORD,
    adminTelegramIds: Object.freeze(env.ADMIN_TELEGRAM_IDS ?? []),
  }),
});

module.exports = { config, ENUMS, SCALES, SETTING_KEYS };
