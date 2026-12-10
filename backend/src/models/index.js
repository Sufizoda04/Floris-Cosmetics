'use strict';

/**
 * Barcha modellarni ishga tushiradi va assotsiatsiyalarni bog'laydi.
 * Jadval tuzilmasi migratsiyalarda (src/database/migrations) boshqariladi, sync() ishlatilmaydi.
 */

const { Sequelize } = require('sequelize');
const { sequelize } = require('../database/connection');

const User = require('./User')(sequelize);
const Category = require('./Category')(sequelize);
const Product = require('./Product')(sequelize);
const ProductImage = require('./ProductImage')(sequelize);
const Order = require('./Order')(sequelize);
const OrderItem = require('./OrderItem')(sequelize);
const Payment = require('./Payment')(sequelize);
const Batch = require('./Batch')(sequelize);
const Setting = require('./Setting')(sequelize);
const Admin = require('./Admin')(sequelize);

// Foydalanuvchi -> buyurtmalar
User.hasMany(Order, { foreignKey: 'user_id', as: 'orders' });
Order.belongsTo(User, { foreignKey: 'user_id', as: 'user' });

// Kategoriya -> mahsulotlar
Category.hasMany(Product, { foreignKey: 'category_id', as: 'products' });
Product.belongsTo(Category, { foreignKey: 'category_id', as: 'category' });

// Mahsulot -> rasmlar
Product.hasMany(ProductImage, { foreignKey: 'product_id', as: 'images', onDelete: 'CASCADE' });
ProductImage.belongsTo(Product, { foreignKey: 'product_id', as: 'product' });

// Buyurtma -> qatorlar
Order.hasMany(OrderItem, { foreignKey: 'order_id', as: 'items', onDelete: 'CASCADE' });
OrderItem.belongsTo(Order, { foreignKey: 'order_id', as: 'order' });
OrderItem.belongsTo(Product, { foreignKey: 'product_id', as: 'product' });
Product.hasMany(OrderItem, { foreignKey: 'product_id', as: 'orderItems' });

// Buyurtma -> to'lov cheklari
Order.hasMany(Payment, { foreignKey: 'order_id', as: 'payments', onDelete: 'CASCADE' });
Payment.belongsTo(Order, { foreignKey: 'order_id', as: 'order' });
Payment.belongsTo(Admin, { foreignKey: 'reviewed_by', as: 'reviewer' });

// Reys (UZ) -> buyurtmalar
Batch.hasMany(Order, { foreignKey: 'batch_id', as: 'orders' });
Order.belongsTo(Batch, { foreignKey: 'batch_id', as: 'batch' });

module.exports = {
  sequelize,
  Sequelize,
  User,
  Category,
  Product,
  ProductImage,
  Order,
  OrderItem,
  Payment,
  Batch,
  Setting,
  Admin,
};
