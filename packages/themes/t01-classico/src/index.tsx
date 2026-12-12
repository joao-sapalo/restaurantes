'use client';
import { useState } from 'react';
import { formatPrice, track, useCart, useMenu, useOrderStatus, useRestaurant, type Dish } from '@mesaviva/menu-core';
import { DishViewer3D } from '@mesaviva/ui-primitives';
import type { MenuTheme } from '../../contract';

/** Tema 1: Clássico. Tons quentes, serifas, cartões com fotografia. */
const c = { primary: '#8B2E1F', bg: '#FBF6EE', text: '#2B1D14', muted: '#7A6656', card: '#FFFFFF' };
const serif = 'Georgia, "Times New Roman", serif';
const STATUS: Record<string, string> = {
  PENDING_CONFIRMATION: 'A aguardar confirmação', CONFIRMED: 'Recebido pela cozinha',
  IN_PREPARATION: 'Em preparação', READY: 'Pronto a servir', SERVED: 'Servido. Bom apetite!', CANCELLED: 'Cancelado',
};

function DishCard({ dish, open, onToggle }: { dish: Dish; open: boolean; onToggle(): void }) {
  const { add } = useCart();
  return (
    <article style={{ background: c.card, borderRadius: 12, overflow: 'hidden', boxShadow: '0 2px 10px rgba(60,30,10,.08)', opacity: dish.available ? 1 : 0.5 }}>
      <button onClick={onToggle} style={{ all: 'unset', cursor: 'pointer', display: 'block', width: '100%', boxSizing: 'border-box', padding: 16 }} aria-expanded={open}>
        <div style={{ display: 'flex', justifyContent: 'space-between', gap: 12 }}>
          <h3 style={{ margin: 0, fontFamily: serif, fontSize: 19 }}>{dish.name}</h3>
          <strong style={{ color: c.primary, whiteSpace: 'nowrap' }}>{formatPrice(dish.price, dish.currency)}</strong>
        </div>
        <p style={{ margin: '6px 0 0', color: c.muted, fontSize: 14 }}>{dish.description}</p>
        {dish.media.modelGlbUrl && <span style={{ display: 'inline-block', marginTop: 8, fontSize: 12, color: c.primary, border: `1px solid ${c.primary}`, borderRadius: 99, padding: '2px 10px' }}>Ver na mesa em 3D</span>}
      </button>
      {open && (
        <div style={{ padding: '0 16px 16px' }}>
          <DishViewer3D media={dish.media} alt={dish.name} onArOpen={() => track('ar_open', { dishId: dish.id })} />
          {dish.allergens.length > 0 && <p style={{ fontSize: 13, color: c.muted }}>Alergénios: {dish.allergens.join(', ')}</p>}
          <button disabled={!dish.available} onClick={() => add(dish)}
            style={{ marginTop: 12, width: '100%', padding: 14, border: 0, borderRadius: 8, background: c.primary, color: '#fff', fontSize: 16, cursor: 'pointer' }}>
            {dish.available ? 'Adicionar ao pedido' : 'Esgotado'}
          </button>
        </div>
      )}
    </article>
  );
}

function Home() {
  const { name } = useRestaurant();
  const { categories, isLoading, error } = useMenu();
  const { items, total, submit, remove } = useCart();
  const [openId, setOpenId] = useState<string>();
  const [orderId, setOrderId] = useState<string>();
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string>();
  const { status } = useOrderStatus(orderId);
  const currency = items[0]?.dish.currency ?? 'AOA';

  async function send() {
    setSending(true); setSendError(undefined);
    try { setOrderId(await submit()); } catch (e) { setSendError((e as Error).message); } finally { setSending(false); }
  }

  return (
    <main style={{ minHeight: '100vh', background: c.bg, color: c.text, fontFamily: 'system-ui, sans-serif', paddingBottom: 180 }}>
      <header style={{ textAlign: 'center', padding: '32px 16px 16px' }}>
        <p style={{ margin: 0, letterSpacing: 3, fontSize: 12, color: c.muted }}>RESTAURANTE</p>
        <h1 style={{ margin: 4, fontFamily: serif, fontSize: 34, color: c.primary }}>{name}</h1>
      </header>

      {isLoading && <p style={{ textAlign: 'center' }}>A carregar o menu…</p>}
      {error && <p role="alert" style={{ textAlign: 'center', color: c.primary }}>Não foi possível carregar o menu: {error}</p>}

      <div style={{ maxWidth: 640, margin: '0 auto', padding: '0 16px' }}>
        {categories.map((cat) => (
          <section key={cat.id}>
            <h2 style={{ fontFamily: serif, borderBottom: `1px solid ${c.muted}40`, paddingBottom: 6 }}>{cat.name}</h2>
            <div style={{ display: 'grid', gap: 12 }}>
              {cat.dishes.map((d) => (
                <DishCard key={d.id} dish={d} open={openId === d.id} onToggle={() => { setOpenId(openId === d.id ? undefined : d.id); track('dish_view', { dishId: d.id }); }} />
              ))}
            </div>
          </section>
        ))}
      </div>

      {(items.length > 0 || orderId) && (
        <aside style={{ position: 'fixed', left: 0, right: 0, bottom: 0, background: c.card, boxShadow: '0 -4px 20px rgba(0,0,0,.12)', padding: 16 }}>
          <div style={{ maxWidth: 640, margin: '0 auto' }}>
            {orderId && <p role="status" style={{ margin: '0 0 8px', fontWeight: 600, color: c.primary }}>Pedido: {status ? STATUS[status] ?? status : '…'}</p>}
            {items.map((l) => (
              <div key={l.dish.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 14 }}>
                <span>{l.quantity}× {l.dish.name}</span>
                <button onClick={() => remove(l.dish.id)} style={{ border: 0, background: 'none', color: c.muted, cursor: 'pointer' }} aria-label={`Remover ${l.dish.name}`}>remover</button>
              </div>
            ))}
            {items.length > 0 && (
              <button onClick={send} disabled={sending}
                style={{ marginTop: 8, width: '100%', padding: 14, border: 0, borderRadius: 8, background: c.primary, color: '#fff', fontSize: 16, cursor: 'pointer' }}>
                {sending ? 'A enviar…' : `Enviar pedido · ${formatPrice(total, currency)}`}
              </button>
            )}
            {sendError && <p role="alert" style={{ color: c.primary, fontSize: 13 }}>{sendError}</p>}
          </div>
        </aside>
      )}
    </main>
  );
}

const placeholder = () => null; // as restantes páginas usam o fluxo de página única da Home, por agora

const theme: MenuTheme = {
  manifest: {
    id: 't01', name: 'Clássico', description: 'Restaurante tradicional',
    defaultTokens: { colorPrimary: c.primary, colorBackground: c.bg, colorText: c.text, radius: 'md', fontHeading: 'Georgia', fontBody: 'system-ui' },
    editableTokens: ['colorPrimary'],
  },
  pages: { Home, Category: placeholder, Dish: placeholder, Cart: placeholder, OrderStatus: placeholder, Bill: placeholder },
};
export default theme;
