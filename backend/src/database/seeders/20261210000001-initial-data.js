'use strict';

/**
 * Boshlang'ich ma'lumotlar: standart sozlamalar va birinchi owner akkaunti.
 * Seed `sequelize_data` jadvalida qayd etiladi va ikki marta ishlamaydi
 * (qayta chaqirilsa "Migration is not pending" deyiladi). ON CONFLICT ham mavjud qiymatlarni saqlaydi.
 * Qiymatlar namuna: owner ularni admin paneldagi "Sozlamalar" bo'limida o'zgartiradi.
 */

const bcrypt = require('bcryptjs');
const { config, SETTING_KEYS } = require('../../config/default');

const BCRYPT_ROUNDS = 12;

const emptyRequisites = { bank: '', card_number: '', holder: '', note: '' };

const DEFAULT_SETTINGS = {
  [SETTING_KEYS.FX_KRW_UZS]: 90000, // 1 KRW = 9.0000 UZS
  [SETTING_KEYS.CARGO_1KG_UZS]: 120000, // 1 kg kargo = 120 000 so'm
  [SETTING_KEYS.MARKUP_PCT]: 1000, // 10.00 %
  [SETTING_KEYS.TEKPE_FEE_KRW]: 3500, // 택배 narxi
  [SETTING_KEYS.TEKPE_FREE_THRESHOLD_KRW]: 50000, // shundan oshsa 택배 bepul
  [SETTING_KEYS.REQUISITES_KR]: emptyRequisites,
  [SETTING_KEYS.REQUISITES_UZ]: emptyRequisites,
  [SETTING_KEYS.ADMIN_TELEGRAM_IDS]: [...config.seed.adminTelegramIds],
};

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    const { adminLogin, adminPassword } = config.seed;
    if (!adminLogin || !adminPassword) {
      throw new Error(".env faylida ADMIN_LOGIN va ADMIN_PASSWORD bo'lishi kerak (birinchi owner uchun)");
    }

    await queryInterface.sequelize.transaction(async (transaction) => {
      for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
        await queryInterface.sequelize.query(
          `INSERT INTO settings (key, value, created_at, updated_at)
           VALUES (:key, CAST(:value AS JSONB), NOW(), NOW())
           ON CONFLICT (key) DO NOTHING`,
          { replacements: { key, value: JSON.stringify(value) }, transaction }
        );
      }

      const passwordHash = await bcrypt.hash(adminPassword, BCRYPT_ROUNDS);
      await queryInterface.sequelize.query(
        `INSERT INTO admins (login, password_hash, role, is_active, created_at, updated_at)
         VALUES (:login, :passwordHash, 'owner', TRUE, NOW(), NOW())
         ON CONFLICT (login) DO NOTHING`,
        { replacements: { login: adminLogin, passwordHash }, transaction }
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.bulkDelete('settings', { key: Object.keys(DEFAULT_SETTINGS) });
    if (config.seed.adminLogin) {
      await queryInterface.bulkDelete('admins', { login: config.seed.adminLogin, role: 'owner' });
    }
  },
};
