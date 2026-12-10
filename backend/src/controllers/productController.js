'use strict';

/**
 * Mini App katalogi va admin mahsulot/kategoriya boshqaruvi, avto-tarjima.
 */

const { z } = require('zod');
const { ENUMS } = require('../config/default');
const catalog = require('../services/catalog.service');

const marketSchema = z.enum(ENUMS.MARKETS, { error: "Bozor noto'g'ri (KR yoki UZ)" });

const listQuerySchema = z.object({
  market: marketSchema,
  category: z.string().trim().min(1).max(80).optional(),
  brand: z.string().trim().min(1).max(120).optional(),
  q: z.string().trim().max(100).optional().transform((value) => value || undefined),
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

const productParamsSchema = z.object({ id: z.coerce.number().int().positive() });
const marketQuerySchema = z.object({ market: marketSchema });

async function listCategories(req, res) {
  res.json({ categories: await catalog.listCategories() });
}

async function listBrands(req, res) {
  res.json({ brands: await catalog.listBrands() });
}

async function listProducts(req, res) {
  res.json(await catalog.listProducts(listQuerySchema.parse(req.query)));
}

async function getProduct(req, res) {
  const { id } = productParamsSchema.parse(req.params);
  const { market } = marketQuerySchema.parse(req.query);
  res.json(await catalog.getProduct(id, market));
}

/* ================================== ADMIN ================================== */

const { AppError } = require('../middlewares/error.middleware');
const translator = require('../services/translate.service');

/** { uz, ru, en }: bo'sh tarjimalar saqlanmaydi (Mini App "uz" ga qaytadi). */
const localizedSchema = (maxLength, { requireUz }) =>
  z
    .object({
      uz: requireUz ? z.string().trim().min(1, "O'zbekcha matn majburiy").max(maxLength) : z.string().trim().max(maxLength).optional(),
      ru: z.string().trim().max(maxLength).optional(),
      en: z.string().trim().max(maxLength).optional(),
    })
    .strict()
    .transform((value) => Object.fromEntries(Object.entries(value).filter(([, text]) => text)));

const productFields = {
  name: localizedSchema(200, { requireUz: true }),
  description: localizedSchema(5000, { requireUz: false }),
  brand: z.string().trim().min(1, 'Brend majburiy').max(120),
  category_id: z.number().int().positive().nullable(),
  price_krw: z.number().int().min(0).max(100_000_000),
  weight_g: z.number().int().min(0).max(100_000),
  stock: z.number().int().min(0).max(100_000),
  price_mode: z.enum(ENUMS.PRICE_MODES),
  manual_price_uzs: z.number().int().min(0).max(2_000_000_000).nullable(),
  is_active: z.boolean(),
};

const manualPriceRule = (body, ctx) => {
  if (body.price_mode === 'manual' && (body.manual_price_uzs === null || body.manual_price_uzs === undefined)) {
    ctx.addIssue({ code: 'custom', path: ['manual_price_uzs'], message: "Qo'lda narx rejimida UZS narx majburiy" });
  }
};

const createProductSchema = z
  .object({
    ...productFields,
    description: productFields.description.default({}),
    category_id: productFields.category_id.default(null),
    stock: productFields.stock.default(0),
    price_mode: productFields.price_mode.default('auto'),
    manual_price_uzs: productFields.manual_price_uzs.default(null),
    is_active: productFields.is_active.default(true),
  })
  .strict()
  .superRefine(manualPriceRule);

const updateProductSchema = z
  .object(Object.fromEntries(Object.entries(productFields).map(([key, schema]) => [key, schema.optional()])))
  .strict()
  .refine((body) => Object.keys(body).length > 0, { message: "O'zgartirish uchun maydon yo'q" })
  .superRefine(manualPriceRule);

const adminProductListSchema = z.object({
  q: z.string().trim().max(100).optional().transform((value) => value || undefined),
  category_id: z.coerce.number().int().positive().optional(),
  status: z.enum(['all', 'active', 'hidden', 'out_of_stock']).default('all'),
  page: z.coerce.number().int().min(1).max(10000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(50),
});

const imageParamsSchema = z.object({ id: z.coerce.number().int().positive(), imageId: z.coerce.number().int().positive() });

const categorySchema = z
  .object({
    name: localizedSchema(120, { requireUz: true }),
    slug: z
      .string()
      .trim()
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug faqat kichik lotin harflari, raqam va '-'")
      .max(80)
      .optional(),
    sort_order: z.number().int().min(0).max(10_000).optional(),
    is_active: z.boolean().optional(),
  })
  .strict();
const updateCategorySchema = categorySchema
  .partial()
  .refine((body) => Object.keys(body).length > 0, { message: "O'zgartirish uchun maydon yo'q" });

const translateSchema = z
  .object({
    name: z.string().trim().min(1, "O'zbekcha nomni kiriting").max(200),
    description: z.string().trim().max(5000).default(''),
  })
  .strict();

async function adminList(req, res) {
  res.json(await catalog.listProductsAdmin(adminProductListSchema.parse(req.query)));
}

async function adminGet(req, res) {
  const { id } = productParamsSchema.parse(req.params);
  res.json(await catalog.getProductAdmin(id));
}

async function adminCreate(req, res) {
  res.status(201).json(await catalog.createProduct(createProductSchema.parse(req.body)));
}

async function adminUpdate(req, res) {
  const { id } = productParamsSchema.parse(req.params);
  res.json(await catalog.updateProduct(id, updateProductSchema.parse(req.body)));
}

async function adminAddImages(req, res) {
  const { id } = productParamsSchema.parse(req.params);
  if (!req.files || req.files.length === 0) throw new AppError('IMAGES_REQUIRED', 'Rasm tanlanmagan', 400);
  res.json(await catalog.addProductImages(id, req.files));
}

async function adminMakeMainImage(req, res) {
  const { id, imageId } = imageParamsSchema.parse(req.params);
  res.json(await catalog.makeMainImage(id, imageId));
}

async function adminDeleteImage(req, res) {
  const { id, imageId } = imageParamsSchema.parse(req.params);
  res.json(await catalog.deleteProductImage(id, imageId));
}

async function adminListCategories(req, res) {
  res.json({ categories: await catalog.listCategoriesAdmin() });
}

async function adminCreateCategory(req, res) {
  res.status(201).json(await catalog.createCategory(categorySchema.parse(req.body)));
}

async function adminUpdateCategory(req, res) {
  const { id } = productParamsSchema.parse(req.params);
  res.json(await catalog.updateCategory(id, updateCategorySchema.parse(req.body)));
}

async function adminTranslate(req, res) {
  res.json(await translator.translateProductText(translateSchema.parse(req.body)));
}

module.exports = {
  marketSchema,
  listCategories,
  listBrands,
  listProducts,
  getProduct,
  adminList,
  adminGet,
  adminCreate,
  adminUpdate,
  adminAddImages,
  adminMakeMainImage,
  adminDeleteImage,
  adminListCategories,
  adminCreateCategory,
  adminUpdateCategory,
  adminTranslate,
};
