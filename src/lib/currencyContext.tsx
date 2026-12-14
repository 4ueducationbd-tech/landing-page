import React, { createContext, useContext, useState } from 'react';
import {
  CURRENCY_CONFIG,
  formatEstimatedBand,
  isSupportedCurrency,
  type SupportedCurrency,
} from '../config/currency';

const CURRENCY_STORAGE_KEY = '4u_selected_currency';

interface CurrencyContextValue {
  currency: SupportedCurrency;
  setCurrency: (next: SupportedCurrency) => void;
  updatedAt: string;
  formatBand: (minUsd: number, maxUsd?: number, localeTag?: string, period?: 'annual' | 'monthly') => string;
}

const CurrencyContext = createContext<CurrencyContextValue>({
  currency: CURRENCY_CONFIG.defaultCurrency,
  setCurrency: () => undefined,
  updatedAt: CURRENCY_CONFIG.updatedAt,
  formatBand: (minUsd, maxUsd, localeTag, period) =>
    formatEstimatedBand({
      minUsd,
      maxUsd,
      currency: CURRENCY_CONFIG.defaultCurrency,
      localeTag,
      period,
    }),
});

function readInitialCurrency(): SupportedCurrency {
  if (typeof window === 'undefined') return CURRENCY_CONFIG.defaultCurrency;
  try {
    const saved = window.localStorage.getItem(CURRENCY_STORAGE_KEY);
    if (isSupportedCurrency(saved)) return saved;
  } catch {
    // Ignore storage read issues
  }
  return CURRENCY_CONFIG.defaultCurrency;
}

export const CurrencyProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currency, setCurrencyState] = useState<SupportedCurrency>(readInitialCurrency);

  const setCurrency = (next: SupportedCurrency) => {
    setCurrencyState(next);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(CURRENCY_STORAGE_KEY, next);
      } catch {
        // Ignore storage write issues
      }
    }
  };

  const formatBand = (
    minUsd: number,
    maxUsd?: number,
    localeTag = 'en-MY',
    period: 'annual' | 'monthly' = 'annual'
  ) => formatEstimatedBand({ minUsd, maxUsd, currency, localeTag, period });

  return (
    <CurrencyContext.Provider
      value={{
        currency,
        setCurrency,
        updatedAt: CURRENCY_CONFIG.updatedAt,
        formatBand,
      }}
    >
      {children}
    </CurrencyContext.Provider>
  );
};

export function useCurrency(): CurrencyContextValue {
  return useContext(CurrencyContext);
}
