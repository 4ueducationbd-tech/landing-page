import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';
import {
  LANGUAGE_MAP,
  detectCountryFromTimezone,
  isSupportedLanguage,
  mapCountryToLanguage,
  matchBrowserLanguage,
} from '../config/languages';
import type { Language } from '../types/admissions';
import enTranslations from '../locales/en.json';

const STORAGE_LANG_KEY = '4u_selected_language';
const SESSION_GEO_KEY = '4u_geo_country_v2';
const FONT_LINK_ID = '4u-active-lang-font';

const localeLoaders: Record<Language, () => Promise<{ default: Record<string, unknown> }>> = {
  en: async () => ({ default: enTranslations }),
  bn: () => import('../locales/bn.json'),
  hi: () => import('../locales/hi.json'),
  ta: () => import('../locales/ta.json'),
  ms: () => import('../locales/ms.json'),
  ur: () => import('../locales/ur.json'),
  ja: () => import('../locales/ja.json'),
  zh: () => import('../locales/zh.json'),
};

export function applyDocumentLanguageAttributes(lang: Language): void {
  if (typeof document === 'undefined') return;
  const cfg = LANGUAGE_MAP[lang] || LANGUAGE_MAP.en;
  const html = document.documentElement;
  html.lang = cfg.code;
  html.dir = cfg.dir;
  html.style.setProperty('--font-active-script', cfg.fontFamily);

  // Dynamically load ONLY the active language font (never all 8 at once)
  const existing = document.getElementById(FONT_LINK_ID) as HTMLLinkElement | null;
  if (cfg.fontHref) {
    if (existing) {
      if (existing.href !== cfg.fontHref) {
        existing.href = cfg.fontHref;
      }
    } else {
      const link = document.createElement('link');
      link.id = FONT_LINK_ID;
      link.rel = 'stylesheet';
      link.href = cfg.fontHref;
      document.head.appendChild(link);
    }
  } else if (existing) {
    existing.remove();
  }
}

export function syncDocumentMetaFromI18n(): void {
  if (typeof document === 'undefined') return;
  const title = i18n.t('meta.title');
  const description = i18n.t('meta.description');
  if (title && title !== 'meta.title') {
    document.title = title;
    const ogTitle = document.querySelector('meta[property="og:title"]');
    if (ogTitle) ogTitle.setAttribute('content', title);
  }
  if (description && description !== 'meta.description') {
    const metaDesc = document.querySelector('meta[name="description"]');
    if (metaDesc) metaDesc.setAttribute('content', description);
    const ogDesc = document.querySelector('meta[property="og:description"]');
    if (ogDesc) ogDesc.setAttribute('content', description);
  }
}

export async function loadAndSetLanguage(lang: Language, persistChoice = false): Promise<void> {
  const target: Language = isSupportedLanguage(lang) ? lang : 'en';

  if (!i18n.hasResourceBundle(target, 'translation')) {
    try {
      const mod = await localeLoaders[target]();
      i18n.addResourceBundle(target, 'translation', mod.default, true, true);
    } catch {
      // Fall back safely to already-bundled English if lazy chunk fails
    }
  }

  await i18n.changeLanguage(target);
  applyDocumentLanguageAttributes(target);
  syncDocumentMetaFromI18n();

  if (persistChoice && typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(STORAGE_LANG_KEY, target);
    } catch {
      // Ignore storage quota / private mode errors
    }
  }
}

/**
 * Fetches visitor country from first-party GET /api/geo only (never third-party geo APIs).
 * Caches valid country codes in sessionStorage and falls back silently if unavailable.
 */
async function detectCountryCodeFromServer(): Promise<string | null> {
  if (typeof window === 'undefined') return null;
  try {
    const cached = window.sessionStorage.getItem(SESSION_GEO_KEY);
    if (cached && /^[A-Z]{2}$/.test(cached)) {
      return cached;
    }
  } catch {
    // Ignore sessionStorage errors
  }

  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 2500);
    const res = await fetch('/api/geo', {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    window.clearTimeout(timer);
    if (!res.ok) {
      return null;
    }
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return null;
    }
    const data = (await res.json()) as { country?: string; countryCode?: string };
    const code = (data.country || data.countryCode || '').trim().toUpperCase();
    if (/^[A-Z]{2}$/.test(code)) {
      try {
        window.sessionStorage.setItem(SESSION_GEO_KEY, code);
      } catch {
        // Ignore
      }
      return code;
    }
  } catch {
    // Fall back silently
  }
  return null;
}

export interface AutoDetectResult {
  language: Language;
  wasAutoSelected: boolean;
}

export function clearSavedLanguageChoice(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(STORAGE_LANG_KEY);
    window.sessionStorage.removeItem(SESSION_GEO_KEY);
  } catch {
    // Ignore storage access errors
  }
}

/**
 * Detection priority:
 * 1) User's explicit saved choice (localStorage)
 * 2) Country from GET /api/geo -> COUNTRY_TO_LANGUAGE
 * 3) Local device timezone -> TIMEZONE_TO_COUNTRY -> COUNTRY_TO_LANGUAGE (handles Cloud proxies)
 * 4) Browser language
 * 5) English ('en')
 */
export async function detectInitialLanguage(ignoreSaved = false): Promise<AutoDetectResult> {
  if (!ignoreSaved && typeof window !== 'undefined') {
    try {
      const saved = window.localStorage.getItem(STORAGE_LANG_KEY);
      if (isSupportedLanguage(saved)) {
        await loadAndSetLanguage(saved, false);
        return { language: saved, wasAutoSelected: false };
      }
    } catch {
      // Ignore storage access errors
    }
  }

  const geoCountry = await detectCountryCodeFromServer();
  const geoLang = mapCountryToLanguage(geoCountry);
  if (geoLang) {
    await loadAndSetLanguage(geoLang, false);
    return { language: geoLang, wasAutoSelected: true };
  }

  const tzCountry = detectCountryFromTimezone();
  const tzLang = mapCountryToLanguage(tzCountry);
  if (tzLang) {
    await loadAndSetLanguage(tzLang, false);
    return { language: tzLang, wasAutoSelected: true };
  }

  const browserLang = matchBrowserLanguage();
  if (browserLang && browserLang !== 'en') {
    await loadAndSetLanguage(browserLang, false);
    return { language: browserLang, wasAutoSelected: true };
  }

  await loadAndSetLanguage('en', false);
  return { language: 'en', wasAutoSelected: false };
}

void i18n.use(initReactI18next).init({
  resources: {
    en: { translation: enTranslations },
  },
  lng: 'en',
  fallbackLng: 'en',
  interpolation: {
    escapeValue: false,
  },
  react: {
    useSuspense: false,
  },
});

export default i18n;
