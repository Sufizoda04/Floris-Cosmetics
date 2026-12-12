'use strict';

/**
 * Reys ro'yxatini Excel'ga chiqarish (3 varaq: yig'ish ro'yxati, mijozlar, reys ma'lumoti).
 * Fayl xotirada yaratiladi (diskka yozilmaydi). Sarlavhalar backend lug'atidan (admin tili: uz).
 */

const { t, pickLocalized, formatDate } = require('../utils/i18n');

const LANG = 'uz';
const BRAND_PINK = 'FFF6E4E7';
const NUMBER_FORMAT = '#,##0';

const label = (key) => t(LANG, `export.${key}`);

function styleHeader(row) {
  row.font = { bold: true };
  row.alignment = { vertical: 'middle', wrapText: true };
  row.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: BRAND_PINK } };
    cell.border = { bottom: { style: 'thin', color: { argb: 'FFB4687A' } } };
  });
}

/**
 * @param {Awaited<ReturnType<import('./batch.service').getBatchDetail>>} detail
 * @returns {Promise<Buffer>}
 */
async function buildBatchWorkbook(detail) {
  const { batch, orders, pick_list: pickList, totals } = detail;
  const ExcelJS = require('exceljs'); // og'ir kutubxona: server ishga tushganda emas, faqat eksportda yuklanadi
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Floris Cosmetics';
  workbook.created = new Date();

  /* ----------------------------- Yig'ish ro'yxati ----------------------------- */
  const pick = workbook.addWorksheet(label('sheetPickList'), { views: [{ state: 'frozen', ySplit: 1 }] });
  pick.columns = [
    { header: label('index'), key: 'index', width: 6 },
    { header: label('brand'), key: 'brand', width: 20 },
    { header: label('product'), key: 'product', width: 45 },
    { header: label('quantity'), key: 'quantity', width: 10, style: { numFmt: NUMBER_FORMAT } },
    { header: label('unitWeight'), key: 'unitWeight', width: 12, style: { numFmt: NUMBER_FORMAT } },
    { header: label('totalWeight'), key: 'totalWeight', width: 16, style: { numFmt: NUMBER_FORMAT } },
  ];
  styleHeader(pick.getRow(1));
  pickList.forEach((row, index) => {
    pick.addRow({
      index: index + 1,
      brand: row.brand,
      product: pickLocalized(row.name, LANG),
      quantity: row.quantity,
      unitWeight: row.unit_weight_g,
      totalWeight: row.total_weight_g,
    });
  });
  const pickTotal = pick.addRow({ product: label('total'), quantity: totals.items, totalWeight: totals.weight_g });
  pickTotal.font = { bold: true };

  /* --------------------------------- Mijozlar --------------------------------- */
  const customers = workbook.addWorksheet(label('sheetCustomers'), { views: [{ state: 'frozen', ySplit: 1 }] });
  customers.columns = [
    { header: label('index'), key: 'index', width: 6 },
    { header: label('order'), key: 'order', width: 12 },
    { header: label('customer'), key: 'customer', width: 22 },
    { header: label('phone'), key: 'phone', width: 18 },
    { header: label('city'), key: 'city', width: 14 },
    { header: label('address'), key: 'address', width: 36 },
    { header: label('items'), key: 'items', width: 50 },
    { header: label('quantity'), key: 'quantity', width: 8, style: { numFmt: NUMBER_FORMAT } },
    { header: label('totalWeight'), key: 'weight', width: 14, style: { numFmt: NUMBER_FORMAT } },
    { header: label('amount'), key: 'amount', width: 16, style: { numFmt: NUMBER_FORMAT } },
    { header: label('status'), key: 'status', width: 14 },
  ];
  styleHeader(customers.getRow(1));
  orders.forEach((order, index) => {
    const row = customers.addRow({
      index: index + 1,
      order: order.order_number,
      customer: order.customer_name,
      phone: order.phone,
      city: order.city,
      address: order.address,
      items: order.items.map((item) => `${pickLocalized(item.product_name, LANG)} × ${item.quantity}`).join('\n'),
      quantity: order.items_count,
      weight: order.total_weight_g,
      amount: order.total,
      status: t(LANG, `deliveryStatus.${order.delivery_status}`),
    });
    row.alignment = { vertical: 'top', wrapText: true };
  });
  const customersTotal = customers.addRow({ customer: label('total'), quantity: totals.items, weight: totals.weight_g, amount: totals.amount_uzs });
  customersTotal.font = { bold: true };

  /* ------------------------------- Reys ma'lumoti ------------------------------- */
  const summary = workbook.addWorksheet(label('sheetSummary'));
  summary.columns = [
    { key: 'label', width: 28 },
    { key: 'value', width: 30 },
  ];
  const kg = Math.round(totals.weight_g / 10) / 100;
  [
    [label('batchName'), batch.name],
    [label('departure'), formatDate(batch.departure_date)],
    [label('eta'), formatDate(batch.eta_date)],
    [label('batchStatus'), t(LANG, `batchStatus.${batch.status}`)],
    [label('ordersCount'), totals.orders],
    [label('itemsCount'), totals.items],
    [label('weightKg'), kg],
    [label('amountTotal'), totals.amount_uzs],
  ].forEach(([key, value]) => {
    const row = summary.addRow({ label: key, value });
    row.getCell(1).font = { bold: true };
    if (typeof value === 'number') row.getCell(2).numFmt = Number.isInteger(value) ? NUMBER_FORMAT : '#,##0.00';
  });

  return Buffer.from(await workbook.xlsx.writeBuffer());
}

/** Fayl nomi: reys-dekabr-1-2026-12-20.xlsx (faqat xavfsiz belgilar). */
function batchFileName(batch) {
  const base = String(batch.name)
    .toLowerCase()
    .replace(/[ʻʼ'‘’`]/g, '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return `reys-${base || batch.id}-${batch.departure_date}.xlsx`;
}

module.exports = { buildBatchWorkbook, batchFileName };
