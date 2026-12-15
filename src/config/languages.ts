import type { Language } from '../types/admissions';

export interface LanguageConfig {
  code: Language;
  nativeName: string;
  englishName: string;
  dir: 'ltr' | 'rtl';
  localeTag: string;
  fontHref?: string;
  fontFamily: string;
}

/**
 * Central EMGS portal link — paste the official EMGS URL here once confirmed.
 */
export const EMGS_PORTAL_URL = '[PASTE EMGS LINK HERE]';

export const WHATSAPP_COUNSELOR_URL = 'https://wa.me/60194240616';

export const SUPPORTED_LANGUAGES: readonly LanguageConfig[] = [
  {
    code: 'en',
    nativeName: 'English',
    englishName: 'English',
    dir: 'ltr',
    localeTag: 'en-MY',
    fontFamily: '"DM Sans", system-ui, sans-serif',
  },
  {
    code: 'bn',
    nativeName: 'বাংলা',
    englishName: 'Bangla',
    dir: 'ltr',
    localeTag: 'bn-BD',
    fontHref: 'https://fonts.googleapis.com/css2?family=Noto+Sans+Bengali:wght@400;500;600;700&display=swap',
    fontFamily: '"Noto Sans Bengali", "DM Sans", system-ui, sans-serif',
  },
  {
    code: 'hi',
    nativeName: 'हिन्दी',
    englishName: 'Hindi',
    dir: 'ltr',
    localeTag: 'hi-IN',
    fontHref: 'https://fonts.googleapis.com/css2?family=Noto+Sans+Devanagari:wght@400;500;600;700&display=swap',
    fontFamily: '"Noto Sans Devanagari", "DM Sans", system-ui, sans-serif',
  },
  {
    code: 'ta',
    nativeName: 'தமிழ்',
    englishName: 'Tamil',
    dir: 'ltr',
    localeTag: 'ta-MY',
    fontHref: 'https://fonts.googleapis.com/css2?family=Noto+Sans+Tamil:wght@400;500;600;700&display=swap',
    fontFamily: '"Noto Sans Tamil", "DM Sans", system-ui, sans-serif',
  },
  {
    code: 'ms',
    nativeName: 'Bahasa Melayu',
    englishName: 'Malay',
    dir: 'ltr',
    localeTag: 'ms-MY',
    fontFamily: '"DM Sans", system-ui, sans-serif',
  },
  {
    code: 'ur',
    nativeName: 'اردو',
    englishName: 'Urdu',
    dir: 'rtl',
    localeTag: 'ur-PK',
    fontHref: 'https://fonts.googleapis.com/css2?family=Noto+Nastaliq+Urdu:wght@400;600;700&family=Noto+Naskh+Arabic:wght@400;600;700&display=swap',
    fontFamily: '"Noto Nastaliq Urdu", "Noto Naskh Arabic", system-ui, sans-serif',
  },
  {
    code: 'ja',
    nativeName: '日本語',
    englishName: 'Japanese',
    dir: 'ltr',
    localeTag: 'ja-JP',
    fontHref: 'https://fonts.googleapis.com/css2?family=Noto+Sans+JP:wght@400;500;600;700&display=swap',
    fontFamily: '"Noto Sans JP", "DM Sans", system-ui, sans-serif',
  },
  {
    code: 'zh',
    nativeName: '简体中文',
    englishName: 'Chinese (Simplified)',
    dir: 'ltr',
    localeTag: 'zh-CN',
    fontHref: 'https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@400;500;600;700&display=swap',
    fontFamily: '"Noto Sans SC", "DM Sans", system-ui, sans-serif',
  },
] as const;

export const LANGUAGE_MAP: Record<Language, LanguageConfig> = Object.fromEntries(
  SUPPORTED_LANGUAGES.map((cfg) => [cfg.code, cfg])
) as Record<Language, LanguageConfig>;

/**
 * Editable ISO 3166-1 alpha-2 Country -> Language mapping.
 * All unmapped countries automatically fall back to 'en'.
 */
export const COUNTRY_TO_LANGUAGE: Record<string, Language> = {
  MY: 'ms',
  BD: 'bn',
  IN: 'hi',
  PK: 'ur',
  JP: 'ja',
  CN: 'zh',
  HK: 'zh',
  TW: 'zh',
};

/**
 * Fallback IANA timezone -> ISO country code map (zero external calls).
 * Used when /api/geo returns local/unmapped proxy headers (e.g. Cloud Run preview proxy).
 */
export const TIMEZONE_TO_COUNTRY: Record<string, string> = {
  'Asia/Dhaka': 'BD',
  'Asia/Dacca': 'BD',
  'Asia/Kuala_Lumpur': 'MY',
  'Asia/Kuching': 'MY',
  'Asia/Kolkata': 'IN',
  'Asia/Calcutta': 'IN',
  'Asia/Karachi': 'PK',
  'Asia/Tokyo': 'JP',
  'Asia/Shanghai': 'CN',
  'Asia/Chongqing': 'CN',
  'Asia/Harbin': 'CN',
  'Asia/Urumqi': 'CN',
  'Asia/Hong_Kong': 'HK',
  'Asia/Taipei': 'TW',
};

export function isSupportedLanguage(code: string | null | undefined): code is Language {
  if (!code) return false;
  return code in LANGUAGE_MAP;
}

export function mapCountryToLanguage(countryCode: string | null | undefined): Language | null {
  if (!countryCode) return null;
  const upper = countryCode.trim().toUpperCase();
  return COUNTRY_TO_LANGUAGE[upper] ?? null;
}

export function detectCountryFromTimezone(): string | null {
  try {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (!tz) return null;
    return TIMEZONE_TO_COUNTRY[tz] ?? null;
  } catch {
    return null;
  }
}

export function matchBrowserLanguage(): Language | null {
  if (typeof navigator === 'undefined') return null;
  const candidates = Array.isArray(navigator.languages) && navigator.languages.length > 0
    ? navigator.languages
    : [navigator.language];

  for (const raw of candidates) {
    if (!raw) continue;
    const base = raw.toLowerCase().split('-')[0];
    if (isSupportedLanguage(base)) {
      return base;
    }
  }
  return null;
}
