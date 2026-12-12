'use strict';

/**
 * Cloudinary: fayllar server diskiga yozilmaydi, xotiradagi buffer to'g'ridan-to'g'ri yuklanadi.
 *  - To'lov cheklari: type 'authenticated' (ommaviy URL orqali ochilmaydi).
 *    Faqat admin uchun qisqa muddatli imzolangan havola yaratiladi.
 *  - Mahsulot rasmlari: ommaviy (5-bosqichda ishlatiladi).
 */

const crypto = require('node:crypto');
const { config } = require('../config/default');
const { AppError } = require('../middlewares/error.middleware');

const RECEIPT_FOLDER = 'floris/receipts';
const PRODUCT_FOLDER = 'floris/products';
const RECEIPT_URL_TTL_SEC = 5 * 60;

const RECEIPT_MIME_TYPES = Object.freeze([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'application/pdf',
]);
const IMAGE_MIME_TYPES = Object.freeze(['image/jpeg', 'image/png', 'image/webp']);
// Vercel funksiyasiga so'rov 4.5 MB dan oshmaydi; frontend rasmlarni yuklashdan oldin siqadi
const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;

let configured = false;

function isConfigured() {
  const { cloudName, apiKey, apiSecret } = config.cloudinary;
  return Boolean(cloudName && apiKey && apiSecret);
}

/** Cloudinary SDK birinchi yuklashda olinadi (server ishga tushishini sekinlatmaydi). */
let cloudinary = null;

function client() {
  if (!isConfigured()) {
    throw new AppError('UPLOAD_NOT_CONFIGURED', 'Fayl yuklash hali sozlanmagan', 503);
  }
  if (!configured) {
    cloudinary = require('cloudinary').v2;
    cloudinary.config({
      cloud_name: config.cloudinary.cloudName,
      api_key: config.cloudinary.apiKey,
      api_secret: config.cloudinary.apiSecret,
      secure: true,
    });
    configured = true;
  }
  return cloudinary;
}

/**
 * @param {Buffer} buffer
 * @param {object} options Cloudinary upload parametrlari
 * @returns {Promise<{ public_id: string, format?: string, secure_url: string }>}
 */
function uploadBuffer(buffer, options) {
  const api = client();
  return new Promise((resolve, reject) => {
    const stream = api.uploader.upload_stream(options, (error, result) => {
      if (error || !result) {
        reject(new AppError('UPLOAD_FAILED', "Faylni yuklab bo'lmadi, qayta urinib ko'ring", 502));
        return;
      }
      resolve(result);
    });
    stream.end(buffer);
  });
}

/**
 * To'lov chekini yopiq (authenticated) holda yuklaydi.
 * @param {{ buffer: Buffer, mimetype: string }} file
 * @param {{ orderId: number }} meta
 */
async function uploadReceipt(file, { orderId }) {
  const result = await uploadBuffer(file.buffer, {
    folder: RECEIPT_FOLDER,
    public_id: `order-${orderId}-${crypto.randomUUID()}`,
    type: 'authenticated',
    resource_type: 'image', // Cloudinary PDF'ni ham image sifatida saqlaydi
    overwrite: false,
  });
  return { publicId: result.public_id, format: result.format ?? null };
}

/**
 * Admin uchun chekni ko'rish havolasi (5 daqiqa amal qiladi).
 * @param {string} publicId
 * @param {string|null} format
 */
function getReceiptUrl(publicId, format) {
  const api = client();
  return api.utils.private_download_url(publicId, format || 'jpg', {
    type: 'authenticated',
    resource_type: 'image',
    expires_at: Math.floor(Date.now() / 1000) + RECEIPT_URL_TTL_SEC,
  });
}

/**
 * Mahsulot rasmini ommaviy yuklaydi.
 * @param {{ buffer: Buffer }} file
 */
async function uploadProductImage(file) {
  const result = await uploadBuffer(file.buffer, {
    folder: PRODUCT_FOLDER,
    resource_type: 'image',
    transformation: [{ width: 1200, height: 1200, crop: 'limit', quality: 'auto', fetch_format: 'auto' }],
  });
  return { publicId: result.public_id, url: result.secure_url };
}

/** Frontend bilan birga tarqatiladigan statik rasmlar (demo katalog) Cloudinary'da emas. */
const STATIC_IMAGE_PREFIX = 'static:';

async function deleteProductImage(publicId) {
  if (publicId.startsWith(STATIC_IMAGE_PREFIX)) return;
  await client().uploader.destroy(publicId, { resource_type: 'image' });
}

module.exports = {
  RECEIPT_MIME_TYPES,
  IMAGE_MIME_TYPES,
  MAX_UPLOAD_BYTES,
  isConfigured,
  uploadReceipt,
  getReceiptUrl,
  uploadProductImage,
  deleteProductImage,
};
