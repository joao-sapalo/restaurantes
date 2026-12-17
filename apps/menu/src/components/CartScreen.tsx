'use client';
import { useState } from 'react';
import { kz, unitPrice, useCart, type Restaurant } from '@mesaviva/menu-core';
import { Icon } from './icons';

export function CartScreen({ restaurant, tableLabel, onBack, onMenu, onSent }: {
  restaurant: Restaurant; tableLabel: string; onBack: () => void; onMenu: () => void; onSent: () => void;
}) {
  const cart = useCart();
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const empty = cart.items.length === 0;
  const closed = restaurant.orderingOpen === false;

  async function send() {
    if (empty || sending || closed) return;
    setSending(true);
    setError(null);
    try {
      await cart.submit();
      onSent();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="mv-page" style={{ paddingBottom: 130 }}>
      <header className="mv-head">
        <button type="button" className="mv-round" onClick={onBack} aria-label="Voltar ao menu"><Icon name="back" size={20} stroke={2.2} /></button>
        <div className="mv-head__text">
          <h1 className="mv-head__title">O seu pedido</h1>
          <span className="mv-head__sub">{tableLabel ? `${tableLabel} · ` : ''}{restaurant.name}</span>
        </div>
      </header>

      <ul className="mv-lines">
        {cart.items.map((l) => (
          <li key={l.key} className="mv-line">
            <span className="mv-line__img">
              {l.dish.media.imageUrl ? <img src={l.dish.media.imageUrl} alt="" /> : <Icon name="plate" size={26} stroke={1.5} />}
            </span>
            <div className="mv-line__body">
              <strong style={{ fontSize: 16 }}>{l.dish.name}</strong>
              {l.options.length > 0 && <span className="mv-line__opts">{l.options.map((o) => o.label).join(' · ')}</span>}
              {l.notes && <span className="mv-line__note">“{l.notes}”</span>}
              <div className="mv-stepper">
                <button type="button" onClick={() => cart.setQuantity(l.key, l.quantity - 1)} aria-label={l.quantity === 1 ? `Retirar ${l.dish.name}` : `Menos um ${l.dish.name}`}>
                  {l.quantity === 1 ? <Icon name="trash" size={17} /> : '−'}
                </button>
                <strong>{l.quantity}</strong>
                <button type="button" onClick={() => cart.setQuantity(l.key, l.quantity + 1)} aria-label={`Mais um ${l.dish.name}`}>+</button>
              </div>
            </div>
            <strong className="num" style={{ fontSize: 15, whiteSpace: 'nowrap' }}>{kz(unitPrice(l) * l.quantity)}</strong>
          </li>
        ))}
      </ul>
      {empty && <p className="mv-empty">O pedido está vazio.</p>}
      <button type="button" className="mv-link" onClick={onMenu}>+ Adicionar mais pratos</button>

      <div className="mv-card">
        <div className="mv-total"><span>Total</span><span className="num">{kz(cart.total)}</span></div>
        <span className="mv-small">IVA incluído. Paga no fim, com cartão Multicaixa no TPA do garçon.</span>
      </div>
      <div className="mv-callout">
        <Icon name="info" />
        <span>O garçon confirma o pedido e envia-o para a cozinha. Pode acompanhar tudo neste ecrã.</span>
      </div>
      {closed && (
        <div className="mv-closed" role="status">
          <Icon name="info" />
          <span><strong>Estamos fechados agora.</strong> O pedido fica guardado neste telemóvel e pode enviá-lo quando abrirmos.</span>
        </div>
      )}
      {error && <p className="mv-error" role="alert">{error}</p>}

      <div className="mv-dock mv-dock--solid">
        <div className="mv-dock__inner">
          <button type="button" className={`mv-cta mv-cta--dark${empty || sending || closed ? '' : ' mv-cta--split'}`} onClick={send} aria-disabled={empty || sending || closed}>
            {sending ? 'A enviar…' : closed ? 'Fechado agora · não aceita pedidos' : empty ? 'Adicione pratos ao pedido' : <><span>Enviar pedido</span><span className="num">{kz(cart.total)}</span></>}
          </button>
        </div>
      </div>
    </div>
  );
}
