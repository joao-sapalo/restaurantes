import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { cache } from 'react';
import { ShowcaseView, type ShowcaseData } from '../immersive/ShowcaseView';

import { apiFor, isLocal } from '../lib/net';
type Search = Promise<{ r?: string }>;

/** Endereço → restaurante (em local, ?r=slug). */
async function tenantFor(search: Search): Promise<string | null> {
  const host = (await headers()).get('host') ?? '';
  if (isLocal(host)) return (await search).r ?? null;
  try {
    const r = await fetch(`${apiFor(host)}/resolve?host=${encodeURIComponent(host)}`, { next: { revalidate: 60 } });
    return r.ok ? ((await r.json()) as { slug: string }).slug : null;
  } catch {
    return null;
  }
}

/** A montra publicada do restaurante (null se não tiver). Pedida uma vez por visita. */
const loadShowcase = cache(async (tenant: string, host: string): Promise<ShowcaseData | null> => {
  try {
    // Pelo endereço de quem abriu: as fotos voltam com um endereço que o telemóvel consegue abrir
    const r = await fetch(`${apiFor(host)}/showcase`, { headers: { 'x-tenant': tenant }, next: { revalidate: 60 } });
    return r.ok ? ((await r.json()) as ShowcaseData) : null;
  } catch {
    return null;
  }
});

export async function generateMetadata({ searchParams }: { searchParams: Search }): Promise<Metadata> {
  const host = (await headers()).get('host') ?? '';
  const tenant = await tenantFor(searchParams);
  const s = tenant ? await loadShowcase(tenant, host) : null;
  if (!s) return { title: 'Menu' };
  const first = s.scenes[0];
  const description = (first?.body ?? first?.title ?? `${s.name}: menu, fotografias e reservas pelo WhatsApp.`).slice(0, 160);
  const local = isLocal(host);
  const url = local ? undefined : `https://${host}/`;
  return {
    title: s.name,
    description,
    alternates: url ? { canonical: url } : undefined,
    // Em testes (localhost ou IP da rede) nada se indexa
    robots: local ? { index: false, follow: false } : { index: true, follow: true },
    openGraph: { type: 'website', locale: 'pt_AO', siteName: s.name, title: s.name, description, url, images: first ? [first.imageUrl] : [] },
    twitter: { card: first ? 'summary_large_image' : 'summary', title: s.name, description, images: first ? [first.imageUrl] : [] },
  };
}

/**
 * Raiz do endereço do restaurante: a montra imersiva, se estiver publicada.
 * Quem lê o QR da mesa vai directo para /t/{token} (o menu), por isso aqui fica a apresentação.
 */
export default async function Home({ searchParams }: { searchParams: Search }) {
  const host = (await headers()).get('host') ?? '';
  const tenant = await tenantFor(searchParams);
  const s = tenant ? await loadShowcase(tenant, host) : null;
  if (s) {
    const ld = {
      '@context': 'https://schema.org', '@type': 'Restaurant', name: s.name, acceptsReservations: 'True',
      image: s.scenes.map((x) => x.imageUrl).slice(0, 3),
      ...(s.address ? { address: s.address } : {}),
      ...(s.whatsapp ? { telephone: `+${s.whatsapp}` } : {}),
    };
    return (
      <>
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(ld).replace(/</g, '\\u003c') }} />
        <ShowcaseView data={s} />
      </>
    );
  }
  if (!isLocal(host)) {
    return <p className="mv-center">Para ver o menu, leia o QR da sua mesa.</p>;
  }
  return <DevIndex />;
}

/**
 * Página de desenvolvimento. Os QR das mesas têm tokens aleatórios (impossíveis de adivinhar),
 * por isso não há links fixos aqui: o seed do backend escreve-os num ficheiro local.
 */
function DevIndex() {
  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', padding: 32, maxWidth: 620, lineHeight: 1.5 }}>
      <h1>ABT Restaurante: ambiente local</h1>
      <h2>Abrir o menu de uma mesa</h2>
      <p>
        Os links de todas as mesas estão em <code>backend/.qr-links.local.json</code>, criado pelo <code>pnpm db:seed</code>.
        Cada link é o que o QR impresso na mesa contém (<code>/t/&lt;token&gt;?r=&lt;restaurante&gt;</code>).
      </p>
      <h2>Montra imersiva</h2>
      <p>
        Em produção abre na raiz do endereço do restaurante. Aqui: <code>/?r=&lt;restaurante&gt;</code> (só depois de publicada nas Definições do POS).
      </p>
    </main>
  );
}
