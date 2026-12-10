'use strict';

/**
 * [Yangi fayl] Mini App katalogi: kategoriyalar, brendlar, mahsulotlar ro'yxati va mahsulot sahifasi.
 * Narx har doim pricing.service orqali, so'ralgan bozor valyutasida hisoblanadi.
 * Matnlar (nom, tavsif) to'liq { uz, ru, en } holida qaytadi: frontend tilni o'zi tanlaydi.
 */

const { Op, fn, col } = require('sequelize');
const { ENUMS } = require('../config/default');
const logger = require('../utils/logger');
const { sequelize, Category, Product, ProductImage } = require('../models');
const pricing = require('./pricing.service');
const upload = require('./upload.service');
const { AppError } = require('../middlewares/error.middleware');

const escapeLike = (text) => text.replace(/[\\%_]/g, '\\$&');

const imagesInclude = {
  model: ProductImage,
  as: 'images',
  separate: true,
  order: [
    ['sort_order', 'ASC'],
    ['id', 'ASC'],
  ],
};

function toPublicCategory(category) {
  return { id: category.id, slug: category.slug, name: category.name };
}

/**
 * @param {import('sequelize').Model & Record<string, any>} product
 * @param {'KR'|'UZ'} market
 * @param {import('./pricing.service').PricingSettings} settings
 */
function toPublicProduct(product, market, settings) {
  return {
    id: product.id,
    name: product.name,
    description: product.description ?? {},
    brand: product.brand,
    category: product.category ? toPublicCategory(product.category) : null,
    images: (product.images ?? []).map((image) => image.url),
    price: pricing.getUnitPrice(product, market, settings),
    currency: ENUMS.MARKET_CURRENCY[market],
    stock: product.stock,
    in_stock: product.stock > 0,
    weight_g: product.weight_g,
  };
}

async function listCategories() {
  const categories = await Category.findAll({
    where: { is_active: true },
    order: [
      ['sort_order', 'ASC'],
      ['id', 'ASC'],
    ],
  });
  return categories.map(toPublicCategory);
}

async function listBrands() {
  const rows = await Product.findAll({
    attributes: [[fn('DISTINCT', col('brand')), 'brand']],
    where: { is_active: true },
    order: [['brand', 'ASC']],
    raw: true,
  });
  return rows.map((row) => row.brand);
}

/**
 * @param {{ market: 'KR'|'UZ', category?: string, brand?: string, q?: string, page: number, limit: number }} query
 */
async function listProducts({ market, category, brand, q, page, limit }) {
  const where = { is_active: true };
  if (brand) where.brand = brand;
  if (q) {
    const pattern = `%${escapeLike(q)}%`;
    where[Op.or] = [
      { name: { uz: { [Op.iLike]: pattern } } },
      { name: { ru: { [Op.iLike]: pattern } } },
      { name: { en: { [Op.iLike]: pattern } } },
      { brand: { [Op.iLike]: pattern } },
    ];
  }

  const categoryInclude = category
    ? { model: Category, as: 'category', where: { slug: category, is_active: true }, required: true }
    : { model: Category, as: 'category', required: false };

  const [settings, { rows, count }] = await Promise.all([
    pricing.loadPricingSettings(),
    Product.findAndCountAll({
      where,
      include: [categoryInclude, imagesInclude],
      // Mavjud mahsulotlar oldin, keyin eng yangilari
      order: [
        [sequelize.literal('("Product"."stock" = 0)'), 'ASC'],
        ['id', 'DESC'],
      ],
      limit,
      offset: (page - 1) * limit,
      distinct: true,
    }),
  ]);

  return {
    items: rows.map((product) => toPublicProduct(product, market, settings)),
    page,
    limit,
    total: count,
    has_more: page * limit < count,
  };
}

/**
 * @param {number} id
 * @param {'KR'|'UZ'} market
 */
async function getProduct(id, market) {
  const [settings, product] = await Promise.all([
    pricing.loadPricingSettings(),
    Product.findOne({
      where: { id, is_active: true },
      include: [{ model: Category, as: 'category', required: false }, imagesInclude],
    }),
  ]);
  if (!product) throw new AppError('PRODUCT_NOT_FOUND', 'Mahsulot topilmadi', 404);
  return toPublicProduct(product, market, settings);
}

/* ================================== ADMIN ================================== */

const MAX_IMAGES = 8;

function searchWhere(q) {
  const pattern = `%${escapeLike(q)}%`;
  return {
    [Op.or]: [
      { name: { uz: { [Op.iLike]: pattern } } },
      { name: { ru: { [Op.iLike]: pattern } } },
      { name: { en: { [Op.iLike]: pattern } } },
      { brand: { [Op.iLike]: pattern } },
    ],
  };
}

function toAdminProduct(product, settings) {
  let uzPrice = null;
  try {
    uzPrice = pricing.getUnitPrice(product, 'UZ', settings);
  } catch {
    uzPrice = null; // masalan, qo'lda narx rejimida narx kiritilmagan
  }
  return {
    id: product.id,
    name: product.name,
    description: product.description ?? {},
    brand: product.brand,
    category_id: product.category_id,
    category: product.category ? toPublicCategory(product.category) : null,
    price_krw: product.price_krw,
    weight_g: product.weight_g,
    stock: product.stock,
    price_mode: product.price_mode,
    manual_price_uzs: product.manual_price_uzs,
    uz_price: uzPrice,
    is_active: product.is_active,
    images: (product.images ?? []).map((image) => ({ id: image.id, url: image.url })),
    created_at: product.createdAt,
    updated_at: product.updatedAt,
  };
}

/**
 * @param {{ q?: string, category_id?: number, status: 'all'|'active'|'hidden'|'out_of_stock', page: number, limit: number }} filters
 */
async function listProductsAdmin({ q, category_id: categoryId, status, page, limit }) {
  const where = {};
  if (status === 'active') where.is_active = true;
  if (status === 'hidden') where.is_active = false;
  if (status === 'out_of_stock') where.stock = 0;
  if (categoryId) where.category_id = categoryId;
  if (q) Object.assign(where, searchWhere(q));

  const [settings, { rows, count }] = await Promise.all([
    pricing.loadPricingSettings(),
    Product.findAndCountAll({
      where,
      include: [{ model: Category, as: 'category', required: false }, imagesInclude],
      order: [['id', 'DESC']],
      limit,
      offset: (page - 1) * limit,
      distinct: true,
    }),
  ]);
  return { items: rows.map((product) => toAdminProduct(product, settings)), page, limit, total: count };
}

async function findProduct(id) {
  const product = await Product.findByPk(id, { include: [{ model: Category, as: 'category', required: false }, imagesInclude] });
  if (!product) throw new AppError('PRODUCT_NOT_FOUND', 'Mahsulot topilmadi', 404);
  return product;
}

async function getProductAdmin(id) {
  const [settings, product] = await Promise.all([pricing.loadPricingSettings(), findProduct(id)]);
  return toAdminProduct(product, settings);
}

async function assertCategory(categoryId) {
  if (categoryId === null || categoryId === undefined) return;
  if (!(await Category.findByPk(categoryId))) throw new AppError('CATEGORY_NOT_FOUND', 'Kategoriya topilmadi', 400);
}

async function createProduct(input) {
  await assertCategory(input.category_id);
  const product = await Product.create(input);
  return getProductAdmin(product.id);
}

async function updateProduct(id, patch) {
  const product = await findProduct(id);
  if ('category_id' in patch) await assertCategory(patch.category_id);
  await product.update(patch);
  return getProductAdmin(id);
}

/** Rasmlarni Cloudinary'ga yuklab, mahsulotga qo'shadi (tartib: mavjudlaridan keyin). */
async function addProductImages(id, files) {
  const product = await findProduct(id);
  const existing = product.images ?? [];
  if (existing.length + files.length > MAX_IMAGES) {
    throw new AppError('TOO_MANY_IMAGES', `Bitta mahsulotga ${MAX_IMAGES} tagacha rasm qo'shish mumkin`, 400);
  }
  let sortOrder = existing.reduce((max, image) => Math.max(max, image.sort_order), -1);
  for (const file of files) {
    const { publicId, url } = await upload.uploadProductImage(file);
    sortOrder += 1;
    await ProductImage.create({ product_id: id, url, public_id: publicId, sort_order: sortOrder });
  }
  return getProductAdmin(id);
}

/** Rasmni birinchi (asosiy) qiladi. */
async function makeMainImage(productId, imageId) {
  const image = await ProductImage.findOne({ where: { id: imageId, product_id: productId } });
  if (!image) throw new AppError('IMAGE_NOT_FOUND', 'Rasm topilmadi', 404);
  const min = await ProductImage.min('sort_order', { where: { product_id: productId } });
  await image.update({ sort_order: (min ?? 0) - 1 });
  return getProductAdmin(productId);
}

async function deleteProductImage(productId, imageId) {
  const image = await ProductImage.findOne({ where: { id: imageId, product_id: productId } });
  if (!image) throw new AppError('IMAGE_NOT_FOUND', 'Rasm topilmadi', 404);
  await image.destroy();
  // Cloudinary'dan o'chirish muvaffaqiyatsiz bo'lsa ham bazadagi yozuv o'chgan bo'ladi
  upload.deleteProductImage(image.public_id).catch((err) => logger.warn({ err: err.message, publicId: image.public_id }, "Cloudinary rasmini o'chirib bo'lmadi"));
  return getProductAdmin(productId);
}

/* ------------------------------- Kategoriyalar ------------------------------- */

/** "Teri parvarishi" -> "teri-parvarishi" (lotin harflari, raqam va '-'). */
function slugify(text) {
  return text
    .toLowerCase()
    .replace(/[ʻʼ'‘’`]/g, '')
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

async function listCategoriesAdmin() {
  const categories = await Category.findAll({
    attributes: {
      include: [[sequelize.literal('(SELECT COUNT(*)::int FROM products p WHERE p.category_id = "Category"."id")'), 'products_count']],
    },
    order: [
      ['sort_order', 'ASC'],
      ['id', 'ASC'],
    ],
  });
  return categories.map((category) => ({
    ...toPublicCategory(category),
    sort_order: category.sort_order,
    is_active: category.is_active,
    products_count: Number(category.get('products_count')),
  }));
}

async function createCategory({ name, slug, sort_order: sortOrder, is_active: isActive }) {
  const finalSlug = slug || slugify(name.uz);
  if (!finalSlug) throw new AppError('SLUG_REQUIRED', "Slug'ni lotin harflarida kiriting", 400);
  const category = await Category.create({ name, slug: finalSlug, sort_order: sortOrder ?? 0, is_active: isActive ?? true });
  return toPublicCategory(category);
}

async function updateCategory(id, patch) {
  const category = await Category.findByPk(id);
  if (!category) throw new AppError('CATEGORY_NOT_FOUND', 'Kategoriya topilmadi', 404);
  await category.update(patch);
  return { ...toPublicCategory(category), sort_order: category.sort_order, is_active: category.is_active };
}

module.exports = {
  listCategories,
  listBrands,
  listProducts,
  getProduct,
  toPublicProduct,
  slugify,
  listProductsAdmin,
  getProductAdmin,
  createProduct,
  updateProduct,
  addProductImages,
  makeMainImage,
  deleteProductImage,
  listCategoriesAdmin,
  createCategory,
  updateCategory,
};
