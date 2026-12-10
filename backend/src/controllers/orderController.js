'use strict';

/**
 * Mini App buyurtmalari: checkout ma'lumoti, yaratish, ro'yxat, chek yuklash.
 * Admin: ro'yxat, filtr, to'lov tasdig'i/rad etish, yetkazish holati, chekni ko'rish.
 */

const { z } = require('zod');
const { ENUMS } = require('../config/default');
const { AppError } = require('../middlewares/error.middleware');
const { marketSchema } = require('./productController');
const { cartItemsSchema } = require('./cartController');
const orders = require('../services/order.service');

const phoneSchema = z
  .string()
  .trim()
  .regex(/^\+?[0-9][0-9\s\-()]{6,19}$/, "Telefon raqami noto'g'ri");

const orderParamsSchema = z.object({ id: z.coerce.number().int().positive() });

const createOrderSchema = z
  .object({
    market: marketSchema,
    items: cartItemsSchema,
    customer_name: z.string().trim().min(2, 'Ism juda qisqa').max(128),
    phone: phoneSchema,
    city: z.string().trim().max(128).optional(),
    address: z.string().trim().min(5, 'Manzil juda qisqa').max(500),
    comment: z.string().trim().max(500).optional(),
  })
  .superRefine((body, ctx) => {
    if (body.market === 'UZ' && !(body.city && body.city.length >= 2)) {
      ctx.addIssue({ code: 'custom', path: ['city'], message: 'Shahar majburiy' });
    }
  });

async function getCheckoutInfo(req, res) {
  const market = marketSchema.parse(req.query.market);
  res.json(await orders.getCheckoutInfo(market));
}

async function create(req, res) {
  const input = createOrderSchema.parse(req.body);
  res.status(201).json(await orders.createOrder(req.user, input));
}

async function list(req, res) {
  res.json({ orders: await orders.listUserOrders(req.user) });
}

async function get(req, res) {
  const { id } = orderParamsSchema.parse(req.params);
  res.json(await orders.getUserOrder(req.user, id));
}

async function uploadReceipt(req, res) {
  const { id } = orderParamsSchema.parse(req.params);
  if (!req.file) throw new AppError('RECEIPT_REQUIRED', 'Chek fayli yuborilmadi', 400);
  res.json(await orders.attachReceipt(req.user, id, req.file));
}

/* ================================== ADMIN ================================== */



const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Sana YYYY-MM-DD ko'rinishida bo'lishi kerak");

const adminListSchema = z.object({
  market: z.enum(ENUMS.MARKETS).optional(),
  payment_status: z.enum(ENUMS.PAYMENT_STATUSES).optional(),
  delivery_status: z.enum(ENUMS.ALL_DELIVERY_STATUSES).optional(),
  batch_id: z.union([z.literal('none'), z.coerce.number().int().positive()]).optional(),
  from: dateSchema.optional(),
  to: dateSchema.optional(),
  q: z.string().trim().max(100).optional().transform((value) => value || undefined),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(30),
});

const approveSchema = z.object({ force: z.boolean().optional() }).strict();
const rejectSchema = z.object({ reason: z.string().trim().min(3, 'Rad etish sababini yozing').max(500) }).strict();
const deliverySchema = z
  .object({
    delivery_status: z.enum(ENUMS.ALL_DELIVERY_STATUSES).optional(),
    tracking_number: z.string().trim().max(64).optional(),
  })
  .strict()
  .refine((body) => Object.keys(body).length > 0, { message: "O'zgartirish uchun maydon yo'q" });
const paymentParamsSchema = z.object({ id: z.coerce.number().int().positive() });

async function adminList(req, res) {
  res.json(await orders.listOrdersForAdmin(adminListSchema.parse(req.query)));
}

async function adminGet(req, res) {
  const { id } = orderParamsSchema.parse(req.params);
  res.json(await orders.getOrderForAdmin(id));
}

async function adminApprove(req, res) {
  const { id } = orderParamsSchema.parse(req.params);
  const { force } = approveSchema.parse(req.body ?? {});
  res.json(await orders.approvePayment(req.admin, id, { force }));
}

async function adminReject(req, res) {
  const { id } = orderParamsSchema.parse(req.params);
  const { reason } = rejectSchema.parse(req.body);
  res.json(await orders.rejectPayment(req.admin, id, reason));
}

async function adminUpdateDelivery(req, res) {
  const { id } = orderParamsSchema.parse(req.params);
  res.json(await orders.updateDelivery(id, deliverySchema.parse(req.body)));
}

async function adminReceiptUrl(req, res) {
  const { id } = paymentParamsSchema.parse(req.params);
  res.json(await orders.getReceiptUrl(id));
}

module.exports = {
  phoneSchema,
  getCheckoutInfo,
  create,
  list,
  get,
  uploadReceipt,
  adminList,
  adminGet,
  adminApprove,
  adminReject,
  adminUpdateDelivery,
  adminReceiptUrl,
};
