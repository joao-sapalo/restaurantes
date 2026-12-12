import { ThemeLoader } from './ThemeLoader';

/**
 * Entrada do QR: /t/{tokenMesa}.
 * Em produção o restaurante vem do host ({slug}.mesaviva.app); em desenvolvimento usa-se ?r={slug}.
 * ?tema= serve só para pré-visualizar outro tema.
 */
export default async function TablePage({
  params,
  searchParams,
}: {
  params: Promise<{ tableToken: string }>;
  searchParams: Promise<{ r?: string; tema?: string }>;
}) {
  const { tableToken } = await params;
  const { r, tema } = await searchParams;
  return <ThemeLoader tenant={r ?? 'demo'} tableToken={tableToken} themeOverride={tema} />;
}
