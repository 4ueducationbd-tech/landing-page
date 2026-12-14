export type SupportedCurrency = 'MYR' | 'USD' | 'BDT';

export interface CurrencyMeta {
  code: SupportedCurrency;
  symbol: string;
  label: string;
  /** Units of this currency per 1 USD */
  ratePerUsd: number;
  /** Rounding band step for annual tuition estimates */
  annualBandStep: number;
  /** Rounding band step for monthly living estimates */
  monthlyBandStep: number;
}

/**
 * Single source of truth for currency conversion rates and band rounding.
 * Default currency is MYR for all visitors.
 */
export const CURRENCY_CONFIG = {
  defaultCurrency: 'MYR' as SupportedCurrency,
  updatedAt: '2026-12-14',
  currencies: {
    MYR: {
      code: 'MYR',
      symbol: 'RM',
      label: 'MYR (RM)',
      ratePerUsd: 4.45,
      annualBandStep: 1000,
      monthlyBandStep: 100,
    },
    USD: {
      code: 'USD',
      symbol: '$',
      label: 'USD ($)',
      ratePerUsd: 1,
      annualBandStep: 500,
      monthlyBandStep: 50,
    },
    BDT: {
      code: 'BDT',
      symbol: '৳',
      label: 'BDT (৳ Tk)',
      ratePerUsd: 120,
      annualBandStep: 50000,
      monthlyBandStep: 2000,
    },
  } satisfies Record<SupportedCurrency, CurrencyMeta>,
} as const;

export const SUPPORTED_CURRENCIES: readonly SupportedCurrency[] = ['MYR', 'USD', 'BDT'] as const;

export function isSupportedCurrency(val: string | null | undefined): val is SupportedCurrency {
  return val === 'MYR' || val === 'USD' || val === 'BDT';
}

function roundDownToStep(value: number, step: number): number {
  if (value <= 0) return 0;
  return Math.max(step, Math.floor(value / step) * step);
}

function roundUpToStep(value: number, step: number): number {
  if (value <= 0) return step;
  return Math.max(step, Math.ceil(value / step) * step);
}

function formatNumberForLocale(amount: number, localeTag: string): string {
  try {
    return new Intl.NumberFormat(localeTag, {
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return Math.round(amount).toLocaleString('en-US');
  }
}

function decorateCurrency(formattedNum: string, currency: SupportedCurrency): string {
  const meta = CURRENCY_CONFIG.currencies[currency];
  if (currency === 'BDT') {
    return `${meta.symbol}${formattedNum} Tk`;
  }
  if (currency === 'MYR') {
    return `${meta.symbol} ${formattedNum}`;
  }
  return `${meta.symbol}${formattedNum}`;
}

/**
 * Single unified money formatter across the entire app.
 * Always converts USD base figures into the active currency, rounds into clean
 * estimate bands (never exact figures), and formats per locale.
 */
export function formatEstimatedBand(params: {
  minUsd: number;
  maxUsd?: number;
  currency: SupportedCurrency;
  localeTag?: string;
  period?: 'annual' | 'monthly';
}): string {
  const { minUsd, currency, localeTag = 'en-MY', period = 'annual' } = params;
  const meta = CURRENCY_CONFIG.currencies[currency];
  const step = period === 'monthly' ? meta.monthlyBandStep : meta.annualBandStep;

  const rawMin = minUsd * meta.ratePerUsd;
  const rawMax =
    params.maxUsd && params.maxUsd > minUsd
      ? params.maxUsd * meta.ratePerUsd
      : rawMin * 1.18;

  let bandMin = roundDownToStep(rawMin, step);
  let bandMax = roundUpToStep(rawMax, step);
  if (bandMax <= bandMin) {
    bandMax = bandMin + step;
  }

  const left = decorateCurrency(formatNumberForLocale(bandMin, localeTag), currency);
  const right = decorateCurrency(formatNumberForLocale(bandMax, localeTag), currency);
  return `${left} – ${right}`;
}
