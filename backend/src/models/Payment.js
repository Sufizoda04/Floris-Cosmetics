'use strict';

const { Model, DataTypes } = require('sequelize');
const { ENUMS } = require('../config/default');

/**
 * Bitta buyurtmaga bir nechta chek bo'lishi mumkin: chek rad etilsa, mijoz qayta yuklaydi.
 * Chek Cloudinary'da `authenticated` turida saqlanadi; ochiq URL saqlanmaydi,
 * admin uchun muddatli imzolangan havola public_id orqali yaratiladi.
 */
module.exports = (sequelize) => {
  class Payment extends Model {}

  Payment.init(
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      order_id: { type: DataTypes.INTEGER, allowNull: false },
      receipt_public_id: { type: DataTypes.STRING(255), allowNull: false },
      receipt_format: { type: DataTypes.STRING(16), allowNull: true }, // jpg, png, pdf ...
      status: {
        type: DataTypes.ENUM(...ENUMS.RECEIPT_STATUSES),
        allowNull: false,
        defaultValue: 'review',
      },
      reject_reason: { type: DataTypes.TEXT, allowNull: true },
      reviewed_by: { type: DataTypes.INTEGER, allowNull: true }, // admins.id
      reviewed_at: { type: DataTypes.DATE, allowNull: true },
    },
    {
      sequelize,
      modelName: 'Payment',
      tableName: 'payments',
      validate: {
        rejectReasonRequired() {
          if (this.status === 'rejected' && !(this.reject_reason && this.reject_reason.trim())) {
            throw new Error('Rad etish sababi majburiy');
          }
        },
      },
    }
  );

  return Payment;
};
