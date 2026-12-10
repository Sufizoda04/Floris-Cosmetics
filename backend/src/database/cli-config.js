'use strict';

/**
 * sequelize-cli uchun sozlama (migratsiya va seed buyruqlari shu faylni o'qiydi).
 * Qiymatlar config/default.js dan olinadi, alohida env o'qilmaydi.
 */

const { config } = require('../config/default');
const { dbOptions } = require('./connection');

module.exports = {
  [config.env]: {
    url: config.db.url,
    dialect: dbOptions.dialect,
    dialectOptions: dbOptions.dialectOptions,
    logging: false,
    migrationStorageTableName: 'sequelize_meta',
    seederStorage: 'sequelize',
    seederStorageTableName: 'sequelize_data',
  },
};
