'use strict';

/**
 * Demo katalog: taqdimot va sinov uchun 5 ta mashhur K-beauty mahsuloti.
 * Rasmlar frontend'ning statik fayllari (frontend/public/images/products/), shuning uchun
 * Cloudinary'siz ham ko'rinadi. Manzil FRONTEND_URL dan olinadi.
 * Statik rasmlarning public_id si "static:" bilan boshlanadi (Cloudinary'dan o'chirilmaydi).
 */

const { config } = require('../../config/default');

const CATEGORIES = [
  { slug: 'skincare', sort_order: 1, name: { uz: 'Teri parvarishi', ru: 'Уход за кожей', en: 'Skincare' } },
  { slug: 'makeup', sort_order: 2, name: { uz: 'Makiyaj', ru: 'Макияж', en: 'Makeup' } },
  { slug: 'haircare', sort_order: 3, name: { uz: 'Soch parvarishi', ru: 'Уход за волосами', en: 'Haircare' } },
];

const PRODUCTS = [
  {
    category: 'skincare',
    brand: 'COSRX',
    name: {
      uz: 'Advanced Snail 96 Mucin Power essensiyasi, 100 ml',
      ru: 'Эссенция Advanced Snail 96 Mucin Power, 100 мл',
      en: 'Advanced Snail 96 Mucin Power Essence, 100 ml',
    },
    description: {
      uz: "Dunyo bo'ylab eng sevimli K-beauty mahsulotlaridan biri. Tarkibining 96% i shilliqqurt mutsini filtratidan iborat: terini chuqur namlaydi, tinchlantiradi va tiklanishiga yordam beradi.\n\nYengil, tez singadigan gel-tekstura yopishqoqlik qoldirmaydi. Teri silliq, elastik va tabiiy nurli ko'rinadi. Barcha teri turlariga, jumladan sezgir teriga ham mos.\n\nQanday ishlatiladi: tonerdan keyin 2-3 marta bosib, yuzga yengil tegizib singdiring. Ertalab va kechqurun.",
      ru: 'Один из самых любимых K-beauty продуктов в мире. 96% состава — фильтрат муцина улитки: глубоко увлажняет, успокаивает и помогает коже восстанавливаться.\n\nЛёгкая гелевая текстура быстро впитывается и не оставляет липкости. Кожа выглядит гладкой, упругой и естественно сияющей. Подходит для всех типов кожи, включая чувствительную.\n\nПрименение: после тоника нанесите 2–3 нажатия и вбейте лёгкими движениями. Утром и вечером.',
      en: "One of the world's most-loved K-beauty essentials. 96% snail secretion filtrate deeply hydrates, soothes and helps the skin recover.\n\nThe lightweight gel texture absorbs quickly with no sticky feel, leaving skin smooth, supple and naturally radiant. Suitable for all skin types, including sensitive skin.\n\nHow to use: after toner, apply 2–3 pumps and gently pat into the skin. Morning and evening.",
    },
    price_krw: 21000,
    weight_g: 180,
    stock: 15,
    price_mode: 'auto',
    images: ['cosrx-snail-96-1.jpg'],
  },
  {
    category: 'skincare',
    brand: 'Beauty of Joseon',
    name: {
      uz: 'Relief Sun quyoshdan himoya kremi: guruch + probiotiklar SPF50+ PA++++, 50 ml',
      ru: 'Солнцезащитный крем Relief Sun: рис + пробиотики SPF50+ PA++++, 50 мл',
      en: 'Relief Sun: Rice + Probiotics SPF50+ PA++++, 50 ml',
    },
    description: {
      uz: "Koreyaning eng mashhur quyosh kremlaridan biri. Kuchli himoya (SPF50+ PA++++) kremsimon, namlovchi teksturada.\n\nTarkibida 30% guruch ekstrakti va fermentlangan don probiotiklari bor: terini namlaydi va tinchlantiradi. Oq iz qoldirmaydi, yog'li yaltiroqlik bermaydi, makiyaj ostiga qulay.\n\nQanday ishlatiladi: ertalabki parvarishning oxirgi qadami sifatida yuz va bo'yinga yetarli miqdorda surting. Quyoshda bo'lsangiz har 2-3 soatda yangilang.",
      ru: 'Один из самых популярных корейских солнцезащитных кремов. Высокая защита SPF50+ PA++++ в кремовой увлажняющей текстуре.\n\nВ составе 30% экстракта риса и пробиотики из ферментированных злаков: увлажняют и успокаивают кожу. Не оставляет белых следов и жирного блеска, хорошо ложится под макияж.\n\nПрименение: последним шагом утреннего ухода нанесите достаточное количество на лицо и шею. На солнце обновляйте каждые 2–3 часа.',
      en: "One of Korea's most popular sunscreens: high SPF50+ PA++++ protection in a creamy, moisturising texture.\n\n30% rice extract and grain-fermented probiotics hydrate and calm the skin. No white cast, no greasy shine, and it sits comfortably under makeup.\n\nHow to use: apply generously to face and neck as the last step of your morning routine. Reapply every 2–3 hours in the sun.",
    },
    price_krw: 18000,
    weight_g: 90,
    stock: 30,
    price_mode: 'auto',
    images: ['boj-relief-sun-1.jpg', 'boj-relief-sun-2.jpg', 'boj-relief-sun-3.jpg'],
  },
  {
    category: 'skincare',
    brand: 'Laneige',
    name: {
      uz: 'Lip Sleeping Mask lab uchun tungi niqob, Berry',
      ru: 'Ночная маска для губ Lip Sleeping Mask, Berry',
      en: 'Lip Sleeping Mask, Berry',
    },
    description: {
      uz: "Laneige'ning afsonaviy tungi lab niqobi — mevali Berry ta'mi va xushbo'yligi bilan.\n\nBerry Fruit Complex, C vitamini va kokos moyi tun davomida lablarni chuqur oziqlantiradi va namlaydi. Ertalab lablar yumshoq, silliq va to'yingan ko'rinadi.\n\nQanday ishlatiladi: uxlashdan oldin lablarga qalin qavat surting. Ertalab qoldig'ini yumshoq artib oling.",
      ru: 'Легендарная ночная маска для губ Laneige с фруктовым вкусом и ароматом Berry.\n\nBerry Fruit Complex, витамин C и кокосовое масло за ночь глубоко питают и увлажняют губы. Утром губы мягкие, гладкие и ухоженные.\n\nПрименение: перед сном нанесите на губы толстый слой. Утром мягко удалите остатки.',
      en: "Laneige's iconic overnight lip mask in the fruity Berry flavour and scent.\n\nBerry Fruit Complex, vitamin C and coconut oil deeply nourish and moisturise the lips overnight, so you wake up to soft, smooth, cared-for lips.\n\nHow to use: apply a generous layer before bed and gently wipe off any excess in the morning.",
    },
    price_krw: 24000,
    weight_g: 50,
    stock: 8,
    price_mode: 'manual',
    manual_price_uzs: 275000,
    images: ['laneige-lip-sleeping-mask-berry-1.jpg'],
  },
  {
    category: 'makeup',
    brand: 'rom&nd',
    name: {
      uz: 'The Juicy Lasting Tint lab tinti',
      ru: 'Тинт для губ The Juicy Lasting Tint',
      en: 'The Juicy Lasting Tint',
    },
    description: {
      uz: "Koreyada eng ko'p sotiladigan lab tintlaridan biri: shirali, shishadek yaltiroq va uzoq saqlanadigan rang.\n\nYengil tekstura yopishmaydi, lablarni to'liqroq va suvli ko'rsatadi. Mevalardan ilhomlangan tabiiy ranglar kundalik obraz uchun ham, kechki obraz uchun ham mos.\n\nQanday ishlatiladi: lablarning o'rtasidan boshlab surting va qatlam qo'shib rang kuchini xohlaganingizcha sozlang.",
      ru: 'Один из самых продаваемых тинтов в Корее: сочный стеклянный блеск и стойкий цвет.\n\nЛёгкая текстура не липнет, губы выглядят более пухлыми и сочными. Натуральные фруктовые оттенки подходят и для дневного, и для вечернего образа.\n\nПрименение: наносите от центра губ и регулируйте насыщенность слоями.',
      en: "One of Korea's best-selling lip tints: juicy, glass-like shine with long-lasting colour.\n\nThe lightweight, non-sticky texture makes lips look fuller and plumper. Natural fruit-inspired shades work for both everyday and evening looks.\n\nHow to use: apply from the centre of the lips and build up layers to your preferred intensity.",
    },
    price_krw: 13000,
    weight_g: 30,
    stock: 0, // katalogda "Tugagan" ko'rinishini ko'rsatish uchun
    price_mode: 'auto',
    images: ['romand-juicy-lasting-tint-1.jpg', 'romand-juicy-lasting-tint-2.jpg', 'romand-juicy-lasting-tint-3.jpg'],
  },
  {
    category: 'haircare',
    brand: 'Mise en Scène',
    name: {
      uz: 'Perfect Serum Original soch serumi, 80 ml',
      ru: 'Сыворотка для волос Perfect Serum Original, 80 мл',
      en: 'Perfect Serum Original Hair Serum, 80 ml',
    },
    description: {
      uz: "Koreyaning eng mashhur yuvilmaydigan soch serumi. Quruq va shikastlangan sochlarni tiklaydi, yumshoqlik va yaltiroqlik beradi.\n\nArgan moyi va oziqlantiruvchi komponentlar soch uchlarini parvarish qiladi, chigallashishni kamaytiradi va sochni og'irlashtirmaydi. Yoqimli gulli-mevali hidga ega.\n\nQanday ishlatiladi: sochiq bilan quritilgan yoki quruq sochning uchlariga 1-2 marta bosib surting. Bosh terisiga tegizmang.",
      ru: 'Самая популярная корейская несмываемая сыворотка для волос. Восстанавливает сухие и повреждённые волосы, придаёт мягкость и блеск.\n\nАргановое масло и питательные компоненты ухаживают за кончиками, уменьшают спутывание и не утяжеляют волосы. Приятный цветочно-фруктовый аромат.\n\nПрименение: нанесите 1–2 нажатия на кончики подсушенных полотенцем или сухих волос. Избегайте кожи головы.',
      en: "Korea's best-known leave-in hair serum. It revives dry, damaged hair and leaves it soft and glossy.\n\nArgan oil and nourishing ingredients care for the ends and reduce tangling without weighing hair down, with a pleasant floral-fruity scent.\n\nHow to use: apply 1–2 pumps to the ends of towel-dried or dry hair, avoiding the scalp.",
    },
    price_krw: 15000,
    weight_g: 120,
    stock: 20,
    price_mode: 'auto',
    images: ['mise-perfect-serum-1.jpg'],
  },
];

const imageUrl = (file) => `${config.urls.frontend}/images/products/${file}`;
const imagePublicId = (file) => `static:images/products/${file}`;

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

      const [rows] = await queryInterface.sequelize.query('SELECT id, slug FROM categories WHERE slug IN (:slugs)', {
        replacements: { slugs: CATEGORIES.map((c) => c.slug) },
        transaction,
      });
      const categoryIdBySlug = Object.fromEntries(rows.map((row) => [row.slug, row.id]));

      const now = new Date();
      for (const { category, images, ...product } of PRODUCTS) {
        const [[created]] = await queryInterface.sequelize.query(
          `INSERT INTO products (category_id, name, brand, description, price_krw, weight_g, stock, price_mode, manual_price_uzs, is_active, created_at, updated_at)
           VALUES (:category_id, CAST(:name AS JSONB), :brand, CAST(:description AS JSONB), :price_krw, :weight_g, :stock, :price_mode, :manual_price_uzs, TRUE, :now, :now)
           RETURNING id`,
          {
            replacements: {
              ...product,
              category_id: categoryIdBySlug[category],
              name: JSON.stringify(product.name),
              description: JSON.stringify(product.description),
              manual_price_uzs: product.manual_price_uzs ?? null,
              now,
            },
            transaction,
          }
        );
        await queryInterface.bulkInsert(
          'product_images',
          images.map((file, index) => ({
            product_id: created.id,
            url: imageUrl(file),
            public_id: imagePublicId(file),
            sort_order: index,
            created_at: now,
            updated_at: now,
          })),
          { transaction }
        );
      }
    });
  },

  async down(queryInterface) {
    await queryInterface.sequelize.transaction(async (transaction) => {
      // Faqat demo mahsulotlar (brend + o'zbekcha nom juftligi bo'yicha) o'chiriladi; rasmlari CASCADE bilan
      for (const product of PRODUCTS) {
        await queryInterface.sequelize.query(`DELETE FROM products WHERE brand = :brand AND name->>'uz' = :name`, {
          replacements: { brand: product.brand, name: product.name.uz },
          transaction,
        });
      }
      await queryInterface.sequelize.query(
        `DELETE FROM categories c WHERE c.slug IN (:slugs)
           AND NOT EXISTS (SELECT 1 FROM products p WHERE p.category_id = c.id)`,
        { replacements: { slugs: CATEGORIES.map((c) => c.slug) }, transaction }
      );
    });
  },

  // Mavjud bazadagi demo mahsulotlarni yangilash uchun (bir martalik skriptlar)
  PRODUCTS,
  imageUrl,
  imagePublicId,
};
