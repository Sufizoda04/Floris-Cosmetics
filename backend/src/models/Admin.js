'use strict';

const { Model, DataTypes } = require('sequelize');
const { ENUMS } = require('../config/default');

module.exports = (sequelize) => {
  class Admin extends Model {
    /** Parol hash hech qachon javobga chiqmasin. */
    toJSON() {
      const values = { ...this.get() };
      delete values.password_hash;
      return values;
    }
  }

  Admin.init(
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      login: {
        type: DataTypes.STRING(64),
        allowNull: false,
        unique: true,
        validate: {
          is: { args: /^[a-zA-Z0-9_.-]{3,64}$/, msg: "Login 3-64 belgi: harf, raqam, '_', '.', '-'" },
        },
      },
      password_hash: { type: DataTypes.STRING(255), allowNull: false },
      role: { type: DataTypes.ENUM(...ENUMS.ADMIN_ROLES), allowNull: false, defaultValue: 'staff' },
      is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
      last_login_at: { type: DataTypes.DATE, allowNull: true },
    },
    {
      sequelize,
      modelName: 'Admin',
      tableName: 'admins',
      defaultScope: { attributes: { exclude: ['password_hash'] } },
      scopes: { withPassword: { attributes: { include: ['password_hash'] } } },
    }
  );

  return Admin;
};
