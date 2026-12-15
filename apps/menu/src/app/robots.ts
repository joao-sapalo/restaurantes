import type { MetadataRoute } from 'next';
import { headers } from 'next/headers';
import { isLocal } from '../lib/net';

/**
 * A montra do restaurante (página inicial) pode aparecer no Google.
 * As páginas das mesas (/t/…) são privadas: só se abrem pelo QR e nunca são indexadas.
 */
export default async function robots(): Promise<MetadataRoute.Robots> {
  const host = (await headers()).get('host') ?? '';
  if (!host || isLocal(host)) return { rules: { userAgent: '*', disallow: '/' } };
  return {
    rules: { userAgent: '*', allow: '/', disallow: ['/t/', '/api/'] },
    sitemap: `https://${host}/sitemap.xml`,
    host: `https://${host}`,
  };
}
