'use strict';

const { Model, DataTypes } = require('sequelize');
const { ENUMS } = require('../config/default');

module.exports = (sequelize) => {
  class Batch extends Model {}

  Batch.init(
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      name: {
        type: DataTypes.STRING(120),
        allowNull: false,
        validate: { notEmpty: { msg: 'Reys nomi majburiy' } },
      },
      departure_date: { type: DataTypes.DATEONLY, allowNull: false },
      eta_date: { type: DataTypes.DATEONLY, allowNull: false },
      status: {
        type: DataTypes.ENUM(...ENUMS.BATCH_STATUSES),
        allowNull: false,
        defaultValue: 'collecting',
      },
    },
    {
      sequelize,
      modelName: 'Batch',
      tableName: 'batches',
      validate: {
        etaNotBeforeDeparture() {
          // DATEONLY 'YYYY-MM-DD' satrlarini to'g'ridan-to'g'ri solishtirish mumkin
          if (this.departure_date && this.eta_date && this.eta_date < this.departure_date) {
            throw new Error("Yetib borish sanasi jo'nash sanasidan oldin bo'lishi mumkin emas");
          }
        },
      },
    }
  );

  return Batch;
};
