'use client';
/**
 * Núcleo do menu do cliente: dados, carrinho e sessão da mesa. Sem UI.
 * A app do menu (apps/menu) usa estes hooks; nada aqui conhece cores ou layout.
 */
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

// ---------- tipos ----------
export interface BrandTokens {
  font: string; fontUrl?: string;
  primary: string; primaryText: string; onPrimary: string;
  bg: string; surface: string; floor?: string; text: string; muted: string; line: string; soft: string;
  rail?: string; railText?: string; radius: string; dark: boolean; glyph: string;
  /** Opcionais: derivam-se dos outros quando a marca não os define */
  radiusLg?: string; warn?: string; off?: string; feature?: string; featureFg?: string;
}
export interface Restaurant {
  slug: string; name: string; currency: string;
  brand: { slug: string; name: string; tokens: BrandTokens } | null;
  /** Logótipo carregado nas Definições do POS (null = usa o símbolo da marca) */
  logoUrl?: string | null;
  /** false fora do horário: o menu mostra-se, mas não se enviam pedidos */
  orderingOpen?: boolean;
  /** Tem montra imersiva publicada (página de apresentação na raiz do endereço) */
  showcase?: boolean;
}
export interface DishMedia {
  imageUrl: string;
  videoHlsUrl?: string;
  modelGlbUrl?: string;   // Android (Scene Viewer / WebXR) e visualizador 3D
  modelUsdzUrl?: string;  // iOS (AR Quick Look)
}
export interface OptionGroup { name: string; required: boolean; max: number; options: Array<{ label: string; price: number }> }
export interface Dish {
  id: string; name: string; description: string;
  price: number; currency: string; allergens: string[]; available: boolean;
  prepMinutes?: number | null;
  optionGroups: OptionGroup[];
  media: DishMedia;
}
export interface Category { id: string; name: string; dishes: Dish[] }
export interface ChosenOption { group: string; label: string; price: number }
export interface CartLine {
  /** Prato + opções + nota: duas linhas iguais juntam-se numa só */
  key: string;
  dish: Dish;
  quantity: number;
  options: ChosenOption[];
  notes: string;
}
export type OrderStatus = 'PENDING_CONFIRMATION' | 'CONFIRMED' | 'IN_PREPARATION' | 'READY' | 'SERVED' | 'CANCELLED';
export interface SessionOrder {
  id: string; number: string; status: OrderStatus;
  createdAt: string; confirmedAt: string | null; readyAt: string | null;
  items: Array<{ name: string; quantity: number; unitPrice: number; options: string[]; notes: string | null }>;
}
export interface TableSession {
  table: { label: string };
  waiterCalledAt: string | null;
  tab: { total: number; paid: number; billRequestedAt: string | null } | null;
  orders: SessionOrder[];
}

// ---------- configuração ----------
let config = { apiUrl: 'http://localhost:3001', tenant: 'abt-restaurante', tableToken: '' };
let restaurant: Restaurant | undefined;
export function configureMenu(c: Partial<typeof config> & { demo?: DemoData }) {
  const { demo: d, ...rest } = c;
  config = { ...config, ...rest };
  if (d) demo = d;
  loadCart();
}

// ---------- modo de demonstração (sem servidor) ----------
/** Dados guardados no próprio site: o menu abre sem API e os pedidos ficam só no telemóvel. */
export interface DemoData { restaurant: Restaurant; menu: Category[]; tableLabel: string }
let demo: DemoData | undefined;
export const isDemo = () => Boolean(demo);

interface DemoOrder { id: string; number: string; at: number; items: SessionOrder['items'] }
interface DemoState { waiterAt: number | null; billAt: number | null; orders: DemoOrder[] }
const demoKey = () => `mesaviva:demo:${config.tenant}`;
function demoState(): DemoState {
  try { return JSON.parse(sessionStorage.getItem(demoKey()) ?? '') as DemoState; } catch { return { waiterAt: null, billAt: null, orders: [] }; }
}
function saveDemo(st: DemoState) {
  try { sessionStorage.setItem(demoKey(), JSON.stringify(st)); } catch { /* modo privado */ }
}
/** O pedido avança sozinho, como se o garçon e a cozinha estivessem a trabalhar. */
function demoStatus(at: number): OrderStatus {
  const s = (Date.now() - at) / 1000;
  return s < 10 ? 'PENDING_CONFIRMATION' : s < 25 ? 'CONFIRMED' : s < 45 ? 'IN_PREPARATION' : s < 90 ? 'READY' : 'SERVED';
}
async function demoApi<T>(path: string, init?: RequestInit): Promise<T> {
  const d = demo!;
  await new Promise((r) => setTimeout(r, 250));
  const st = demoState();
  const iso = (t: number | null) => (t ? new Date(t).toISOString() : null);
  if (path === '/tenant') return { ...d.restaurant, orderingOpen: true } as T;
  if (path === '/menu') return d.menu as T;
  const dishes = new Map(d.menu.flatMap((c) => c.dishes.map((x) => [x.id, x] as const)));
  if (path.endsWith('/session')) {
    // A chamada ao garçon apaga-se sozinha ao fim de 1 minuto ("já fui à mesa")
    if (st.waiterAt && Date.now() - st.waiterAt > 60_000) { st.waiterAt = null; saveDemo(st); }
    const orders: SessionOrder[] = st.orders.map((o) => {
      const status = demoStatus(o.at);
      return {
        id: o.id, number: o.number, status, createdAt: new Date(o.at).toISOString(), items: o.items,
        confirmedAt: status === 'PENDING_CONFIRMATION' ? null : new Date(o.at + 10_000).toISOString(),
        readyAt: ['READY', 'SERVED'].includes(status) ? new Date(o.at + 45_000).toISOString() : null,
      };
    });
    const total = orders.filter((o) => o.status !== 'PENDING_CONFIRMATION').reduce((s, o) => s + o.items.reduce((a, i) => a + i.unitPrice * i.quantity, 0), 0);
    return {
      table: { label: d.tableLabel }, waiterCalledAt: iso(st.waiterAt),
      tab: orders.length ? { total, paid: 0, billRequestedAt: iso(st.billAt) } : null,
      orders,
    } as T;
  }
  if (path.endsWith('/orders')) {
    const body = JSON.parse(String(init?.body ?? '{}')) as { items: Array<{ dishId: string; quantity: number; notes?: string; options: Array<{ group: string; label: string }> }> };
    const id = `demo-${Date.now()}`;
    st.orders.push({
      id, number: String(st.orders.length + 1), at: Date.now(),
      items: body.items.map((i) => {
        const dish = dishes.get(i.dishId);
        const opts = i.options.map((o) => dish?.optionGroups.find((g) => g.name === o.group)?.options.find((x) => x.label === o.label)?.price ?? 0);
        return { name: dish?.name ?? 'Prato', quantity: i.quantity, unitPrice: (dish?.price ?? 0) + opts.reduce((a, b) => a + b, 0), options: i.options.map((o) => o.label), notes: i.notes ?? null };
      }),
    });
    saveDemo(st);
    return { orderId: id } as T;
  }
  if (path.endsWith('/call-waiter')) { st.waiterAt = Date.now(); saveDemo(st); return { calledAt: iso(st.waiterAt) } as T; }
  if (path.endsWith('/request-bill')) { st.billAt = Date.now(); saveDemo(st); return { billRequestedAt: iso(st.billAt) } as T; }
  throw new MenuApiError('Não disponível na demonstração.', 404);
}

export class MenuApiError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}
async function api<T>(path: string, init?: RequestInit): Promise<T> {
  if (demo) return demoApi<T>(path, init);
  let res: Response;
  try {
    res = await fetch(`${config.apiUrl}${path}`, {
      ...init,
      headers: { 'content-type': 'application/json', 'x-tenant': config.tenant, ...init?.headers },
    });
  } catch {
    throw new MenuApiError('Sem ligação. Verifique a internet e tente de novo.', 0);
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new MenuApiError(typeof body.message === 'string' ? body.message : `Erro ${res.status}`, res.status);
  return body as T;
}

/** Dados públicos do restaurante (nome e marca). Corre antes de montar o menu. */
export async function loadRestaurant(): Promise<Restaurant> {
  restaurant = await api<Restaurant>('/tenant');
  return restaurant;
}
export function useRestaurant(): Restaurant {
  if (!restaurant) throw new Error('loadRestaurant() tem de correr antes de montar o menu.');
  return restaurant;
}

// ---------- formatação ----------
/** 850000 → "8 500 Kz" (cêntimos de kwanza, sem casas decimais) */
export function kz(minor: number) {
  // Na demonstração os preços ainda não estão definidos: não se inventam valores
  if (demo && minor === 0) return 'A indicar';
  return `${String(Math.round(minor / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} Kz`;
}

// ---------- menu ----------
export function useMenu() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  useEffect(() => {
    api<Category[]>('/menu')
      .then((c) => setCategories(c.map((cat) => ({ ...cat, dishes: cat.dishes.map((d) => ({ ...d, optionGroups: d.optionGroups ?? [] })) }))))
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);
  return { categories, isLoading, error };
}

// ---------- carrinho (guardado no telemóvel, por mesa) ----------
let cart: CartLine[] = [];
const listeners = new Set<() => void>();
const storageKey = () => `mesaviva:carrinho:${config.tenant}:${config.tableToken}`;
function emit() {
  try { sessionStorage.setItem(storageKey(), JSON.stringify(cart)); } catch { /* modo privado */ }
  listeners.forEach((l) => l());
}
function loadCart() {
  try { cart = JSON.parse(sessionStorage.getItem(storageKey()) ?? '[]') as CartLine[]; } catch { cart = []; }
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));
const EMPTY: CartLine[] = [];

export const lineKey = (dishId: string, options: ChosenOption[], notes: string) =>
  [dishId, ...options.map((o) => `${o.group}=${o.label}`).sort(), notes.trim().toLowerCase()].join('|');
export const unitPrice = (l: Pick<CartLine, 'dish' | 'options'>) => l.dish.price + l.options.reduce((s, o) => s + o.price, 0);

export function useCart() {
  const items = useSyncExternalStore(subscribe, () => cart, () => EMPTY);
  const add = useCallback((dish: Dish, quantity = 1, options: ChosenOption[] = [], notes = '') => {
    const key = lineKey(dish.id, options, notes);
    const found = cart.find((l) => l.key === key);
    cart = found
      ? cart.map((l) => (l.key === key ? { ...l, quantity: Math.min(50, l.quantity + quantity) } : l))
      : [...cart, { key, dish, quantity, options, notes: notes.trim() }];
    track('add_to_cart', { dishId: dish.id });
    emit();
  }, []);
  const setQuantity = useCallback((key: string, quantity: number) => {
    cart = quantity <= 0 ? cart.filter((l) => l.key !== key) : cart.map((l) => (l.key === key ? { ...l, quantity: Math.min(50, quantity) } : l));
    emit();
  }, []);
  const total = items.reduce((s, l) => s + unitPrice(l) * l.quantity, 0);
  const count = items.reduce((s, l) => s + l.quantity, 0);
  /** Envia o pedido. O servidor recalcula os preços; o empregado confirma antes de ir para a cozinha. */
  const submit = useCallback(async () => {
    const r = await api<{ orderId: string }>(`/tables/${config.tableToken}/orders`, {
      method: 'POST',
      body: JSON.stringify({
        items: cart.map((l) => ({
          dishId: l.dish.id, quantity: l.quantity, notes: l.notes || undefined,
          options: l.options.map((o) => ({ group: o.group, label: o.label })),
        })),
      }),
    });
    track('order_placed', { orderId: r.orderId });
    cart = [];
    emit();
    return r.orderId;
  }, []);
  return { items, total, count, add, setQuantity, submit };
}

// ---------- sessão da mesa (estado dos pedidos, conta, chamadas) ----------
export function useTableSession(pollMs = 5000) {
  const [session, setSession] = useState<TableSession>();
  const [error, setError] = useState<MenuApiError>();
  const refresh = useCallback(async () => {
    try {
      setSession(await api<TableSession>(`/tables/${config.tableToken}/session`));
      setError(undefined);
    } catch (e) {
      setError(e as MenuApiError);
    }
  }, []);
  useEffect(() => {
    void refresh();
    const t = setInterval(() => { if (document.visibilityState === 'visible') void refresh(); }, pollMs);
    return () => clearInterval(t);
  }, [refresh, pollMs]);
  return { session, error, refresh };
}

export const callWaiter = () => api<{ calledAt: string }>(`/tables/${config.tableToken}/call-waiter`, { method: 'POST' });
export const requestBill = () => api<{ billRequestedAt: string }>(`/tables/${config.tableToken}/request-bill`, { method: 'POST' });

// ---------- analytics ----------
/** Regista eventos (ex.: 'ar_open') para medir a conversão do AR. Por agora só na consola. */
export function track(event: 'dish_view' | 'ar_open' | 'video_play' | 'add_to_cart' | 'order_placed', props?: Record<string, unknown>) {
  if (typeof window !== 'undefined') console.debug('[track]', event, props);
}
