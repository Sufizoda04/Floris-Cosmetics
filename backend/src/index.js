'use strict';

/**
 * Express server. Lokal/oddiy serverda `node src/index.js` bilan ishlaydi,
 * Vercel'da esa shu fayl eksport qilgan `app` bitta funksiya sifatida ishga tushadi.
 * Xavfsizlik middleware'lari, /health, Mini App API (/api/app), Telegram webhook,
 * Admin API (/api/admin) va markaziy xatolik ishlovchisi.
 */

const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const { webhookCallback } = require('grammy');

const { config } = require('./config/default');
const logger = require('./utils/logger');
const { sequelize, checkConnection } = require('./database/connection');
const { notFoundHandler, errorHandler } = require('./middlewares/error.middleware');
const { getBot, configureTelegram } = require('./core/bot');
const appRoutes = require('./routes/app.routes');
const adminRoutes = require('./routes/admin.routes');
require('./models');

const app = express();

app.set('trust proxy', 1); // Vercel/Render proksi ortida ishlaydi
app.use(helmet());
app.use(cors({ origin: config.urls.frontend }));
app.use(express.json({ limit: '1mb' }));

app.get('/health', async (req, res) => {
  try {
    await sequelize.query('SELECT 1');
    res.json({ status: 'ok', db: 'up' });
  } catch (err) {
    logger.error({ err }, 'health: bazaga ulanib bo\'lmadi');
    res.status(503).json({ error: { code: 'DB_UNAVAILABLE', message: "Ma'lumotlar bazasi bilan aloqa yo'q" } });
  }
});

app.use('/api/app', appRoutes);
app.use('/api/admin', adminRoutes);

// Telegram webhook: secret_token sarlavhasi tekshiriladi (mos kelmasa 401)
const bot = getBot();
if (bot && config.bot.webhookSecret) {
  app.post(
    config.bot.webhookPath,
    webhookCallback(bot, 'express', {
      secretToken: config.bot.webhookSecret,
      // Uzoq ishlov berishda ham Telegram'ga 200 qaytariladi, aks holda u update'ni qayta yuboradi
      onTimeout: 'return',
      timeoutMilliseconds: 9_000,
    })
  );
} else {
  logger.warn("BOT_TOKEN yoki WEBHOOK_SECRET yo'q: webhook marshruti ulanmadi");
}

if (!require('./services/upload.service').isConfigured()) {
  logger.warn("Cloudinary sozlanmagan: rasm va chek yuklash o'chirilgan");
}

app.use(notFoundHandler);
app.use(errorHandler);

async function start() {
  await checkConnection();

  const server = app.listen(config.port, () => {
    logger.info(`Server ishga tushdi: http://localhost:${config.port} (${config.env})`);
  });

  if (bot && !config.isTest) {
    configureTelegram(bot).catch((err) => logger.error({ err }, "Telegram sozlamalarini o'rnatib bo'lmadi"));
  }

  const shutdown = (signal) => {
    logger.info(`${signal} qabul qilindi, server to'xtatilmoqda`);
    server.close(async () => {
      await sequelize.close();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

if (require.main === module) {
  start().catch((err) => {
    logger.fatal({ err }, 'Server ishga tushmadi');
    process.exit(1);
  });
}

// Vercel Express kirish nuqtasi: module.exports = app
module.exports = app;
