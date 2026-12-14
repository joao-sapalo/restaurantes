'use client';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { canManage } from '../lib/api';
import { useSession } from '../lib/session';
import { Shell } from './Shell';

const SECTIONS = [
  { key: 'restaurante', label: 'Restaurante', href: '/definicoes', d: 'M4 10h16l-1.5-5h-13zM5 10v9h14v-9M9 19v-5h6v5' },
  { key: 'equipa', label: 'Equipa', href: '/definicoes/equipa', d: 'M16 19v-1a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v1M9.5 10a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM21 19v-1a4 4 0 0 0-3-3.9M16 4.1a3 3 0 0 1 0 5.8' },
  { key: 'mesas', label: 'Mesas e sala', href: '/definicoes/mesas', d: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z' },
  { key: 'montra', label: 'Montra', href: '/definicoes/montra', d: 'M3 5h18v12H3zM3 14l5-4 4 3 3-2 6 4M8 21h8M12 17v4' },
  { key: 'qr', label: 'QR das mesas', href: '/definicoes/qr', d: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2h-2zM18 18h2v2h-2zM14 18h2M18 14h2' },
] as const;
export type SettingsSection = (typeof SECTIONS)[number]['key'];

/** Estrutura das Definições: barra do POS + lista das secções à esquerda. Só para o dono e o gerente. */
export function SettingsFrame(props: { section: SettingsSection; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode }) {
  const { session } = useSession();
  if (!session) return null;
  return (
    <Shell active="definicoes" title="Definições" subtitle={props.subtitle ?? 'Só o dono e o gerente vêem esta área'} actions={props.actions}>
      <div className="page settings">
        {!canManage(session.staff.role) ? (
          <p className="empty">As definições do restaurante são só para o dono e o gerente.</p>
        ) : (
          <div className="settings__layout">
            <nav className="settings__nav" aria-label="Secções das definições">
              {SECTIONS.map((s) => (
                <Link key={s.key} href={s.href} className="settings__link" aria-current={s.key === props.section ? 'page' : undefined}>
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={s.d} /></svg>
                  {s.label}
                </Link>
              ))}
            </nav>
            {props.children}
          </div>
        )}
      </div>
    </Shell>
  );
}
