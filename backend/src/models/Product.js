'use strict';

const { Model, DataTypes } = require('sequelize');
const { ENUMS } = require('../config/default');
const { validateLocalizedText } = require('../utils/i18n');

const nonNegativeInt = (label) => ({
  isInt: { msg: `${label} butun son bo'lishi kerak` },
  min: { args: [0], msg: `${label} manfiy bo'lishi mumkin emas` },
});

module.exports = (sequelize) => {
  class Product extends Model {}

  Product.init(
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      category_id: { type: DataTypes.INTEGER, allowNull: true },
      name: {
        type: DataTypes.JSONB,
        allowNull: false,
        validate: {
          isLocalized(value) {
            validateLocalizedText(value, { maxLength: 200 });
          },
        },
      },
      brand: {
        type: DataTypes.STRING(120),
        allowNull: false,
        validate: { notEmpty: { msg: 'Brend majburiy' } },
      },
      description: {
        type: DataTypes.JSONB,
        allowNull: false,
        defaultValue: {},
        validate: {
          isLocalized(value) {
            validateLocalizedText(value, { requireUz: false, maxLength: 5000 });
          },
        },
      },
      price_krw: { type: DataTypes.INTEGER, allowNull: false, validate: nonNegativeInt('KRW narx') },
      weight_g: { type: DataTypes.INTEGER, allowNull: false, validate: nonNegativeInt("Og'irlik") },
      stock: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
        validate: nonNegativeInt('Qoldiq'),
      },
      price_mode: {
        type: DataTypes.ENUM(...ENUMS.PRICE_MODES),
        allowNull: false,
        defaultValue: 'auto',
      },
      // Faqat price_mode = 'manual' bo'lganda ishlatiladi (UZ bozori narxi)
      manual_price_uzs: {
        type: DataTypes.INTEGER,
        allowNull: true,
        validate: nonNegativeInt("Qo'lda kiritilgan UZS narx"),
      },
      is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    },
    {
      sequelize,
      modelName: 'Product',
      tableName: 'products',
      validate: {
        manualPriceRequired() {
          if (this.price_mode === 'manual' && (this.manual_price_uzs === null || this.manual_price_uzs === undefined)) {
            throw new Error("Qo'lda narx rejimida UZS narx majburiy");
          }
        },
      },
    }
  );

  return Product;
};
