'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState } from 'react';
import { Icon, Shell, StatusChip, usePortal } from '../components/Shell';
import { ago, api, kz, PLAN_LABEL, type TenantRow } from '../lib/api';

export default function Home() {
  return (
    <Shell>
      <Tenants />
    </Shell>
  );
}

function Tenants() {
  const router = useRouter();
  const { user } = usePortal();
  const [rows, setRows] = useState<TenantRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState<'ALL' | 'ACTIVE' | 'SUSPENDED'>('ALL');

  useEffect(() => {
    api.tenants().then(setRows).catch((e: Error) => setError(e.message));
  }, []);

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    return (rows ?? []).filter((t) => (filter === 'ALL' || t.status === filter) && (!s || t.name.toLowerCase().includes(s) || t.slug.includes(s) || (t.contactName ?? '').toLowerCase().includes(s)));
  }, [rows, q, filter]);

  const active = rows?.filter((t) => t.status === 'ACTIVE').length ?? 0;
  const suspended = rows?.filter((t) => t.status === 'SUSPENDED').length ?? 0;
  const orders = rows?.reduce((s, t) => s + t.orders30d, 0) ?? 0;
  const sales = rows?.reduce((s, t) => s + t.sales30d, 0) ?? 0;
  const isAdmin = user.role === 'ADMIN';

  return (
    <>
      <div className="page__head">
        <div>
          <h1 className="page__title">Restaurantes</h1>
          <p className="page__sub">{isAdmin ? 'Todos os restaurantes, de todas as marcas.' : `Os restaurantes da marca ${user.brandName ?? ''}.`}</p>
        </div>
        <div className="page__spacer" />
        <Link href="/novo" className="btn btn--primary btn--lg"><Icon name="plus" /> Novo restaurante</Link>
      </div>

      <section className="kpis" aria-label="Resumo">
        <div className="card kpi"><div className="kpi__label">Restaurantes activos</div><div className="kpi__value num">{active}</div><div className="kpi__hint">{rows ? `${rows.length} no total` : '—'}</div></div>
        <div className="card kpi"><div className="kpi__label">Suspensos</div><div className="kpi__value num">{suspended}</div><div className="kpi__hint">Menu, caixa e cozinha parados</div></div>
        <div className="card kpi"><div className="kpi__label">Pedidos · 30 dias</div><div className="kpi__value num">{orders.toLocaleString('pt-AO')}</div><div className="kpi__hint">Confirmados, em todos os restaurantes</div></div>
        <div className="card kpi"><div className="kpi__label">Pagamentos · 30 dias</div><div className="kpi__value num">{kz(sales)}</div><div className="kpi__hint">Registados na caixa</div></div>
      </section>

      <div className="card">
        <div className="toolbar">
          <label className="search">
            <Icon name="search" />
            <span className="sr-only">Procurar restaurante</span>
            <input type="search" placeholder="Procurar por nome, endereço ou responsável" value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <select className="select" style={{ width: 170 }} value={filter} onChange={(e) => setFilter(e.target.value as typeof filter)} aria-label="Filtrar por estado">
            <option value="ALL">Todos os estados</option>
            <option value="ACTIVE">Activos</option>
            <option value="SUSPENDED">Suspensos</option>
          </select>
        </div>
        {error && <div className="alert alert--error" style={{ margin: 16 }} role="alert">{error}</div>}
        {!rows && !error && <p className="empty">A carregar…</p>}
        {rows && (
          <table className="table">
            <thead>
              <tr>
                <th>Restaurante</th>
                {isAdmin && <th>Marca</th>}
                <th>Plano</th>
                <th>Estado</th>
                <th className="right">Mesas</th>
                <th className="right">Pedidos 30 d</th>
                <th>Último pedido</th>
                <th aria-label="Abrir" />
              </tr>
            </thead>
            <tbody>
              {shown.map((t) => (
                <tr key={t.id} data-href onClick={() => router.push(`/r/${t.id}`)}>
                  <td>
                    <Link href={`/r/${t.id}`} className="cell-title" style={{ textDecoration: 'none' }} onClick={(e) => e.stopPropagation()}>{t.name}</Link>
                    <div className="cell-sub">{t.slug}{t.contactName ? ` · ${t.contactName}` : ''}</div>
                  </td>
                  {isAdmin && <td>{t.brand?.name ?? '—'}</td>}
                  <td><span className="chip chip--plain">{PLAN_LABEL[t.plan]}</span></td>
                  <td><StatusChip status={t.status} /></td>
                  <td className="right num">{t.tables}</td>
                  <td className="right num">{t.orders30d.toLocaleString('pt-AO')}</td>
                  <td className="muted">{ago(t.lastOrderAt)}</td>
                  <td className="right muted"><Icon name="chevron" /></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {rows && shown.length === 0 && (
          <div className="empty">
            {rows.length === 0 ? <>Ainda não há restaurantes. <Link className="link" href="/novo">Crie o primeiro</Link>.</> : 'Nenhum restaurante corresponde à procura.'}
          </div>
        )}
      </div>
    </>
  );
}
