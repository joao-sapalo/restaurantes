/**
 * Cliente do KDS: fala com /kitchen/* da API.
 * - Entrada com e-mail e palavra-passe (ou, em alternativa, o código da cozinha), guardada no dispositivo.
 * - Tempo real por Server-Sent Events lidos com fetch, para o código ir num header e não no URL.
 * - Fila offline: mudanças de estado feitas sem internet são guardadas e enviadas quando a ligação volta.
 */

export type KitchenStatus = 'CONFIRMED' | 'IN_PREPARATION' | 'READY';
export interface KitchenOrder {
  id: string;
  shortId: string;
  table: string;
  status: KitchenStatus;
  createdAt: string;
  updatedAt: string;
  items: Array<{ name: string; quantity: number; notes: string | null; options?: string[] }>;
}
/** Sessão do ecrã: token de quem entrou com e-mail, ou o código da cozinha do restaurante. */
export interface Pairing { slug: string; restaurant: string; code?: string; token?: string; who?: string }
export interface AdminRestaurant { slug: string; name: string; brand: string | null }
export type LoginResult =
  | { kind: 'staff'; token: string; restaurant: { slug: string; name: string }; staff: { name: string; role: string } }
  | { kind: 'admin'; adminToken: string; name: string; restaurants: AdminRestaurant[] };
export interface PendingAction { orderId: string; to: 'IN_PREPARATION' | 'READY' | 'SERVED' }

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
const PAIRING_KEY = 'kds.pairing';
const QUEUE_KEY = 'kds.pending';

export class UnauthorizedError extends Error {}
export class RejectedError extends Error {}

// ---------- emparelhamento ----------
export function loadPairing(): Pairing | null {
  try {
    return JSON.parse(localStorage.getItem(PAIRING_KEY) ?? 'null');
  } catch {
    return null;
  }
}
export function clearPairing() {
  localStorage.removeItem(PAIRING_KEY);
  localStorage.removeItem(QUEUE_KEY);
}
export async function pair(slug: string, code: string): Promise<Pairing> {
  return confirm({ slug, code, restaurant: '' });
}
/** Confirma que a sessão dá acesso à cozinha deste restaurante e guarda-a no aparelho. */
async function confirm(p: Pairing): Promise<Pairing> {
  const res = await request(p, '/kitchen/session');
  const { restaurant } = (await res.json()) as { restaurant: string };
  const done = { ...p, restaurant };
  localStorage.setItem(PAIRING_KEY, JSON.stringify(done));
  return done;
}

async function post<T>(path: string, body: unknown, bearer?: string): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(bearer ? { authorization: `Bearer ${bearer}` } : {}) },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new RejectedError(typeof data.message === 'string' ? data.message : `Erro ${res.status}`);
  return data as T;
}
export const login = (email: string, password: string) => post<LoginResult>('/auth/login', { email, password });
/** Entrada de quem tem conta de equipa (cozinha, gerente ou dono). */
export const enterAsStaff = (r: Extract<LoginResult, { kind: 'staff' }>) =>
  confirm({ slug: r.restaurant.slug, restaurant: r.restaurant.name, token: r.token, who: r.staff.name });
/** O administrador entra no restaurante escolhido. */
export async function enterAsAdmin(adminToken: string, slug: string): Promise<Pairing> {
  const r = await post<{ token: string; restaurant: { slug: string; name: string }; staff: { name: string } }>('/auth/admin/enter', { restaurant: slug }, adminToken);
  return confirm({ slug: r.restaurant.slug, restaurant: r.restaurant.name, token: r.token, who: r.staff.name });
}

// ---------- HTTP ----------
function authHeaders(p: Pick<Pairing, 'slug' | 'code' | 'token'>): Record<string, string> {
  return { 'x-tenant': p.slug, ...(p.token ? { authorization: `Bearer ${p.token}` } : { 'x-kitchen-token': p.code ?? '' }) };
}

async function request(p: Pick<Pairing, 'slug' | 'code' | 'token'>, path: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', ...authHeaders(p), ...init?.headers },
  });
  if (res.status === 401 || res.status === 404) throw new UnauthorizedError(p.token ? 'Sessão terminada. Entre de novo.' : 'Código ou restaurante inválido.');
  if (res.status === 403) throw new UnauthorizedError((await res.json().catch(() => ({}))).message ?? 'Sem acesso ao ecrã da cozinha.');
  if (res.status === 400) throw new RejectedError((await res.json().catch(() => ({}))).message ?? 'Pedido recusado.');
  if (!res.ok) throw new Error(`Erro ${res.status}`);
  return res;
}

export async function fetchOrders(p: Pairing): Promise<KitchenOrder[]> {
  return (await request(p, '/kitchen/orders')).json();
}

// ---------- fila offline ----------
export function pendingActions(): PendingAction[] {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY) ?? '[]');
  } catch {
    return [];
  }
}
function savePending(q: PendingAction[]) {
  localStorage.setItem(QUEUE_KEY, JSON.stringify(q));
}
export function enqueue(a: PendingAction) {
  savePending([...pendingActions(), a]);
}

/** Envia as acções pela ordem. Pára no primeiro erro de rede; descarta as que a API recusar. */
export async function flushQueue(p: Pairing): Promise<{ sent: number; rejected: string[]; remaining: number }> {
  const queue = pendingActions();
  let sent = 0;
  const rejected: string[] = [];
  while (queue.length) {
    const a = queue[0];
    try {
      await request(p, `/kitchen/orders/${a.orderId}/status`, { method: 'PATCH', body: JSON.stringify({ status: a.to }) });
      sent++;
    } catch (e) {
      if (e instanceof RejectedError) rejected.push(e.message);
      else break; // sem rede ou servidor em baixo: tenta mais tarde
    }
    queue.shift();
    savePending(queue);
  }
  return { sent, rejected, remaining: queue.length };
}

// ---------- tempo real ----------
/**
 * Liga-se ao stream SSE e chama onEvent a cada aviso. Religa sozinho com espera crescente.
 * Devolve uma função para desligar.
 */
export function subscribe(p: Pairing, handlers: { onEvent(type: string): void; onStatus(connected: boolean): void }): () => void {
  let stopped = false;
  let controller: AbortController | undefined;
  let retry = 1000;

  async function connect() {
    while (!stopped) {
      controller = new AbortController();
      try {
        const res = await fetch(`${API_URL}/kitchen/stream`, {
          headers: { ...authHeaders(p), accept: 'text/event-stream' },
          signal: controller.signal,
        });
        if (!res.ok || !res.body) throw new Error(`stream ${res.status}`);
        handlers.onStatus(true);
        handlers.onEvent('connected'); // recarregar a lista: pode ter perdido eventos enquanto estava desligado
        retry = 1000;

        const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
        let buffer = '';
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buffer += value;
          let idx;
          while ((idx = buffer.indexOf('\n\n')) >= 0) {
            const block = buffer.slice(0, idx);
            buffer = buffer.slice(idx + 2);
            const type = block.split('\n').find((l) => l.startsWith('event:'))?.slice(6).trim() ?? 'message';
            if (type !== 'heartbeat') handlers.onEvent(type);
          }
        }
      } catch {
        /* ligação perdida */
      }
      if (stopped) return;
      handlers.onStatus(false);
      await new Promise((r) => setTimeout(r, retry));
      retry = Math.min(retry * 2, 5_000);
    }
  }

  connect();
  return () => {
    stopped = true;
    controller?.abort();
  };
}

// ---------- som ----------
let audio: AudioContext | undefined;
/** Tem de ser chamado num clique (os browsers só deixam tocar som depois de uma interacção). */
export function unlockSound(): boolean {
  audio ??= new AudioContext();
  void audio.resume();
  return audio.state !== 'suspended';
}
export function soundReady(): boolean {
  return audio?.state === 'running';
}
export function playNewOrderChime() {
  if (!audio || audio.state !== 'running') return;
  const now = audio.currentTime;
  [880, 1175, 1568].forEach((freq, i) => {
    const osc = audio!.createOscillator();
    const gain = audio!.createGain();
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0.0001, now + i * 0.18);
    gain.gain.exponentialRampToValueAtTime(0.3, now + i * 0.18 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.18 + 0.35);
    osc.connect(gain).connect(audio!.destination);
    osc.start(now + i * 0.18);
    osc.stop(now + i * 0.18 + 0.4);
  });
}
