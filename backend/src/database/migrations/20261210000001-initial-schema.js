'use strict';

/**
 * Boshlang'ich sxema: barcha jadvallar, bog'lanishlar, indekslar va CHECK cheklovlari.
 * Migratsiya "muzlatilgan": enum qiymatlari bu yerda yozilgan, ilova konstantalaridan olinmaydi.
 */

const ENUM_TYPES = [
  'enum_users_language',
  'enum_users_market',
  'enum_products_price_mode',
  'enum_orders_market',
  'enum_orders_currency',
  'enum_orders_payment_status',
  'enum_orders_delivery_status',
  'enum_order_items_price_mode',
  'enum_payments_status',
  'enum_batches_status',
  'enum_admins_role',
];

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface, Sequelize) {
    const { DataTypes } = Sequelize;

    // O'zbek, rus va koreys matnlari (송장번호) uchun baza faqat UTF8 bo'lishi kerak.
    // Windows'da PostgreSQL ba'zan WIN1251 bilan yaratiladi, unda koreyscha matnlar saqlanmaydi.
    const [[{ encoding }]] = await queryInterface.sequelize.query(
      'SELECT pg_encoding_to_char(encoding) AS encoding FROM pg_database WHERE datname = current_database()'
    );
    if (encoding !== 'UTF8') {
      throw new Error(
        `Baza kodirovkasi ${encoding}, UTF8 bo'lishi kerak. Bazani qayta yarating: ` +
          `CREATE DATABASE floris ENCODING 'UTF8' TEMPLATE template0;`
      );
    }

    // Har bir jadval uchun yangi obyekt (Sequelize atribut obyektlarini o'zgartirishi mumkin)
    const pk = () => ({ type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true, allowNull: false });
    const timestamps = () => ({
      created_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
      updated_at: { type: DataTypes.DATE, allowNull: false, defaultValue: Sequelize.fn('NOW') },
    });
    const fk = (table, onDelete) => ({
      references: { model: table, key: 'id' },
      onUpdate: 'CASCADE',
      onDelete,
    });

    await queryInterface.sequelize.transaction(async (transaction) => {
      const opts = { transaction };

      await queryInterface.createTable(
        'users',
        {
          id: pk(),
          telegram_id: { type: DataTypes.BIGINT, allowNull: false, unique: true },
          first_name: { type: DataTypes.STRING(128), allowNull: true },
          last_name: { type: DataTypes.STRING(128), allowNull: true },
          username: { type: DataTypes.STRING(64), allowNull: true },
          phone: { type: DataTypes.STRING(32), allowNull: true },
          language: { type: DataTypes.ENUM('uz', 'ru', 'en'), allowNull: true },
          market: { type: DataTypes.ENUM('KR', 'UZ'), allowNull: true },
          ...timestamps(),
        },
        opts
      );

      await queryInterface.createTable(
        'admins',
        {
          id: pk(),
          login: { type: DataTypes.STRING(64), allowNull: false, unique: true },
          password_hash: { type: DataTypes.STRING(255), allowNull: false },
          role: { type: DataTypes.ENUM('owner', 'staff'), allowNull: false, defaultValue: 'staff' },
          is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
          last_login_at: { type: DataTypes.DATE, allowNull: true },
          ...timestamps(),
        },
        opts
      );

      await queryInterface.createTable(
        'categories',
        {
          id: pk(),
          name: { type: DataTypes.JSONB, allowNull: false },
          slug: { type: DataTypes.STRING(80), allowNull: false, unique: true },
          sort_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
          is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
          ...timestamps(),
        },
        opts
      );

      await queryInterface.createTable(
        'products',
        {
          id: pk(),
          category_id: { type: DataTypes.INTEGER, allowNull: true, ...fk('categories', 'SET NULL') },
          name: { type: DataTypes.JSONB, allowNull: false },
          brand: { type: DataTypes.STRING(120), allowNull: false },
          description: { type: DataTypes.JSONB, allowNull: false, defaultValue: {} },
          price_krw: { type: DataTypes.INTEGER, allowNull: false },
          weight_g: { type: DataTypes.INTEGER, allowNull: false },
          stock: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
          price_mode: { type: DataTypes.ENUM('auto', 'manual'), allowNull: false, defaultValue: 'auto' },
          manual_price_uzs: { type: DataTypes.INTEGER, allowNull: true },
          is_active: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
          ...timestamps(),
        },
        opts
      );

      await queryInterface.createTable(
        'product_images',
        {
          id: pk(),
          product_id: { type: DataTypes.INTEGER, allowNull: false, ...fk('products', 'CASCADE') },
          url: { type: DataTypes.STRING(500), allowNull: false },
          public_id: { type: DataTypes.STRING(255), allowNull: false },
          sort_order: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
          ...timestamps(),
        },
        opts
      );

      await queryInterface.createTable(
        'batches',
        {
          id: pk(),
          name: { type: DataTypes.STRING(120), allowNull: false },
          departure_date: { type: DataTypes.DATEONLY, allowNull: false },
          eta_date: { type: DataTypes.DATEONLY, allowNull: false },
          status: {
            type: DataTypes.ENUM('collecting', 'shipped', 'arrived', 'distributed'),
            allowNull: false,
            defaultValue: 'collecting',
          },
          ...timestamps(),
        },
        opts
      );

      await queryInterface.createTable(
        'orders',
        {
          id: pk(),
          user_id: { type: DataTypes.INTEGER, allowNull: false, ...fk('users', 'RESTRICT') },
          market: { type: DataTypes.ENUM('KR', 'UZ'), allowNull: false },
          currency: { type: DataTypes.ENUM('KRW', 'UZS'), allowNull: false },
          payment_status: {
            type: DataTypes.ENUM('pending', 'review', 'paid', 'rejected'),
            allowNull: false,
            defaultValue: 'pending',
          },
          delivery_status: {
            type: DataTypes.ENUM('new', 'packed', 'shipped', 'delivered', 'in_batch', 'arrived', 'handed_over'),
            allowNull: false,
            defaultValue: 'new',
          },
          customer_name: { type: DataTypes.STRING(128), allowNull: false },
          phone: { type: DataTypes.STRING(32), allowNull: false },
          city: { type: DataTypes.STRING(128), allowNull: true },
          address: { type: DataTypes.TEXT, allowNull: false },
          comment: { type: DataTypes.TEXT, allowNull: true },
          subtotal: { type: DataTypes.INTEGER, allowNull: false },
          delivery_fee: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
          total: { type: DataTypes.INTEGER, allowNull: false },
          total_weight_g: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 0 },
          tracking_number: { type: DataTypes.STRING(64), allowNull: true },
          batch_id: { type: DataTypes.INTEGER, allowNull: true, ...fk('batches', 'SET NULL') },
          fx_krw_uzs_x10000: { type: DataTypes.INTEGER, allowNull: true },
          cargo_1kg_uzs: { type: DataTypes.INTEGER, allowNull: true },
          markup_pct_x100: { type: DataTypes.INTEGER, allowNull: true },
          tekpe_fee_krw: { type: DataTypes.INTEGER, allowNull: true },
          tekpe_free_threshold_krw: { type: DataTypes.INTEGER, allowNull: true },
          paid_at: { type: DataTypes.DATE, allowNull: true },
          ...timestamps(),
        },
        opts
      );

      await queryInterface.createTable(
        'order_items',
        {
          id: pk(),
          order_id: { type: DataTypes.INTEGER, allowNull: false, ...fk('orders', 'CASCADE') },
          product_id: { type: DataTypes.INTEGER, allowNull: true, ...fk('products', 'SET NULL') },
          product_name: { type: DataTypes.JSONB, allowNull: false },
          brand: { type: DataTypes.STRING(120), allowNull: true },
          price_krw: { type: DataTypes.INTEGER, allowNull: false },
          price_mode: { type: DataTypes.ENUM('auto', 'manual'), allowNull: false },
          manual_price_uzs: { type: DataTypes.INTEGER, allowNull: true },
          weight_g: { type: DataTypes.INTEGER, allowNull: false },
          quantity: { type: DataTypes.INTEGER, allowNull: false },
          unit_price: { type: DataTypes.INTEGER, allowNull: false },
          line_total: { type: DataTypes.INTEGER, allowNull: false },
          ...timestamps(),
        },
        opts
      );

      await queryInterface.createTable(
        'payments',
        {
          id: pk(),
          order_id: { type: DataTypes.INTEGER, allowNull: false, ...fk('orders', 'CASCADE') },
          receipt_public_id: { type: DataTypes.STRING(255), allowNull: false },
          receipt_format: { type: DataTypes.STRING(16), allowNull: true },
          status: {
            type: DataTypes.ENUM('review', 'approved', 'rejected'),
            allowNull: false,
            defaultValue: 'review',
          },
          reject_reason: { type: DataTypes.TEXT, allowNull: true },
          reviewed_by: { type: DataTypes.INTEGER, allowNull: true, ...fk('admins', 'SET NULL') },
          reviewed_at: { type: DataTypes.DATE, allowNull: true },
          ...timestamps(),
        },
        opts
      );

      await queryInterface.createTable(
        'settings',
        {
          key: { type: DataTypes.STRING(64), primaryKey: true, allowNull: false },
          value: { type: DataTypes.JSONB, allowNull: false },
          ...timestamps(),
        },
        opts
      );

      /* ------------------------------ Indekslar ------------------------------ */
      await queryInterface.addIndex('categories', ['is_active', 'sort_order'], opts);
      await queryInterface.addIndex('products', ['category_id'], opts);
      await queryInterface.addIndex('products', ['brand'], opts);
      await queryInterface.addIndex('products', ['is_active'], opts);
      await queryInterface.addIndex('product_images', ['product_id', 'sort_order'], opts);
      await queryInterface.addIndex('orders', ['user_id'], opts);
      await queryInterface.addIndex('orders', ['market', 'payment_status'], opts);
      await queryInterface.addIndex('orders', ['batch_id'], opts);
      await queryInterface.addIndex('orders', ['created_at'], opts);
      await queryInterface.addIndex('orders', ['paid_at'], opts);
      await queryInterface.addIndex('order_items', ['order_id'], opts);
      await queryInterface.addIndex('order_items', ['product_id'], opts);
      await queryInterface.addIndex('payments', ['order_id'], opts);
      await queryInterface.addIndex('payments', ['status'], opts);
      await queryInterface.addIndex('batches', ['status'], opts);

      /* ------------------- CHECK cheklovlari (baza darajasida) ------------------- */
      const checks = [
        ['products', 'products_price_krw_nonneg', 'price_krw >= 0'],
        ['products', 'products_weight_g_nonneg', 'weight_g >= 0'],
        ['products', 'products_stock_nonneg', 'stock >= 0'],
        [
          'products',
          'products_manual_price_required',
          "price_mode <> 'manual' OR (manual_price_uzs IS NOT NULL AND manual_price_uzs >= 0)",
        ],
        ['orders', 'orders_amounts_nonneg', 'subtotal >= 0 AND delivery_fee >= 0 AND total_weight_g >= 0'],
        ['orders', 'orders_total_consistent', 'total = subtotal + delivery_fee'],
        [
          'orders',
          'orders_currency_matches_market',
          "(market = 'KR' AND currency = 'KRW') OR (market = 'UZ' AND currency = 'UZS')",
        ],
        ['order_items', 'order_items_quantity_positive', 'quantity > 0'],
        ['order_items', 'order_items_line_total_consistent', 'line_total = unit_price * quantity'],
        ['batches', 'batches_eta_after_departure', 'eta_date >= departure_date'],
      ];
      for (const [table, name, expression] of checks) {
        await queryInterface.sequelize.query(
          `ALTER TABLE "${table}" ADD CONSTRAINT "${name}" CHECK (${expression})`,
          opts
        );
      }
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      const opts = { transaction };
      for (const table of [
        'payments',
        'order_items',
        'orders',
        'batches',
        'product_images',
        'products',
        'categories',
        'settings',
        'admins',
        'users',
      ]) {
        await queryInterface.dropTable(table, opts);
      }
      for (const type of ENUM_TYPES) {
        await queryInterface.sequelize.query(`DROP TYPE IF EXISTS "${type}"`, opts);
      }
    });
  },
};
