'use client';
import Link from 'next/link';
import { useEffect, type ReactNode } from 'react';
import { useBrand } from '../lib/brand';
import { useCurrentSession } from '../lib/session';
import { Icon } from './icons';

const ROLE_LABEL: Record<string, string> = { OWNER: 'Dono', MANAGER: 'Gerente', CASHIER: 'Caixa', WAITER: 'Empregado', KITCHEN: 'Cozinha' };

/**
 * Cabeçalho e área de conteúdo de um ecrã do POS. A barra lateral é do AppFrame (fica montada entre ecrãs).
 * `active` já não é preciso: a secção activa vem do endereço. Fica aceite para não mexer em todos os ecrãs.
 */
export function Shell(props: { active?: string; title: ReactNode; subtitle?: ReactNode; back?: string; backLabel?: string; actions?: ReactNode; children: ReactNode }) {
  const brand = useBrand();
  const session = useCurrentSession();
  const plainTitle = typeof props.title === 'string' ? props.title : null;

  // Título do separador do browser: "Ecrã · Restaurante"
  useEffect(() => {
    if (plainTitle) document.title = [plainTitle, brand.restaurant].filter(Boolean).join(' · ');
  }, [plainTitle, brand.restaurant]);

  if (!session) return null;
  return (
    <div className="main">
      <header className="topbar">
        {props.back && (
          <Link href={props.back} className="icon-btn" aria-label={props.backLabel ?? 'Voltar'}>
            <Icon name="back" />
          </Link>
        )}
        <div className="topbar__head">
          <h1 className="topbar__title">{props.title}</h1>
          {props.subtitle && <div className="topbar__sub">{props.subtitle}</div>}
        </div>
        <div className="topbar__spacer" />
        {props.actions}
        <div className="topbar__who" title={`${ROLE_LABEL[session.staff.role] ?? ''} · ${brand.restaurant}`}>
          <strong>{session.staff.name}</strong>
          <span>{ROLE_LABEL[session.staff.role]} · {brand.restaurant}</span>
        </div>
      </header>
      <div className="content">{props.children}</div>
    </div>
  );
}

export function Toast({ message }: { message: string | null }) {
  return message ? <div className="toast" role="status">{message}</div> : null;
}
