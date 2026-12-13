'use client';
import Link from 'next/link';
import { useEffect, useState, type ReactNode } from 'react';
import { useBrand } from '../lib/brand';
import { useSession } from '../lib/session';
import { api, canManage } from '../lib/api';
import { Icon, type IconName } from './icons';

const KDS_URL = process.env.NEXT_PUBLIC_KDS_URL ?? 'http://localhost:3002';

type NavItem = { label: string; icon: IconName; href?: string; external?: boolean; key: string; managers?: boolean };
const NAV: NavItem[] = [
  { key: 'painel', label: 'Painel', icon: 'dashboard', href: '/painel', managers: true },
  { key: 'salao', label: 'Salão', icon: 'floor', href: '/salao' },
  { key: 'pedidos', label: 'Pedidos', icon: 'orders' },
  { key: 'cozinha', label: 'Cozinha', icon: 'kitchen', href: KDS_URL, external: true },
  { key: 'caixa', label: 'Caixa', icon: 'cash' },
  { key: 'produtos', label: 'Produtos', icon: 'products', href: '/produtos', managers: true },
  { key: 'stock', label: 'Stock', icon: 'stock', href: '/stock', managers: true },
  { key: 'relatorios', label: 'Relatórios', icon: 'reports' },
  { key: 'definicoes', label: 'Definições', icon: 'settings', href: '/definicoes', managers: true },
];

/** Estrutura comum: barra lateral da marca + barra de topo + conteúdo. */
export function Shell(props: { active: string; title: ReactNode; subtitle?: ReactNode; back?: string; backLabel?: string; actions?: ReactNode; children: ReactNode }) {
  const brand = useBrand();
  const { session, logout } = useSession();
  const manager = !!session && canManage(session.staff.role);
  // Quantos artigos precisam de compra: aviso no menu Stock (actualiza quando o stock muda)
  const [stockNeed, setStockNeed] = useState(0);
  useEffect(() => {
    if (!manager) return;
    let alive = true;
    const load = () => api.stockAlerts().then((r) => alive && setStockNeed(r.need)).catch(() => {});
    load();
    window.addEventListener('mesaviva:stock', load);
    return () => { alive = false; window.removeEventListener('mesaviva:stock', load); };
  }, [manager]);
  if (!session) return null;

  return (
    <div className="shell">
      <nav className="rail" aria-label="Navegação principal">
        <div className="rail__brand" title={brand.brandName}>
          <Icon d={brand.glyph} size={24} stroke={2} />
        </div>
        {NAV.filter((item) => !item.managers || canManage(session.staff.role)).map((item) =>
          item.href ? (
            <Link key={item.key} href={item.href} className="rail__item" aria-current={props.active === item.key ? 'page' : undefined} target={item.external ? '_blank' : undefined}>
              <Icon name={item.icon} />
              {item.label}
              {item.key === 'stock' && stockNeed > 0 && <span className="rail__badge" aria-label={`${stockNeed} artigos precisam de compra`}>{stockNeed}</span>}
            </Link>
          ) : (
            <span key={item.key} className="rail__item" aria-disabled="true" title="Em breve" aria-label={`${item.label} (em breve)`}>
              <Icon name={item.icon} />
              {item.label}
            </span>
          ),
        )}
        <div className="rail__spacer" />
        <button type="button" className="rail__item" onClick={logout} title={`Sair (${session.staff.name})`}>
          <Icon name="logout" />
          Sair
        </button>
      </nav>
      <div className="main">
        <header className="topbar">
          {props.back && (
            <Link href={props.back} className="icon-btn" aria-label={props.backLabel ?? 'Voltar'}>
              <Icon name="back" />
            </Link>
          )}
          <div>
            <h1 className="topbar__title">{props.title}</h1>
            {props.subtitle && <div className="topbar__sub">{props.subtitle}</div>}
          </div>
          <div className="topbar__spacer" />
          {props.actions}
          <div className="topbar__sub">
            <strong>{session.staff.name}</strong> · {brand.restaurant}
          </div>
        </header>
        <div className="content">{props.children}</div>
      </div>
    </div>
  );
}

export function Toast({ message }: { message: string | null }) {
  return message ? <div className="toast" role="status">{message}</div> : null;
}
