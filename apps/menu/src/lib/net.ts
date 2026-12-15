/**
 * Endereços em desenvolvimento: o menu abre-se no computador (localhost) ou num telemóvel
 * na mesma rede Wi-Fi, pelo IP do computador (ex.: http://192.168.0.120:3000).
 * Nesse caso a API também se chama pelo IP, porque "localhost" no telemóvel seria o próprio telemóvel.
 */
const ENV_API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';

/** localhost ou um IP privado da rede local (com ou sem porta). */
export const isLocal = (host: string) =>
  /^(localhost|127\.0\.0\.1|\[::1\]|10\.\d{1,3}\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|172\.(1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3})(:\d+)?$/.test(host);

/** API vista a partir de quem abriu a página (host = "192.168.0.120:3000" → http://192.168.0.120:3001). */
export function apiFor(host: string): string {
  const name = host.replace(/:\d+$/, '');
  if (!isLocal(host) || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(name)) return ENV_API;
  return ENV_API.replace(/^(https?:\/\/)(localhost|127\.0\.0\.1)(?=[:/]|$)/, `$1${name}`);
}

/** No browser: a API pelo mesmo endereço por onde se abriu o menu. */
export const clientApiUrl = () => (typeof window === 'undefined' ? ENV_API : apiFor(window.location.host));
