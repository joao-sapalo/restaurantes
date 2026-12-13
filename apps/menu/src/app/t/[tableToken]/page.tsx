import { MenuApp } from '../../../components/MenuApp';

/**
 * Entrada do QR: /t/{tokenMesa}.
 * Em produção o restaurante vem do host ({slug}.mesaviva.app); em desenvolvimento usa-se ?r={slug}.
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
  return <MenuApp tenant={r ?? 'demo'} tableToken={tableToken} />;
}
