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
