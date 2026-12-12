/** Ícones de traço (24×24). Decorativos por omissão: o texto ao lado dá o significado. */
const PATHS = {
  floor: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  orders: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  kitchen: 'M6 14h12v6H6zM6 14a4 4 0 1 1 2-7.5A4 4 0 0 1 16 6a4 4 0 1 1 2 8',
  cash: 'M3 7h18v12H3zM16 13h2M3 7l3-4h12l3 4',
  products: 'M3 12V3h9l9 9-9 9zM7.5 7.5h.01',
  stock: 'M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10',
  reports: 'M4 20V10M10 20V4M16 20v-7M22 20H2',
  settings: 'M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12M14 4v4M8 10v4M16 16v4',
  back: 'M15 18l-6-6 6-6',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM20 20l-3.5-3.5',
  logout: 'M15 4h4v16h-4M10 8l-4 4 4 4M6 12h10',
  dish: 'M4 13h16a8 8 0 0 1-16 0ZM9 9c0-2 2-2 2-4M14 9c0-2 2-2 2-4',
  grill: 'M12 3c1 3 4 4 4 8a4 4 0 0 1-8 0c0-2 1-3 2-4 0 2 1 3 2 3 0-3-1-5 0-7Z',
  snack: 'M4 18h16M6 18l2-8h8l2 8M10 6h4M12 6v4',
  drink: 'M7 3h10l-1 8a4 4 0 0 1-8 0ZM12 15v6M8 21h8',
  dessert: 'M4 21h16v-8H4zM4 13a8 4 0 0 1 16 0M12 5v4',
  seafood: 'M3 12c3-5 9-5 13 0-4 5-10 5-13 0ZM16 12l5-3v6zM8 11h.01',
  mcx: 'M8 2h8v20H8zM11 18h2',
  card: 'M3 6h18v12H3zM3 10h18M7 15h3',
  transfer: 'M4 8h13l-3-3M20 16H7l3 3',
  money: 'M3 7h18v10H3zM12 12h.01M7 12h.01M17 12h.01',
  check: 'M5 12l5 5L20 7',
} as const;

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 22, stroke = 1.8, d }: { name?: IconName; size?: number; stroke?: number; d?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d ?? (name ? PATHS[name] : '')} />
    </svg>
  );
}

/** Ícone por nome de categoria (fallback: prato). */
export function categoryIcon(name: string): IconName {
  const n = name.toLowerCase();
  if (n.includes('grelh')) return 'grill';
  if (n.includes('petisc')) return 'snack';
  if (n.includes('bebid')) return 'drink';
  if (n.includes('sobremes')) return 'dessert';
  if (n.includes('marisc')) return 'seafood';
  return 'dish';
}
