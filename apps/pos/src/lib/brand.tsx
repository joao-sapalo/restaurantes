'use client';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, type BrandTokens, type PaymentMethod } from './api';

interface BrandState { restaurant: string; brandName: string; glyph: string; logoUrl: string | null; defaultPayment: PaymentMethod; load(tenant: string): Promise<boolean> }
const BrandContext = createContext<BrandState | null>(null);

const VARS: Array<[keyof BrandTokens, string]> = [
  ['font', '--font'], ['primary', '--primary'], ['primaryText', '--primary-text'], ['onPrimary', '--on-primary'], ['bg', '--bg'],
  ['surface', '--surface'], ['floor', '--floor'], ['text', '--text'], ['muted', '--muted'], ['line', '--line'], ['soft', '--soft'],
  ['rail', '--rail'], ['railText', '--rail-text'], ['radius', '--radius'], ['chart1', '--chart1'], ['chart2', '--chart2'],
];

/** Aplica os tokens da marca white-label às variáveis CSS do design system. */
function apply(tokens: BrandTokens) {
  const root = document.documentElement;
  for (const [key, cssVar] of VARS) {
    if (tokens[key] == null) root.style.removeProperty(cssVar);
    else root.style.setProperty(cssVar, String(tokens[key]));
  }
  root.dataset.dark = String(tokens.dark);
  if (tokens.fontUrl && !document.querySelector(`link[data-brand-font="${tokens.fontUrl}"]`)) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = tokens.fontUrl;
    link.dataset.brandFont = tokens.fontUrl;
    document.head.appendChild(link);
  }
}

export function BrandProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState({ restaurant: '', brandName: '', glyph: '', logoUrl: null as string | null, defaultPayment: 'CARD_TPA' as PaymentMethod });

  const load = useCallback(async (tenant: string) => {
    try {
      const t = await api.tenant(tenant);
      if (t.brand) apply(t.brand.tokens);
      setState({ restaurant: t.name, brandName: t.brand?.name ?? '', glyph: t.brand?.tokens.glyph ?? '', logoUrl: t.logoUrl ?? null, defaultPayment: t.defaultPayment ?? 'CARD_TPA' });
      return true;
    } catch {
      setState({ restaurant: '', brandName: '', glyph: '', logoUrl: null, defaultPayment: 'CARD_TPA' });
      return false;
    }
  }, []);

  useEffect(() => {
    const s = localStorage.getItem('pos.session');
    // Num aparelho novo não há restaurante: a marca aparece depois de entrar
    const tenant = s ? JSON.parse(s).tenant : localStorage.getItem('pos.tenant');
    if (tenant) void load(tenant);
  }, [load]);

  return <BrandContext.Provider value={{ ...state, load }}>{children}</BrandContext.Provider>;
}

export function useBrand(): BrandState {
  const ctx = useContext(BrandContext);
  if (!ctx) throw new Error('useBrand fora do BrandProvider');
  return ctx;
}
