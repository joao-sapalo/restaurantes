'use client';
import { kz, type OrderStatus, type SessionOrder, type TableSession } from '@mesaviva/menu-core';
import { Icon } from './icons';

const STEPS: Array<{ label: string; reached: OrderStatus[] }> = [
  { label: 'Enviado', reached: ['PENDING_CONFIRMATION', 'CONFIRMED', 'IN_PREPARATION', 'READY', 'SERVED'] },
  { label: 'Confirmado pelo empregado', reached: ['CONFIRMED', 'IN_PREPARATION', 'READY', 'SERVED'] },
  { label: 'Na cozinha', reached: ['IN_PREPARATION', 'READY', 'SERVED'] },
  { label: 'Pronto a servir', reached: ['READY', 'SERVED'] },
  { label: 'Servido', reached: ['SERVED'] },
];
const HEADLINE: Record<OrderStatus, [string, string]> = {
  PENDING_CONFIRMATION: ['Pedido enviado', 'À espera que o empregado confirme.'],
  CONFIRMED: ['Pedido confirmado', 'Vai já para a cozinha.'],
  IN_PREPARATION: ['Na cozinha', 'O seu pedido está a ser preparado.'],
  READY: ['Pronto!', 'O empregado está a trazer o seu pedido.'],
  SERVED: ['Bom apetite', 'Tudo servido. Pode pedir mais quando quiser.'],
  CANCELLED: ['Pedido não confirmado', 'O empregado não confirmou este pedido. Fale com ele, se precisar.'],
};
const SHORT: Record<OrderStatus, string> = {
  PENDING_CONFIRMATION: 'A confirmar', CONFIRMED: 'Confirmado', IN_PREPARATION: 'Na cozinha', READY: 'Pronto', SERVED: 'Servido', CANCELLED: 'Não confirmado',
};
const hhmm = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString('pt-AO', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Luanda' }) : '');

function stepTime(order: SessionOrder, i: number) {
  if (i === 0) return hhmm(order.createdAt);
  if (i === 1) return hhmm(order.confirmedAt);
  if (i === 3) return hhmm(order.readyAt);
  return '';
}

export function StatusScreen({ session, tableLabel, waiterCalled, onMenu, onCallWaiter, onRequestBill }: {
  session?: TableSession; tableLabel: string; waiterCalled: boolean;
  onMenu: () => void; onCallWaiter: () => void; onRequestBill: () => void;
}) {
  const orders = session?.orders ?? [];
  const latest = orders[orders.length - 1];
  const others = orders.slice(0, -1).reverse();
  const billRequested = Boolean(session?.tab?.billRequestedAt);
  // Só se pede a conta quando já há alguma coisa confirmada nela
  const canAskBill = Boolean(session?.tab && session.tab.total > 0) && !billRequested;

  // Conta da mesa: todos os pedidos não recusados, agrupados por prato e opções
  const bill = new Map<string, { label: string; qty: number; total: number }>();
  for (const o of orders) {
    // Os pedidos por confirmar ainda não entram na conta (o empregado pode recusá-los)
    if (o.status === 'CANCELLED' || o.status === 'PENDING_CONFIRMATION') continue;
    for (const i of o.items) {
      const label = i.options.length ? `${i.name} (${i.options.join(', ')})` : i.name;
      const row = bill.get(label) ?? { label, qty: 0, total: 0 };
      row.qty += i.quantity;
      row.total += i.unitPrice * i.quantity;
      bill.set(label, row);
    }
  }

  if (!session) return <p className="mv-center">A carregar…</p>;

  return (
    <div className="mv-page" style={{ paddingBottom: 170 }}>
      {latest ? (
        <>
          <header className={`mv-status${latest.status === 'CANCELLED' ? ' mv-status--cancelled' : ''}`}>
            <span className="mv-status__kicker">{tableLabel} · pedido n.º {latest.number}</span>
            <h1 className="mv-status__title" aria-live="polite">{HEADLINE[latest.status][0]}</h1>
            <span className="mv-status__sub">{HEADLINE[latest.status][1]}</span>
          </header>
          {latest.status !== 'CANCELLED' && (
            <ol className="mv-steps" aria-label="Estado do pedido">
              {STEPS.map((s, i) => {
                const done = s.reached.includes(latest.status);
                const current = !done && (i === 0 || STEPS[i - 1].reached.includes(latest.status));
                return (
                  <li key={s.label} className="mv-step" data-state={done ? 'done' : current ? 'current' : 'next'} aria-current={current ? 'step' : undefined}>
                    <div className="mv-step__rail">
                      <span className="mv-step__dot">{done && <Icon name="check" size={14} stroke={3} />}</span>
                      <span className="mv-step__bar" />
                    </div>
                    <div className="mv-step__text">
                      <span className="mv-step__label">{s.label}</span>
                      <span className="mv-small">{done ? stepTime(latest, i) || 'feito' : current ? 'agora' : 'a seguir'}</span>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </>
      ) : (
        <header className="mv-status">
          <span className="mv-status__kicker">{tableLabel}</span>
          <h1 className="mv-status__title">Ainda sem pedidos</h1>
          <span className="mv-status__sub">Escolha no menu e envie o pedido.</span>
        </header>
      )}

      {others.length > 0 && (
        <div className="mv-orders">
          <strong style={{ fontSize: 15, margin: '4px 0' }}>Pedidos anteriores</strong>
          {others.map((o) => (
            <div key={o.id} className="mv-order-pill">
              <span>N.º {o.number} · {o.items.reduce((s, i) => s + i.quantity, 0)} artigo(s)</span>
              <strong>{SHORT[o.status]}</strong>
            </div>
          ))}
        </div>
      )}

      {bill.size > 0 && session.tab && (
        <section className="mv-card" aria-labelledby="h-conta">
          <h2 id="h-conta">Conta da mesa</h2>
          {[...bill.values()].map((b) => (
            <div key={b.label} className="mv-bill-row"><span>{b.qty}× {b.label}</span><span className="num">{kz(b.total)}</span></div>
          ))}
          <div className="mv-bill-total"><span>Total até agora</span><span className="num">{kz(session.tab.total)}</span></div>
          {session.tab.paid > 0 && <div className="mv-bill-row"><span>Já pago</span><span className="num">−{kz(session.tab.paid)}</span></div>}
          <span className="mv-small">Paga no fim, com cartão Multicaixa no TPA do empregado.</span>
        </section>
      )}

      <div className="mv-dock mv-dock--solid">
        <div className="mv-dock__inner">
          <button type="button" className="mv-cta" onClick={onMenu}>Pedir mais</button>
          <div className="mv-row">
            <button type="button" className="mv-cta mv-cta--ghost" onClick={onCallWaiter}>{waiterCalled ? 'Empregado a caminho' : 'Chamar empregado'}</button>
            <button type="button" className="mv-cta mv-cta--ghost" onClick={() => { if (canAskBill) onRequestBill(); }} aria-disabled={!canAskBill}>
              {billRequested ? 'Conta pedida' : 'Pedir a conta'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
