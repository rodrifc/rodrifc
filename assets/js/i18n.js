/* ==========================================================================
   i18n Engine — Dictionary-driven localization (ready for multi-language)
   ========================================================================== */

let activeLocale = 'es';
let dictionary = {};

function resolveKey(obj, path) {
  return path.split('.').reduce((acc, part) => (acc && acc[part] !== undefined ? acc[part] : null), obj);
}

export async function initI18n(basePath = '', locale = 'es') {
  activeLocale = locale;
  const res = await fetch(`${basePath}data/${locale}.json`);
  if (!res.ok) throw new Error(`i18n load failed for ${locale}`);
  dictionary = await res.json();
  document.documentElement.lang = dictionary.meta?.lang || locale;
  applyTranslations();
  return dictionary;
}

export function t(key, fallback = '') {
  const val = resolveKey(dictionary, key);
  return val !== null ? val : fallback;
}

export function applyTranslations(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((el) => {
    const val = resolveKey(dictionary, el.dataset.i18n);
    if (typeof val === 'string') el.textContent = val;
  });
  root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    const val = resolveKey(dictionary, el.dataset.i18nPlaceholder);
    if (typeof val === 'string') el.setAttribute('placeholder', val);
  });
  root.querySelectorAll('[data-i18n-aria]').forEach((el) => {
    const val = resolveKey(dictionary, el.dataset.i18nAria);
    if (typeof val === 'string') el.setAttribute('aria-label', val);
  });
  root.querySelectorAll('[data-i18n-title]').forEach((el) => {
    const val = resolveKey(dictionary, el.dataset.i18nTitle);
    if (typeof val === 'string') el.setAttribute('title', val);
  });
}

export function getActiveLocale() {
  return activeLocale;
}
