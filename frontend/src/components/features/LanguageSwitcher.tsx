'use client';

import { useTranslation } from '@/hooks/useTranslation';
import { LANGUAGES, isLanguage } from '@/lib/utils';

/** Til tanlash: o'zgarsa backendga saqlanadi va bot ham shu tilga o'tadi. URL o'zgarmaydi. */
export function LanguageSwitcher() {
  const { t, language, setLanguage } = useTranslation();

  return (
    <label className="relative flex h-9 items-center rounded-full bg-rose-soft px-3 text-xs font-semibold text-rose">
      <span className="sr-only">{t('language.label')}</span>
      <span aria-hidden>🌐 {language.toUpperCase()}</span>
      <select
        value={language}
        onChange={(event) => {
          if (isLanguage(event.target.value)) setLanguage(event.target.value);
        }}
        className="absolute inset-0 cursor-pointer opacity-0"
        aria-label={t('language.label')}
      >
        {LANGUAGES.map((lang) => (
          <option key={lang} value={lang}>
            {t(`language.${lang}`)}
          </option>
        ))}
      </select>
    </label>
  );
}
