import { securityHeaders } from '../../security-headers.mjs';

/** @type {import("next").NextConfig} */
export default {
  poweredByHeader: false,
  // O indicador de desenvolvimento do Next fica à direita para não tapar o botão Sair da barra lateral.
  devIndicators: { position: "bottom-right" },
  headers: async () => securityHeaders(),
};
