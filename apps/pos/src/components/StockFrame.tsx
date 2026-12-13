'use client';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { canManage } from '../lib/api';
import { useSession } from '../lib/session';
import { Shell } from './Shell';

const TABS = [
  { key: 'artigos', label: 'Artigos', href: '/stock' },
  { key: 'receitas', label: 'Receitas', href: '/stock/receitas' },
  { key: 'movimentos', label: 'Movimentos', href: '/stock/movimentos' },
] as const;
export type StockTab = (typeof TABS)[number]['key'];

/** Avisa o menu lateral (e quem estiver a ouvir) de que o stock mudou. */
export const stockChanged = () => window.dispatchEvent(new Event('mesaviva:stock'));

/** Estrutura do Stock: barra do POS e as três secções em separadores. Só para o dono e o gerente. */
export function StockFrame(props: { tab: StockTab; subtitle?: ReactNode; children: ReactNode }) {
  const { session } = useSession();
  if (!session) return null;
  return (
    <Shell
      active="stock"
      title="Stock"
      subtitle={props.subtitle}
      actions={
        <nav className="segmented" aria-label="Secções do stock">
          {TABS.map((t) => (
            <Link key={t.key} href={t.href} className="segmented__btn stock-tab" aria-current={t.key === props.tab ? 'page' : undefined}>{t.label}</Link>
          ))}
        </nav>
      }
    >
      <div className="page stock">
        {!canManage(session.staff.role) ? <p className="empty">O stock é só para o dono e o gerente.</p> : props.children}
      </div>
    </Shell>
  );
}
