'use client';
/**
 * Núcleo headless partilhado pelos 9 temas: dados, estado e regras de UI.
 * Nenhum tema chama a API directamente; usa estes hooks.
 */
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';

export interface DishMedia {
  imageUrl: string;
  videoHlsUrl?: string;
  modelGlbUrl?: string;   // Android / WebXR / visualizador 3D
  modelUsdzUrl?: string;  // iOS AR Quick Look
}
export interface Dish {
  id: string;
  name: string;
  description: string;
  price: number;      // unidades mínimas
  currency: string;
  allergens: string[];
  available: boolean;
  media: DishMedia;
}
export interface Category { id: string; name: string; dishes: Dish[] }
export interface CartLine { dish: Dish; quantity: number; notes?: string }

// ---------- configuração da sessão de mesa ----------
export interface Restaurant { slug: string; name: string; themeId: string; currency: string }

let config = { apiUrl: 'http://localhost:3001', tenant: 'demo', tableToken: '' };
let restaurant: Restaurant | undefined;
export function configureMenu(c: Partial<typeof config>) {
  config = { ...config, ...c };
}
async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${config.apiUrl}${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', 'x-tenant': config.tenant, ...init?.headers },
  });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).message ?? `Erro ${res.status}`);
  return res.json() as Promise<T>;
}

/** Carrega os dados públicos do restaurante (nome, tema). Chamado pela app antes de montar o tema. */
export async function loadRestaurant(): Promise<Restaurant> {
  restaurant = await api<Restaurant>('/tenant');
  return restaurant;
}
export function useRestaurant(): Restaurant {
  if (!restaurant) throw new Error('loadRestaurant() tem de correr antes de montar o tema.');
  return restaurant;
}

// ---------- formatação ----------
export function formatPrice(amount: number, currency: string, locale = 'pt-AO') {
  return new Intl.NumberFormat(locale, { style: 'currency', currency }).format(amount / 100);
}

// ---------- menu ----------
export function useMenu() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  useEffect(() => {
    api<Category[]>('/menu').then(setCategories).catch((e) => setError(e.message)).finally(() => setLoading(false));
  }, []);
  return { categories, isLoading, error };
}

// ---------- carrinho (store simples, sem dependências) ----------
let cart: CartLine[] = [];
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => (listeners.add(l), () => listeners.delete(l));

export function useCart() {
  const items = useSyncExternalStore(subscribe, () => cart, () => cart);
  const add = useCallback((dish: Dish, quantity = 1) => {
    const found = cart.find((l) => l.dish.id === dish.id);
    cart = found
      ? cart.map((l) => (l.dish.id === dish.id ? { ...l, quantity: l.quantity + quantity } : l))
      : [...cart, { dish, quantity }];
    track('add_to_cart', { dishId: dish.id });
    emit();
  }, []);
  const remove = useCallback((dishId: string) => {
    cart = cart.filter((l) => l.dish.id !== dishId);
    emit();
  }, []);
  const total = items.reduce((s, l) => s + l.dish.price * l.quantity, 0);
  const submit = useCallback(async () => {
    const r = await api<{ orderId: string }>(`/tables/${config.tableToken}/orders`, {
      method: 'POST',
      body: JSON.stringify({ items: cart.map((l) => ({ dishId: l.dish.id, quantity: l.quantity, notes: l.notes })) }),
    });
    track('order_placed', { orderId: r.orderId });
    cart = [];
    emit();
    return r.orderId;
  }, []);
  return { items, total, add, remove, submit };
}

// ---------- estado do pedido (polling; passará a WebSocket) ----------
export function useOrderStatus(orderId?: string) {
  const [status, setStatus] = useState<string>();
  useEffect(() => {
    if (!orderId) return;
    const load = () => api<{ status: string }>(`/orders/${orderId}`).then((o) => setStatus(o.status)).catch(() => {});
    load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, [orderId]);
  return { status };
}

// ---------- analytics ----------
/** Regista eventos (ex.: 'ar_open') para medir a conversão do AR. Por agora só no console. */
export function track(event: 'dish_view' | 'ar_open' | 'video_play' | 'add_to_cart' | 'order_placed', props?: Record<string, unknown>) {
  if (typeof window !== 'undefined') console.debug('[track]', event, props);
}
