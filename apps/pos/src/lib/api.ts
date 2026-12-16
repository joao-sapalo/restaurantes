/**
 * Cliente da API do POS: sessão da equipa, pedidos HTTP e avisos em tempo real.
 * O restaurante (tenant) vem do domínio em produção; em desenvolvimento escolhe-se no ecrã de entrada.
 */
const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001';
const SESSION_KEY = 'pos.session';

export type Role = 'OWNER' | 'MANAGER' | 'CASHIER' | 'WAITER' | 'KITCHEN';
export interface Session { tenant: string; token: string; staff: { id: string; name: string; role: Role }; /** Entrou como administrador da plataforma */ admin?: boolean }
/** Restaurante onde o administrador pode entrar */
export interface AdminRestaurant { slug: string; name: string; brand: string | null }
export type LoginResult =
  | { kind: 'staff'; token: string; restaurant: { slug: string; name: string }; staff: Session['staff'] }
  | { kind: 'admin'; adminToken: string; name: string; restaurants: AdminRestaurant[] };

export type TableState = 'FREE' | 'OCCUPIED' | 'BILL_REQUESTED';
export interface FloorTable {
  id: string; number: number; label: string; zone: string; seats: number; shape: 'RECT' | 'ROUND';
  x: number; y: number; w: number; h: number; state: TableState;
  /** Pedidos feitos pelo QR à espera de confirmação */
  pendingOrders: number;
  /** O cliente chamou o empregado pelo QR */
  waiterCalledAt: string | null;
  tab: { id: string; openedAt: string; people: number; total: number; paid: number } | null;
}
export interface TabItem { id: string; orderId: string; name: string; quantity: number; unitPrice: number; notes: string | null; options: string[]; status: string; state: string }
export interface TableDetail {
  table: { id: string; number: number; label: string; zone: string; seats: number; waiterCalledAt: string | null };
  tab: null | {
    id: string; openedAt: string; people: number; billRequestedAt: string | null; total: number; paid: number; remaining: number;
    /** Consumo sem taxa; taxa aplicada (% e valor); taxa que o restaurante propõe (0 = não usa) */
    subtotal: number; serviceRate: number; service: number; serviceOffer: number;
    items: TabItem[]; payments: Array<{ id: string; method: string; amount: number; change: number | null; reference: string | null; createdAt: string }>;
  };
}
export interface Dish { id: string; name: string; price: number; currency: string; available: boolean; has3d: boolean }
export interface Category { id: string; name: string; dishes: Dish[] }
export type PaymentMethod = 'CASH' | 'MULTICAIXA_EXPRESS' | 'CARD_TPA' | 'TRANSFER';

// ---------- gestão (dono e gerente) ----------
export type Period = 'day' | 'week' | 'month';
export interface Kpi { sales: number; orders: number; avgTicket: number; kitchenMinutes: number | null }
export interface Dashboard {
  period: Period; generatedAt: string;
  labels: { current: string; previous: string; vs: string; chartTitle: string };
  kpis: { current: Kpi; previous: Kpi; occupancy: { occupied: number; total: number } };
  series: { labels: string[]; current: Array<number | null>; previous: number[]; unit: 'hour' | 'day' };
  payments: Array<{ method: PaymentMethod; amount: number }>;
  closedTabs: number;
  top: Array<{ dishId: string; name: string; qty: number; amount: number }>;
  alerts: Array<{ level: 'critical' | 'warning'; kind: string; title: string; detail: string; href: string }>;
}
export interface AdminCategory { id: string; name: string; count: number }
export interface ProductRow {
  id: string; name: string; code: string | null; categoryId: string; price: number; available: boolean; showInMenu: boolean; showInPos: boolean;
  allergens: string[]; imageUrl: string | null; hasPhoto: boolean; hasVideo: boolean; has3d: boolean; optionGroups: number;
}
export interface OptionGroup { name: string; required: boolean; max: number; options: Array<{ label: string; price: number }> }
export interface ProductInput {
  name: string; description: string; categoryId: string; code: string; prepMinutes: number | null; price: number; vatRate: number;
  allergens: string[]; optionGroups: OptionGroup[]; available: boolean; showInMenu: boolean; showInPos: boolean;
}
export interface ProductMedia { imageUrl: string | null; videoUrl: string | null; modelGlbUrl: string | null; modelUsdzUrl: string | null }
export interface ProductDetail extends Omit<ProductInput, 'code'> { id: string; code: string | null; media: ProductMedia; updatedAt: string; updatedBy: string | null }
export type MediaKind = 'photo' | 'video' | 'model';
/** Alergénios que a API aceita (chaves em minúsculas, como chegam ao menu). */
export const ALLERGENS = ['glúten', 'leite', 'ovo', 'amendoim', 'frutos de casca rija', 'peixe', 'marisco', 'soja', 'sésamo', 'mostarda', 'aipo', 'sulfitos'];
// ---------- definições (dono e gerente) ----------
export type DayHours = { open: string; close: string } | null;
export interface OpeningHours { days: DayHours[] }
// ---------- pedidos, caixa e relatórios ----------
export type OrderStatus = 'PENDING_CONFIRMATION' | 'CONFIRMED' | 'IN_PREPARATION' | 'READY' | 'SERVED' | 'CANCELLED';
export interface LiveOrder {
  id: string; status: OrderStatus; createdAt: string; confirmedAt: string | null; readyAt: string | null;
  table: { id: string; label: string }; total: number;
  items: Array<{ id: string; name: string; quantity: number; notes: string | null; options: string[] }>;
}
export interface CashDay {
  date: string; received: number; sales: number; change: number; closedTabs: number; avgTicket: number;
  byMethod: Array<{ method: PaymentMethod; amount: number; count: number }>;
  payments: Array<{ id: string; at: string; method: PaymentMethod; amount: number; received: number | null; change: number | null; reference: string | null; tabId: string; table: string; staff: string }>;
  openTabs: Array<{ tabId: string; table: { id: string; label: string }; openedAt: string; billRequested: boolean; total: number; paid: number; due: number }>;
  openDue: number;
}
export interface SalesReport {
  from: string; to: string;
  totals: { sales: number; received: number; orders: number; tickets: number; avgTicket: number; cancelledOrders: number; cancelledAmount: number };
  days: Array<{ date: string; sales: number; orders: number; tickets: number; received: number }>;
  products: Array<{ name: string; category: string; qty: number; amount: number }>;
  categories: Array<{ name: string; qty: number; amount: number }>;
  methods: Array<{ method: PaymentMethod; amount: number; count: number }>;
  staff: Array<{ name: string; amount: number; tabs: number }>;
}

// ---------- montra imersiva ----------
export type ShowcaseTheme = 'NONE' | 'NATAL' | 'REVEILLON' | 'FESTAS';
export type SceneMove = 'in' | 'left' | 'right' | 'up';
export interface ShowcaseScene {
  id: string; imageUrl: string; label: string; kicker: string | null; title: string; body: string | null;
  move: SceneMove; side: 'l' | 'r'; cta: string | null; lines: Array<{ label: string; value: string }>;
}
export interface ShowcaseEvent { date: string; name: string; price: string | null; body: string | null }
export interface Showcase {
  enabled: boolean; theme: ShowcaseTheme; whatsapp: string | null; hours: string | null;
  scenes: ShowcaseScene[]; events: ShowcaseEvent[];
}

export interface RestaurantSettings {
  name: string; nif: string | null; phone: string | null; address: string | null; logoUrl: string | null; receiptFooter: string | null;
  openingHours: OpeningHours | null; defaultPayment: PaymentMethod; serviceRate: number; plan: string; menuUrl: string; openNow: boolean;
}
export type RestaurantInput = Pick<RestaurantSettings, 'name' | 'nif' | 'phone' | 'address' | 'receiptFooter' | 'openingHours' | 'defaultPayment' | 'serviceRate'>;
/** Talão de uma conta (aberta: para o cliente conferir; fechada: talão do pagamento). Não é factura AGT. */
export interface Receipt {
  restaurant: { name: string; nif: string | null; phone: string | null; address: string | null; logoUrl: string | null; receiptFooter: string | null; currency: string };
  number: string; final: boolean; table: string; people: number; openedAt: string; closedAt: string | null;
  waiter: string | null; cashier: string | null;
  lines: Array<{ name: string; options: string[]; quantity: number; unitPrice: number; total: number }>;
  subtotal: number; serviceRate: number; service: number; total: number; vat: number; paid: number; remaining: number;
  payments: Array<{ method: PaymentMethod; amount: number; received: number | null; change: number | null; reference: string | null }>;
  customerNif: string | null;
}
export interface StaffMember { id: string; name: string; email: string | null; role: Role; active: boolean; createdAt: string; lastLoginAt: string | null; isMe: boolean }
export type TableShape = 'RECT' | 'ROUND';
export interface AdminTable {
  id: string; number: number; label: string; zone: string; seats: number; shape: TableShape;
  x: number; y: number; w: number; h: number; token: string; url: string; hasOpenTab: boolean;
}
export type TableInput = Partial<Pick<AdminTable, 'number' | 'label' | 'zone' | 'seats' | 'shape' | 'x' | 'y' | 'w' | 'h'>>;
export const ROLE_LABEL: Record<Role, string> = { OWNER: 'Dono', MANAGER: 'Gerente', CASHIER: 'Caixa', WAITER: 'Empregado', KITCHEN: 'Cozinha' };

export const canManage = (role?: Role) => role === 'OWNER' || role === 'MANAGER';
/** Primeiro ecrã de cada função depois de entrar. A cozinha usa o seu próprio ecrã (KDS). */
export const KDS_URL = process.env.NEXT_PUBLIC_KDS_URL ?? 'http://localhost:3002';
export const homeFor = (role?: Role) => (role === 'KITCHEN' ? KDS_URL : canManage(role) ? '/painel' : '/salao');

export class SessionExpired extends Error {}
export class ApiError extends Error {}

// ---------- sessão ----------
/** Evento que avisa a app de que a sessão mudou (entrar, sair). Entre separadores usa-se o evento "storage". */
export const SESSION_EVENT = 'pos:session';
let cachedRaw: string | null | undefined;
let cached: Session | null = null;
/** Sessão guardada. Devolve sempre o mesmo objecto enquanto não mudar (para o useSyncExternalStore). */
export function getSession(): Session | null {
  if (typeof window === 'undefined') return null;
  const raw = localStorage.getItem(SESSION_KEY);
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    try {
      cached = JSON.parse(raw ?? 'null');
    } catch {
      cached = null;
    }
  }
  return cached;
}
export function setSession(s: Session) {
  localStorage.setItem(SESSION_KEY, JSON.stringify(s));
  window.dispatchEvent(new Event(SESSION_EVENT));
}
export function clearSession() {
  localStorage.removeItem(SESSION_KEY);
  sessionStorage.removeItem(ADMIN_KEY);
  window.dispatchEvent(new Event(SESSION_EVENT));
}
/** O sistema serve um só restaurante: o ABT Restaurante. */
export const RESTAURANT = process.env.NEXT_PUBLIC_RESTAURANT ?? 'abt-restaurante';
export function lastTenant(): string { return getSession()?.tenant ?? localStorage.getItem('pos.tenant') ?? RESTAURANT; }

/**
 * Token do administrador da plataforma (para trocar de restaurante sem voltar a escrever a palavra-passe).
 * Fica só neste separador (sessionStorage) e apaga-se ao sair.
 */
const ADMIN_KEY = 'pos.admin';
export const getAdminToken = () => (typeof window === 'undefined' ? null : sessionStorage.getItem(ADMIN_KEY));
export const setAdminToken = (t: string) => sessionStorage.setItem(ADMIN_KEY, t);

// ---------- HTTP ----------
async function call<T>(path: string, init: RequestInit & { tenant?: string; auth?: boolean } = {}): Promise<T> {
  const s = getSession();
  const tenant = init.tenant ?? s?.tenant ?? RESTAURANT;
  const headers: Record<string, string> = { 'x-tenant': tenant };
  // Com FormData é o browser que define o Content-Type (multipart com boundary).
  if (!(init.body instanceof FormData)) headers['content-type'] = 'application/json';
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

// ---------- stock (dono e gerente) ----------
export type StockUnit = 'KG' | 'L' | 'UN';
export type StockState = 'OK' | 'LOW' | 'OUT';
export type StockMoveKind = 'IN' | 'SALE' | 'LOSS' | 'COUNT';
/** Quantidades em unidades inteiras (kg, L, un); custos em cêntimos de Kz por unidade. */
export interface StockItem {
  id: string; name: string; category: string; unit: StockUnit; qty: number; minQty: number; avgCost: number; value: number;
  state: StockState; days: number | null; toBuy: number;
}
export interface StockOverview {
  items: StockItem[]; categories: string[];
  kpis: { count: number; need: number; out: number; low: number; value: number; lossesMonth: number; lossesCount: number };
  settings: { deduct: boolean; autoOff: boolean };
}
export interface StockMove { id: string; at: string; kind: StockMoveKind; item: string; unit: StockUnit; qty: number; value: number; who: string; why: string; paid: number | null; supplier: string | null }
export interface RecipeDish {
  id: string; name: string; category: string; price: number; vatRate: number; stockOut: boolean;
  lines: Array<{ itemId: string; qty: number }>; cost: number; doses: number | null; short: string | null;
}
export interface RecipeItem { id: string; name: string; unit: StockUnit; qty: number; avgCost: number; category: string }
export const LOSS_REASONS = ['Estragou', 'Caiu ou partiu', 'Passou o prazo', 'Refeição da equipa', 'Outro'] as const;
export const UNIT_LABEL: Record<StockUnit, string> = { KG: 'kg', L: 'L', UN: 'un' };
/** 6.4 → "6,4"; 0.35 → "0,35" (até 3 casas, sem zeros a mais). */
export function qtyText(n: number): string {
  return (Math.round(n * 1000) / 1000).toLocaleString('pt-PT', { maximumFractionDigits: 3 });
}
/** "0,35" ou "0.35" → 0.35; texto inválido → NaN. */
export function parseQty(s: string): number {
  const t = s.trim().replace(/\s/g, '').replace(',', '.');
  return /^\d+(\.\d{1,3})?$/.test(t) ? Number(t) : NaN;
}

export const api = {
  tenant: (tenant: string) => call<{ slug: string; name: string; brand: { slug: string; name: string; tokens: BrandTokens } | null; logoUrl: string | null; orderingOpen: boolean; defaultPayment: PaymentMethod }>('/tenant', { tenant, auth: false }),
  login: (email: string, password: string) => call<LoginResult>('/auth/login', { method: 'POST', auth: false, body: JSON.stringify({ email, password }) }),
  adminRestaurants: (adminToken: string) => call<AdminRestaurant[]>('/auth/admin/restaurants', { auth: false, headers: { authorization: `Bearer ${adminToken}` } }),
  adminEnter: (adminToken: string, restaurant: string) =>
    call<{ token: string; restaurant: { slug: string; name: string }; staff: Session['staff'] }>('/auth/admin/enter', {
      method: 'POST', auth: false, headers: { authorization: `Bearer ${adminToken}` }, body: JSON.stringify({ restaurant }),
    }),
  changePassword: (current: string, next: string) => call<{ ok: true }>('/auth/password', { method: 'POST', body: JSON.stringify({ current, next }) }),
  floor: () => call<{ zones: string[]; tables: FloorTable[] }>('/pos/floor'),
  table: (id: string) => call<TableDetail>(`/pos/tables/${id}`),
  catalog: () => call<Category[]>('/pos/catalog'),
  openTable: (id: string, people: number) => call<{ tabId: string }>(`/pos/tables/${id}/open`, { method: 'POST', body: JSON.stringify({ people }) }),
  sendOrder: (id: string, items: Array<{ dishId: string; quantity: number; notes?: string }>) =>
    call<{ orderId: string; tabId: string }>(`/pos/tables/${id}/orders`, { method: 'POST', body: JSON.stringify({ items }) }),
  serve: (orderId: string) => call(`/pos/orders/${orderId}/status`, { method: 'PATCH', body: JSON.stringify({ status: 'SERVED' }) }),
  /** Pedido do QR: confirmar (vai para a cozinha) ou recusar */
  confirmOrder: (orderId: string) => call(`/pos/orders/${orderId}/status`, { method: 'PATCH', body: JSON.stringify({ status: 'CONFIRMED' }) }),
  rejectOrder: (orderId: string) => call(`/pos/orders/${orderId}/status`, { method: 'PATCH', body: JSON.stringify({ status: 'CANCELLED' }) }),
  waiterAnswered: (tableId: string) => call(`/pos/tables/${tableId}/waiter-answered`, { method: 'POST' }),
  requestBill: (tabId: string) => call(`/pos/tabs/${tabId}/request-bill`, { method: 'POST' }),
  setService: (tabId: string, apply: boolean) =>
    call<{ serviceRate: number; service: number; total: number; remaining: number }>(`/pos/tabs/${tabId}/service`, { method: 'POST', body: JSON.stringify({ apply }) }),
  receipt: (tabId: string) => call<Receipt>(`/pos/tabs/${tabId}/receipt`),
  closeTab: (tabId: string) => call<{ tabId: string; closed: boolean }>(`/pos/tabs/${tabId}/close`, { method: 'POST' }),
  pay: (tabId: string, p: { method: PaymentMethod; amount: number; received?: number; customerNif?: string; reference?: string }) =>
    call<{ paymentId: string; change: number; remaining: number; closed: boolean }>(`/pos/tabs/${tabId}/payments`, { method: 'POST', body: JSON.stringify(p) }),
  dashboard: (period: Period) => call<Dashboard>(`/admin/dashboard?period=${period}`),
  products: () => call<{ categories: AdminCategory[]; products: ProductRow[] }>('/admin/products'),
  product: (id: string) => call<ProductDetail>(`/admin/products/${id}`),
  createProduct: (p: ProductInput) => call<{ id: string }>('/admin/products', { method: 'POST', body: JSON.stringify(p) }),
  updateProduct: (id: string, p: ProductInput) => call<{ id: string }>(`/admin/products/${id}`, { method: 'PUT', body: JSON.stringify(p) }),
  setAvailable: (id: string, available: boolean) => call(`/admin/products/${id}/availability`, { method: 'PATCH', body: JSON.stringify({ available }) }),
  createCategory: (name: string) => call<AdminCategory>('/admin/categories', { method: 'POST', body: JSON.stringify({ name }) }),
  uploadMedia: (id: string, kind: MediaKind, file: File) => {
    const form = new FormData();
    form.append('file', file);
    return call<{ slot: keyof ProductMedia; url: string; size: number }>(`/admin/products/${id}/media/${kind}`, { method: 'POST', body: form });
  },
  removeMedia: (id: string, kind: MediaKind) => call(`/admin/products/${id}/media/${kind}`, { method: 'DELETE' }),
  // pedidos, caixa, relatórios
  orders: (view: 'active' | 'today') => call<LiveOrder[]>(`/pos/orders?view=${view}`),
  cash: (date?: string) => call<CashDay>(`/pos/cash${date ? `?date=${date}` : ''}`),
  report: (from: string, to: string) => call<SalesReport>(`/admin/reports?from=${from}&to=${to}`),
  // definições
  restaurant: () => call<RestaurantSettings>('/admin/settings/restaurant'),
  saveRestaurant: (r: RestaurantInput) => call<{ ok: true; openNow: boolean }>('/admin/settings/restaurant', { method: 'PUT', body: JSON.stringify(r) }),
  uploadLogo: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return call<{ logoUrl: string }>('/admin/settings/restaurant/logo', { method: 'POST', body: form });
  },
  removeLogo: () => call('/admin/settings/restaurant/logo', { method: 'DELETE' }),
  showcase: () => call<{ showcase: Showcase; url: string; address: string | null }>('/admin/settings/showcase'),
  saveShowcase: (s: Showcase) => call<{ ok: true; enabled: boolean }>('/admin/settings/showcase', { method: 'PUT', body: JSON.stringify(s) }),
  uploadShowcasePhoto: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return call<{ imageUrl: string }>('/admin/settings/showcase/photo', { method: 'POST', body: form });
  },
  staff: () => call<StaffMember[]>('/admin/settings/staff'),
  createStaff: (name: string, email: string, role: Role) =>
    call<{ staff: { id: string; name: string; email: string; role: Role }; password: string }>('/admin/settings/staff', { method: 'POST', body: JSON.stringify({ name, email, role }) }),
  patchStaff: (id: string, p: { name?: string; email?: string; role?: Role; active?: boolean }) =>
    call<{ staff: { id: string; name: string; email: string | null; role: Role; active: boolean }; password: string | null }>(`/admin/settings/staff/${id}`, { method: 'PATCH', body: JSON.stringify(p) }),
  renewKitchenCode: () => call<{ kitchenCode: string }>('/admin/settings/kitchen-code', { method: 'POST' }),
  resetStaffPassword: (id: string) => call<{ password: string }>(`/admin/settings/staff/${id}/password`, { method: 'POST' }),
  adminTables: () => call<AdminTable[]>('/admin/tables'),
  createTable: (t: TableInput & { zone: string }) => call<AdminTable>('/admin/tables', { method: 'POST', body: JSON.stringify(t) }),
  updateTable: (id: string, t: TableInput) => call(`/admin/tables/${id}`, { method: 'PATCH', body: JSON.stringify(t) }),
  saveLayout: (tables: Array<{ id: string; x: number; y: number }>) => call('/admin/tables/layout', { method: 'PUT', body: JSON.stringify({ tables }) }),
  removeTable: (id: string) => call(`/admin/tables/${id}`, { method: 'DELETE' }),
  stock: () => call<StockOverview>('/admin/stock/items'),
  stockAlerts: () => call<{ need: number }>('/admin/stock/alerts'),
  createStockItem: (b: { name: string; category: string; unit: StockUnit; minQty: number; qty: number; unitCost: number }) =>
    call<{ id: string }>('/admin/stock/items', { method: 'POST', body: JSON.stringify(b) }),
  editStockItem: (id: string, b: Partial<{ name: string; category: string; minQty: number; active: boolean }>) =>
    call<{ ok: true }>(`/admin/stock/items/${id}`, { method: 'PATCH', body: JSON.stringify(b) }),
  stockEntry: (id: string, b: { qty: number; paid: number; supplier?: string }) =>
    call<{ qty: number; avgCost: number }>(`/admin/stock/items/${id}/entries`, { method: 'POST', body: JSON.stringify(b) }),
  stockLoss: (id: string, b: { qty: number; reason: (typeof LOSS_REASONS)[number]; note?: string }) =>
    call<{ qty: number; value: number }>(`/admin/stock/items/${id}/losses`, { method: 'POST', body: JSON.stringify(b) }),
  stockCount: (lines: Array<{ itemId: string; counted: number }>) =>
    call<{ changed: number; value: number }>('/admin/stock/counts', { method: 'POST', body: JSON.stringify({ lines }) }),
  stockMoves: (days: number, kind?: StockMoveKind) =>
    call<{ days: number; counts: Partial<Record<StockMoveKind, number>>; moves: StockMove[] }>(`/admin/stock/moves?days=${days}${kind ? `&kind=${kind}` : ''}`),
  recipes: () => call<{ items: RecipeItem[]; dishes: RecipeDish[] }>('/admin/stock/recipes'),
  saveRecipe: (dishId: string, lines: Array<{ itemId: string; qty: number }>) =>
    call<{ ok: true }>(`/admin/stock/recipes/${dishId}`, { method: 'PUT', body: JSON.stringify({ lines }) }),
  stockSettings: (b: { deduct: boolean; autoOff: boolean }) => call<{ deduct: boolean; autoOff: boolean }>('/admin/stock/settings', { method: 'PUT', body: JSON.stringify(b) }),
  rotateQr: (id: string) => call<{ id: string; token: string; url: string }>(`/admin/tables/${id}/rotate-qr`, { method: 'POST' }),
};

// ---------- tempo real ----------
type Listener = { onEvent: (type: string) => void; onStatus?: (connected: boolean) => void };
const listeners = new Set<Listener>();
let connected = false;
let stopLive: (() => void) | null = null;

/** Uma só ligação SSE para a app inteira (fetch: o token vai no header, não no URL). Religa sozinha. */
function startLive(): () => void {
  let stopped = false;
  let controller: AbortController | undefined;
  let retry = 1000;
  const setStatus = (c: boolean) => {
    connected = c;
    listeners.forEach((l) => l.onStatus?.(c));
  };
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
        setStatus(true);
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
            if (type !== 'heartbeat') listeners.forEach((l) => l.onEvent(type));
          }
        }
      } catch {
        /* ligação perdida */
      }
      if (stopped) return;
      setStatus(false);
      await new Promise((r) => setTimeout(r, retry));
      retry = Math.min(retry * 2, 5000);
    }
  })();
  return () => {
    stopped = true;
    controller?.abort();
    connected = false;
  };
}

/**
 * Avisos em tempo real (pedidos, cozinha, contas). Todos os ecrãs partilham a mesma ligação:
 * abre-se com o primeiro ouvinte e fecha-se quando o último sai.
 */
export function subscribe(onEvent: (type: string) => void, onStatus?: (connected: boolean) => void): () => void {
  const l: Listener = { onEvent, onStatus };
  listeners.add(l);
  if (!stopLive) stopLive = startLive();
  else if (connected) onStatus?.(true);
  return () => {
    listeners.delete(l);
    if (!listeners.size && stopLive) {
      stopLive();
      stopLive = null;
    }
  };
}

// ---------- formatação ----------
/** Nomes dos métodos de pagamento, iguais em todos os ecrãs (o cartão no TPA primeiro: é o mais usado). */
export const PAYMENT_LABEL: Record<PaymentMethod, string> = {
  CARD_TPA: 'Cartão Multicaixa (TPA)', CASH: 'Numerário', MULTICAIXA_EXPRESS: 'Multicaixa Express', TRANSFER: 'Transferência',
};
export const PAYMENT_METHODS = Object.keys(PAYMENT_LABEL) as PaymentMethod[];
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
  /** Cores dos gráficos, validadas para daltonismo e contraste em cada marca */
  chart1?: string; chart2?: string;
}
