import { securityHeaders } from '../../security-headers.mjs';
import { fileURLToPath } from 'node:url';

/** @type {import("next").NextConfig} */
export default {
  // Alojamento com Node (cPanel): pnpm build:cpanel compila uma versão autónoma, com só o necessário para correr
  ...(process.env.NEXT_STANDALONE ? { output: 'standalone', outputFileTracingRoot: fileURLToPath(new URL('../..', import.meta.url)) } : {}),
  poweredByHeader: false,
  // O indicador de desenvolvimento do Next fica à direita para não tapar o botão Sair da barra lateral.
  devIndicators: { position: "bottom-right" },
  headers: async () => securityHeaders(),
};
