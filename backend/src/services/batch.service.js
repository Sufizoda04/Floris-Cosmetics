'use strict';

/**
 * [Yangi fayl] O'zbekiston kargo reyslari (alohida domen, controller yupqa qolishi uchun).
 *
 * Reys holati faqat oldinga, bittadan o'zgaradi: collecting -> shipped -> arrived -> distributed.
 * Buyurtmalar holati reys bilan birga o'zgaradi va mijozlarga xabar boradi:
 *   reysga qo'shildi -> in_batch, shipped -> shipped, arrived -> arrived, distributed -> handed_over.
 * Reysga faqat to'langan, hali reyssiz, "new" holatdagi UZ buyurtmalari qo'shiladi.
 */

const { Op } = require('sequelize');
const logger = require('../utils/logger');
const { sequelize, Batch, Order, OrderItem, User } = require('../models');
const { AppError } = require('../middlewares/error.middleware');
const notify = require('./notification.service');
const { runInBackground } = require('../utils/background');

const NEXT_STATUS = Object.freeze({ collecting: 'shipped', shipped: 'arrived', arrived: 'distributed' });
const ORDER_STATUS_FOR_BATCH = Object.freeze({ shipped: 'shipped', arrived: 'arrived', distributed: 'handed_over' });

const statsAttributes = [
  [sequelize.literal('(SELECT COUNT(*)::int FROM orders o WHERE o.batch_id = "Batch"."id")'), 'orders_count'],
  [sequelize.literal('(SELECT COALESCE(SUM(o.total_weight_g), 0)::int FROM orders o WHERE o.batch_id = "Batch"."id")'), 'total_weight_g'],
];

function toBatchSummary(batch) {
  return {
    id: batch.id,
    name: batch.name,
    departure_date: batch.departure_date,
    eta_date: batch.eta_date,
    status: batch.status,
    next_status: NEXT_STATUS[batch.status] ?? null,
    orders_count: Number(batch.get('orders_count') ?? 0),
    total_weight_g: Number(batch.get('total_weight_g') ?? 0),
    created_at: batch.createdAt,
  };
}

async function findBatch(id, options = {}) {
  const batch = await Batch.findByPk(id, { attributes: { include: statsAttributes }, ...options });
  if (!batch) throw new AppError('BATCH_NOT_FOUND', 'Reys topilmadi', 404);
  return batch;
}

async function listBatches() {
  const batches = await Batch.findAll({
    attributes: { include: statsAttributes },
    order: [
      ['departure_date', 'DESC'],
      ['id', 'DESC'],
    ],
  });
  return batches.map(toBatchSummary);
}

async function createBatch(input) {
  const batch = await Batch.create(input);
  return toBatchSummary(await findBatch(batch.id));
}

async function updateBatch(id, patch) {
  const batch = await findBatch(id);
  await batch.update(patch);
  return getBatchDetail(id);
}

async function deleteBatch(id) {
  const batch = await findBatch(id);
  if (batch.status !== 'collecting' || Number(batch.get('orders_count')) > 0) {
    throw new AppError('BATCH_NOT_EMPTY', "Faqat bo'sh, yig'ilayotgan reysni o'chirish mumkin", 409);
  }
  await batch.destroy();
}

function orderSummary(order) {
  return {
    id: order.id,
    order_number: order.order_number,
    customer_name: order.customer_name,
    phone: order.phone,
    city: order.city,
    address: order.address,
    total: order.total,
    total_weight_g: order.total_weight_g,
    delivery_status: order.delivery_status,
    items: (order.items ?? []).map((item) => ({ product_id: item.product_id, product_name: item.product_name, brand: item.brand, quantity: item.quantity })),
    items_count: (order.items ?? []).reduce((sum, item) => sum + item.quantity, 0),
    telegram_username: order.user?.username ?? null,
    paid_at: order.paid_at,
  };
}

/** Yig'ish ro'yxati: mahsulot × umumiy soni (mahsulot o'chirilgan bo'lsa nom bo'yicha guruhlanadi). */
function buildPickList(orders) {
  const groups = new Map();
  for (const order of orders) {
    for (const item of order.items ?? []) {
      const key = item.product_id ? `p:${item.product_id}` : `n:${item.brand}:${item.product_name?.uz}`;
      const group = groups.get(key) ?? {
        product_id: item.product_id,
        name: item.product_name,
        brand: item.brand,
        quantity: 0,
        unit_weight_g: item.weight_g,
        total_weight_g: 0,
      };
      group.quantity += item.quantity;
      group.total_weight_g += item.weight_g * item.quantity;
      groups.set(key, group);
    }
  }
  return [...groups.values()].sort(
    (a, b) => (a.brand ?? '').localeCompare(b.brand ?? '') || (a.name?.uz ?? '').localeCompare(b.name?.uz ?? '')
  );
}

async function getBatchDetail(id) {
  const [batch, orders] = await Promise.all([
    findBatch(id),
    Order.findAll({
      where: { batch_id: id },
      include: [
        { model: OrderItem, as: 'items', separate: true, order: [['id', 'ASC']] },
        { model: User, as: 'user', attributes: ['id', 'username', 'telegram_id', 'language'], required: false },
      ],
      order: [['id', 'ASC']],
    }),
  ]);

  const pickList = buildPickList(orders);
  return {
    batch: toBatchSummary(batch),
    orders: orders.map(orderSummary),
    pick_list: pickList,
    totals: {
      orders: orders.length,
      items: pickList.reduce((sum, row) => sum + row.quantity, 0),
      weight_g: orders.reduce((sum, order) => sum + order.total_weight_g, 0),
      amount_uzs: orders.reduce((sum, order) => sum + order.total, 0),
    },
  };
}

/** Reysga qo'shish mumkin bo'lgan buyurtmalar: to'langan, reyssiz, "new" holatdagi UZ buyurtmalari. */
async function listAvailableOrders() {
  const orders = await Order.findAll({
    where: { market: 'UZ', payment_status: 'paid', batch_id: null, delivery_status: 'new' },
    include: [{ model: OrderItem, as: 'items', separate: true, order: [['id', 'ASC']] }],
    order: [
      ['paid_at', 'ASC'],
      ['id', 'ASC'],
    ],
  });
  return orders.map(orderSummary);
}

function assertCollecting(batch) {
  if (batch.status !== 'collecting') {
    throw new AppError('BATCH_NOT_COLLECTING', "Reys jo'natilgan: buyurtmalarni o'zgartirib bo'lmaydi", 409);
  }
}

async function addOrders(batchId, orderIds) {
  const added = await sequelize.transaction(async (transaction) => {
    const batch = await findBatch(batchId, { transaction, lock: transaction.LOCK.UPDATE });
    assertCollecting(batch);

    const orders = await Order.findAll({ where: { id: orderIds }, order: [['id', 'ASC']], transaction, lock: transaction.LOCK.UPDATE });
    const found = new Map(orders.map((order) => [order.id, order]));
    const problems = [];
    for (const id of orderIds) {
      const order = found.get(id);
      let reason = null;
      if (!order) reason = 'NOT_FOUND';
      else if (order.market !== 'UZ') reason = 'NOT_UZ';
      else if (order.payment_status !== 'paid') reason = 'NOT_PAID';
      else if (order.batch_id !== null) reason = 'ALREADY_IN_BATCH';
      else if (order.delivery_status !== 'new') reason = 'INVALID_STATUS';
      if (reason) problems.push({ order_id: id, reason });
    }
    if (problems.length > 0) {
      throw new AppError('ORDERS_NOT_ASSIGNABLE', "Ba'zi buyurtmalarni reysga qo'shib bo'lmaydi", 409, { problems });
    }

    await Order.update({ batch_id: batch.id, delivery_status: 'in_batch' }, { where: { id: orderIds }, transaction });
    return orderIds;
  });

  const batch = await findBatch(batchId);
  const orders = await Order.findAll({ where: { id: added }, include: [{ model: User, as: 'user' }] });
  runInBackground(async () => {
    for (const order of orders) await notify.notifyBatchAssigned(batch, order, order.user);
  }, "reysga qo'shish xabarlari");

  return getBatchDetail(batchId);
}

async function removeOrder(batchId, orderId) {
  await sequelize.transaction(async (transaction) => {
    const batch = await findBatch(batchId, { transaction, lock: transaction.LOCK.UPDATE });
    assertCollecting(batch);
    const [affected] = await Order.update(
      { batch_id: null, delivery_status: 'new' },
      { where: { id: orderId, batch_id: batchId }, transaction }
    );
    if (affected === 0) throw new AppError('ORDER_NOT_IN_BATCH', 'Buyurtma bu reysda emas', 404);
  });
  return getBatchDetail(batchId);
}

/**
 * Reysni keyingi holatga o'tkazadi. `expectedNext` ikki marta bosilganda ikki qadam o'tib ketmaslik uchun.
 * @returns {Promise<object & { notified: number }>}
 */
async function advanceStatus(batchId, expectedNext) {
  const { changedIds, status } = await sequelize.transaction(async (transaction) => {
    const batch = await findBatch(batchId, { transaction, lock: transaction.LOCK.UPDATE });
    const next = NEXT_STATUS[batch.status];
    if (!next) throw new AppError('BATCH_FINISHED', 'Reys yakunlangan', 409);
    if (expectedNext !== next) {
      throw new AppError('INVALID_TRANSITION', `Reys holati "${batch.status}": keyingi holat "${next}"`, 409);
    }
    if (next === 'shipped' && Number(batch.get('orders_count')) === 0) {
      throw new AppError('BATCH_EMPTY', "Bo'sh reysni jo'natib bo'lmaydi", 409);
    }

    const orderStatus = ORDER_STATUS_FOR_BATCH[next];
    const where = { batch_id: batch.id, delivery_status: { [Op.ne]: orderStatus } };
    // Alohida topshirilgan buyurtmalar (handed_over) orqaga qaytmaydi
    if (next !== 'distributed') where.delivery_status = { [Op.notIn]: [orderStatus, 'handed_over'] };
    const affected = await Order.findAll({ where, attributes: ['id'], transaction });

    await Order.update({ delivery_status: orderStatus }, { where: { id: affected.map((order) => order.id) }, transaction });
    await batch.update({ status: next }, { transaction });
    return { changedIds: affected.map((order) => order.id), status: next };
  });

  const batch = await findBatch(batchId);
  const orders = await Order.findAll({ where: { id: changedIds }, include: [{ model: User, as: 'user' }], order: [['id', 'ASC']] });
  runInBackground(async () => {
    const result = await notify.notifyBatchStatus(batch, orders);
    logger.info({ batchId, status, ...result }, 'Reys holati xabarlari yuborildi');
  }, 'reys holati xabarlari');

  return { ...(await getBatchDetail(batchId)), notified: changedIds.length };
}

module.exports = {
  NEXT_STATUS,
  listBatches,
  createBatch,
  updateBatch,
  deleteBatch,
  getBatchDetail,
  listAvailableOrders,
  addOrders,
  removeOrder,
  advanceStatus,
  buildPickList,
};
