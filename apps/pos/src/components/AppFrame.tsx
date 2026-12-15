'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { api, canManage, clearSession, KDS_URL, subscribe, type Role } from '../lib/api';
import { useBrand } from '../lib/brand';
import { useCurrentSession } from '../lib/session';
import { Icon, type IconName } from './icons';

const CASH: Role[] = ['OWNER', 'MANAGER', 'CASHIER'];

type NavItem = { key: string; label: string; icon: IconName; href: string; external?: boolean; show(role: Role): boolean };
const NAV: NavItem[] = [
  { key: 'painel', label: 'Painel', icon: 'dashboard', href: '/painel', show: canManage },
  { key: 'salao', label: 'Salão', icon: 'floor', href: '/salao', show: () => true },
  { key: 'pedidos', label: 'Pedidos', icon: 'orders', href: '/pedidos', show: () => true },
  { key: 'caixa', label: 'Caixa', icon: 'cash', href: '/caixa', show: (r) => CASH.includes(r) },
  { key: 'cozinha', label: 'Cozinha', icon: 'kitchen', href: KDS_URL, external: true, show: () => true },
  { key: 'produtos', label: 'Produtos', icon: 'products', href: '/produtos', show: canManage },
  { key: 'stock', label: 'Stock', icon: 'stock', href: '/stock', show: canManage },
  { key: 'relatorios', label: 'Relatórios', icon: 'reports', href: '/relatorios', show: canManage },
  { key: 'definicoes', label: 'Definições', icon: 'settings', href: '/definicoes', show: canManage },
];
/** Ecrãs que não são do POS (sem barra lateral) */
const BARE = ['/login'];
/** A ficha de uma mesa e o pagamento pertencem ao Salão */
const sectionOf = (path: string) => {
  const first = path.split('/')[1] ?? '';
  return first === 'mesa' ? 'salao' : first;
};

/**
 * Estrutura persistente do POS: a barra lateral fica montada entre ecrãs (não pisca nem volta a pedir dados).
 * Mostra avisos ao vivo: pedidos do QR por confirmar e artigos do stock a comprar.
 */
export function AppFrame({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const session = useCurrentSession();
  const brand = useBrand();
  const bare = pathname === '/' || BARE.some((p) => pathname.startsWith(p));
  const role = session?.staff.role;
  const manager = !!role && canManage(role);

  const [pending, setPending] = useState(0);
  const [stockNeed, setStockNeed] = useState(0);
  const [online, setOnline] = useState(true);

  const refreshPending = useCallback(() => {
    api.orders('active').then((o) => setPending(o.filter((x) => x.status === 'PENDING_CONFIRMATION').length)).catch(() => {});
  }, []);

  useEffect(() => {
    if (!session || bare) return;
    refreshPending();
    const stop = subscribe((type) => {
      if (type.startsWith('ordering.')) refreshPending();
    }, setOnline);
    return stop;
  }, [session, bare, refreshPending]);

  useEffect(() => {
    if (!manager || bare) return;
    let alive = true;
    const load = () => api.stockAlerts().then((r) => alive && setStockNeed(r.need)).catch(() => {});
    load();
    window.addEventListener('mesaviva:stock', load);
    return () => {
      alive = false;
      window.removeEventListener('mesaviva:stock', load);
    };
  }, [manager, bare]);

  if (bare) return <>{children}</>;
  // Sem sessão: cada ecrã manda para a entrada; aqui não se desenha nada para não piscar a barra
  if (!session || !role) return null;

  const active = sectionOf(pathname);
  const badge = (key: string) => (key === 'pedidos' ? pending : key === 'stock' ? stockNeed : 0);
  const badgeLabel = (key: string, n: number) => (key === 'pedidos' ? `${n} pedidos do QR por confirmar` : `${n} artigos precisam de compra`);

  return (
    <div className="shell">
      <nav className="rail" aria-label="Navegação principal">
        <div className="rail__brand" title={brand.brandName}>
          <Icon d={brand.glyph} size={24} stroke={2} />
        </div>
        {NAV.filter((item) => item.show(role)).map((item) => {
          const n = badge(item.key);
          return (
            <Link
              key={item.key} href={item.href} className="rail__item" prefetch={!item.external}
              aria-current={active === item.key ? 'page' : undefined}
              {...(item.external ? { target: '_blank', rel: 'noopener' } : {})}
            >
              <Icon name={item.icon} />
              {item.label}
              {n > 0 && <span className={`rail__badge${item.key === 'pedidos' ? ' rail__badge--alert' : ''}`} aria-label={badgeLabel(item.key, n)}>{n}</span>}
            </Link>
          );
        })}
        <div className="rail__spacer" />
        {!online && <span className="rail__offline" role="status" title="Sem ligação ao servidor. Os ecrãs voltam a actualizar quando a ligação voltar.">Sem ligação</span>}
        {session.admin ? (
          <Link href="/login?trocar=1" className="rail__item" title={`Administrador em ${brand.restaurant || session.tenant}`}>
            <Icon name="swap" />
            Trocar
          </Link>
        ) : (
          <Link href="/conta" className="rail__item" aria-current={active === 'conta' ? 'page' : undefined} title={`A minha conta (${session.staff.name})`}>
            <Icon name="user" />
            Conta
          </Link>
        )}
        <button type="button" className="rail__item" onClick={() => { clearSession(); router.replace('/login'); }} title={`Sair (${session.staff.name})`}>
          <Icon name="logout" />
          Sair
        </button>
      </nav>
      {children}
    </div>
  );
}
