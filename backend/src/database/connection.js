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
  dialectOptions: config.db.ssl ? { ssl: { require: true, rejectUnauthorized: true } } : {},
  define: {
    underscored: true,
    timestamps: true,
  },
  pool: {
    // Serverless'da har bir funksiya nusxasi o'z ulanishlarini ochadi: kichik pool
    max: config.serverless ? 3 : 10,
    min: 0,
    idle: 10_000,
    acquire: 30_000,
  },
});

const sequelize = new Sequelize(config.db.url, {
  ...dbOptions,
  logging: (sql) => logger.debug({ sql }, 'sql'),
});

/** Bazaga ulanishni tekshiradi; ulanmasa xatolik tashlaydi. */
async function checkConnection() {
  await sequelize.authenticate();
  logger.info('PostgreSQL ulanishi o\'rnatildi');
}

module.exports = { sequelize, dbOptions, checkConnection };
