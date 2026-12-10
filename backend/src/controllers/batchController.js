'use strict';

/**
 * O'zbekiston kargo reyslari: yaratish, buyurtma biriktirish, yig'ish ro'yxati, holat, Excel eksport.
 */

const { z } = require('zod');
const batches = require('../services/batch.service');
const exporter = require('../services/export.service');

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Sana YYYY-MM-DD ko'rinishida bo'lishi kerak");
const datesInOrder = (body) => !body.departure_date || !body.eta_date || body.eta_date >= body.departure_date;
const datesMessage = { message: "Yetib borish sanasi jo'nash sanasidan oldin bo'lishi mumkin emas", path: ['eta_date'] };

const batchFields = {
  name: z.string().trim().min(1, 'Reys nomini kiriting').max(120),
  departure_date: dateSchema,
  eta_date: dateSchema,
};
const createSchema = z.object(batchFields).strict().refine(datesInOrder, datesMessage);
const updateSchema = z
  .object(batchFields)
  .partial()
  .strict()
  .refine((body) => Object.keys(body).length > 0, { message: "O'zgartirish uchun maydon yo'q" })
  .refine(datesInOrder, datesMessage);

const idSchema = z.object({ id: z.coerce.number().int().positive() });
const orderParamsSchema = z.object({ id: z.coerce.number().int().positive(), orderId: z.coerce.number().int().positive() });
const addOrdersSchema = z.object({ order_ids: z.array(z.number().int().positive()).min(1).max(500) }).strict();
const statusSchema = z.object({ status: z.enum(['shipped', 'arrived', 'distributed']) }).strict();

async function list(req, res) {
  res.json({ batches: await batches.listBatches() });
}

async function create(req, res) {
  res.status(201).json(await batches.createBatch(createSchema.parse(req.body)));
}

async function get(req, res) {
  const { id } = idSchema.parse(req.params);
  res.json(await batches.getBatchDetail(id));
}

async function update(req, res) {
  const { id } = idSchema.parse(req.params);
  res.json(await batches.updateBatch(id, updateSchema.parse(req.body)));
}

async function remove(req, res) {
  const { id } = idSchema.parse(req.params);
  await batches.deleteBatch(id);
  res.status(204).end();
}

async function availableOrders(req, res) {
  res.json({ orders: await batches.listAvailableOrders() });
}

async function addOrders(req, res) {
  const { id } = idSchema.parse(req.params);
  const { order_ids: orderIds } = addOrdersSchema.parse(req.body);
  res.json(await batches.addOrders(id, [...new Set(orderIds)]));
}

async function removeOrder(req, res) {
  const { id, orderId } = orderParamsSchema.parse(req.params);
  res.json(await batches.removeOrder(id, orderId));
}

async function advance(req, res) {
  const { id } = idSchema.parse(req.params);
  const { status } = statusSchema.parse(req.body);
  res.json(await batches.advanceStatus(id, status));
}

async function exportExcel(req, res) {
  const { id } = idSchema.parse(req.params);
  const detail = await batches.getBatchDetail(id);
  const buffer = await exporter.buildBatchWorkbook(detail);
  res.attachment(exporter.batchFileName(detail.batch));
  res.type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
  res.send(buffer);
}

module.exports = { list, create, get, update, remove, availableOrders, addOrders, removeOrder, advance, exportExcel };
