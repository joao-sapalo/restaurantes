'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { Shell, Toast } from '../../components/Shell';
import { api, kz, since, subscribe, type LiveOrder, type OrderStatus } from '../../lib/api';
import { useNow, useSession } from '../../lib/session';

type View = 'active' | 'today';
const STATUS: Record<OrderStatus, string> = {
  PENDING_CONFIRMATION: 'Por confirmar', CONFIRMED: 'Na cozinha', IN_PREPARATION: 'A preparar', READY: 'Pronto', SERVED: 'Servido', CANCELLED: 'Recusado',
};
/** Colunas da vista "Em curso", pela ordem do serviço */
const COLUMNS: Array<{ key: string; title: string; hint: string; match: OrderStatus[] }> = [
  { key: 'qr', title: 'Por confirmar', hint: 'Pedidos do QR: confirme na mesa antes de irem para a cozinha.', match: ['PENDING_CONFIRMATION'] },
  { key: 'kitchen', title: 'Na cozinha', hint: 'Confirmados ou a preparar.', match: ['CONFIRMED', 'IN_PREPARATION'] },
  { key: 'ready', title: 'Prontos para servir', hint: 'Leve à mesa e marque como servido.', match: ['READY'] },
];
/** A partir de quantos minutos um pedido fica a vermelho */
const LATE: Partial<Record<OrderStatus, number>> = { PENDING_CONFIRMATION: 5, CONFIRMED: 20, IN_PREPARATION: 20, READY: 5 };

/** Pedidos de todas as mesas, ao vivo. A sala confirma os do QR e marca os prontos como servidos sem abrir mesa a mesa. */
export default function PedidosPage() {
  const { session, handleError } = useSession();
  const now = useNow(15_000);
  const [view, setView] = useState<View>('active');
  const [orders, setOrders] = useState<LiveOrder[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setOrders(await api.orders(view));
      setError(null);
    } catch (e) {
      setError(handleError(e) || null);
    }
  }, [view, handleError]);

  useEffect(() => {
    if (!session) return;
    setOrders(null);
    void load();
    return subscribe((type) => {
      if (type.startsWith('ordering.') || type.startsWith('tabs.')) void load();
    });
  }, [session, load]);

  async function act(o: LiveOrder, what: 'confirm' | 'reject' | 'serve') {
    setBusy(o.id);
    try {
      if (what === 'confirm') await api.confirmOrder(o.id);
      else if (what === 'reject') await api.rejectOrder(o.id);
      else await api.serve(o.id);
      setToast(what === 'confirm' ? `${o.table.label}: pedido enviado para a cozinha.` : what === 'reject' ? `${o.table.label}: pedido recusado.` : `${o.table.label}: pedido servido.`);
      setTimeout(() => setToast(null), 3000);
      await load();
    } catch (e) {
      setError(handleError(e) || null);
    } finally {
      setBusy(null);
    }
  }

  const pending = orders?.filter((o) => o.status === 'PENDING_CONFIRMATION').length ?? 0;
  const subtitle = !orders ? 'A carregar…' : view === 'active'
    ? `${orders.length} em curso${pending ? ` · ${pending} por confirmar` : ''} · ao vivo`
    : `${orders.length} pedidos hoje · ${kz(orders.filter((o) => o.status !== 'CANCELLED' && o.status !== 'PENDING_CONFIRMATION').reduce((a, o) => a + o.total, 0))}`;

  return (
    <Shell
      title="Pedidos"
      subtitle={subtitle}
      actions={
        <div className="segmented" role="tablist" aria-label="Vista">
          <button type="button" role="tab" className="segmented__btn" aria-selected={view === 'active'} onClick={() => setView('active')}>Em curso</button>
          <button type="button" role="tab" className="segmented__btn" aria-selected={view === 'today'} onClick={() => setView('today')}>Todos de hoje</button>
        </div>
      }
    >
      <div className="page">
        {error && <div className="alert alert--error" role="alert">{error}</div>}
        {!orders ? (
          <div className="skeleton" />
        ) : view === 'active' ? (
          orders.length === 0 ? (
            <p className="empty">Nenhum pedido em curso. Os pedidos novos (do QR ou lançados na mesa) aparecem aqui sozinhos.</p>
          ) : (
            <div className="board">
              {COLUMNS.map((c) => {
                const list = orders.filter((o) => c.match.includes(o.status));
                return (
                  <section key={c.key} className="board__col" aria-labelledby={`col-${c.key}`}>
                    <header className="board__head">
                      <h2 id={`col-${c.key}`}>{c.title} <span className="board__count">{list.length}</span></h2>
                      <span className="muted">{c.hint}</span>
                    </header>
                    {list.length === 0 && <p className="empty">Nada aqui.</p>}
                    {list.map((o) => {
                      const ref = o.status === 'READY' ? o.readyAt ?? o.createdAt : o.createdAt;
                      const mins = Math.floor((now - new Date(ref).getTime()) / 60_000);
                      const late = mins >= (LATE[o.status] ?? 99);
                      return (
                        <article key={o.id} className="order-card" data-late={late}>
                          <div className="order-card__top">
                            <Link href={`/mesa/${o.table.id}`} className="order-card__table">{o.table.label}</Link>
                            <span className="order-card__age" title={new Date(ref).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })}>
                              {o.status === 'READY' ? 'pronto há ' : 'há '}{since(ref, now)}
                            </span>
                          </div>
                          <ul className="order-card__items">
                            {o.items.map((i) => (
                              <li key={i.id}>
                                <b>{i.quantity}×</b> {i.name}
                                {(i.options.length > 0 || i.notes) && <span className="sub">{[...i.options, i.notes].filter(Boolean).join(' · ')}</span>}
                              </li>
                            ))}
                          </ul>
                          <div className="order-card__foot">
                            <span className="num">{kz(o.total)}</span>
                            {o.status === 'PENDING_CONFIRMATION' && (
                              <span className="row-btns">
                                <button type="button" className="btn btn--sm" disabled={busy === o.id} onClick={() => act(o, 'reject')}>Recusar</button>
                                <button type="button" className="btn btn--sm btn--primary" disabled={busy === o.id} onClick={() => act(o, 'confirm')}>Confirmar</button>
                              </span>
                            )}
                            {o.status === 'READY' && (
                              <button type="button" className="btn btn--sm btn--primary" disabled={busy === o.id} onClick={() => act(o, 'serve')}>Servido</button>
                            )}
                            {(o.status === 'CONFIRMED' || o.status === 'IN_PREPARATION') && <span className="muted">{STATUS[o.status]}</span>}
                          </div>
                        </article>
                      );
                    })}
                  </section>
                );
              })}
            </div>
          )
        ) : orders.length === 0 ? (
          <p className="empty">Ainda não houve pedidos hoje.</p>
        ) : (
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr><th>Hora</th><th>Mesa</th><th>Pedido</th><th>Estado</th><th className="r">Valor</th></tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id} data-off={o.status === 'CANCELLED'}>
                    <td className="num">{new Date(o.createdAt).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })}</td>
                    <td><Link href={`/mesa/${o.table.id}`}>{o.table.label}</Link></td>
                    <td>{o.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}</td>
                    <td><span className="status-pill" data-status={o.status}>{STATUS[o.status]}</span></td>
                    <td className="r num">{o.status === 'CANCELLED' ? <s>{kz(o.total)}</s> : kz(o.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      <Toast message={toast} />
    </Shell>
  );
}
