import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { MenuApp } from '../../../components/MenuApp';

import { apiFor, isLocal } from '../../../lib/net';

/** A página de uma mesa só se abre pelo QR: nunca aparece nos motores de busca. */
export const metadata: Metadata = { title: 'Menu', robots: { index: false, follow: false } };

/** Endereço → restaurante (sabores.marcax.ao → sabores). A API guarda a resposta em cache 60 s. */
async function slugForHost(host: string): Promise<string | null> {
  try {
    const r = await fetch(`${apiFor(host)}/resolve?host=${encodeURIComponent(host)}`, { next: { revalidate: 60 } });
    return r.ok ? ((await r.json()) as { slug: string }).slug : null;
  } catch {
    return null;
  }
}

/**
 * Entrada do QR: /t/{tokenMesa}.
 * Em produção o restaurante vem do endereço (subdomínio da marca ou domínio próprio);
 * em desenvolvimento (localhost ou o IP do computador na rede) usa-se ?r={slug}.
 */
export default async function TablePage({
  params,
  searchParams,
}: {
  params: Promise<{ tableToken: string }>;
  searchParams: Promise<{ r?: string }>;
}) {
  const { tableToken } = await params;
  const { r } = await searchParams;
  const host = (await headers()).get('host') ?? '';

  let tenant: string | null = null;
  if (isLocal(host)) tenant = r ?? (process.env.NEXT_PUBLIC_RESTAURANT ?? 'abt-restaurante');
  else tenant = (await slugForHost(host)) ?? null;

  if (!tenant) {
    return <p className="mv-center" role="alert">Este endereço não corresponde a nenhum restaurante. Leia de novo o QR da mesa.</p>;
  }
  return <MenuApp tenant={tenant} tableToken={tableToken} />;
}
