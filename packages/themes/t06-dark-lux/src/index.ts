import type { MenuTheme } from '../../contract';
import { createElement } from 'react';
// TODO: implementar as páginas com a identidade "Dark Lux".
const notImplemented = () => createElement('p', { style: { padding: 24, fontFamily: 'sans-serif' } }, 'Tema em construção.');

const theme: MenuTheme = {
  manifest: {
    id: 't06',
    name: 'Dark Lux',
    description: 'Tema Dark Lux',
    defaultTokens: { colorPrimary: '#C0392B', colorBackground: '#FFFFFF', colorText: '#1A1A1A', radius: 'md', fontHeading: 'Inter', fontBody: 'Inter' },
    editableTokens: ['colorPrimary'],
  },
  pages: { Home: notImplemented, Category: notImplemented, Dish: notImplemented, Cart: notImplemented, OrderStatus: notImplemented, Bill: notImplemented },
};
export default theme;
