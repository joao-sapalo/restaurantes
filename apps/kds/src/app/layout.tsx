import type { ReactNode } from 'react';

export const metadata = { title: 'Cozinha · MesaViva', description: 'Ecrã da cozinha (KDS)', robots: { index: false, follow: false } };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt">
      <body style={{ margin: 0, background: '#111214', color: '#F4F4F5', fontFamily: 'system-ui, sans-serif' }}>{children}</body>
    </html>
  );
}
