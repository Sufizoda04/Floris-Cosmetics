'use strict';

/**
 * [Yangi fayl] Savat tekshiruvi, buyurtma yaratish va to'lov cheki (controller'lar yupqa qolishi uchun).
 *
 * Qoidalar:
 *  - Narx, yetkazish va og'irlik har doim serverda qayta hisoblanadi (pricing.service).
 *  - Buyurtma yaratilganda sozlamalar va mahsulot ma'lumotlari snapshot qilinadi.
 *  - Qoldiq bu yerda kamaytirilmaydi: faqat to'lov tasdiqlanganda (admin, 5-bosqich).
 */

const { Op } = require('sequelize');
const { config, ENUMS, SETTING_KEYS } = require('../config/default');
const logger = require('../utils/logger');
const { sequelize, Product, Order, OrderItem, Payment, Batch, Setting, User, Admin } = require('../models');
const pricing = require('./pricing.service');
const upload = require('./upload.service');
const notify = require('./notification.service');
const { runInBackground } = require('../utils/background');
const { AppError } = require('../middlewares/error.middleware');

const RECEIPT_ALLOWED_STATUSES = ['pending', 'rejected'];
const REQUISITE_FIELDS = ['bank', 'card_number', 'holder', 'note'];

/* ---------------------------------- Savat ---------------------------------- */

/** Bir xil mahsulot qatorlarini birlashtiradi. */
function mergeLines(items) {
  const merged = new Map();
  for (const { product_id: productId, quantity } of items) {
    merged.set(productId, (merged.get(productId) ?? 0) + quantity);
  }
  return [...merged.entries()].map(([productId, quantity]) => ({ productId, quantity }));
}

const emptyTotals = (market) => ({
  market,
  currency: ENUMS.MARKET_CURRENCY[market],
  items: [],
  subtotal: 0,
  delivery_fee: 0,
  total: 0,
  total_weight_g: 0,
  free_delivery_threshold: null,
  amount_to_free_delivery: null,
});

/**
 * Savatni bazadagi mahsulotlar bilan solishtiradi va narxni hisoblaydi.
 * @param {'KR'|'UZ'} market
 * @param {Array<{ product_id: number, quantity: number }>} items
 * @param {{ transaction?: import('sequelize').Transaction }} [options]
 */
async function buildQuote(market, items, { transaction } = {}) {
  const lines = mergeLines(items);
  const [products, settings] = await Promise.all([
    Product.findAll({ where: { id: lines.map((line) => line.productId) }, transaction }),
    pricing.loadPricingSettings({ transaction }),
  ]);
  const productsById = new Map(products.map((product) => [product.id, product]));

  const problems = [];
  const available = [];
  for (const { productId, quantity } of lines) {
    const product = productsById.get(productId);
    if (!product || !product.is_active) {
      problems.push({ product_id: productId, reason: 'UNAVAILABLE', available: 0 });
    } else if (product.stock < quantity) {
      problems.push({ product_id: productId, reason: 'OUT_OF_STOCK', available: product.stock });
    } else {
      available.push({ product, quantity });
    }
  }

  const quote = available.length > 0 ? pricing.calcCart(available, market, settings) : emptyTotals(market);
  return { quote: { ...quote, problems }, productsById, settings };
}

/* -------------------------------- Checkout -------------------------------- */

function pickRequisites(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  return Object.fromEntries(REQUISITE_FIELDS.map((field) => [field, typeof source[field] === 'string' ? source[field] : '']));
}

/** Checkout sahifasi uchun: rekvizitlar, 택배 shartlari (KR) yoki yaqin reys (UZ). */
async function getCheckoutInfo(market) {
  const settings = await Setting.getMap();
  const info = {
    market,
    currency: ENUMS.MARKET_CURRENCY[market],
    requisites: pickRequisites(settings[market === 'KR' ? SETTING_KEYS.REQUISITES_KR : SETTING_KEYS.REQUISITES_UZ]),
    tekpe_fee: null,
    tekpe_free_threshold: null,
    batch: null,
  };

  if (market === 'KR') {
    const pricingSettings = pricing.parsePricingSettings(settings);
    info.tekpe_fee = pricingSettings.tekpe_fee_krw;
    info.tekpe_free_threshold = pricingSettings.tekpe_free_threshold_krw;
    return info;
  }

  const batch = await Batch.findOne({
    where: { status: 'collecting' },
    order: [
      ['departure_date', 'ASC'],
      ['id', 'ASC'],
    ],
  });
  if (batch) info.batch = { name: batch.name, departure_date: batch.departure_date, eta_date: batch.eta_date };
  return info;
}

/* -------------------------------- Buyurtma -------------------------------- */

const orderIncludes = [
  { model: OrderItem, as: 'items', separate: true, order: [['id', 'ASC']] },
  { model: Payment, as: 'payments', separate: true, order: [['id', 'DESC']] },
  { model: Batch, as: 'batch', required: false },
];

function toPublicOrder(order) {
  const lastPayment = order.payments?.[0] ?? null;
  return {
    id: order.id,
    order_number: order.order_number,
    market: order.market,
    currency: order.currency,
    payment_status: order.payment_status,
    delivery_status: order.delivery_status,
    customer_name: order.customer_name,
    phone: order.phone,
    city: order.city,
    address: order.address,
    comment: order.comment,
    subtotal: order.subtotal,
    delivery_fee: order.delivery_fee,
    total: order.total,
    total_weight_g: order.total_weight_g,
    tracking_number: order.tracking_number,
    batch: order.batch
      ? { name: order.batch.name, departure_date: order.batch.departure_date, eta_date: order.batch.eta_date, status: order.batch.status }
      : null,
    items: (order.items ?? []).map((item) => ({
      product_id: item.product_id,
      product_name: item.product_name,
      brand: item.brand,
      quantity: item.quantity,
      unit_price: item.unit_price,
      line_total: item.line_total,
    })),
    last_payment: lastPayment
      ? { status: lastPayment.status, reject_reason: lastPayment.reject_reason, created_at: lastPayment.createdAt }
      : null,
    created_at: order.createdAt,
  };
}

async function findUserOrder(user, orderId, { transaction } = {}) {
  const order = await Order.findOne({ where: { id: orderId, user_id: user.id }, include: orderIncludes, transaction });
  if (!order) throw new AppError('ORDER_NOT_FOUND', 'Buyurtma topilmadi', 404);
  return order;
}

/**
 * @param {import('sequelize').Model & Record<string, any>} user
 * @param {{ market: 'KR'|'UZ', items: Array<{ product_id: number, quantity: number }>, customer_name: string, phone: string, city?: string, address: string, comment?: string }} input
 */
async function createOrder(user, input) {
  const orderId = await sequelize.transaction(async (transaction) => {
    const { quote, productsById, settings } = await buildQuote(input.market, input.items, { transaction });
    if (quote.problems.length > 0) {
      throw new AppError('CART_INVALID', "Savatdagi ba'zi mahsulotlar mavjud emas yoki yetarli emas", 409, {
        problems: quote.problems,
      });
    }

    const order = await Order.create(
      {
        user_id: user.id,
        market: input.market,
        currency: quote.currency,
        customer_name: input.customer_name,
        phone: input.phone,
        city: input.market === 'UZ' ? input.city : null,
        address: input.address,
        comment: input.comment || null,
        subtotal: quote.subtotal,
        delivery_fee: quote.delivery_fee,
        total: quote.total,
        total_weight_g: quote.total_weight_g,
        ...pricing.buildOrderSnapshot(input.market, settings),
        items: quote.items.map((item) => ({
          ...pricing.buildOrderItemSnapshot(productsById.get(item.product_id)),
          product_id: item.product_id,
          quantity: item.quantity,
          unit_price: item.unit_price,
          line_total: item.line_total,
        })),
      },
      { include: [{ model: OrderItem, as: 'items' }], transaction }
    );

    // Keyingi checkout uchun profilni to'ldiramiz
    if (!user.phone) await user.update({ phone: input.phone }, { transaction });

    return order.id;
  });

  const order = await findUserOrder(user, orderId);
  runInBackground(async () => {
    await notify.notifyOrderCreated(order, user);
    await notify.notifyAdminsNewOrder(order);
  }, 'yangi buyurtma xabarlari');
  return toPublicOrder(order);
}

async function listUserOrders(user) {
  const orders = await Order.findAll({
    where: { user_id: user.id },
    include: orderIncludes,
    order: [['id', 'DESC']],
    limit: 50,
  });
  return orders.map(toPublicOrder);
}

async function getUserOrder(user, orderId) {
  return toPublicOrder(await findUserOrder(user, orderId));
}

/**
 * Chekni yuklaydi va buyurtmani "review" holatiga o'tkazadi.
 * @param {{ buffer: Buffer, mimetype: string }} file
 */
async function attachReceipt(user, orderId, file) {
  const order = await findUserOrder(user, orderId);
  if (!RECEIPT_ALLOWED_STATUSES.includes(order.payment_status)) {
    throw new AppError('RECEIPT_NOT_ALLOWED', "Bu buyurtma uchun chek yuklab bo'lmaydi", 409);
  }

  const { publicId, format } = await upload.uploadReceipt(file, { orderId: order.id });

  await sequelize.transaction(async (transaction) => {
    // Bir vaqtda ikki chek yuklansa, faqat bittasi o'tadi
    const [affected] = await Order.update(
      { payment_status: 'review' },
      { where: { id: order.id, payment_status: { [Op.in]: RECEIPT_ALLOWED_STATUSES } }, transaction }
    );
    if (affected === 0) {
      logger.warn({ orderId: order.id, publicId }, 'Chek yuklandi, lekin buyurtma holati allaqachon o\'zgargan');
      throw new AppError('RECEIPT_NOT_ALLOWED', "Bu buyurtma uchun chek yuklab bo'lmaydi", 409);
    }
    await Payment.create({ order_id: order.id, receipt_public_id: publicId, receipt_format: format }, { transaction });
  });

  const updated = await findUserOrder(user, order.id);
  runInBackground(() => notify.notifyAdminsNewReceipt(updated), 'yangi chek xabari');
  return toPublicOrder(updated);
}

/* ================================== ADMIN ================================== */

const ADMIN_PAGE_MAX = 100;

const adminOrderIncludes = [
  { model: OrderItem, as: 'items', separate: true, order: [['id', 'ASC']] },
  {
    model: Payment,
    as: 'payments',
    separate: true,
    order: [['id', 'DESC']],
    include: [{ model: Admin, as: 'reviewer', attributes: ['id', 'login'] }],
  },
  { model: Batch, as: 'batch', required: false },
  { model: User, as: 'user', required: false },
];

function toAdminOrder(order) {
  return {
    ...toPublicOrder(order),
    batch: order.batch
      ? { id: order.batch.id, name: order.batch.name, departure_date: order.batch.departure_date, eta_date: order.batch.eta_date, status: order.batch.status }
      : null,
    paid_at: order.paid_at,
    snapshot: {
      fx_krw_uzs_x10000: order.fx_krw_uzs_x10000,
      cargo_1kg_uzs: order.cargo_1kg_uzs,
      markup_pct_x100: order.markup_pct_x100,
      tekpe_fee_krw: order.tekpe_fee_krw,
      tekpe_free_threshold_krw: order.tekpe_free_threshold_krw,
    },
    items: (order.items ?? []).map((item) => ({
      product_id: item.product_id,
      product_name: item.product_name,
      brand: item.brand,
      quantity: item.quantity,
      unit_price: item.unit_price,
      line_total: item.line_total,
      price_krw: item.price_krw,
      price_mode: item.price_mode,
      weight_g: item.weight_g,
    })),
    payments: (order.payments ?? []).map((payment) => ({
      id: payment.id,
      status: payment.status,
      receipt_format: payment.receipt_format,
      reject_reason: payment.reject_reason,
      reviewed_by: payment.reviewer ? payment.reviewer.login : null,
      reviewed_at: payment.reviewed_at,
      created_at: payment.createdAt,
    })),
    user: order.user
      ? {
          id: order.user.id,
          telegram_id: String(order.user.telegram_id),
          username: order.user.username,
          first_name: order.user.first_name,
          language: order.user.language,
        }
      : null,
  };
}

/** Sana chegarasi admin vaqt zonasida: '2026-12-10' -> o'sha kunning 00:00 (APP_TIMEZONE). */
function localDayStart(date, addDays = 0) {
  return sequelize.literal(
    `((${sequelize.escape(date)}::date + ${Number(addDays)})::timestamp AT TIME ZONE ${sequelize.escape(config.timezone)})`
  );
}

/**
 * @param {{ market?: string, payment_status?: string, delivery_status?: string, batch_id?: number|'none',
 *           from?: string, to?: string, q?: string, page: number, limit: number }} filters
 */
async function listOrdersForAdmin(filters) {
  const where = {};
  const and = [];
  if (filters.market) where.market = filters.market;
  if (filters.payment_status) where.payment_status = filters.payment_status;
  if (filters.delivery_status) where.delivery_status = filters.delivery_status;
  if (filters.batch_id === 'none') where.batch_id = null;
  else if (filters.batch_id) where.batch_id = filters.batch_id;
  if (filters.from) and.push({ createdAt: { [Op.gte]: localDayStart(filters.from) } });
  if (filters.to) and.push({ createdAt: { [Op.lt]: localDayStart(filters.to, 1) } });

  if (filters.q) {
    const q = filters.q.trim();
    const orderNumber = /^(?:fc-?)?0*(\d{1,9})$/i.exec(q);
    const digits = q.replace(/\D/g, '');
    const pattern = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
    const or = [{ customer_name: { [Op.iLike]: pattern } }, { phone: { [Op.iLike]: pattern } }];
    if (digits.length >= 4) {
      or.push(sequelize.where(sequelize.fn('regexp_replace', sequelize.col('Order.phone'), '\\D', '', 'g'), { [Op.like]: `%${digits}%` }));
    }
    if (orderNumber) or.push({ id: Number(orderNumber[1]) });
    and.push({ [Op.or]: or });
  }
  if (and.length > 0) where[Op.and] = and;

  const limit = Math.min(filters.limit, ADMIN_PAGE_MAX);
  const { rows, count } = await Order.findAndCountAll({
    where,
    attributes: {
      include: [
        [sequelize.literal('(SELECT COALESCE(SUM(oi.quantity), 0)::int FROM order_items oi WHERE oi.order_id = "Order"."id")'), 'items_count'],
      ],
    },
    include: [{ model: Batch, as: 'batch', attributes: ['id', 'name'], required: false }],
    order: [['id', 'DESC']],
    limit,
    offset: (filters.page - 1) * limit,
  });

  return {
    items: rows.map((order) => ({
      id: order.id,
      order_number: order.order_number,
      market: order.market,
      currency: order.currency,
      customer_name: order.customer_name,
      phone: order.phone,
      total: order.total,
      total_weight_g: order.total_weight_g,
      payment_status: order.payment_status,
      delivery_status: order.delivery_status,
      tracking_number: order.tracking_number,
      batch: order.batch ? { id: order.batch.id, name: order.batch.name } : null,
      items_count: Number(order.get('items_count')),
      created_at: order.createdAt,
    })),
    page: filters.page,
    limit,
    total: count,
  };
}

async function findOrderForAdmin(orderId, options = {}) {
  const order = await Order.findByPk(orderId, { include: adminOrderIncludes, ...options });
  if (!order) throw new AppError('ORDER_NOT_FOUND', 'Buyurtma topilmadi', 404);
  return order;
}

async function getOrderForAdmin(orderId) {
  return toAdminOrder(await findOrderForAdmin(orderId));
}

/** Admin ko'rishi uchun chekning qisqa muddatli havolasi. */
async function getReceiptUrl(paymentId) {
  const payment = await Payment.findByPk(paymentId);
  if (!payment) throw new AppError('PAYMENT_NOT_FOUND', 'Chek topilmadi', 404);
  return { url: upload.getReceiptUrl(payment.receipt_public_id, payment.receipt_format), format: payment.receipt_format };
}

async function lockOrder(orderId, transaction) {
  const order = await Order.findByPk(orderId, { transaction, lock: transaction.LOCK.UPDATE });
  if (!order) throw new AppError('ORDER_NOT_FOUND', 'Buyurtma topilmadi', 404);
  return order;
}

/**
 * To'lovni tasdiqlaydi va qoldiqni kamaytiradi (faqat shu yerda).
 * Qoldiq yetmasa STOCK_SHORTAGE (409) qaytadi; admin { force: true } bilan baribir tasdiqlashi mumkin,
 * bunda qoldiq 0 dan pastga tushmaydi.
 */
async function approvePayment(admin, orderId, { force = false } = {}) {
  await sequelize.transaction(async (transaction) => {
    const order = await lockOrder(orderId, transaction);
    if (order.payment_status === 'paid') throw new AppError('ALREADY_PAID', "Bu buyurtma allaqachon to'langan", 409);

    const items = await OrderItem.findAll({ where: { order_id: order.id }, transaction });
    const requested = new Map();
    for (const item of items) {
      if (item.product_id) requested.set(item.product_id, (requested.get(item.product_id) ?? 0) + item.quantity);
    }
    const products = await Product.findAll({
      where: { id: [...requested.keys()] },
      order: [['id', 'ASC']], // bir xil tartibda qulflash (deadlock oldini olish)
      transaction,
      lock: transaction.LOCK.UPDATE,
    });

    const shortages = products
      .filter((product) => product.stock < requested.get(product.id))
      .map((product) => ({
        product_id: product.id,
        name: product.name,
        requested: requested.get(product.id),
        available: product.stock,
      }));
    if (shortages.length > 0 && !force) {
      throw new AppError('STOCK_SHORTAGE', 'Omborda yetarli mahsulot yo\'q', 409, { shortages });
    }

    for (const product of products) {
      await product.update({ stock: Math.max(product.stock - requested.get(product.id), 0) }, { transaction });
    }

    const payment = await Payment.findOne({ where: { order_id: order.id, status: 'review' }, order: [['id', 'DESC']], transaction });
    if (payment) await payment.update({ status: 'approved', reviewed_by: admin.id, reviewed_at: new Date() }, { transaction });

    await order.update({ payment_status: 'paid', paid_at: new Date() }, { transaction });
  });

  const order = await findOrderForAdmin(orderId);
  runInBackground(() => notify.notifyPaymentApproved(order, order.user), "to'lov tasdig'i xabari");
  return toAdminOrder(order);
}

/** Chekni rad etadi (sabab majburiy); mijoz chekni qayta yuklashi mumkin. */
async function rejectPayment(admin, orderId, reason) {
  await sequelize.transaction(async (transaction) => {
    const order = await lockOrder(orderId, transaction);
    if (order.payment_status !== 'review') {
      throw new AppError('NOTHING_TO_REJECT', "Tekshiruvdagi chek yo'q", 409);
    }
    const payment = await Payment.findOne({ where: { order_id: order.id, status: 'review' }, order: [['id', 'DESC']], transaction });
    if (payment) {
      await payment.update({ status: 'rejected', reject_reason: reason, reviewed_by: admin.id, reviewed_at: new Date() }, { transaction });
    }
    await order.update({ payment_status: 'rejected' }, { transaction });
  });

  const order = await findOrderForAdmin(orderId);
  runInBackground(() => notify.notifyPaymentRejected(order, order.user, reason), 'rad etish xabari');
  return toAdminOrder(order);
}

/**
 * Yetkazish holati.
 * KR: new -> packed -> shipped -> delivered; "shipped" uchun 송장번호 majburiy, mijozga xabar ketadi.
 * UZ: holatlar reys orqali o'zgaradi; bu yerda faqat "arrived" -> "handed_over".
 */
async function updateDelivery(orderId, { delivery_status: status, tracking_number: trackingNumber }) {
  let shippedNow = false;

  await sequelize.transaction(async (transaction) => {
    const order = await lockOrder(orderId, transaction);
    const changes = {};

    if (trackingNumber !== undefined) {
      if (order.market !== 'KR') throw new AppError('TRACKING_KR_ONLY', "송장번호 faqat Koreya buyurtmalari uchun", 400);
      changes.tracking_number = trackingNumber || null;
    }

    if (status !== undefined && status !== order.delivery_status) {
      if (!ENUMS.DELIVERY_STATUSES[order.market].includes(status)) {
        throw new AppError('INVALID_DELIVERY_STATUS', `"${status}" holati ${order.market} bozori uchun mos emas`, 400);
      }
      if (order.market === 'UZ' && !(status === 'handed_over' && order.delivery_status === 'arrived')) {
        throw new AppError('USE_BATCHES', "O'zbekiston buyurtmalari holati reys orqali o'zgaradi", 409);
      }
      if (status !== 'new' && order.payment_status !== 'paid') {
        throw new AppError('NOT_PAID', "Avval to'lovni tasdiqlang", 409);
      }
      const tracking = changes.tracking_number !== undefined ? changes.tracking_number : order.tracking_number;
      if (order.market === 'KR' && ['shipped', 'delivered'].includes(status) && !tracking) {
        throw new AppError('TRACKING_REQUIRED', '송장번호 ni kiriting', 400);
      }
      changes.delivery_status = status;
      shippedNow = status === 'shipped';
    }

    if (Object.keys(changes).length > 0) await order.update(changes, { transaction });
  });

  const order = await findOrderForAdmin(orderId);
  if (shippedNow) runInBackground(() => notify.notifyOrderShipped(order, order.user), "jo'natish xabari");
  return toAdminOrder(order);
}

module.exports = {
  buildQuote,
  getCheckoutInfo,
  createOrder,
  listUserOrders,
  getUserOrder,
  attachReceipt,
  toPublicOrder,
  listOrdersForAdmin,
  getOrderForAdmin,
  getReceiptUrl,
  approvePayment,
  rejectPayment,
  updateDelivery,
};
