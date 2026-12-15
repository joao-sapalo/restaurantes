import { securityHeaders } from '../../security-headers.mjs';

/** @type {import("next").NextConfig} */
export default {
  poweredByHeader: false,
  devIndicators: { position: "bottom-right" },
  headers: async () => securityHeaders(),
};
