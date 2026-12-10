'use strict';

/**
 * uz.json dagi har bir kalit ru.json va en.json da ham borligini (va aksincha) tekshiradi.
 * Placeholder'lar ({orderNumber} va h.k.) ham har tilda bir xil bo'lishi shart.
 * Frontend locale'lari (frontend/src/locales) paydo bo'lganda ular ham avtomatik tekshiriladi.
 */

const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const LANGUAGES = ['uz', 'ru', 'en'];
const BASE = 'uz';

const LOCALE_DIRS = [
  { name: 'backend', dir: path.resolve(__dirname, '../src/locales') },
  { name: 'frontend', dir: path.resolve(__dirname, '../../frontend/src/locales') },
].filter(({ dir }) => fs.existsSync(dir));

function flatten(node, prefix = '', out = {}) {
  for (const [key, value] of Object.entries(node)) {
    const fullKey = prefix ? `${prefix}.${key}` : key;
    if (value !== null && typeof value === 'object' && !Array.isArray(value)) flatten(value, fullKey, out);
    else out[fullKey] = value;
  }
  return out;
}

const placeholders = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

for (const { name, dir } of LOCALE_DIRS) {
  describe(`${name} locale fayllari`, () => {
    const files = Object.fromEntries(
      LANGUAGES.map((lang) => [lang, flatten(JSON.parse(fs.readFileSync(path.join(dir, `${lang}.json`), 'utf8')))])
    );
    const baseKeys = Object.keys(files[BASE]);

    test(`${BASE}.json bo'sh emas`, () => {
      assert.ok(baseKeys.length > 0);
    });

    for (const lang of LANGUAGES.filter((l) => l !== BASE)) {
      test(`${lang}.json: ${BASE}.json dagi barcha kalitlar bor, ortiqcha kalit yo'q`, () => {
        const keys = Object.keys(files[lang]);
        const missing = baseKeys.filter((key) => !(key in files[lang]));
        const extra = keys.filter((key) => !(key in files[BASE]));
        assert.deepEqual(missing, [], `${lang}.json da yetishmayapti: ${missing.join(', ')}`);
        assert.deepEqual(extra, [], `${lang}.json da ortiqcha: ${extra.join(', ')}`);
      });

      test(`${lang}.json: placeholder'lar ${BASE}.json bilan bir xil`, () => {
        for (const key of baseKeys) {
          if (typeof files[lang][key] !== 'string') continue;
          assert.deepEqual(placeholders(files[lang][key]), placeholders(files[BASE][key]), `kalit: ${key}`);
        }
      });
    }

    test("barcha qiymatlar bo'sh bo'lmagan satr", () => {
      for (const lang of LANGUAGES) {
        for (const [key, value] of Object.entries(files[lang])) {
          assert.equal(typeof value, 'string', `${lang}:${key}`);
          assert.ok(value.length > 0, `${lang}:${key} bo'sh`);
        }
      }
    });
  });
}

/* ------------- Frontend kodidagi statik kalitlar lug'atda borligini tekshirish ------------- */

const FRONTEND_SRC = path.resolve(__dirname, '../../frontend/src');

function sourceFiles(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.(ts|tsx)$/.test(entry.name) ? [full] : [];
  });
}

function usedKeys(pattern) {
  const keys = new Map();
  for (const file of sourceFiles(FRONTEND_SRC)) {
    const text = fs.readFileSync(file, 'utf8');
    for (const match of text.matchAll(pattern)) {
      keys.set(match[1], path.relative(FRONTEND_SRC, file));
    }
  }
  return keys;
}

if (fs.existsSync(FRONTEND_SRC)) {
  describe('frontend kodidagi tarjima kalitlari', () => {
    test("Mini App: t('...') kalitlari uz.json da bor", () => {
      const dictionary = flatten(JSON.parse(fs.readFileSync(path.join(FRONTEND_SRC, 'locales/uz.json'), 'utf8')));
      const missing = [...usedKeys(/\bt\(\s*'([a-zA-Z0-9_.]+)'/g)].filter(([key]) => !(key in dictionary));
      assert.deepEqual(missing, [], missing.map(([key, file]) => `${key} (${file})`).join(', '));
    });

    test("Admin: adminText('...') kalitlari admin.uz.json da bor", () => {
      const dictionary = flatten(JSON.parse(fs.readFileSync(path.join(FRONTEND_SRC, 'locales/admin.uz.json'), 'utf8')));
      const missing = [...usedKeys(/\badminText\(\s*'([a-zA-Z0-9_.]+)'/g)].filter(([key]) => !(key in dictionary));
      assert.deepEqual(missing, [], missing.map(([key, file]) => `${key} (${file})`).join(', '));
    });
  });
}
