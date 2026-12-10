'use strict';

/**
 * [Yangi fayl] Mini App profili: GET/PATCH /api/app/me.
 * Alohida fayl: startController bot (grammY ctx) uchun, bu esa Express handlerlari.
 * Til shu yerda o'zgartirilsa, bot ham shu tilga o'tadi (bitta users.language maydoni).
 */

const { z } = require('zod');
const { ENUMS } = require('../config/default');
const { phoneSchema } = require('./orderController');
const notifications = require('../services/notification.service');
const { runInBackground } = require('../utils/background');

const updateMeSchema = z
  .object({
    language: z.enum(ENUMS.LANGUAGES).optional(),
    market: z.enum(ENUMS.MARKETS).optional(),
    phone: phoneSchema.optional(),
  })
  .strict()
  .refine((body) => Object.keys(body).length > 0, { message: "O'zgartirish uchun maydon yo'q" });

function toPublicUser(user) {
  return {
    id: user.id,
    telegram_id: String(user.telegram_id),
    first_name: user.first_name,
    last_name: user.last_name,
    username: user.username,
    phone: user.phone,
    language: user.language,
    market: user.market,
  };
}

async function getMe(req, res) {
  res.json(toPublicUser(req.user));
}

async function updateMe(req, res) {
  const changes = updateMeSchema.parse(req.body);
  const languageChanged = changes.language !== undefined && changes.language !== req.user.language;
  await req.user.update(changes);
  // Botdagi buyruqlar va menyu tugmasi ham yangi tilga o'tadi (javobni kutdirmaydi)
  if (languageChanged) runInBackground(() => notifications.syncChatLanguage(req.user), 'chat tili');
  res.json(toPublicUser(req.user));
}

module.exports = { getMe, updateMe };
