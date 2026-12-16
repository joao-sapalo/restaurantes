import type { ReactNode } from 'react';

export const metadata = { title: 'Cozinha · ABT Restaurante', description: 'Ecrã da cozinha do ABT Restaurante', robots: { index: false, follow: false } };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt">
      <head>
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700;800&display=swap" />
      </head>
      <body style={{ margin: 0, background: '#171717', color: '#FFF3DC', fontFamily: 'Montserrat, system-ui, sans-serif' }}>{children}</body>
    </html>
  );
}
