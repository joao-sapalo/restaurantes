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
export function configureMenu(c: Partial<typeof config>) {
  config = { ...config, ...c };
  loadCart();
}

export class MenuApiError extends Error {
  constructor(message: string, readonly status: number) { super(message); }
}
async function api<T>(path: string, init?: RequestInit): Promise<T> {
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
