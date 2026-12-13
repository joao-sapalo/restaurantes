'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { StockFrame, stockChanged } from '../../components/StockFrame';
import { Toast } from '../../components/Shell';
import { api, canManage, kz, parseQty, qtyText, UNIT_LABEL, type StockItem, type StockOverview, type StockUnit } from '../../lib/api';
import { useSession } from '../../lib/session';

const STATE_LABEL = { OK: 'OK', LOW: 'Abaixo do mínimo', OUT: 'Esgotado' } as const;
const STATE_ICON = { OK: 'M5 12l5 5 9-10', LOW: 'M12 8v5M12 17h.01', OUT: 'M6 6l12 12M18 6L6 18' } as const;
const ORDER = { OUT: 0, LOW: 1, OK: 2 } as const;
type Panel = 'entry' | 'list' | 'new' | 'edit';

const q = (n: number, u: StockUnit) => `${qtyText(n)} ${UNIT_LABEL[u]}`;
/** Kz digitados ("28 500") → cêntimos; inválido → NaN */
const parseKz = (s: string) => (/^\d+$/.test(s.replace(/\s/g, '')) ? Number(s.replace(/\s/g, '')) * 100 : NaN);

export default function StockPage() {
  const { session, handleError } = useSession();
  const [data, setData] = useState<StockOverview | null>(null);
  const [filter, setFilter] = useState<string>('all');
  const [panel, setPanel] = useState<Panel>('entry');
  const [itemId, setItemId] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [printing, setPrinting] = useState(false);
  // entrada
  const [eQty, setEQty] = useState('');
  const [ePaid, setEPaid] = useState('');
  const [eSupplier, setESupplier] = useState('');
  const [done, setDone] = useState<string | null>(null);
  // novo / editar
  const [f, setF] = useState({ name: '', category: '', unit: 'KG' as StockUnit, minQty: '', qty: '', cost: '' });

  const load = useCallback(async () => {
    try {
      const d = await api.stock();
      setData(d);
      setItemId((cur) => cur || d.items[0]?.id || '');
    } catch (e) {
      setError(handleError(e) || null);
    }
  }, [handleError]);
  useEffect(() => {
    if (session && canManage(session.staff.role)) void load();
  }, [session, load]);

  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(null), 2600); };
  const items = data?.items ?? [];
  const item = items.find((i) => i.id === itemId);
  const need = items.filter((i) => i.state !== 'OK');
  const rows = useMemo(
    () => items.filter((i) => filter === 'all' || (filter === 'need' ? i.state !== 'OK' : i.category === filter)).sort((a, b) => ORDER[a.state] - ORDER[b.state] || a.name.localeCompare(b.name)),
    [items, filter],
  );

  // ---------- entrada ----------
  const eq = parseQty(eQty);
  const ep = parseKz(ePaid);
  const entryValid = !!item && eq > 0 && ep >= 0 && Number.isFinite(ep);
  const avgAfter = item && entryValid ? (item.qty <= 0 ? ep / eq : (item.qty * item.avgCost + ep) / (item.qty + eq)) : null;

  async function saveEntry() {
    if (!item || !entryValid) return;
    setBusy(true); setError(null);
    try {
      const r = await api.stockEntry(item.id, { qty: eq, paid: ep, supplier: eSupplier.trim() || undefined });
      setDone(`Entrada registada: ${q(eq, item.unit)} de ${item.name}. Fica com ${q(r.qty, item.unit)}.`);
      setEQty(''); setEPaid(''); setESupplier('');
      await load(); stockChanged();
    } catch (e) {
      setError(handleError(e) || null);
    } finally { setBusy(false); }
  }

  // ---------- novo / editar ----------
  const fMin = parseQty(f.minQty || '0');
  const fQty = parseQty(f.qty || '0');
  const fCost = parseKz(f.cost || '0');
  const formValid = f.name.trim().length >= 2 && f.category.trim().length >= 2 && fMin >= 0 && (panel === 'edit' || (fQty >= 0 && fCost >= 0 && (fQty === 0 || fCost > 0)));

  function openNew() {
    setF({ name: '', category: filter !== 'all' && filter !== 'need' ? filter : '', unit: 'KG', minQty: '', qty: '', cost: '' });
    setPanel('new'); setError(null);
  }
  function openEdit(i: StockItem) {
    setItemId(i.id);
    setF({ name: i.name, category: i.category, unit: i.unit, minQty: qtyText(i.minQty), qty: '', cost: '' });
    setPanel('edit'); setError(null);
  }
  async function saveForm() {
    if (!formValid) return;
    setBusy(true); setError(null);
    try {
      if (panel === 'new') {
        const r = await api.createStockItem({ name: f.name.trim(), category: f.category.trim(), unit: f.unit, minQty: fMin, qty: fQty, unitCost: fCost });
        setItemId(r.id);
        flash(`${f.name.trim()} criado.`);
      } else if (item) {
        await api.editStockItem(item.id, { name: f.name.trim(), category: f.category.trim(), minQty: fMin });
        flash('Artigo guardado.');
      }
      setPanel('entry');
      await load(); stockChanged();
    } catch (e) {
      setError(handleError(e) || null);
    } finally { setBusy(false); }
  }
  async function archive() {
    if (!item || !confirm(`Arquivar ${item.name}? Sai da lista e das receitas deixa de contar; o histórico fica.`)) return;
    setBusy(true);
    try {
      await api.editStockItem(item.id, { active: false });
      setItemId(''); setPanel('entry');
      flash(`${item.name} arquivado.`);
      await load(); stockChanged();
    } catch (e) {
      setError(handleError(e) || null);
    } finally { setBusy(false); }
  }

  // ---------- lista de compras ----------
  const buyTotal = need.reduce((v, i) => v + i.toBuy * i.avgCost, 0);
  const listText = `Lista de compras · ${session?.tenant ?? ''}\n` + need.map((i) => `- ${i.name}: ${q(i.toBuy, i.unit)} (tem ${q(Math.max(i.qty, 0), i.unit)})`).join('\n');
  useEffect(() => {
    if (!printing) return;
    const id = requestAnimationFrame(() => { window.print(); setPrinting(false); });
    return () => cancelAnimationFrame(id);
  }, [printing]);

  const k = data?.kpis;
  const filters = [['all', 'Todos', items.length], ['need', 'Precisam de compra', need.length], ...(data?.categories ?? []).map((c) => [c, c, items.filter((i) => i.category === c).length])] as Array<[string, string, number]>;

  return (
    <StockFrame tab="artigos" subtitle={data ? (data.settings.deduct ? 'O stock desce sozinho quando um pedido vai para a cozinha' : 'Desconto automático desligado (ver Receitas)') : 'A carregar…'}>
      <div className="stock__layout">
        <section className="stock__main" aria-labelledby="h-artigos">
          {k && (
            <div className="kpis">
              <div className="kpi"><span className="kpi__label">Artigos</span><strong className="kpi__value">{k.count}</strong><span className="kpi__note">{data!.categories.length} categorias</span></div>
              <div className={k.need ? 'kpi kpi--warn' : 'kpi'}><span className="kpi__label">Precisam de compra</span><strong className="kpi__value">{k.need}</strong><span className="kpi__note">{k.out} esgotado{k.out === 1 ? '' : 's'} · {k.low} abaixo do mínimo</span></div>
              <div className="kpi"><span className="kpi__label">Valor em stock</span><strong className="kpi__value">{kz(k.value)}</strong><span className="kpi__note">ao custo médio</span></div>
              <div className="kpi"><span className="kpi__label">Quebras este mês</span><strong className="kpi__value">{kz(k.lossesMonth)}</strong><span className="kpi__note">{k.lossesCount} registo{k.lossesCount === 1 ? '' : 's'} · ver Movimentos</span></div>
            </div>
          )}

          <div className="stock__head">
            <div>
              <h2 id="h-artigos">Artigos</h2>
              <span className="stock__note">Ingredientes e bebidas, cada um na sua unidade (kg, L ou un)</span>
            </div>
            <div className="filters" role="radiogroup" aria-label="Filtrar artigos">
              {filters.map(([id, label, n]) => (
                <button key={id} type="button" role="radio" className="filter" aria-checked={filter === id} onClick={() => setFilter(id)}>{label} <span>{n}</span></button>
              ))}
            </div>
          </div>

          {data && items.length === 0 ? (
            <div className="panel">
              <h2>Ainda não há artigos</h2>
              <span className="panel__sub">Comece pelos ingredientes dos pratos que mais vende e pelas bebidas. Depois, em Receitas, diga quanto gasta cada prato.</span>
              <button type="button" className="btn btn--primary" onClick={openNew}>+ Novo artigo</button>
            </div>
          ) : (
            <div className="tbl-wrap">
              <table className="tbl" style={{ minWidth: 760 }}>
                <thead>
                  <tr>
                    <th scope="col" style={{ width: '24%' }}>Artigo</th>
                    <th scope="col" style={{ width: '20%' }}>Em stock</th>
                    <th scope="col" className="r" style={{ width: '10%' }}>Mínimo</th>
                    <th scope="col" className="r" style={{ width: '11%' }}>Dá para</th>
                    <th scope="col" style={{ width: '13%' }}>Estado</th>
                    <th scope="col" className="r" style={{ width: '11%' }}>Custo médio</th>
                    <th scope="col" className="r" style={{ width: '11%' }}><span className="sr-only">Acções</span></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((i) => {
                    const days = i.days === null ? '—' : i.qty <= 0 ? '—' : i.days < 1 ? 'hoje' : `≈ ${Math.floor(i.days)} dia${Math.floor(i.days) === 1 ? '' : 's'}`;
                    return (
                      <tr key={i.id} data-selected={i.id === itemId && (panel === 'entry' || panel === 'edit')}>
                        <th scope="row">{i.name}<span className="sub">{i.category}</span></th>
                        <td>
                          <strong className="num">{q(i.qty, i.unit)}</strong>
                          <span className="level" data-state={i.state} aria-hidden="true"><span style={{ width: `${Math.min(100, Math.max(i.qty > 0 ? 4 : 0, i.minQty ? (i.qty / (i.minQty * 2)) * 100 : 100))}%` }} /></span>
                        </td>
                        <td className="r num">{q(i.minQty, i.unit)}</td>
                        <td className="r num" style={{ fontWeight: i.days !== null && i.days < 3 ? 800 : 400 }}>{days}</td>
                        <td>
                          <span className="state" data-state={i.state}>
                            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={STATE_ICON[i.state]} /></svg>
                            {STATE_LABEL[i.state]}
                          </span>
                        </td>
                        <td className="r num">{i.avgCost ? `${kz(i.avgCost)}/${UNIT_LABEL[i.unit]}` : '—'}</td>
                        <td className="r">
                          <div className="row-btns" style={{ justifyContent: 'flex-end' }}>
                            <button type="button" className="btn" style={{ flex: '0 0 auto' }} aria-label={`Registar entrada de ${i.name}`} onClick={() => { setItemId(i.id); setPanel('entry'); setDone(null); setError(null); }}>+ Entrada</button>
                            <button type="button" className="btn" style={{ flex: '0 0 auto' }} aria-label={`Editar ${i.name}`} onClick={() => openEdit(i)}>Editar</button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {rows.length === 0 && <tr><td colSpan={7} className="empty">Nenhum artigo neste filtro.</td></tr>}
                </tbody>
              </table>
            </div>
          )}
          <span className="stock__note">&quot;Dá para&quot; usa o consumo médio dos últimos 14 dias. O custo médio actualiza-se a cada compra e serve para calcular o custo de cada prato.</span>
        </section>

        <aside className="stock__aside" aria-label="Painel do stock">
          {(panel === 'entry' || panel === 'list') && (
            <div className="ptabs" role="tablist" aria-label="Painel">
              <button type="button" role="tab" aria-selected={panel === 'entry'} onClick={() => setPanel('entry')}>Entrada</button>
              <button type="button" role="tab" aria-selected={panel === 'list'} onClick={() => setPanel('list')}>Lista de compras ({need.length})</button>
            </div>
          )}

          {panel === 'entry' && (
            <div className="pbody">
              <h2>Registar entrada (compra)</h2>
              {items.length === 0 ? <span className="stock__note">Crie primeiro um artigo.</span> : (
                <>
                  <label className="field">
                    Artigo
                    <select value={itemId} onChange={(e) => { setItemId(e.target.value); setDone(null); }}>
                      {items.map((i) => <option key={i.id} value={i.id}>{i.name} ({UNIT_LABEL[i.unit]})</option>)}
                    </select>
                  </label>
                  <div className="grid2">
                    <label className="field">
                      Quantidade ({item ? UNIT_LABEL[item.unit] : ''})
                      <input className="input" inputMode="decimal" value={eQty} onChange={(e) => { setEQty(e.target.value); setDone(null); }} aria-invalid={!!eQty && !(eq > 0)} />
                    </label>
                    <label className="field">
                      Pago no total (Kz)
                      <input className="input" inputMode="numeric" value={ePaid} onChange={(e) => { setEPaid(e.target.value); setDone(null); }} aria-invalid={!!ePaid && !Number.isFinite(ep)} />
                    </label>
                  </div>
                  <label className="field">
                    Fornecedor (opcional)
                    <input className="input" value={eSupplier} maxLength={60} onChange={(e) => setESupplier(e.target.value)} placeholder="Ex.: Mercado do bairro" />
                  </label>
                  {item && (
                    <div className="summary">
                      <div><span>Fica com</span><strong className="num">{q(item.qty + (eq > 0 ? eq : 0), item.unit)}</strong></div>
                      <div><span>Preço desta compra</span><strong className="num">{entryValid ? `${kz(ep / eq)}/${UNIT_LABEL[item.unit]}` : '—'}</strong></div>
                      <div><span>Custo médio passa a</span><strong className="num">{avgAfter !== null ? `${kz(avgAfter)}/${UNIT_LABEL[item.unit]}` : item.avgCost ? `${kz(item.avgCost)}/${UNIT_LABEL[item.unit]}` : '—'}</strong></div>
                    </div>
                  )}
                  {error && <div className="alert alert--error" role="alert">{error}</div>}
                  <button type="button" className="btn btn--primary btn--lg btn--block" disabled={!entryValid || busy} onClick={saveEntry}>{busy ? 'A registar…' : 'Registar entrada'}</button>
                  {done && <div className="ok-box" role="status">{done}</div>}
                </>
              )}
              <button type="button" className="btn btn--block" onClick={openNew}>+ Novo artigo</button>
            </div>
          )}

          {panel === 'list' && (
            <div className="pbody">
              <h2>Lista de compras</h2>
              <span className="stock__note">Os artigos abaixo do mínimo, com a quantidade para voltar ao dobro do mínimo.</span>
              {need.length === 0 ? <div className="ok-box">Nada a comprar: tudo acima do mínimo.</div> : (
                <>
                  <ul className="buy-list">
                    {need.map((i) => (
                      <li key={i.id}>
                        <span><strong>{i.name}</strong><span className="sub" style={{ display: 'block', fontSize: 12, color: 'var(--muted)' }}>tem {q(Math.max(i.qty, 0), i.unit)} · mínimo {q(i.minQty, i.unit)}</span></span>
                        <strong className="num">{q(i.toBuy, i.unit)}</strong>
                      </li>
                    ))}
                  </ul>
                  <div className="summary"><div><span>Estimativa ao custo médio</span><strong className="num">{kz(buyTotal)}</strong></div></div>
                  <div className="row-btns">
                    <button type="button" className="btn btn--primary" onClick={() => setPrinting(true)}>Imprimir</button>
                    <a className="btn" href={`https://wa.me/?text=${encodeURIComponent(listText)}`} target="_blank" rel="noreferrer">Enviar por WhatsApp</a>
                  </div>
                </>
              )}
            </div>
          )}

          {(panel === 'new' || panel === 'edit') && (
            <div className="pbody">
              <h2>{panel === 'new' ? 'Novo artigo' : `Editar ${item?.name ?? ''}`}</h2>
              <label className="field">
                Nome
                <input className="input" value={f.name} maxLength={60} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Ex.: Galinha" />
              </label>
              <div className="grid2">
                <label className="field">
                  Categoria
                  <input className="input" list="stock-cats" value={f.category} maxLength={30} onChange={(e) => setF({ ...f, category: e.target.value })} placeholder="Ex.: Carnes" />
                  <datalist id="stock-cats">{['Carnes', 'Peixe', 'Legumes', 'Mercearia', 'Bebidas', ...(data?.categories ?? [])].filter((c, i, a) => a.indexOf(c) === i).map((c) => <option key={c} value={c} />)}</datalist>
                </label>
                <label className="field">
                  Unidade
                  <select value={f.unit} disabled={panel === 'edit'} onChange={(e) => setF({ ...f, unit: e.target.value as StockUnit })}>
                    <option value="KG">Quilo (kg)</option>
                    <option value="L">Litro (L)</option>
                    <option value="UN">Unidade (un)</option>
                  </select>
                </label>
              </div>
              <label className="field">
                Mínimo ({UNIT_LABEL[f.unit]})
                <input className="input" inputMode="decimal" value={f.minQty} onChange={(e) => setF({ ...f, minQty: e.target.value })} aria-invalid={!!f.minQty && !(fMin >= 0)} />
                <small>Abaixo disto o artigo entra na lista de compras.</small>
              </label>
              {panel === 'new' && (
                <div className="grid2">
                  <label className="field">
                    Já tem ({UNIT_LABEL[f.unit]})
                    <input className="input" inputMode="decimal" value={f.qty} onChange={(e) => setF({ ...f, qty: e.target.value })} placeholder="0" />
                  </label>
                  <label className="field">
                    Custo por {UNIT_LABEL[f.unit]} (Kz)
                    <input className="input" inputMode="numeric" value={f.cost} onChange={(e) => setF({ ...f, cost: e.target.value })} placeholder="0" aria-invalid={fQty > 0 && !(fCost > 0)} />
                  </label>
                </div>
              )}
              {panel === 'edit' && <span className="stock__note">A unidade não muda: as receitas e o histórico dependem dela. Para corrigir a quantidade, use a Contagem em Movimentos.</span>}
              {error && <div className="alert alert--error" role="alert">{error}</div>}
              <div className="row-btns">
                <button type="button" className="btn" onClick={() => { setPanel('entry'); setError(null); }}>Cancelar</button>
                <button type="button" className="btn btn--primary" disabled={!formValid || busy} onClick={saveForm}>{busy ? 'A guardar…' : panel === 'new' ? 'Criar artigo' : 'Guardar'}</button>
              </div>
              {panel === 'edit' && <button type="button" className="btn btn--block" style={{ color: 'var(--danger)' }} disabled={busy} onClick={archive}>Arquivar artigo</button>}
            </div>
          )}
        </aside>
      </div>
      {printing && createPortal(
        <div className="print-only print-list" aria-hidden="true">
          <h1>Lista de compras</h1>
          <table>
            <thead><tr><th>Artigo</th><th>Comprar</th><th>Tem</th><th>Mínimo</th></tr></thead>
            <tbody>{need.map((i) => <tr key={i.id}><td>{i.name}</td><td>{q(i.toBuy, i.unit)}</td><td>{q(Math.max(i.qty, 0), i.unit)}</td><td>{q(i.minQty, i.unit)}</td></tr>)}</tbody>
          </table>
          <p>Estimativa ao custo médio: {kz(buyTotal)}</p>
        </div>,
        document.body,
      )}
      <Toast message={toast} />
    </StockFrame>
  );
}
