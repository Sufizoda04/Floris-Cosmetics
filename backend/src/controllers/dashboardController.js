'use strict';

/**
 * Dashboard: bugungi buyurtmalar, tasdiq kutayotgan to'lovlar, jo'natish kutayotganlar,
 * kam qolgan mahsulotlar va (faqat owner) shu oydagi tushum KRW va UZS alohida.
 */

const dashboard = require('../services/dashboard.service');

async function get(req, res) {
  res.json(await dashboard.getDashboard(req.admin));
}

module.exports = { get };
