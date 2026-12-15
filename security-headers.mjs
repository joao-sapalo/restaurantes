/**
 * Cabeçalhos de segurança comuns às apps Next (menu, POS, cozinha, portal).
 * - frame: DENY nos painéis (nunca dentro de outra página: protege contra clickjacking); SAMEORIGIN no menu.
 * - permissions: o que o navegador pode usar. O menu pode precisar da câmara para a realidade aumentada.
 */
export function securityHeaders({ frame = 'DENY', permissions = 'camera=(), microphone=(), geolocation=(), payment=()' } = {}) {
  const list = [
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'X-Frame-Options', value: frame },
    { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    { key: 'Permissions-Policy', value: permissions },
    { key: 'Cross-Origin-Opener-Policy', value: 'same-origin' },
    { key: 'X-DNS-Prefetch-Control', value: 'on' },
  ];
  if (process.env.NODE_ENV === 'production') {
    list.push({ key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' });
  }
  return [{ source: '/:path*', headers: list }];
}
