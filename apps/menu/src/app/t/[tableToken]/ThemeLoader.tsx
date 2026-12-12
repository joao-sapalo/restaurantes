'use client';
import { useEffect, useState } from 'react';
import { configureMenu, loadRestaurant } from '@mesaviva/menu-core';
import { themeRegistry } from '@mesaviva/themes';
import type { MenuTheme } from '@mesaviva/themes/contract';

/**
 * Resolve o restaurante, lê o tema que ele escolheu e carrega só esse tema (import dinâmico).
 * themeOverride serve apenas para pré-visualizar outros temas em desenvolvimento.
 */
export function ThemeLoader({ tenant, tableToken, themeOverride }: { tenant: string; tableToken: string; themeOverride?: string }) {
  const [theme, setTheme] = useState<MenuTheme>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    configureMenu({ apiUrl: process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001', tenant, tableToken });
    loadRestaurant()
      .then((r) => (themeRegistry[themeOverride ?? r.themeId] ?? themeRegistry.t01)())
      .then((m) => setTheme(m.default))
      .catch((e: Error) => setError(e.message));
  }, [tenant, tableToken, themeOverride]);

  if (error) return <p role="alert" style={{ fontFamily: 'sans-serif', padding: 24 }}>Não foi possível abrir o menu: {error}</p>;
  if (!theme) return <p style={{ fontFamily: 'sans-serif', padding: 24 }}>A abrir o menu…</p>;
  const Home = theme.pages.Home;
  return <Home />;
}
