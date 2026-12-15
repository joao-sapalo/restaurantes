import { networkInterfaces } from 'node:os';

/** IPs deste computador na rede local: o menu pode abrir-se num telemóvel no mesmo Wi-Fi (só desenvolvimento). */
const lanIps = Object.values(networkInterfaces())
  .flat()
  .filter((a) => a && a.family === 'IPv4' && !a.internal)
  .map((a) => a.address);

/** @type {import('next').NextConfig} */
export default {
  transpilePackages: ['@mesaviva/menu-core', '@mesaviva/ui-primitives'],
  allowedDevOrigins: lanIps,
};
