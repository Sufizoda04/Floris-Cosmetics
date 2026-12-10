'use strict';

/**
 * Demo katalog: lokal ishlab chiqish va sinov uchun. Production'da ishlatilmaydi.
 * Rasmlar yo'q: ular Cloudinary orqali admin paneldan qo'shiladi.
 */

const CATEGORIES = [
  { slug: 'skincare', sort_order: 1, name: { uz: 'Teri parvarishi', ru: 'Уход за кожей', en: 'Skincare' } },
  { slug: 'makeup', sort_order: 2, name: { uz: 'Makiyaj', ru: 'Макияж', en: 'Makeup' } },
  { slug: 'haircare', sort_order: 3, name: { uz: 'Soch parvarishi', ru: 'Уход за волосами', en: 'Haircare' } },
];


const PRODUCTS = [
  {
    category: 'skincare',
    brand: 'COSRX',
    name: { uz: 'Snail 96 Mucin essensiyasi', ru: 'Эссенция Snail 96 Mucin', en: 'Snail 96 Mucin Essence' },
    description: {
      uz: "Shilliqqurt mutsini bilan namlovchi essensiya. Terini tiklaydi va yumshatadi.",
      ru: 'Увлажняющая эссенция с муцином улитки.',
      en: 'Hydrating essence with snail mucin.',
    },
    price_krw: 21000,
    weight_g: 180,
    stock: 15,
    price_mode: 'auto',
  },
  {
    category: 'skincare',
    brand: 'Beauty of Joseon',
    name: { uz: 'Guruch va probiotik quyosh kremi SPF50+', ru: 'Солнцезащитный крем SPF50+', en: 'Rice + Probiotics Sunscreen SPF50+' },
    description: { uz: "Yengil, oq iz qoldirmaydigan quyoshdan himoya kremi." },
    price_krw: 18000,
    weight_g: 90,
    stock: 30,
    price_mode: 'auto',
  },
  {
    category: 'skincare',
    brand: 'Laneige',
    name: { uz: 'Lab uchun tungi niqob', ru: 'Ночная маска для губ', en: 'Lip Sleeping Mask' },
    description: { uz: "Lablarni tun davomida namlaydi." },
    price_krw: 24000,
    weight_g: 50,
    stock: 8,
    price_mode: 'manual',
    manual_price_uzs: 275000,
  },
  {
    category: 'makeup',
    brand: 'rom&nd',
    name: { uz: 'Juicy Lasting tint', ru: 'Тинт Juicy Lasting', en: 'Juicy Lasting Tint' },
    description: { uz: "Uzoq saqlanadigan yorqin lab tinti." },
    price_krw: 13000,
    weight_g: 30,
    stock: 0, // katalogda "Tugagan" ko'rinishini tekshirish uchun
    price_mode: 'auto',
  },
  {
    category: 'haircare',
    brand: 'Mise en Scène',
    name: { uz: 'Perfect Serum soch moyi', ru: 'Масло для волос Perfect Serum', en: 'Perfect Serum Hair Oil' },
    description: { uz: "Quruq va shikastlangan sochlar uchun moy." },
    price_krw: 15000,
    weight_g: 120,
    stock: 20,
    price_mode: 'auto',
  },
];

/** @type {import('sequelize-cli').Migration} */
module.exports = {
  async up(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      for (const category of CATEGORIES) {
        await queryInterface.sequelize.query(
          `INSERT INTO categories (name, slug, sort_order, is_active, created_at, updated_at)
           VALUES (CAST(:name AS JSONB), :slug, :sort_order, TRUE, NOW(), NOW())
           ON CONFLICT (slug) DO NOTHING`,
          { replacements: { ...category, name: JSON.stringify(category.name) }, transaction }
        );
      }

      const [rows] = await queryInterface.sequelize.query(
        'SELECT id, slug FROM categories WHERE slug IN (:slugs)',
        { replacements: { slugs: CATEGORIES.map((c) => c.slug) }, transaction }
      );
      const categoryIdBySlug = Object.fromEntries(rows.map((row) => [row.slug, row.id]));

      const now = new Date();
      await queryInterface.bulkInsert(
        'products',
        PRODUCTS.map(({ category, ...product }) => ({
          ...product,
          category_id: categoryIdBySlug[category],
          name: JSON.stringify(product.name),
          description: JSON.stringify(product.description),
          manual_price_uzs: product.manual_price_uzs ?? null,
          is_active: true,
          created_at: now,
          updated_at: now,
        })),
        { transaction }
      );
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      // Faqat demo mahsulotlar (brend + o'zbekcha nom juftligi bo'yicha) o'chiriladi
      for (const product of PRODUCTS) {
        await queryInterface.sequelize.query(
          `DELETE FROM products WHERE brand = :brand AND name->>'uz' = :name`,
          { replacements: { brand: product.brand, name: product.name.uz }, transaction }
        );
      }
      await queryInterface.sequelize.query(
        `DELETE FROM categories c WHERE c.slug IN (:slugs)
           AND NOT EXISTS (SELECT 1 FROM products p WHERE p.category_id = c.id)`,
        { replacements: { slugs: CATEGORIES.map((c) => c.slug) }, transaction }
      );
    });
  },
};
