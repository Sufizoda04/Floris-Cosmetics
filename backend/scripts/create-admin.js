'use strict';

/**
 * [Yangi fayl] Admin akkauntlarini boshqarish (admin panelda xodim qo'shish oynasi yo'q).
 *
 *   Yaratish yoki parolni yangilash (parol buyruq tarixiga tushmasligi uchun env orqali):
 *     PowerShell:  $env:NEW_ADMIN_PASSWORD='kuchli-parol'; npm run admin:create -- ali staff
 *     bash:        NEW_ADMIN_PASSWORD='kuchli-parol' npm run admin:create -- ali staff
 *   O'chirish (kira olmaydi, tarix saqlanadi):
 *     npm run admin:create -- ali disable
 *
 * Rollar: owner (hammasi), staff (buyurtma, reys, mahsulot; tushum va sozlamalarsiz).
 */

const bcrypt = require('bcryptjs');
const { ENUMS } = require('../src/config/default');
const { sequelize, Admin } = require('../src/models');

const BCRYPT_ROUNDS = 12;
const LOGIN_PATTERN = /^[a-zA-Z0-9_.-]{3,64}$/;

async function main() {
  const [login, action = 'staff'] = process.argv.slice(2);
  if (!login || !LOGIN_PATTERN.test(login)) {
    throw new Error("Foydalanish: npm run admin:create -- <login> [owner|staff|disable]  (login: 3-64 belgi, harf/raqam/_ . -)");
  }

  if (action === 'disable') {
    const [affected] = await Admin.update({ is_active: false }, { where: { login } });
    if (affected === 0) throw new Error(`"${login}" topilmadi`);
    console.log(`O'chirildi: ${login}`);
    return;
  }

  if (!ENUMS.ADMIN_ROLES.includes(action)) throw new Error(`Rol noto'g'ri: ${action} (owner yoki staff)`);
  const password = process.env.NEW_ADMIN_PASSWORD;
  if (!password || password.length < 10) throw new Error("NEW_ADMIN_PASSWORD kamida 10 belgi bo'lishi kerak");

  const passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
  const existing = await Admin.findOne({ where: { login } });
  if (existing) {
    await existing.update({ password_hash: passwordHash, role: action, is_active: true });
    console.log(`Yangilandi: ${login} (${action}), parol almashtirildi`);
  } else {
    await Admin.create({ login, password_hash: passwordHash, role: action });
    console.log(`Yaratildi: ${login} (${action})`);
  }
}

main()
  .catch((err) => {
    console.error(`Xatolik: ${err.message}`);
    process.exitCode = 1;
  })
  .finally(() => sequelize.close());
