'use strict';

/**
 * Barcha bot handlerlari bitta joyda. Bot faqat shaxsiy chatlarda ishlaydi.
 */

const { botUserMiddleware } = require('../middlewares/auth.middleware');
const { CALLBACK_PATTERNS } = require('../utils/keyboards');
const start = require('../controllers/startController');

/**
 * @param {import('grammy').Composer<import('grammy').Context>} composer
 */
function registerBotRoutes(composer) {
  const chat = composer.chatType('private');

  chat.use(botUserMiddleware());

  chat.command('start', start.handleStart);
  chat.command('language', start.handleLanguageCommand);
  chat.command('market', start.handleMarketCommand);

  chat.callbackQuery(CALLBACK_PATTERNS.language, start.handleLanguageSelected);
  chat.callbackQuery(CALLBACK_PATTERNS.market, start.handleMarketSelected);
  chat.callbackQuery(CALLBACK_PATTERNS.menu, start.handleMenuButton);
  chat.on('callback_query:data', start.handleUnknownCallback);

  chat.on('message', start.handleOtherMessage);
}

module.exports = { registerBotRoutes };
