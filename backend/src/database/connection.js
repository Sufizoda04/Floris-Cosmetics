'use strict';

const { Sequelize } = require('sequelize');
const pg = require('pg');
const { config } = require('../config/default');
const logger = require('../utils/logger');

/** Ilova va sequelize-cli uchun umumiy sozlamalar. */
const dbOptions = Object.freeze({
  dialect: 'postgres',
  // Vercel bundler dinamik require('pg') ni ko'rmaydi: modul aniq beriladi
  dialectModule: pg,
  dialectOptions: {
    ...(config.db.ssl ? { ssl: { require: true, rejectUnauthorized: true } } : {}),
    // Uzilib qolgan ulanish tezroq aniqlanadi
    keepAlive: true,
  },
  define: {
    underscored: true,
    timestamps: true,
  },
  pool: {
    // Serverless'da har bir funksiya nusxasi o'z ulanishlarini ochadi: kichik pool
    max: config.serverless ? 3 : 10,
    min: 0,
    // Yangi ulanish (TLS + parol tekshiruvi) bir necha borib-kelish oladi: bo'sh ulanishni 4 daqiqa saqlaymiz.
    // Neon bepul bazasi 5 daqiqa ishlatilmasa uxlaydi, undan oldinroq o'zimiz yopamiz.
    idle: 240_000,
    evict: 30_000,
    acquire: 30_000,
  },
});

/**
 * Ulanish uzilgan bo'lsa (baza uxlab qolgan, server funksiyasi muzlatilgan va h.k.) so'rov yangi
 * ulanish bilan qayta yuboriladi. Faqat ulanish xatolari: SQL xatolari qayta urinilmaydi.
 */
const CONNECTION_RETRY = Object.freeze({
  max: 3,
  match: [
    /Connection terminated/i,
    /terminating connection/i,
    /Connection closed/i,
    /not queryable/i, // pg: "Client has encountered a connection error and is not queryable"
    /ECONNRESET/,
    /EPIPE/,
    /ETIMEDOUT/,
  ],
});

const sequelize = new Sequelize(config.db.url, {
  ...dbOptions,
  retry: CONNECTION_RETRY,
  logging: (sql) => logger.debug({ sql }, 'sql'),
});

/** Bazaga ulanishni tekshiradi; ulanmasa xatolik tashlaydi. */
async function checkConnection() {
  await sequelize.authenticate();
  logger.info('PostgreSQL ulanishi o\'rnatildi');
}

module.exports = { sequelize, dbOptions, checkConnection };
