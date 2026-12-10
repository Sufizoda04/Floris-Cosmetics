'use strict';

/**
 * Savatni serverda tekshirish va narx/kargo/og'irlikni hisoblash.
 * Frontend faqat { product_id, quantity } yuboradi; narxlar har doim serverda hisoblanadi.
 */

const { z } = require('zod');
const { marketSchema } = require('./productController');
const orders = require('../services/order.service');

const MAX_LINES = 50;
const MAX_QUANTITY = 99;

const cartItemsSchema = z
  .array(
    z.object({
      product_id: z.number().int().positive(),
      quantity: z.number().int().min(1).max(MAX_QUANTITY),
    })
  )
  .min(1, "Savat bo'sh")
  .max(MAX_LINES);

const quoteSchema = z.object({ market: marketSchema, items: cartItemsSchema });

async function quote(req, res) {
  const { market, items } = quoteSchema.parse(req.body);
  const { quote: result } = await orders.buildQuote(market, items);
  res.json(result);
}

module.exports = { cartItemsSchema, quote };
