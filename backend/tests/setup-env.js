'use strict';

/**
 * Testlar uchun env. Har bir test faylining BIRINCHI qatorida chaqiriladi.
 * Qiymatlar dotenv'dan oldin o'rnatiladi, shuning uchun backend/.env (haqiqiy Neon bazasi)
 * testlarga ta'sir qilmaydi. Unit testlar bazaga ulanmaydi.
 */
process.env.NODE_ENV = 'test';
process.env.LOG_LEVEL = 'silent';
process.env.DATABASE_URL = 'postgres://test:test@127.0.0.1:1/floris_unit_tests';
process.env.DATABASE_SSL = 'false';

// Haqiqiy tashqi xizmat kalitlari (backend/.env dagi) testlarga o'tmasin: bo'sh qiymat dotenv'ni to'sadi.
// Kerak bo'lgan test o'z soxta qiymatini o'zi o'rnatadi.
for (const key of ['BOT_TOKEN', 'WEBHOOK_SECRET', 'CLOUDINARY_CLOUD_NAME', 'CLOUDINARY_API_KEY', 'CLOUDINARY_API_SECRET', 'AI_API_KEY']) {
  if (process.env[key] === undefined) process.env[key] = '';
}
