'use strict';

const { Model, DataTypes } = require('sequelize');
const { ENUMS } = require('../config/default');

const nonNegativeInt = (label) => ({
  isInt: { msg: `${label} butun son bo'lishi kerak` },
  min: { args: [0], msg: `${label} manfiy bo'lishi mumkin emas` },
});

module.exports = (sequelize) => {
  class OrderItem extends Model {}

  OrderItem.init(
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      order_id: { type: DataTypes.INTEGER, allowNull: false },
      // Mahsulot keyin o'chirilsa ham buyurtma tarixi saqlanadi (SET NULL)
      product_id: { type: DataTypes.INTEGER, allowNull: true },

      // Snapshot: buyurtma paytidagi mahsulot ma'lumotlari
      product_name: { type: DataTypes.JSONB, allowNull: false },
      brand: { type: DataTypes.STRING(120), allowNull: true },
      price_krw: { type: DataTypes.INTEGER, allowNull: false, validate: nonNegativeInt('KRW narx') },
      price_mode: { type: DataTypes.ENUM(...ENUMS.PRICE_MODES), allowNull: false },
      manual_price_uzs: { type: DataTypes.INTEGER, allowNull: true, validate: nonNegativeInt('UZS narx') },
      weight_g: { type: DataTypes.INTEGER, allowNull: false, validate: nonNegativeInt("Og'irlik") },

      quantity: {
        type: DataTypes.INTEGER,
        allowNull: false,
        validate: {
          isInt: { msg: "Miqdor butun son bo'lishi kerak" },
          min: { args: [1], msg: "Miqdor kamida 1 bo'lishi kerak" },
        },
      },
      // Buyurtma valyutasidagi bitta dona narxi (server hisoblagan)
      unit_price: { type: DataTypes.INTEGER, allowNull: false, validate: nonNegativeInt('Narx') },
      line_total: { type: DataTypes.INTEGER, allowNull: false, validate: nonNegativeInt('Qator summasi') },
    },
    {
      sequelize,
      modelName: 'OrderItem',
      tableName: 'order_items',
      validate: {
        lineTotalIsConsistent() {
          if (this.line_total !== this.unit_price * this.quantity) {
            throw new Error("Qator summasi = narx × miqdor bo'lishi kerak");
          }
        },
      },
    }
  );

  return OrderItem;
};
