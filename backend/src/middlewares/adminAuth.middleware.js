'use strict';

/**
 * Admin API: Authorization: Bearer <JWT>.
 * Token qisqa muddatli (JWT_EXPIRES_IN, standart 8 soat). Har so'rovda admin bazadan qayta o'qiladi:
 * o'chirilgan (is_active = false) yoki roli o'zgargan admin darhol kuchga kiradi.
 */

const jwt = require('jsonwebtoken');
const { config } = require('../config/default');
const { Admin } = require('../models');
const { AppError } = require('./error.middleware');

const ALGORITHM = 'HS256';
const ISSUER = 'floris-admin';

function secret() {
  if (!config.jwt.secret) throw new AppError('ADMIN_NOT_CONFIGURED', 'Admin panel sozlanmagan (JWT_SECRET)', 503);
  return config.jwt.secret;
}

/**
 * @param {{ id: number, role: string }} admin
 * @returns {{ token: string, expiresAt: string }}
 */
function signAdminToken(admin) {
  const token = jwt.sign({ role: admin.role }, secret(), {
    algorithm: ALGORITHM,
    issuer: ISSUER,
    subject: String(admin.id),
    expiresIn: config.jwt.expiresIn,
  });
  const { exp } = jwt.decode(token);
  return { token, expiresAt: new Date(exp * 1000).toISOString() };
}

const unauthorized = () => new AppError('UNAUTHORIZED', 'Qaytadan tizimga kiring', 401);

/**
 * @param {...('owner'|'staff')} roles ruxsat etilgan rollar (bo'sh bo'lsa har qanday admin)
 */
function adminAuth(...roles) {
  return async (req, res, next) => {
    const [scheme, token] = (req.get('authorization') ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) throw unauthorized();

    let payload;
    try {
      payload = jwt.verify(token, secret(), { algorithms: [ALGORITHM], issuer: ISSUER });
    } catch {
      throw unauthorized();
    }

    const admin = await Admin.findByPk(Number(payload.sub));
    if (!admin || !admin.is_active) throw unauthorized();
    if (roles.length > 0 && !roles.includes(admin.role)) {
      throw new AppError('FORBIDDEN', "Bu amal uchun ruxsat yo'q", 403);
    }

    req.admin = admin;
    next();
  };
}

/** adminAuth() dan keyin: faqat ko'rsatilgan rollarga ruxsat (masalan sozlamalar faqat owner). */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.admin || !roles.includes(req.admin.role)) {
      throw new AppError('FORBIDDEN', "Bu amal uchun ruxsat yo'q", 403);
    }
    next();
  };
}

module.exports = { signAdminToken, adminAuth, requireRole };
