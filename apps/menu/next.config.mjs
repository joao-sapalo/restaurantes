import { networkInterfaces } from 'node:os';
import { securityHeaders } from '../../security-headers.mjs';

/** IPs deste computador na rede local: o menu pode abrir-se num telemóvel no mesmo Wi-Fi (só desenvolvimento). */
const lanIps = Object.values(networkInterfaces())
  .flat()
  .filter((a) => a && a.family === 'IPv4' && !a.internal)
  .map((a) => a.address);

/** @type {import('next').NextConfig} */
export default {
  transpilePackages: ['@mesaviva/menu-core', '@mesaviva/ui-primitives'],
  allowedDevOrigins: lanIps,
  poweredByHeader: false,
  // O menu pode usar a câmara (realidade aumentada) e não deve ser mostrado dentro de páginas de outros sites
  headers: async () => securityHeaders({ frame: 'SAMEORIGIN', permissions: 'camera=(self), xr-spatial-tracking=(self), microphone=(), geolocation=(), payment=()' }),
};
