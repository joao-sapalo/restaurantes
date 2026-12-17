'use client';
import { useMemo, useState } from 'react';
import { kz, useCart, type BrandTokens, type Category, type Dish, type Restaurant, type TableSession } from '@mesaviva/menu-core';
import { Icon, PlayIcon } from './icons';
import { isLocal } from '../lib/net';

/** Os 14 alergénios de declaração obrigatória, mais os que o restaurante tiver escrito de outra forma. */
const ALLERGENS = ['glúten', 'crustáceos', 'ovo', 'peixe', 'amendoim', 'soja', 'leite', 'frutos de casca rija', 'aipo', 'mostarda', 'sésamo', 'sulfitos', 'tremoço', 'moluscos'];
const norm = (s: string) => s.trim().toLowerCase();
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Precisa de abrir a ficha antes de adicionar: tem um grupo de opções obrigatório. */
export const needsChoice = (d: Dish) => d.optionGroups.some((g) => g.required);

interface Props {
  restaurant: Restaurant;
  tokens: BrandTokens;
  tableLabel: string;
  menu: { categories: Category[]; isLoading: boolean; error?: string };
  session?: TableSession;
  waiterCalled: boolean;
  onOpenDish: (d: Dish, ar?: boolean) => void;
  onCart: () => void;
  onStatus: () => void;
  onCallWaiter: () => void;
  onRequestBill: () => void;
  flash: (msg: string) => void;
}

/** A montra fica na raiz do endereço do restaurante (em local, /?r=slug). */
function showcaseHref(slug: string) {
  return isLocal(window.location.host) ? `/?r=${encodeURIComponent(slug)}` : '/';
}

export function MenuScreen({ restaurant, tokens, tableLabel, menu, session, waiterCalled, onOpenDish, onCart, onStatus, onCallWaiter, onRequestBill, flash }: Props) {
  const cart = useCart();
  const [catId, setCatId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [avoid, setAvoid] = useState<string[]>([]);
  const [sheet, setSheet] = useState(false);

  const cats = menu.categories;
  const active = cats.find((c) => c.id === catId) ?? cats[0];
  const q = norm(query);
  const allDishes = useMemo(() => cats.flatMap((c) => c.dishes), [cats]);
  const allergenList = useMemo(() => {
    const extra = allDishes.flatMap((d) => d.allergens.map(norm)).filter((a) => !ALLERGENS.includes(a));
    return [...ALLERGENS, ...new Set(extra)];
  }, [allDishes]);

  const safe = (d: Dish) => !d.allergens.some((a) => avoid.includes(norm(a)));
  const visible = q ? allDishes.filter((d) => norm(d.name).includes(q) || norm(d.description).includes(q)) : active?.dishes ?? [];
  const shown = visible.filter(safe);
  const hidden = visible.length - shown.length;
  const feature = !q ? shown.find((d) => d.available && d.media.modelGlbUrl) : undefined;
  // Sugestões da casa: pratos à venda e com fotografia (os que têm 3D primeiro), de todas as categorias
  const picks = useMemo(
    () => allDishes.filter((d) => d.available && d.media.imageUrl && safe(d)).sort((a, b) => Number(!!b.media.modelGlbUrl) - Number(!!a.media.modelGlbUrl)).slice(0, 6),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [allDishes, avoid],
  );
  // Capa: a fotografia do primeiro prato que a tiver
  const cover = allDishes.find((d) => d.media.imageUrl)?.media.imageUrl;
  const activeOrders = (session?.orders ?? []).filter((o) => o.status !== 'SERVED' && o.status !== 'CANCELLED').length;
  const billRequested = Boolean(session?.tab?.billRequestedAt);
  const canAskBill = Boolean(session?.tab && session.tab.total > 0) && !billRequested;

  function quickAdd(d: Dish) {
    if (!d.available) return;
    if (needsChoice(d)) return onOpenDish(d);
    cart.add(d, 1);
    flash(`${d.name} adicionado`);
  }

  return (
    <div className="mv-page">
      <header className="mv-hero">
        {cover && <img className="mv-hero__img" src={cover} alt="" />}
        <div className="mv-hero__shade" />
        <div className="mv-hero__top">
          {restaurant.logoUrl
            ? <img className="mv-hero__logo mv-hero__logo--img" src={restaurant.logoUrl} alt="" />
            : <span className="mv-hero__logo"><Icon path={tokens.glyph} size={22} stroke={2.2} /></span>}
          {tableLabel && <span className="mv-hero__table">{tableLabel}</span>}
        </div>
        <div className="mv-hero__text">
          <span className="mv-hero__kicker">Bem-vindo ao</span>
          <h1 className="mv-hero__title">{restaurant.name}</h1>
          {restaurant.showcase && <a className="mv-hero__link" href={showcaseHref(restaurant.slug)}>Conhecer o restaurante</a>}
        </div>
      </header>

      <div className="mv-actions">
        <button type="button" className="mv-action mv-action--dark" onClick={onCallWaiter} aria-pressed={waiterCalled}>
          <Icon name="bell" /> {waiterCalled ? 'Garçon a caminho' : 'Chamar o garçon'}
        </button>
        {/* Pedidos a decorrer: acompanhar (a conta pede-se nesse ecrã); senão, pedir a conta ou ver os pedidos */}
        {!activeOrders && (canAskBill || billRequested) ? (
          <button type="button" className="mv-action" onClick={() => { if (canAskBill) onRequestBill(); }} aria-disabled={!canAskBill}>
            <Icon name="receipt" /> {billRequested ? 'Conta pedida' : 'Pedir a conta'}
          </button>
        ) : (
          <button type="button" className="mv-action" onClick={onStatus}>
            <Icon name="list" /> {activeOrders ? `Pedidos · ${activeOrders}` : 'Os meus pedidos'}
          </button>
        )}
      </div>

      {restaurant.orderingOpen === false && (
        <div className="mv-closed" role="status">
          <Icon name="info" />
          <span><strong>Estamos fechados agora.</strong> Pode ver o menu, mas os pedidos só voltam a ser aceites dentro do horário.</span>
        </div>
      )}

      <div className="mv-sticky">
        <div className="mv-tools">
          <label className="mv-search">
            <Icon name="search" />
            <span className="sr-only">Procurar no menu</span>
            <input type="search" placeholder="Procurar no menu" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <button type="button" className="mv-filter" data-on={avoid.length > 0} onClick={() => setSheet(true)} aria-expanded={sheet} aria-label={avoid.length ? `Alergénios: ${avoid.length} escondidos` : 'Filtrar alergénios'}>
            <Icon name="filter" /><span className="mv-filter__text">{avoid.length ? `Alergénios · ${avoid.length}` : 'Alergénios'}</span>
          </button>
        </div>
        <nav aria-label="Categorias" className="mv-tabsbar mv-scroll-x">
          {cats.map((c) => (
            <button key={c.id} type="button" className="mv-cat" aria-pressed={!q && c.id === active?.id} onClick={() => { setCatId(c.id); setQuery(''); }}>
              {c.name}
            </button>
          ))}
        </nav>
      </div>

      {!q && picks.length > 1 && (
        <section aria-labelledby="h-sugestoes">
          <h2 className="mv-h2" id="h-sugestoes">Sugestões da casa</h2>
          <ul className="mv-picks mv-scroll-x">
            {picks.map((d) => (
              <li key={d.id} className="mv-pick">
                <button type="button" className="mv-pick__img" onClick={() => onOpenDish(d)} aria-label={`Ver ${d.name}`}>
                  <img src={d.media.imageUrl} alt="" loading="lazy" />
                  {d.media.modelGlbUrl && <span className="mv-badge"><Icon name="ar" size={12} stroke={2.2} />AR</span>}
                </button>
                <div className="mv-pick__body">
                  <button type="button" className="mv-pick__name" onClick={() => onOpenDish(d)}>{d.name}</button>
                  <div className="mv-pick__foot">
                    <strong className="mv-price num">{kz(d.price)}</strong>
                    <AddButton dish={d} onAdd={() => quickAdd(d)} />
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {feature && (
        <button type="button" className="mv-feature" onClick={() => onOpenDish(feature, true)}>
          <span className="mv-feature__text">
            <span className="mv-feature__kicker">Novo · veja antes de pedir</span>
            <strong className="mv-feature__title">Ponha {feature.name} na sua mesa, em tamanho real</strong>
            <span className="mv-feature__cta"><Icon name="ar" size={16} /> Ver na minha mesa</span>
          </span>
          <span className="mv-feature__art"><Icon name="cube" size={72} stroke={1.1} /></span>
        </button>
      )}

      {menu.isLoading && <p className="mv-empty">A carregar o menu…</p>}
      {menu.error && <p className="mv-error" role="alert">Não foi possível carregar o menu: {menu.error}</p>}

      {!menu.isLoading && !menu.error && (
        <>
          <h2 className="mv-h2">{q ? `Resultados para “${query.trim()}”` : active?.name}</h2>
          {hidden > 0 && (
            <p className="mv-note">{hidden} prato{hidden > 1 ? 's' : ''} escondido{hidden > 1 ? 's' : ''} por conter {avoid.join(', ')}.</p>
          )}
          <ul className="mv-list">
            {shown.map((d) => (
              <DishRow key={d.id} dish={d} onOpen={() => onOpenDish(d)} onAdd={() => quickAdd(d)} />
            ))}
          </ul>
          {shown.length === 0 && <p className="mv-empty">Nenhum prato corresponde. Tente outra palavra ou retire filtros de alergénios.</p>}
        </>
      )}

      {sheet && (
        <div className="mv-sheet" onClick={(e) => e.target === e.currentTarget && setSheet(false)}>
          <div className="mv-sheet__panel" role="dialog" aria-modal="true" aria-label="Filtrar por alergénios">
            <div className="mv-sheet__head">
              <strong style={{ fontSize: 17 }}>Esconder pratos com</strong>
              <button type="button" className="mv-round" onClick={() => setSheet(false)} aria-label="Fechar"><Icon name="close" /></button>
            </div>
            <div className="mv-sheet__chips">
              {allergenList.map((a) => (
                <button key={a} type="button" className="mv-chip" aria-pressed={avoid.includes(a)}
                  onClick={() => setAvoid((v) => (v.includes(a) ? v.filter((x) => x !== a) : [...v, a]))}>
                  {cap(a)}
                </button>
              ))}
            </div>
            <p className="mv-small" style={{ margin: 0 }}>A informação vem do restaurante. Em caso de alergia grave, confirme sempre com o garçon.</p>
            <button type="button" className="mv-cta" onClick={() => setSheet(false)}>
              {avoid.length ? `Ver menu sem ${avoid.length} alergénio${avoid.length > 1 ? 's' : ''}` : 'Ver menu'}
            </button>
          </div>
        </div>
      )}

      {(cart.count > 0 || activeOrders > 0) && (
        <div className="mv-dock">
          <div className="mv-dock__inner">
            {cart.count > 0 ? (
              <button type="button" className="mv-cta mv-cta--dark mv-cta--split" onClick={onCart}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}><span className="mv-count num">{cart.count}</span>Ver pedido</span>
                <span className="num">{kz(cart.total)}</span>
              </button>
            ) : (
              <button type="button" className="mv-cta mv-cta--ghost" onClick={onStatus}>
                Acompanhar o pedido ({activeOrders} em curso)
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** Botão de adicionar: + redondo, "Escolher" quando há opções obrigatórias, ou "Esgotado". */
function AddButton({ dish: d, onAdd }: { dish: Dish; onAdd: () => void }) {
  if (!d.available) return <span className="mv-soldout">Esgotado</span>;
  if (needsChoice(d)) return <button type="button" className="mv-add mv-add--text" onClick={onAdd}>Escolher</button>;
  return <button type="button" className="mv-add" onClick={onAdd} aria-label={`Adicionar ${d.name}`}><Icon name="plus" size={18} stroke={2.6} /></button>;
}

function DishRow({ dish: d, onOpen, onAdd }: { dish: Dish; onOpen: () => void; onAdd: () => void }) {
  return (
    <li className="mv-dish" data-off={!d.available}>
      <button type="button" className="mv-thumb" onClick={onOpen} aria-label={`Ver ${d.name}`}>
        {d.media.imageUrl ? <img src={d.media.imageUrl} alt="" loading="lazy" /> : <Icon name="plate" size={40} stroke={1.4} />}
        {d.media.modelGlbUrl && <span className="mv-badge"><Icon name="ar" size={12} stroke={2.2} />AR</span>}
        {d.media.videoHlsUrl && <span className="mv-badge mv-badge--play"><PlayIcon /><span className="sr-only">Tem vídeo</span></span>}
      </button>
      <div className="mv-dish__body">
        <button type="button" className="mv-dish__name" onClick={onOpen}>{d.name}</button>
        {d.description && <span className="mv-dish__desc">{d.description}</span>}
        {d.allergens.length > 0 && <span className="mv-allergens">Contém: {d.allergens.join(', ')}</span>}
        <div className="mv-dish__foot">
          <strong className="mv-price num">{kz(d.price)}</strong>
          <AddButton dish={d} onAdd={onAdd} />
        </div>
      </div>
    </li>
  );
}
