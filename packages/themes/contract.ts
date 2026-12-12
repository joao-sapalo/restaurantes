import type { ComponentType } from 'react';

/** Tokens que o restaurante pode ajustar dentro dos limites do tema. */
export interface ThemeTokens {
  colorPrimary: string;
  colorBackground: string;
  colorText: string;
  radius: 'none' | 'sm' | 'md' | 'lg' | 'full';
  fontHeading: string;
  fontBody: string;
}

export interface ThemeManifest {
  id: `t0${1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9}`;
  name: string;
  description: string;
  defaultTokens: ThemeTokens;
  /** Campos que o dono pode alterar no backoffice. */
  editableTokens: Array<keyof ThemeTokens>;
}

/**
 * Contrato que TODOS os 9 temas implementam.
 * Os temas só fazem apresentação: os dados vêm dos hooks de @mesaviva/menu-core.
 */
export interface MenuTheme {
  manifest: ThemeManifest;
  pages: {
    Home: ComponentType;
    Category: ComponentType<{ categoryId: string }>;
    Dish: ComponentType<{ dishId: string }>;
    Cart: ComponentType;
    OrderStatus: ComponentType<{ orderId: string }>;
    Bill: ComponentType;
  };
}
