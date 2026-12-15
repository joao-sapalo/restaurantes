import type { MetadataRoute } from 'next';

/** Painel interno: nenhum motor de busca o deve indexar. */
export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', disallow: '/' } };
}
