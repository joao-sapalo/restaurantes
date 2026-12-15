import { securityHeaders } from '../../security-headers.mjs';

/** @type {import('next').NextConfig} */
export default {
  poweredByHeader: false,
  headers: async () => securityHeaders(),
};
