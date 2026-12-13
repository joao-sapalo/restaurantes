'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { api, getSession, setSession, type Brand, type PortalUser } from '../lib/api';

const PATHS = {
  store: 'M4 10h16l-1.5-5h-13zM5 10v9h14v-9M9 19v-5h6v5',
  plus: 'M12 5v14M5 12h14',
  users: 'M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM21 19v-1a4 4 0 0 0-3-3.9M16 4.1a3 3 0 0 1 0 5.8',
  key: 'M15 7a4 4 0 1 1-3.9 4.9L3 20v-3h3v-3h3l1.6-1.6A4 4 0 0 1 15 7Z',
  out: 'M15 17l5-5-5-5M20 12H9M12 20H5V4h7',
  search: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14ZM20 20l-3.5-3.5',
  back: 'M15 18l-6-6 6-6',
  chevron: 'M9 18l6-6-6-6',
  print: 'M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  check: 'M5 12l5 5L20 7',
  globe: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18ZM3 12h18M12 3c2.5 2.6 3.5 5.6 3.5 9s-1 6.4-3.5 9c-2.5-2.6-3.5-5.6-3.5-9s1-6.4 3.5-9Z',
} as const;
export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 18, path }: { name?: IconName; size?: number; path?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={path ?? (name ? PATHS[name] : '')} />
    </svg>
  );
}

interface PortalCtx { user: PortalUser; brands: Brand[]; flash: (m: string) => void }
const Ctx = createContext<PortalCtx | null>(null);
export function usePortal(): PortalCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error('usePortal fora do Shell');
  return c;
}

/**
 * Moldura das páginas com sessão: navegação à esquerda e cor da marca do revendedor.
 * Sem sessão válida, manda para /entrar.
 */
export function Shell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname();
  const [user, setUser] = useState<PortalUser | null>(null);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const s = getSession();
    if (!s) return router.replace('/entrar');
    setUser(s.user);
    api.me().then(setUser).catch(() => undefined);
    api.brands().then(setBrands).catch(() => undefined);
  }, [router]);

  // O revendedor trabalha com as cores da sua marca
  const own = user?.role === 'RESELLER' ? brands.find((b) => b.id === user.brandId) : undefined;
  useEffect(() => {
    const root = document.documentElement;
    if (own) {
      root.style.setProperty('--primary', own.primary);
      root.style.setProperty('--on-primary', own.onPrimary);
    }
    return () => {
      root.style.removeProperty('--primary');
      root.style.removeProperty('--on-primary');
    };
  }, [own]);

  if (!user) return null;
  const flash = (m: string) => {
    setToast(m);
    window.setTimeout(() => setToast((t) => (t === m ? null : t)), 2600);
  };
  const items: Array<{ href: string; label: string; icon: IconName; admin?: boolean }> = [
    { href: '/', label: 'Restaurantes', icon: 'store' },
    { href: '/novo', label: 'Novo restaurante', icon: 'plus' },
    { href: '/contas', label: 'Contas e marcas', icon: 'users', admin: true },
    { href: '/conta', label: 'A minha conta', icon: 'key' },
  ];
  const active = (href: string) => (href === '/' ? path === '/' || path.startsWith('/r/') : path.startsWith(href));

  return (
    <Ctx.Provider value={{ user, brands, flash }}>
      <div className="shell">
        <nav className="nav" aria-label="Portal">
          <div className="nav__brand">
            <span className="nav__logo">{own?.glyph ? <Icon path={own.glyph} size={20} /> : <Icon name="store" size={20} />}</span>
            <div>
              <div className="nav__name">{own ? own.name : 'MesaViva'}</div>
              <div className="nav__sub">{user.role === 'ADMIN' ? 'Plataforma' : 'Portal do revendedor'}</div>
            </div>
          </div>
          {items.filter((i) => !i.admin || user.role === 'ADMIN').map((i) => (
            <Link key={i.href} href={i.href} className="nav__item" aria-current={active(i.href) ? 'page' : undefined}>
              <Icon name={i.icon} /> {i.label}
            </Link>
          ))}
          <div className="nav__spacer" />
          <div className="nav__user">
            <strong>{user.name}</strong>
            <span className="muted">{user.email}</span>
          </div>
          <button type="button" className="nav__item" onClick={() => { setSession(null); router.replace('/entrar'); }}>
            <Icon name="out" /> Sair
          </button>
        </nav>
        <main className="page">{children}</main>
      </div>
      {toast && <div className="toast" role="status">{toast}</div>}
    </Ctx.Provider>
  );
}

export function StatusChip({ status }: { status: 'ACTIVE' | 'SUSPENDED' }) {
  return <span className={`chip chip--${status}`}>{status === 'ACTIVE' ? 'Activo' : 'Suspenso'}</span>;
}

/** Copia para a área de transferência e avisa. */
export function CopyButton({ text, label = 'Copiar' }: { text: string; label?: string }) {
  const { flash } = usePortal();
  return (
    <button type="button" className="btn btn--ghost" onClick={() => navigator.clipboard.writeText(text).then(() => flash('Copiado.'))}>
      <Icon name="copy" size={16} /> {label}
    </button>
  );
}
