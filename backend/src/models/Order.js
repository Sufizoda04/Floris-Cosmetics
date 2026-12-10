'use strict';

const { Model, DataTypes } = require('sequelize');
const { ENUMS } = require('../config/default');

const money = (label, { allowNull = false } = {}) => ({
  type: DataTypes.INTEGER,
  allowNull,
  validate: {
    isInt: { msg: `${label} butun son bo'lishi kerak` },
    min: { args: [0], msg: `${label} manfiy bo'lishi mumkin emas` },
  },
});

const isSet = (value) => value !== null && value !== undefined;

module.exports = (sequelize) => {
  class Order extends Model {}

  Order.init(
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      // Ko'rsatish uchun raqam: FC-000123 (bazada saqlanmaydi)
      order_number: {
        type: DataTypes.VIRTUAL,
        get() {
          const id = this.getDataValue('id');
          return id ? `FC-${String(id).padStart(6, '0')}` : null;
        },
      },
      user_id: { type: DataTypes.INTEGER, allowNull: false },
      market: { type: DataTypes.ENUM(...ENUMS.MARKETS), allowNull: false },
      currency: { type: DataTypes.ENUM(...ENUMS.CURRENCIES), allowNull: false },
      payment_status: {
        type: DataTypes.ENUM(...ENUMS.PAYMENT_STATUSES),
        allowNull: false,
        defaultValue: 'pending',
      },
      delivery_status: {
        type: DataTypes.ENUM(...ENUMS.ALL_DELIVERY_STATUSES),
        allowNull: false,
        defaultValue: 'new',
      },

      customer_name: {
        type: DataTypes.STRING(128),
        allowNull: false,
        validate: { notEmpty: { msg: 'Ism majburiy' } },
      },
      phone: {
        type: DataTypes.STRING(32),
        allowNull: false,
        validate: { notEmpty: { msg: 'Telefon majburiy' } },
      },
      city: { type: DataTypes.STRING(128), allowNull: true }, // UZ uchun
      address: {
        type: DataTypes.TEXT,
        allowNull: false,
        validate: { notEmpty: { msg: 'Manzil majburiy' } },
      },
      comment: { type: DataTypes.TEXT, allowNull: true },

      // Summalar buyurtma valyutasida (KRW yoki UZS), butun son
      subtotal: money('Mahsulotlar summasi'),
      delivery_fee: { ...money('Yetkazish narxi'), defaultValue: 0 },
      total: money('Umumiy summa'),
      total_weight_g: { ...money("Umumiy og'irlik"), defaultValue: 0 },

      tracking_number: { type: DataTypes.STRING(64), allowNull: true }, // KR: 송장번호
      batch_id: { type: DataTypes.INTEGER, allowNull: true }, // UZ: reys

      // Snapshot: buyurtma paytidagi sozlamalar (UZ)
      fx_krw_uzs_x10000: money('Kurs', { allowNull: true }),
      cargo_1kg_uzs: money('Kargo narxi', { allowNull: true }),
      markup_pct_x100: money('Ustama', { allowNull: true }),
      // Snapshot: buyurtma paytidagi sozlamalar (KR)
      tekpe_fee_krw: money('Tekpe narxi', { allowNull: true }),
      tekpe_free_threshold_krw: money('Tekpe chegarasi', { allowNull: true }),

      paid_at: { type: DataTypes.DATE, allowNull: true },
    },
    {
      sequelize,
      modelName: 'Order',
      tableName: 'orders',
      validate: {
        currencyMatchesMarket() {
          if (isSet(this.market) && isSet(this.currency) && ENUMS.MARKET_CURRENCY[this.market] !== this.currency) {
            throw new Error(`${this.market} bozori uchun valyuta ${ENUMS.MARKET_CURRENCY[this.market]} bo'lishi kerak`);
          }
        },
        deliveryStatusMatchesMarket() {
          if (!isSet(this.market) || !isSet(this.delivery_status)) return;
          if (!ENUMS.DELIVERY_STATUSES[this.market].includes(this.delivery_status)) {
            throw new Error(`"${this.delivery_status}" holati ${this.market} bozori uchun mos emas`);
          }
        },
        totalIsConsistent() {
          if (!isSet(this.subtotal) || !isSet(this.delivery_fee) || !isSet(this.total)) return;
          if (this.total !== this.subtotal + this.delivery_fee) {
            throw new Error('Umumiy summa = mahsulotlar summasi + yetkazish narxi bo\'lishi kerak');
          }
        },
        snapshotIsPresent() {
          // Model.update() (ko'p qatorli) faqat o'zgargan maydonlar bilan "yangi" instansiya yaratadi:
          // bozor bo'lmasa bu yaratish emas, tekshirish shart emas
          if (!this.isNewRecord || !isSet(this.market)) return;
          const fields =
            this.market === 'UZ'
              ? ['fx_krw_uzs_x10000', 'cargo_1kg_uzs', 'markup_pct_x100']
              : ['tekpe_fee_krw', 'tekpe_free_threshold_krw'];
          const missing = fields.filter((field) => !isSet(this[field]));
          if (missing.length > 0) {
            throw new Error(`Buyurtma snapshot maydonlari yetishmayapti: ${missing.join(', ')}`);
          }
        },
      },
    }
  );

  return Order;
};
