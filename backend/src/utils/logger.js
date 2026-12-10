'use strict';

const pino = require('pino');
const { config } = require('../config/default');

function canUsePretty() {
  if (config.env !== 'development') return false;
  try {
    require.resolve('pino-pretty');
    return true;
  } catch {
    return false;
  }
}

const logger = pino({
  level: config.logLevel,
  redact: {
    paths: [
      'req.headers.authorization',
      'req.headers["x-telegram-bot-api-secret-token"]',
      '*.password',
      '*.password_hash',
      '*.token',
      '*.initData',
    ],
    censor: '[REDACTED]',
  },
  transport: canUsePretty()
    ? { target: 'pino-pretty', options: { colorize: true, translateTime: 'SYS:HH:MM:ss' } }
    : undefined,
});

module.exports = logger;
