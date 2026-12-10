'use strict';

const { Sequelize } = require('sequelize');
const { config } = require('../config/default');
const logger = require('../utils/logger');

/** Ilova va sequelize-cli uchun umumiy sozlamalar. */
const dbOptions = Object.freeze({
  dialect: 'postgres',
  dialectOptions: config.db.ssl ? { ssl: { require: true, rejectUnauthorized: true } } : {},
  define: {
    underscored: true,
    timestamps: true,
  },
  pool: {
    max: 10,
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
