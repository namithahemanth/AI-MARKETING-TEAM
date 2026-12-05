/**
 * CurrencyContext
 * Default: INR (₹). Owner can change in settings.
 * Stored per-user in localStorage alongside business profile.
 */
import { createContext, useContext, useState, useCallback, useEffect } from 'react';
import { useAuth } from './AuthContext';

const CurrencyContext = createContext(null);

export const CURRENCIES = [
  { code: 'INR', symbol: '₹', name: 'Indian Rupee', locale: 'en-IN' },
  { code: 'USD', symbol: '$', name: 'US Dollar', locale: 'en-US' },
  { code: 'GBP', symbol: '£', name: 'British Pound', locale: 'en-GB' },
  { code: 'EUR', symbol: '€', name: 'Euro', locale: 'de-DE' },
  { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', locale: 'en-AU' },
];

function currencyKey(userId) {
  return `muse_currency_${userId}_v1`;
}

function loadCurrency(userId) {
  try {
    return JSON.parse(localStorage.getItem(currencyKey(userId)) || 'null') || CURRENCIES[0];
  } catch {
    return CURRENCIES[0];
  }
}

export function CurrencyProvider({ children }) {
  const { user } = useAuth();
  const [currency, setCurrencyState] = useState(() =>
    user ? loadCurrency(user.id) : CURRENCIES[0]
  );

  useEffect(() => {
    setCurrencyState(user ? loadCurrency(user.id) : CURRENCIES[0]);
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const setCurrency = useCallback((code) => {
    const found = CURRENCIES.find(c => c.code === code) || CURRENCIES[0];
    setCurrencyState(found);
    if (user) localStorage.setItem(currencyKey(user.id), JSON.stringify(found));
  }, [user]);

  /**
   * fmt(amount) → "₹1,23,456"
   * fmt(amount, { compact: true }) → "₹1.2L" / "₹45k"
   */
  const fmt = useCallback((amount, opts = {}) => {
    if (amount == null || isNaN(amount)) return '—';
    const abs = Math.abs(amount);
    if (opts.compact) {
      if (currency.code === 'INR') {
        if (abs >= 1e7) return `${currency.symbol}${(amount / 1e7).toFixed(1)}Cr`;
        if (abs >= 1e5) return `${currency.symbol}${(amount / 1e5).toFixed(1)}L`;
        if (abs >= 1e3) return `${currency.symbol}${(amount / 1e3).toFixed(0)}k`;
      } else {
        if (abs >= 1e9) return `${currency.symbol}${(amount / 1e9).toFixed(1)}B`;
        if (abs >= 1e6) return `${currency.symbol}${(amount / 1e6).toFixed(1)}M`;
        if (abs >= 1e3) return `${currency.symbol}${(amount / 1e3).toFixed(0)}k`;
      }
    }
    return new Intl.NumberFormat(currency.locale, {
      style: 'currency',
      currency: currency.code,
      maximumFractionDigits: 0,
    }).format(amount);
  }, [currency]);

  return (
    <CurrencyContext.Provider value={{ currency, setCurrency, fmt, currencies: CURRENCIES }}>
      {children}
    </CurrencyContext.Provider>
  );
}

export function useCurrency() {
  const ctx = useContext(CurrencyContext);
  if (!ctx) throw new Error('useCurrency must be used inside CurrencyProvider');
  return ctx;
}
