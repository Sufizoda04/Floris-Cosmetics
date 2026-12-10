'use strict';

const { Model, DataTypes } = require('sequelize');
const { ENUMS } = require('../config/default');

module.exports = (sequelize) => {
  class User extends Model {}

  User.init(
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      // BIGINT pg'dan satr (string) bo'lib qaytadi
      telegram_id: { type: DataTypes.BIGINT, allowNull: false, unique: true },
      first_name: { type: DataTypes.STRING(128), allowNull: true },
      last_name: { type: DataTypes.STRING(128), allowNull: true },
      username: { type: DataTypes.STRING(64), allowNull: true },
      phone: { type: DataTypes.STRING(32), allowNull: true },
      // null = foydalanuvchi hali tanlamagan (bot /start da so'raydi)
      language: { type: DataTypes.ENUM(...ENUMS.LANGUAGES), allowNull: true },
      market: { type: DataTypes.ENUM(...ENUMS.MARKETS), allowNull: true },
    },
    { sequelize, modelName: 'User', tableName: 'users' }
  );

  return User;
};
