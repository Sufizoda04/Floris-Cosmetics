'use strict';

/**
 * Markaziy xatolik ishlovchisi. Barcha xatolar bitta formatda qaytadi:
 *   { error: { code, message, details? } }
 * `code` barqaror (frontend uni tarjima kaliti sifatida ishlatadi), `message` o'zbekcha.
 */

const { ZodError } = require('zod');
const {
  ValidationError,
  UniqueConstraintError,
  ForeignKeyConstraintError,
} = require('sequelize');
const { MulterError } = require('multer');
const logger = require('../utils/logger');

class AppError extends Error {
  /**
   * @param {string} code    masalan 'ORDER_NOT_FOUND'
   * @param {string} message foydalanuvchiga ko'rsatiladigan matn
   * @param {number} [status] HTTP holat kodi
   * @param {unknown} [details]
   */
  constructor(code, message, status = 400, details) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.status = status;
    this.details = details;
  }
}

function send(res, status, code, message, details) {
  const error = { code, message };
  if (details !== undefined) error.details = details;
  res.status(status).json({ error });
}

function notFoundHandler(req, res) {
  send(res, 404, 'NOT_FOUND', 'Topilmadi');
}

// eslint-disable-next-line no-unused-vars -- Express xatolik ishlovchisini 4 ta argumentidan taniydi, `next` shart
function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  if (err instanceof AppError) {
    if (err.status >= 500) logger.error({ err }, err.message);
    return send(res, err.status, err.code, err.message, err.details);
  }

  if (err instanceof ZodError) {
    const details = err.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message }));
    return send(res, 400, 'VALIDATION_ERROR', details[0]?.message ?? "Ma'lumot noto'g'ri", details);
  }

  // UniqueConstraintError ValidationError'dan meros oladi, shuning uchun birinchi tekshiriladi
  if (err instanceof UniqueConstraintError) {
    return send(res, 409, 'CONFLICT', 'Bunday yozuv allaqachon mavjud');
  }
  if (err instanceof ForeignKeyConstraintError) {
    return send(res, 409, 'CONFLICT', "Bog'liq yozuvlar sababli amalni bajarib bo'lmaydi");
  }
  if (err instanceof ValidationError) {
    const details = err.errors.map((item) => ({ path: item.path, message: item.message }));
    return send(res, 400, 'VALIDATION_ERROR', details[0]?.message ?? "Ma'lumot noto'g'ri", details);
  }

  // multer (fayl yuklash) xatolari
  if (err instanceof MulterError) {
    if (err.code === 'LIMIT_FILE_SIZE') return send(res, 413, 'FILE_TOO_LARGE', 'Fayl hajmi juda katta (10 MB gacha)');
    return send(res, 400, 'INVALID_FILE', "Fayl noto'g'ri yuborildi");
  }

  // express.json() xatolari
  if (err.type === 'entity.parse.failed') {
    return send(res, 400, 'INVALID_JSON', "So'rov tanasi yaroqli JSON emas");
  }
  if (err.type === 'entity.too.large') {
    return send(res, 413, 'PAYLOAD_TOO_LARGE', "So'rov hajmi juda katta");
  }

  logger.error({ err, method: req.method, url: req.originalUrl }, 'Kutilmagan xatolik');
  return send(res, 500, 'INTERNAL_ERROR', 'Ichki xatolik yuz berdi');
}

module.exports = { AppError, notFoundHandler, errorHandler };
