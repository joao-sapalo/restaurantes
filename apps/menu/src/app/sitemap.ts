import type { MetadataRoute } from 'next';
import { headers } from 'next/headers';
import { isLocal } from '../lib/net';

/** Mapa do site: só a montra do restaurante (as páginas das mesas não são públicas). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const host = (await headers()).get('host') ?? '';
  if (!host || isLocal(host)) return [];
  return [{ url: `https://${host}/`, changeFrequency: 'weekly', priority: 1 }];
}
