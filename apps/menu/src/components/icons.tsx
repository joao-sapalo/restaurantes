/** Ícones de traço (24×24), herdam a cor do texto. */
const PATHS = {
  bell: 'M6 15V11a6 6 0 0 1 12 0v4l2 3H4zM10 21h4',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM20 20l-3.5-3.5',
  filter: 'M4 6h16M7 12h10M10 18h4',
  ar: 'M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3M12 8l4 2.2v4.6L12 17l-4-2.2v-4.6z',
  cube: 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM12 12l8-4.5M12 12v9M12 12 4 7.5',
  back: 'M15 18l-6-6 6-6',
  check: 'M5 12l5 5L20 7',
  clock: 'M12 7v5l3 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z',
  info: 'M12 8v5M12 16h.01M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18Z',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13',
  plate: 'M4 13h16a8 8 0 0 1-16 0ZM9 9c0-2 2-2 2-4M14 9c0-2 2-2 2-4',
  video: 'M4 6h12v12H4zM16 10l4-2v8l-4-2',
  photo: 'M4 6h16v12H4zM8 14l3-3 3 3 2-2 2 2',
  close: 'M6 6l12 12M18 6 6 18',
  plus: 'M12 5v14M5 12h14',
  receipt: 'M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6',
  list: 'M9 6h11M9 12h11M9 18h11M4 6h.01M4 12h.01M4 18h.01',
  flame: 'M12 3c1 4 5 5 5 10a5 5 0 0 1-10 0c0-3 2-4 2-7 1.5 1 2.5 2.5 3-3Z',
} as const;
export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 18, stroke = 2, path }: { name?: IconName; size?: number; stroke?: number; path?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={path ?? (name ? PATHS[name] : '')} />
    </svg>
  );
}

export function PlayIcon({ size = 10 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
      <path d="M7 4l13 8-13 8z" />
    </svg>
  );
}
