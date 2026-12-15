/**
 * Portal do revendedor: cliente da API (/platform/*).
 * A sessão fica no localStorage deste browser e expira ao fim de 8 horas.
 */
export const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
const KEY = 'portal.session';

export type Role = 'ADMIN' | 'RESELLER';
export type Plan = 'ESSENCIAL' | 'PROFISSIONAL' | 'PREMIUM';
export type Status = 'ACTIVE' | 'SUSPENDED';

export interface PortalUser { id: string; name: string; email: string; role: Role; brandId: string | null; brandName: string | null }
export interface Session { token: string; user: PortalUser }
export interface Brand { id: string; slug: string; name: string; domain: string | null; primary: string; onPrimary: string; glyph: string; tenants: number; users: number }
export interface TenantRow {
  id: string; slug: string; name: string; status: Status; plan: Plan; createdAt: string; suspendedAt: string | null;
  contactName: string | null; contactPhone: string | null; brand: { id: string; name: string; slug: string } | null;
  tables: number; orders30d: number; sales30d: number; lastOrderAt: string | null;
}
export interface TenantDetail {
  id: string; slug: string; name: string; status: Status; plan: Plan; createdAt: string; suspendedAt: string | null; suspendReason: string | null;
  domain: string | null; nif: string | null; contactName: string | null; contactPhone: string | null; contactEmail: string | null;
  kitchenPaired: boolean; brand: { id: string; name: string; slug: string; domain: string | null } | null; menuHost: string | null;
  tables: Array<{ id: string; label: string; zone: string; url: string }>;
  staff: Array<{ id: string; name: string; email: string | null; role: string; active: boolean }>;
}
export interface NewTenantInput {
  brandId?: string; name: string; slug: string; plan: Plan; nif?: string; contactName: string; contactPhone?: string; contactEmail: string;
  tables: number; sampleMenu: boolean;
}
export interface Created {
  tenant: { id: string; slug: string; name: string };
  credentials: { ownerName: string; ownerEmail: string; ownerPassword: string; kitchenCode: string };
  tables: Array<{ label: string; url: string }>;
}
export interface AccountRow { id: string; email: string; name: string; role: Role; brandId: string | null; brandName: string | null; active: boolean; lastLoginAt: string | null }

export class ApiError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}

export function getSession(): Session | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Session) : null;
  } catch {
    return null;
  }
}
export function setSession(s: Session | null) {
  if (s) localStorage.setItem(KEY, JSON.stringify(s));
  else localStorage.removeItem(KEY);
}

async function call<T>(path: string, init: RequestInit & { auth?: boolean } = {}): Promise<T> {
  const s = getSession();
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  if (init.auth !== false && s) headers.authorization = `Bearer ${s.token}`;
  let res: Response;
  try {
    res = await fetch(`${API_URL}${path}`, { ...init, headers: { ...headers, ...(init.headers as Record<string, string>) } });
  } catch {
    throw new ApiError('Sem ligação ao servidor. Verifique a internet e tente de novo.', 0);
  }
  if (res.status === 401 && init.auth !== false) {
    setSession(null);
    if (typeof window !== 'undefined' && !location.pathname.startsWith('/entrar')) location.href = '/entrar';
  }
  const body = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    const msg = body && typeof body.message === 'string' ? body.message : Array.isArray(body?.message) ? body.message[0] : 'Não foi possível concluir. Tente de novo.';
    throw new ApiError(msg, res.status);
  }
  return body as T;
}

const post = (body?: unknown): RequestInit => ({ method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });
const patch = (body: unknown): RequestInit => ({ method: 'PATCH', body: JSON.stringify(body) });

export const api = {
  login: (email: string, password: string) => call<Session>('/platform/auth/login', { ...post({ email, password }), auth: false }),
  me: () => call<PortalUser>('/platform/auth/me'),
  changePassword: (current: string, next: string) => call<{ ok: true }>('/platform/auth/password', post({ current, next })),

  tenants: (q?: string) => call<TenantRow[]>(`/platform/tenants${q ? `?q=${encodeURIComponent(q)}` : ''}`),
  tenant: (id: string) => call<TenantDetail>(`/platform/tenants/${id}`),
  createTenant: (input: NewTenantInput) => call<Created>('/platform/tenants', post(input)),
  updateTenant: (id: string, data: Partial<Pick<TenantDetail, 'name' | 'plan' | 'nif' | 'contactName' | 'contactPhone' | 'contactEmail' | 'domain'>>) =>
    call<{ ok: true }>(`/platform/tenants/${id}`, patch(data)),
  suspend: (id: string, reason: string) => call<{ status: Status }>(`/platform/tenants/${id}/suspend`, post({ reason })),
  reactivate: (id: string) => call<{ status: Status }>(`/platform/tenants/${id}/reactivate`, post()),
  ownerPassword: (id: string, email?: string) =>
    call<{ ownerName: string; ownerEmail: string; ownerPassword: string }>(`/platform/tenants/${id}/owner-password`, post(email ? { email } : {})),
  kitchenCode: (id: string) => call<{ kitchenCode: string }>(`/platform/tenants/${id}/kitchen-code`, post()),
  addTables: (id: string, count: number) => call<{ added: number }>(`/platform/tenants/${id}/tables`, post({ count })),

  brands: () => call<Brand[]>('/platform/brands'),
  updateBrand: (id: string, domain: string | null) => call<{ ok: true }>(`/platform/brands/${id}`, patch({ domain })),
  accounts: () => call<AccountRow[]>('/platform/users'),
  createAccount: (data: { email: string; name: string; role: Role; brandId?: string }) => call<{ id: string; email: string; tempPassword: string }>('/platform/users', post(data)),
  setAccountActive: (id: string, active: boolean) => call<{ ok: true }>(`/platform/users/${id}`, patch({ active })),
  resetAccountPassword: (id: string) => call<{ tempPassword: string }>(`/platform/users/${id}/reset-password`, post()),
};

// ---------- formatação ----------
const nf = new Intl.NumberFormat('pt-AO', { maximumFractionDigits: 0 });
/** Cêntimos de Kz → "8 500 Kz" */
export const kz = (cents: number) => `${nf.format(Math.round(cents / 100)).replace(/\s/g, ' ')} Kz`;
export const date = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString('pt-AO', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Africa/Luanda' }) : '—');
export function ago(iso: string | null): string {
  if (!iso) return 'Sem pedidos';
  const d = (Date.now() - new Date(iso).getTime()) / 60_000;
  if (d < 60) return `há ${Math.max(1, Math.round(d))} min`;
  if (d < 1440) return `há ${Math.round(d / 60)} h`;
  const days = Math.round(d / 1440);
  return days === 1 ? 'ontem' : `há ${days} dias`;
}
export const PLAN_LABEL: Record<Plan, string> = { ESSENCIAL: 'Essencial', PROFISSIONAL: 'Profissional', PREMIUM: 'Premium' };
export const STATUS_LABEL: Record<Status, string> = { ACTIVE: 'Activo', SUSPENDED: 'Suspenso' };
export const ROLE_LABEL: Record<string, string> = { OWNER: 'Dono', MANAGER: 'Gerente', CASHIER: 'Caixa', WAITER: 'Empregado', KITCHEN: 'Cozinha' };

/** "Sabores da Banda" → "sabores-da-banda" (endereço do restaurante) */
export function slugify(name: string): string {
  return name
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40).replace(/-+$/, '');
}
