'use client';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, kz, since, subscribe, type Category, type Dish, type TableDetail } from '../../../lib/api';
import { useNow, useSession } from '../../../lib/session';
import { Shell, Toast } from '../../../components/Shell';
import { categoryIcon, Icon } from '../../../components/icons';

interface DraftLine { dish: Dish; quantity: number; notes: string }

function stateClass(status: string) {
  if (status === 'READY') return 'state--ready';
  if (status === 'SERVED') return 'state--done';
  return 'state--cook';
}

export default function PedidoPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { session, handleError } = useSession();
  const now = useNow();
  const [detail, setDetail] = useState<TableDetail | null>(null);
  const [catalog, setCatalog] = useState<Category[]>([]);
  const [catId, setCatId] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [draft, setDraft] = useState<DraftLine[]>([]);
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(null), 2500); };

  const loadTable = useCallback(async () => {
    try {
      setDetail(await api.table(id));
    } catch (e) {
      setError(handleError(e) || null);
    }
  }, [id, handleError]);

  useEffect(() => {
    if (!session) return;
    void loadTable();
    api.catalog().then((c) => { setCatalog(c); setCatId((x) => x ?? c[0]?.id ?? null); }).catch((e) => setError(handleError(e) || null));
    return subscribe(() => void loadTable());
  }, [session, loadTable, handleError]);

  const dishes = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q) return catalog.flatMap((c) => c.dishes).filter((d) => d.name.toLowerCase().includes(q));
    return catalog.find((c) => c.id === catId)?.dishes ?? [];
  }, [catalog, catId, query]);

  const qtyOf = (dishId: string) => draft.find((l) => l.dish.id === dishId)?.quantity ?? 0;
  const draftTotal = draft.reduce((s, l) => s + l.dish.price * l.quantity, 0);

  function add(dish: Dish) {
    if (!dish.available) return;
    setDraft((d) => (d.some((l) => l.dish.id === dish.id) ? d.map((l) => (l.dish.id === dish.id ? { ...l, quantity: l.quantity + 1 } : l)) : [...d, { dish, quantity: 1, notes: '' }]));
  }
  function change(dishId: string, delta: number) {
    setDraft((d) => d.map((l) => (l.dish.id === dishId ? { ...l, quantity: l.quantity + delta } : l)).filter((l) => l.quantity > 0));
  }
  function note(dishId: string, notes: string) {
    setDraft((d) => d.map((l) => (l.dish.id === dishId ? { ...l, notes } : l)));
  }

  async function send() {
    if (!draft.length) return;
    setBusy(true);
    try {
      await api.sendOrder(id, draft.map((l) => ({ dishId: l.dish.id, quantity: l.quantity, notes: l.notes.trim() || undefined })));
      setDraft([]);
      setNoteFor(null);
      flash('Pedido enviado para a cozinha.');
      await loadTable();
    } catch (e) {
      setError(handleError(e) || null);
    } finally {
      setBusy(false);
    }
  }

  async function serve(orderId: string) {
    try {
      await api.serve(orderId);
      await loadTable();
    } catch (e) {
      setError(handleError(e) || null);
    }
  }

  async function decide(orderId: string, accept: boolean) {
    try {
      if (accept) await api.confirmOrder(orderId);
      else await api.rejectOrder(orderId);
      flash(accept ? 'Pedido confirmado: vai para a cozinha.' : 'Pedido recusado.');
      await loadTable();
    } catch (e) {
      setError(handleError(e) || null);
    }
  }

  async function answerWaiter() {
    try {
      await api.waiterAnswered(id);
      await loadTable();
    } catch (e) {
      setError(handleError(e) || null);
    }
  }

  async function requestBill() {
    if (!detail?.tab) return;
    try {
      await api.requestBill(detail.tab.id);
      router.push(`/mesa/${id}/pagamento`);
    } catch (e) {
      setError(handleError(e) || null);
    }
  }

  async function closeEmpty() {
    if (!detail?.tab) return;
    try {
      await api.closeTab(detail.tab.id);
      router.push('/salao');
    } catch (e) {
      setError(handleError(e) || null);
    }
  }

  const tab = detail?.tab;
  const readyOrders = [...new Set(tab?.items.filter((i) => i.status === 'READY').map((i) => i.orderId) ?? [])];
  // Pedidos do QR à espera da sala: agrupados por pedido, para confirmar ou recusar de uma vez
  const pendingOrders = [...new Set(tab?.items.filter((i) => i.status === 'PENDING_CONFIRMATION').map((i) => i.orderId) ?? [])]
    .map((orderId) => ({ orderId, items: tab!.items.filter((i) => i.orderId === orderId) }));
  const sentItems = tab?.items.filter((i) => i.status !== 'PENDING_CONFIRMATION') ?? [];

  return (
    <Shell
      active="salao"
      back="/salao"
      title={detail ? detail.table.label : 'Mesa'}
      subtitle={tab ? `${tab.people} pessoa(s) · aberta há ${since(tab.openedAt, now)}` : detail ? `${detail.table.zone} · mesa livre` : ''}
    >
      <section className="catalog" aria-label="Produtos">
        <div className="cats" role="tablist" aria-label="Categorias">
          <label className="sr-only" htmlFor="search">Procurar produto</label>
          <input id="search" className="input search" placeholder="Procurar…" value={query} onChange={(e) => setQuery(e.target.value)} />
          {catalog.map((c) => (
            <button key={c.id} type="button" role="tab" className="cat" aria-selected={!query && c.id === catId} onClick={() => { setCatId(c.id); setQuery(''); }}>
              <Icon name={categoryIcon(c.name)} size={18} />
              {c.name}
            </button>
          ))}
        </div>
        {error && <div className="alert alert--error" role="alert">{error}</div>}
        <div className="products">
          {dishes.map((d) => {
            const cat = catalog.find((c) => c.dishes.some((x) => x.id === d.id));
            const q = qtyOf(d.id);
            return (
              <button key={d.id} type="button" className="product" disabled={!d.available} onClick={() => add(d)} aria-label={`${d.name}, ${kz(d.price)}${d.available ? '' : ', esgotado'}`}>
                <div className="product__art"><Icon name={categoryIcon(cat?.name ?? '')} size={40} stroke={1.4} /></div>
                {!d.available && <span className="badge">Esgotado</span>}
                {d.available && d.has3d && <span className="badge">3D</span>}
                {q > 0 && <span className="count num">{q}</span>}
                <div className="product__body">
                  <span className="product__name">{d.name}</span>
                  <span className="product__price num">{kz(d.price)}</span>
                </div>
              </button>
            );
          })}
          {!dishes.length && <p className="empty">Nenhum produto encontrado.</p>}
        </div>
      </section>

      <aside className="side side--wide" aria-label="Pedido">
        <div className="side__body">
          <h2 className="topbar__title">Novo pedido</h2>
          {!draft.length && <p className="empty">Toque nos produtos para os adicionar. O pedido só vai para a cozinha quando carregar em Enviar.</p>}
          <div>
            {draft.map((l) => (
              <div key={l.dish.id}>
                <div className="line">
                  <div className="line__info">
                    <span className="line__name">{l.dish.name}</span>
                    <span className="line__meta num">{kz(l.dish.price)}</span>
                    {l.notes && <span className="line__note">{l.notes}</span>}
                    <button type="button" className="link-btn" onClick={() => setNoteFor(noteFor === l.dish.id ? null : l.dish.id)}>
                      {l.notes ? 'Editar nota' : 'Adicionar nota'}
                    </button>
                  </div>
                  <div className="qty">
                    <button type="button" className="icon-btn" aria-label={`Menos ${l.dish.name}`} onClick={() => change(l.dish.id, -1)}>−</button>
                    <strong className="num">{l.quantity}</strong>
                    <button type="button" className="icon-btn" aria-label={`Mais ${l.dish.name}`} onClick={() => change(l.dish.id, 1)}>+</button>
                  </div>
                  <span className="line__total num">{kz(l.dish.price * l.quantity)}</span>
                </div>
                {noteFor === l.dish.id && (
                  <input className="input" autoFocus maxLength={200} placeholder="Ex.: sem picante, bem passado…" value={l.notes} onChange={(e) => note(l.dish.id, e.target.value)} onKeyDown={(e) => e.key === 'Enter' && setNoteFor(null)} aria-label={`Nota para ${l.dish.name}`} />
                )}
              </div>
            ))}
          </div>

          {detail?.table.waiterCalledAt && (
            <div className="alert" role="status">
              O cliente chamou o empregado há {since(detail.table.waiterCalledAt, now)}.
              <button type="button" className="btn btn--block" style={{ marginTop: 8 }} onClick={answerWaiter}>Já fui à mesa</button>
            </div>
          )}

          {pendingOrders.map((p) => (
            <div key={p.orderId} className="pending">
              <h2 className="topbar__title">Pedido do QR por confirmar</h2>
              {p.items.map((i) => (
                <div key={i.id} className="line">
                  <div className="line__info">
                    <span className="line__name">{i.quantity}× {i.name}</span>
                    {i.options.length > 0 && <span className="line__meta">{i.options.join(' · ')}</span>}
                    {i.notes && <span className="line__note">{i.notes}</span>}
                  </div>
                  <span className="line__total num">{kz(i.unitPrice * i.quantity)}</span>
                </div>
              ))}
              <div className="row" style={{ gap: 8 }}>
                <button type="button" className="btn btn--block" onClick={() => decide(p.orderId, false)}>Recusar</button>
                <button type="button" className="btn btn--primary btn--block" onClick={() => decide(p.orderId, true)}>Confirmar e enviar</button>
              </div>
            </div>
          ))}

          {tab && sentItems.length > 0 && (
            <div>
              <div className="row">
                <h2 className="topbar__title">Já enviado</h2>
                <span className="muted num">{sentItems.reduce((s, i) => s + i.quantity, 0)} itens · {kz(tab.total)}</span>
              </div>
              {sentItems.map((i) => (
                <div key={i.id} className="line">
                  <div className="line__info">
                    <span className="line__name">{i.quantity}× {i.name}</span>
                    {i.options.length > 0 && <span className="line__meta">{i.options.join(' · ')}</span>}
                    {i.notes && <span className="line__note">{i.notes}</span>}
                    <span className={`line__meta ${stateClass(i.status)}`}>{i.state}</span>
                  </div>
                  <span className="line__total num">{kz(i.unitPrice * i.quantity)}</span>
                </div>
              ))}
              {readyOrders.map((o) => (
                <button key={o} type="button" className="btn btn--block" onClick={() => serve(o)}>
                  <Icon name="check" size={18} /> Marcar pedido pronto como servido
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="side__foot">
          <div className="row total-row">
            <span className="muted">{draft.length ? 'Novo pedido' : 'Total da mesa'}</span>
            <strong className="num">{kz(draft.length ? draftTotal : tab?.total ?? 0)}</strong>
          </div>
          <button type="button" className="btn btn--primary btn--lg btn--block" disabled={!draft.length || busy} onClick={send}>
            {busy ? 'A enviar…' : 'Enviar para a cozinha'}
          </button>
          {tab && tab.total > 0 && (
            tab.billRequestedAt
              ? <Link className="btn btn--lg btn--block" href={`/mesa/${id}/pagamento`}>Cobrar {kz(tab.remaining)}</Link>
              : <button type="button" className="btn btn--lg btn--block" onClick={requestBill} disabled={draft.length > 0}>Pedir conta</button>
          )}
          {tab && tab.total === 0 && !draft.length && (
            <button type="button" className="btn btn--lg btn--block" onClick={closeEmpty}>Fechar mesa sem consumo</button>
          )}
        </div>
      </aside>
      <Toast message={toast} />
    </Shell>
  );
}
