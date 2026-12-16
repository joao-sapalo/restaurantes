import type { ReactNode } from 'react';
import './menu.css';

export const metadata = {
  title: 'ABT Restaurante',
  description: 'Menu digital do restaurante: pratos, fotografias e pedidos à mesa.',
  formatDetection: { telephone: false },
};
export const viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt">
      <body>{children}</body>
    </html>
  );
}
