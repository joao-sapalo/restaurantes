/**
 * Cliente da API do POS: sessão da equipa, pedidos HTTP e avisos em tempo real.
 * O restaurante (tenant) vem do domínio em produção; em desenvolvimento escolhe-se no ecrã de entrada.
 */
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
const SESSION_KEY = 'pos.session';

export type Role = 'OWNER' | 'MANAGER' | 'CASHIER' | 'WAITER' | 'KITCHEN';
export interface Session { tenant: string; token: string; staff: { id: string; name: string; role: Role } }

export type TableState = 'FREE' | 'OCCUPIED' | 'BILL_REQUESTED';
export interface FloorTable {
  id: string; number: number; label: string; zone: string; seats: number; shape: 'RECT' | 'ROUND';
  x: number; y: number; w: number; h: number; state: TableState;
  tab: { id: string; openedAt: string; people: number; total: number; paid: number } | null;
}
export interface TabItem { id: string; orderId: string; name: string; quantity: number; unitPrice: number; notes: string | null; status: string; state: string }
export interface TableDetail {
  table: { id: string; number: number; label: string; zone: string; seats: number };
  tab: null | {
    id: string; openedAt: string; people: number; billRequestedAt: string | null; total: number; paid: number; remaining: number;
    items: TabItem[]; payments: Array<{ id: string; method: string; amount: number; change: number | null; createdAt: string }>;
  };
}
export interface Dish { id: string; name: string; price: number; currency: string; available: boolean; has3d: boolean }
export interface Category { id: string; name: string; dishes: Dish[] }
export type PaymentMethod = 'CASH' | 'MULTICAIXA_EXPRESS' | 'CARD_TPA' | 'TRANSFER';

export class SessionExpired extends Error {}
export class ApiError extends Error {}

// ---------- sessão ----------
export function getSession(): Session | null {
  if (typeof window === 'undefined') return null;
  try {
    return JSON.parse(localStorage.getItem(SESSION_KEY) ?? 'null');
  } catch {
    return null;
  }
}
export function setSession(s: Session) { localStorage.setItem(SESSION_KEY, JSON.stringify(s)); }
export function clearSession() { localStorage.removeItem(SESSION_KEY); }
export function lastTenant(): string { return getSession()?.tenant ?? localStorage.getItem('pos.tenant') ?? 'demo'; }

// ---------- HTTP ----------
async function call<T>(path: string, init: RequestInit & { tenant?: string; auth?: boolean } = {}): Promise<T> {
  const s = getSession();
  const tenant = init.tenant ?? s?.tenant ?? 'demo';
  const headers: Record<string, string> = { 'content-type': 'application/json', 'x-tenant': tenant };
  if (init.auth !== false && s) headers.authorization = `Bearer ${s.token}`;
  const res = await fetch(`${API_URL}${path}`, { ...init, headers: { ...headers, ...(init.headers as Record<string, string>) } });
  if (res.status === 401 && init.auth !== false) {
    clearSession();
    throw new SessionExpired('Sessão expirada.');
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = typeof body.message === 'string' ? body.message : `Erro ${res.status}`;
    throw new ApiError(msg);
  }
  return body as T;
}

export const api = {
  tenant: (tenant: string) => call<{ slug: string; name: string; brand: { slug: string; name: string; tokens: BrandTokens } | null }>('/tenant', { tenant, auth: false }),
  login: (tenant: string, pin: string) =>
    call<{ token: string; staff: Session['staff'] }>('/auth/pin', { method: 'POST', tenant, auth: false, body: JSON.stringify({ pin }) }),
  floor: () => call<{ zones: string[]; tables: FloorTable[] }>('/pos/floor'),
  table: (id: string) => call<TableDetail>(`/pos/tables/${id}`),
  catalog: () => call<Category[]>('/pos/catalog'),
  openTable: (id: string, people: number) => call<{ tabId: string }>(`/pos/tables/${id}/open`, { method: 'POST', body: JSON.stringify({ people }) }),
  sendOrder: (id: string, items: Array<{ dishId: string; quantity: number; notes?: string }>) =>
    call<{ orderId: string; tabId: string }>(`/pos/tables/${id}/orders`, { method: 'POST', body: JSON.stringify({ items }) }),
  serve: (orderId: string) => call(`/pos/orders/${orderId}/status`, { method: 'PATCH', body: JSON.stringify({ status: 'SERVED' }) }),
  requestBill: (tabId: string) => call(`/pos/tabs/${tabId}/request-bill`, { method: 'POST' }),
  pay: (tabId: string, p: { method: PaymentMethod; amount: number; received?: number; customerNif?: string }) =>
    call<{ paymentId: string; change: number; remaining: number; closed: boolean }>(`/pos/tabs/${tabId}/payments`, { method: 'POST', body: JSON.stringify(p) }),
};

// ---------- tempo real ----------
/** Lê o stream SSE com fetch (o token vai no header, não no URL) e religa sozinho. */
export function subscribe(onEvent: (type: string) => void, onStatus?: (connected: boolean) => void): () => void {
  let stopped = false;
  let controller: AbortController | undefined;
  let retry = 1000;
  (async () => {
    while (!stopped) {
      const s = getSession();
      if (!s) return;
      controller = new AbortController();
      try {
        const res = await fetch(`${API_URL}/pos/stream`, {
          headers: { 'x-tenant': s.tenant, authorization: `Bearer ${s.token}`, accept: 'text/event-stream' },
          signal: controller.signal,
        });
        if (!res.ok || !res.body) throw new Error();
        onStatus?.(true);
        retry = 1000;
        const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
        let buf = '';
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += value;
          let i;
          while ((i = buf.indexOf('\n\n')) >= 0) {
            const block = buf.slice(0, i);
            buf = buf.slice(i + 2);
            const type = block.split('\n').find((l) => l.startsWith('event:'))?.slice(6).trim() ?? 'message';
            if (type !== 'heartbeat') onEvent(type);
          }
        }
      } catch {
        /* ligação perdida */
      }
      if (stopped) return;
      onStatus?.(false);
      await new Promise((r) => setTimeout(r, retry));
      retry = Math.min(retry * 2, 5000);
    }
  })();
  return () => {
    stopped = true;
    controller?.abort();
  };
}

// ---------- formatação ----------
/** Valores em unidades mínimas (cêntimos de Kz) → "8 500 Kz". */
export function kz(minor: number): string {
  const v = Math.round(minor / 100);
  return `${String(v).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f')} Kz`;
}
export function since(iso: string, now = Date.now()): string {
  const m = Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}`;
}

export interface BrandTokens {
  font: string; fontUrl?: string; primary: string; primaryText: string; onPrimary: string; bg: string; surface: string; floor: string;
  text: string; muted: string; line: string; soft: string; rail: string; railText: string; radius: string; dark: boolean; glyph: string;
}
