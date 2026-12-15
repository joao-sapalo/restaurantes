import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { AppFrame } from '../components/AppFrame';
import { BrandProvider } from '../lib/brand';
import './globals.css';

export const metadata: Metadata = { title: 'POS', robots: { index: false, follow: false } };
export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="pt">
      <body>
        <BrandProvider>
          <AppFrame>{children}</AppFrame>
        </BrandProvider>
      </body>
    </html>
  );
}
