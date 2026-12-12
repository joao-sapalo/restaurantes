'use client';
import { useState } from 'react';
import { formatPrice, track, useCart, useMenu, useOrderStatus, useRestaurant } from '@mesaviva/menu-core';
import { DishViewer3D } from '@mesaviva/ui-primitives';
import type { MenuTheme } from '../../contract';

/** Tema 2: Minimal. Escuro, tipografia sans, lista densa, separadores por categoria. */
const c = { bg: '#0F0F10', text: '#F2F2F2', muted: '#8A8A8E', line: '#26262A', accent: '#D4FF3A' };
const LABEL: Record<string, string> = { CONFIRMED: 'recebido', IN_PREPARATION: 'em preparação', READY: 'pronto', SERVED: 'servido', CANCELLED: 'cancelado' };

function Home() {
  const { name } = useRestaurant();
  const { categories, isLoading, error } = useMenu();
  const { items, total, add, submit } = useCart();
  const [tab, setTab] = useState(0);
  const [viewing, setViewing] = useState<string>();
  const [orderId, setOrderId] = useState<string>();
  const { status } = useOrderStatus(orderId);
  const cat = categories[tab];
  const count = items.reduce((s, l) => s + l.quantity, 0);

  return (
    <main style={{ minHeight: '100vh', background: c.bg, color: c.text, fontFamily: '"Helvetica Neue", Arial, sans-serif', paddingBottom: 96 }}>
      <header style={{ padding: '28px 20px 0' }}>
        <h1 style={{ margin: 0, fontSize: 28, fontWeight: 500, letterSpacing: -0.5 }}>{name.toLowerCase()}<span style={{ color: c.accent }}>.</span></h1>
        <nav style={{ display: 'flex', gap: 20, marginTop: 20, borderBottom: `1px solid ${c.line}` }}>
          {categories.map((k, i) => (
            <button key={k.id} onClick={() => setTab(i)}
              style={{ all: 'unset', cursor: 'pointer', paddingBottom: 10, fontSize: 14, color: i === tab ? c.text : c.muted, borderBottom: i === tab ? `2px solid ${c.accent}` : '2px solid transparent' }}>
              {k.name.toLowerCase()}
            </button>
          ))}
        </nav>
      </header>

      {isLoading && <p style={{ padding: 20, color: c.muted }}>a carregar…</p>}
      {error && <p role="alert" style={{ padding: 20 }}>erro: {error}</p>}

      <ul style={{ listStyle: 'none', margin: 0, padding: '0 20px' }}>
        {cat?.dishes.map((d) => (
          <li key={d.id} style={{ borderBottom: `1px solid ${c.line}`, padding: '18px 0', opacity: d.available ? 1 : 0.4 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12 }}>
              <span style={{ fontSize: 17 }}>{d.name}</span>
              <span style={{ fontVariantNumeric: 'tabular-nums', color: c.muted }}>{formatPrice(d.price, d.currency)}</span>
            </div>
            <p style={{ margin: '4px 0 10px', fontSize: 13, color: c.muted }}>{d.description}</p>
            <div style={{ display: 'flex', gap: 8 }}>
              <button onClick={() => { setViewing(viewing === d.id ? undefined : d.id); track('dish_view', { dishId: d.id }); }}
                style={{ background: 'none', color: c.text, border: `1px solid ${c.line}`, borderRadius: 99, padding: '6px 14px', cursor: 'pointer' }}>
                {d.media.modelGlbUrl ? '3D / AR' : 'ver'}
              </button>
              <button disabled={!d.available} onClick={() => add(d)}
                style={{ background: c.accent, color: '#000', border: 0, borderRadius: 99, padding: '6px 14px', cursor: 'pointer' }}>
                {d.available ? '+ adicionar' : 'esgotado'}
              </button>
            </div>
            {viewing === d.id && <div style={{ marginTop: 12, background: '#1A1A1D', borderRadius: 8 }}><DishViewer3D media={d.media} alt={d.name} onArOpen={() => track('ar_open', { dishId: d.id })} /></div>}
          </li>
        ))}
      </ul>

      {(count > 0 || orderId) && (
        <div style={{ position: 'fixed', left: 16, right: 16, bottom: 16, display: 'flex', gap: 8 }}>
          {orderId && <span role="status" style={{ flex: 1, background: '#1A1A1D', borderRadius: 99, padding: '14px 18px', fontSize: 14 }}>pedido {status ? LABEL[status] ?? status : '…'}</span>}
          {count > 0 && (
            <button onClick={async () => setOrderId(await submit())}
              style={{ flex: 1, background: c.accent, color: '#000', border: 0, borderRadius: 99, padding: 14, fontSize: 15, cursor: 'pointer' }}>
              enviar {count} · {formatPrice(total, items[0].dish.currency)}
            </button>
          )}
        </div>
      )}
    </main>
  );
}

const placeholder = () => null;

const theme: MenuTheme = {
  manifest: {
    id: 't02', name: 'Minimal', description: 'Moderno, fine casual',
    defaultTokens: { colorPrimary: c.accent, colorBackground: c.bg, colorText: c.text, radius: 'full', fontHeading: 'Helvetica Neue', fontBody: 'Helvetica Neue' },
    editableTokens: ['colorPrimary'],
  },
  pages: { Home, Category: placeholder, Dish: placeholder, Cart: placeholder, OrderStatus: placeholder, Bill: placeholder },
};
export default theme;
