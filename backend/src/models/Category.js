'use strict';

const { Model, DataTypes } = require('sequelize');
const { validateLocalizedText } = require('../utils/i18n');

module.exports = (sequelize) => {
  class Category extends Model {}

  Category.init(
    {
      id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
      name: {
        type: DataTypes.JSONB,
        allowNull: false,
        validate: {
          isLocalized(value) {
            validateLocalizedText(value, { maxLength: 120 });
          },
        },
      },
      slug: {
        type: DataTypes.STRING(80),
        allowNull: false,
        unique: true,
        validate: {
          is: {
            args: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
            msg: "Slug faqat kichik lotin harflari, raqam va '-' dan iborat bo'lishi kerak",
          },
        },
      },
      sort_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
      is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
    },
    { sequelize, modelName: 'Category', tableName: 'categories' }
  );

  return Category;
};
