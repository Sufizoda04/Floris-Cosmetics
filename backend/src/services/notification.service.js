'use strict';

/**
 * Bot orqali xabar yuborish: mijozga (o'z tilida) va adminlarga (o'zbekcha).
 *
 * Bildirishnoma biznes jarayonini hech qachon buzmasligi kerak: Telegram xatosi
 * (mijoz botni bloklagan, tarmoq va h.k.) log qilinadi, funksiya esa false qaytaradi.
 */

const { config, SETTING_KEYS } = require('../config/default');
const logger = require('../utils/logger');
const { getBot } = require('../core/bot');
const { Setting } = require('../models');
const { t, formatMoney, formatDate, resolveLanguage } = require('../utils/i18n');
const keyboards = require('../utils/keyboards');

const ADMIN_LANGUAGE = 'uz';

/** Telegram cheklovi: bir chatga emas, umumiy ~30 xabar/soniya. Ommaviy yuborishda kichik tanaffus. */
const BULK_DELAY_MS = 50;

const BATCH_STATUS_MESSAGES = Object.freeze({
  shipped: 'notify.batchShipped',
  arrived: 'notify.batchArrived',
  distributed: 'notify.batchDistributed',
});

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * @param {string|number} chatId
 * @param {string} text HTML
 * @param {object} [extra]
 * @returns {Promise<boolean>}
 */
async function send(chatId, text, extra = {}) {
  const bot = getBot();
  if (!bot) {
    logger.warn("BOT_TOKEN yo'q: bildirishnoma yuborilmadi");
    return false;
  }
  try {
    await bot.api.sendMessage(chatId, text, {
      parse_mode: 'HTML',
      link_preview_options: { is_disabled: true },
      ...extra,
    });
    return true;
  } catch (err) {
    logger.warn({ chatId: String(chatId), code: err.error_code, description: err.description ?? err.message }, 'Telegram xabari yuborilmadi');
    return false;
  }
}

function customerLanguage(user) {
  return resolveLanguage(user?.language, null);
}

/**
 * @param {{ telegram_id: string, language?: string|null }} user
 * @param {string} key locale kaliti
 * @param {(lang: string) => Record<string, string|number>} buildParams
 */
async function notifyCustomer(user, key, buildParams) {
  if (!user || !user.telegram_id) return false;
  const lang = customerLanguage(user);
  return send(user.telegram_id, t(lang, key, buildParams(lang)));
}

/* --------------------------------- Mijozga --------------------------------- */

function notifyOrderCreated(order, user) {
  return notifyCustomer(user, 'notify.orderCreated', (lang) => ({
    orderNumber: order.order_number,
    total: formatMoney(order.total, order.currency, lang),
  }));
}

function notifyPaymentApproved(order, user) {
  return notifyCustomer(user, 'notify.paymentApproved', () => ({ orderNumber: order.order_number }));
}

function notifyPaymentRejected(order, user, reason) {
  return notifyCustomer(user, 'notify.paymentRejected', () => ({
    orderNumber: order.order_number,
    reason,
  }));
}

/** KR: jo'natildi, 송장번호 bilan. */
function notifyOrderShipped(order, user) {
  return notifyCustomer(user, 'notify.orderShipped', () => ({
    orderNumber: order.order_number,
    trackingNumber: order.tracking_number ?? '',
  }));
}

/** UZ: buyurtma reysga qo'shildi. */
function notifyBatchAssigned(batch, order, user) {
  return notifyCustomer(user, 'notify.batchAssigned', () => ({
    orderNumber: order.order_number,
    batchName: batch.name,
    departureDate: formatDate(batch.departure_date),
    etaDate: formatDate(batch.eta_date),
  }));
}

/**
 * UZ: reys holati o'zgardi -> reysdagi har bir mijozga xabar.
 * @param {{ name: string, status: string, eta_date: string }} batch
 * @param {Array<{ order_number: string, user: object }>} orders
 * @returns {Promise<{ sent: number, failed: number }>}
 */
async function notifyBatchStatus(batch, orders) {
  const key = BATCH_STATUS_MESSAGES[batch.status];
  const result = { sent: 0, failed: 0 };
  if (!key) return result; // 'collecting' uchun xabar yo'q

  for (const [index, order] of orders.entries()) {
    if (index > 0) await sleep(BULK_DELAY_MS);
    const ok = await notifyCustomer(order.user, key, () => ({
      orderNumber: order.order_number,
      batchName: batch.name,
      etaDate: formatDate(batch.eta_date),
    }));
    result[ok ? 'sent' : 'failed'] += 1;
  }
  return result;
}

/* -------------------------------- Adminlarga -------------------------------- */

async function getAdminChatIds() {
  try {
    const settings = await Setting.getMap();
    const ids = settings[SETTING_KEYS.ADMIN_TELEGRAM_IDS];
    return Array.isArray(ids) ? ids.map(String).filter((id) => /^\d+$/.test(id)) : [];
  } catch (err) {
    logger.error({ err }, "Admin Telegram ID'larini o'qib bo'lmadi");
    return [];
  }
}

function adminOrderUrl(order) {
  return `${config.urls.frontend}/admin/orders/${order.id}`;
}

async function notifyAdmins(text, order) {
  const chatIds = await getAdminChatIds();
  if (chatIds.length === 0) {
    logger.warn("Admin Telegram ID'lari sozlanmagan: admin xabari yuborilmadi");
    return 0;
  }
  const replyMarkup = keyboards.adminLinkKeyboard(adminOrderUrl(order));
  let sent = 0;
  for (const chatId of chatIds) {
    if (await send(chatId, text, replyMarkup ? { reply_markup: replyMarkup } : {})) sent += 1;
  }
  return sent;
}

function notifyAdminsNewOrder(order) {
  return notifyAdmins(
    t(ADMIN_LANGUAGE, 'admin.newOrder', {
      orderNumber: order.order_number,
      market: t(ADMIN_LANGUAGE, `market.${order.market}`),
      customerName: order.customer_name,
      phone: order.phone,
      total: formatMoney(order.total, order.currency, ADMIN_LANGUAGE),
    }),
    order
  );
}

function notifyAdminsNewReceipt(order) {
  return notifyAdmins(
    t(ADMIN_LANGUAGE, 'admin.newReceipt', {
      orderNumber: order.order_number,
      customerName: order.customer_name,
      total: formatMoney(order.total, order.currency, ADMIN_LANGUAGE),
    }),
    order
  );
}

/**
 * Til Mini App'da o'zgartirilganda: botdagi buyruqlar ro'yxati va menyu tugmasi ham shu tilga o'tadi.
 * @param {{ telegram_id: string, language?: string|null }} user
 * @returns {Promise<boolean>}
 */
async function syncChatLanguage(user) {
  const bot = getBot();
  if (!bot || !user?.language) return false;
  try {
    await keyboards.applyChatLanguage(bot.api, user.telegram_id, user.language, config.urls.frontend);
    return true;
  } catch (err) {
    logger.warn({ chatId: String(user.telegram_id), description: err.description ?? err.message }, "Chat tilini o'rnatib bo'lmadi");
    return false;
  }
}

module.exports = {
  syncChatLanguage,
  notifyOrderCreated,
  notifyPaymentApproved,
  notifyPaymentRejected,
  notifyOrderShipped,
  notifyBatchAssigned,
  notifyBatchStatus,
  notifyAdminsNewOrder,
  notifyAdminsNewReceipt,
};
