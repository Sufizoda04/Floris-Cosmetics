'use strict';

const { Model, DataTypes } = require('sequelize');
const { SETTING_KEYS } = require('../config/default');

const KNOWN_KEYS = Object.values(SETTING_KEYS);

module.exports = (sequelize) => {
  class Setting extends Model {
    /**
     * Barcha sozlamalarni { key: value } ko'rinishida qaytaradi.
     * @param {{ transaction?: import('sequelize').Transaction }} [options]
     */
    static async getMap(options = {}) {
      const rows = await Setting.findAll({ transaction: options.transaction });
      return Object.fromEntries(rows.map((row) => [row.key, row.value]));
    }
  }

  Setting.init(
    {
      key: {
        type: DataTypes.STRING(64),
        primaryKey: true,
        validate: {
          isIn: { args: [KNOWN_KEYS], msg: "Noma'lum sozlama kaliti" },
        },
      },
      value: { type: DataTypes.JSONB, allowNull: false },
    },
    { sequelize, modelName: 'Setting', tableName: 'settings' }
  );

  return Setting;
};
