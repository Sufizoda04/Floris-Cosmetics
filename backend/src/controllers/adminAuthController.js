'use strict';

/**
 * Admin login (bcrypt) va joriy admin ma'lumoti.
 * Login topilmasa ham parol tekshiriladi (soxta hash bilan): javob vaqti orqali
 * qaysi login mavjudligini bilib bo'lmasin.
 */

const bcrypt = require('bcryptjs');
const { z } = require('zod');
const { config } = require('../config/default');
const { Admin } = require('../models');
const { AppError } = require('../middlewares/error.middleware');
const { signAdminToken } = require('../middlewares/adminAuth.middleware');
const upload = require('../services/upload.service');

const BCRYPT_ROUNDS = 12;
let dummyHash = null;

const loginSchema = z.object({
  login: z.string().trim().min(1).max(64),
  password: z.string().min(1).max(200),
});

function toPublicAdmin(admin) {
  return { id: admin.id, login: admin.login, role: admin.role, last_login_at: admin.last_login_at };
}

function features() {
  return { translate: Boolean(config.ai.apiKey), uploads: upload.isConfigured() };
}

async function login(req, res) {
  const { login: loginName, password } = loginSchema.parse(req.body);
  const admin = await Admin.scope('withPassword').findOne({ where: { login: loginName } });

  dummyHash ??= await bcrypt.hash('floris-dummy-password', BCRYPT_ROUNDS);
  const valid = await bcrypt.compare(password, admin?.password_hash ?? dummyHash);
  if (!admin || !valid || !admin.is_active) {
    throw new AppError('INVALID_CREDENTIALS', "Login yoki parol noto'g'ri", 401);
  }

  const { token, expiresAt } = signAdminToken(admin);
  await admin.update({ last_login_at: new Date() });
  res.json({ token, expires_at: expiresAt, admin: toPublicAdmin(admin), features: features() });
}

async function me(req, res) {
  res.json({ admin: toPublicAdmin(req.admin), features: features() });
}

module.exports = { login, me };
