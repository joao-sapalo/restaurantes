import type { ReactNode } from 'react';

export const metadata = { title: 'Menu', description: 'Menu digital com realidade aumentada' };
export const viewport = { width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt">
      <body style={{ margin: 0 }}>{children}</body>
    </html>
  );
}
