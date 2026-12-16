import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { AppFrame } from '../components/AppFrame';
import { BrandProvider } from '../lib/brand';
import './globals.css';

export const metadata: Metadata = { title: 'ABT Restaurante', robots: { index: false, follow: false } };
export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt">
      <head>
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Montserrat:wght@400;500;600;700;800&display=swap" />
      </head>
      <body>
        <BrandProvider>
          <AppFrame>{children}</AppFrame>
        </BrandProvider>
      </body>
    </html>
  );
}
