'use strict';

/**
 * [Yangi fayl] Admin dashboard ko'rsatkichlari. "Bugun" va "bu oy" APP_TIMEZONE bo'yicha hisoblanadi.
 * Tushum (KRW va UZS alohida) faqat owner'ga ko'rsatiladi.
 */

const { Op } = require('sequelize');
const { config } = require('../config/default');
const { sequelize, Order, Product, Batch } = require('../models');

const LOW_STOCK_LIMIT = 3;

async function getDashboard(admin) {
  const tz = sequelize.escape(config.timezone);
  const todayStart = `(date_trunc('day', now() AT TIME ZONE ${tz}) AT TIME ZONE ${tz})`;
  const monthStart = `(date_trunc('month', now() AT TIME ZONE ${tz}) AT TIME ZONE ${tz})`;

  const [[stats], lowStock, outOfStock, activeBatches, recent] = await Promise.all([
    sequelize.query(`
      SELECT
        COUNT(*) FILTER (WHERE created_at >= ${todayStart})::int AS today_total,
        COUNT(*) FILTER (WHERE created_at >= ${todayStart} AND market = 'KR')::int AS today_kr,
        COUNT(*) FILTER (WHERE created_at >= ${todayStart} AND market = 'UZ')::int AS today_uz,
        COUNT(*) FILTER (WHERE payment_status = 'review')::int AS pending_review,
        COUNT(*) FILTER (WHERE payment_status = 'pending')::int AS awaiting_payment,
        COUNT(*) FILTER (WHERE payment_status = 'paid' AND market = 'KR' AND delivery_status IN ('new', 'packed'))::int AS to_ship_kr,
        COUNT(*) FILTER (WHERE payment_status = 'paid' AND market = 'UZ' AND batch_id IS NULL AND delivery_status = 'new')::int AS to_batch_uz,
        COUNT(*) FILTER (WHERE payment_status = 'paid' AND paid_at >= ${monthStart})::int AS paid_this_month,
        COALESCE(SUM(total) FILTER (WHERE payment_status = 'paid' AND currency = 'KRW' AND paid_at >= ${monthStart}), 0)::text AS revenue_krw,
        COALESCE(SUM(total) FILTER (WHERE payment_status = 'paid' AND currency = 'UZS' AND paid_at >= ${monthStart}), 0)::text AS revenue_uzs
      FROM orders
    `, { type: sequelize.QueryTypes.SELECT }),
    Product.count({ where: { is_active: true, stock: { [Op.between]: [1, LOW_STOCK_LIMIT] } } }),
    Product.count({ where: { is_active: true, stock: 0 } }),
    Batch.count({ where: { status: { [Op.ne]: 'distributed' } } }),
    Order.findAll({ order: [['id', 'DESC']], limit: 6 }),
  ]);

  return {
    today: { total: stats.today_total, KR: stats.today_kr, UZ: stats.today_uz },
    pending_review: stats.pending_review,
    awaiting_payment: stats.awaiting_payment,
    to_ship_kr: stats.to_ship_kr,
    to_batch_uz: stats.to_batch_uz,
    low_stock: lowStock,
    out_of_stock: outOfStock,
    low_stock_limit: LOW_STOCK_LIMIT,
    active_batches: activeBatches,
    // Faqat owner: tushum (to'lov tasdiqlangan sana bo'yicha, shu oy)
    revenue_month:
      admin.role === 'owner'
        ? { KRW: Number(stats.revenue_krw), UZS: Number(stats.revenue_uzs), paid_orders: stats.paid_this_month }
        : null,
    recent_orders: recent.map((order) => ({
      id: order.id,
      order_number: order.order_number,
      market: order.market,
      currency: order.currency,
      customer_name: order.customer_name,
      total: order.total,
      payment_status: order.payment_status,
      delivery_status: order.delivery_status,
      created_at: order.createdAt,
    })),
    timezone: config.timezone,
  };
}

module.exports = { getDashboard, LOW_STOCK_LIMIT };
