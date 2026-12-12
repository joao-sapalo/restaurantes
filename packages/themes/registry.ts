import type { MenuTheme } from './contract';

/** Import dinâmico: cada restaurante só descarrega o tema que escolheu. */
export const themeRegistry: Record<string, () => Promise<{ default: MenuTheme }>> = {
  t01: () => import('./t01-classico/src'),
  t02: () => import('./t02-minimal/src'),
  t03: () => import('./t03-street/src'),
  t04: () => import('./t04-gourmet/src'),
  t05: () => import('./t05-tropical/src'),
  t06: () => import('./t06-dark-lux/src'),
  t07: () => import('./t07-cafe/src'),
  t08: () => import('./t08-fast/src'),
  t09: () => import('./t09-familia/src'),
};
