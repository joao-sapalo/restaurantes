'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { StockFrame, stockChanged } from '../../../components/StockFrame';
import { Toast } from '../../../components/Shell';
import { api, canManage, kz, parseQty, qtyText, UNIT_LABEL, type RecipeDish, type RecipeItem } from '../../../lib/api';
import { useSession } from '../../../lib/session';

type Line = { itemId: string; qty: string };

export default function RecipesPage() {
  const { session, handleError } = useSession();
  const [items, setItems] = useState<RecipeItem[]>([]);
  const [dishes, setDishes] = useState<RecipeDish[] | null>(null);
  const [settings, setSettings] = useState<{ deduct: boolean; autoOff: boolean } | null>(null);
  const [dishId, setDishId] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [r, s] = await Promise.all([api.recipes(), api.stock()]);
      setItems(r.items);
      setDishes(r.dishes);
      setSettings(s.settings);
      return r;
    } catch (e) {
      setError(handleError(e) || null);
      return null;
    }
  }, [handleError]);
  useEffect(() => {
    if (session && canManage(session.staff.role)) void load().then((r) => { if (r?.dishes[0]) pick(r.dishes[0]); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, load]);

  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(null), 2600); };
  function pick(d: RecipeDish) {
    if (dirty && !confirm('A receita tem alterações por guardar. Sair sem guardar?')) return;
    setDishId(d.id);
    setLines(d.lines.map((l) => ({ itemId: l.itemId, qty: qtyText(l.qty) })));
    setDirty(false); setError(null);
  }

  const dish = dishes?.find((d) => d.id === dishId);
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const parsed = lines.map((l) => ({ ...l, n: parseQty(l.qty), item: byId.get(l.itemId) }));
  const valid = parsed.every((l) => l.n > 0 && l.item);
  // Contas ao vivo, com o que está escrito (ainda por guardar)
  const cost = parsed.reduce((v, l) => v + (l.n > 0 && l.item ? l.n * l.item.avgCost : 0), 0);
  const net = dish ? dish.price / (1 + dish.vatRate / 100) : 0;
  const margin = net > 0 ? (net - cost) / net : null;
  const doseList = parsed.filter((l) => l.n > 0 && l.item).map((l) => ({ name: l.item!.name, d: Math.max(0, Math.floor((l.item!.qty + 1e-9) / l.n)) }));
  const doses = doseList.length ? Math.min(...doseList.map((x) => x.d)) : null;
  const shortName = doses === 0 ? doseList.find((x) => x.d === 0)?.name : null;
  const free = items.filter((i) => !lines.some((l) => l.itemId === i.id));

  async function save() {
    if (!dish || !valid) return;
    setBusy(true); setError(null);
    try {
      await api.saveRecipe(dish.id, parsed.map((l) => ({ itemId: l.itemId, qty: l.n })));
      setDirty(false);
      flash(lines.length ? `Receita de ${dish.name} guardada.` : `${dish.name} fica sem receita.`);
      await load(); stockChanged();
    } catch (e) {
      setError(handleError(e) || null);
    } finally { setBusy(false); }
  }
  async function toggle(key: 'deduct' | 'autoOff') {
    if (!settings) return;
    const next = { ...settings, [key]: !settings[key] };
    setSettings(next);
    try {
      await api.stockSettings(next);
      flash(key === 'deduct' ? (next.deduct ? 'O stock volta a descer com os pedidos.' : 'Os pedidos deixam de descontar stock.') : next.autoOff ? 'Pratos sem ingredientes ficam esgotados no menu.' : 'O stock deixa de esgotar pratos no menu.');
      await load(); stockChanged();
    } catch (e) {
      setSettings(settings);
      setError(handleError(e) || null);
    }
  }

  const tagFor = (d: RecipeDish) =>
    !d.lines.length ? <span className="tag">Sem receita</span>
      : d.stockOut || d.doses === 0 ? <span className="tag" data-tone="bad">Esgotado</span>
      : <span className="tag" data-tone={d.doses !== null && d.doses < 5 ? 'warn' : undefined}>{d.doses} doses</span>;
  const groups = useMemo(() => {
    const m = new Map<string, RecipeDish[]>();
    for (const d of dishes ?? []) m.set(d.category, [...(m.get(d.category) ?? []), d]);
    return [...m];
  }, [dishes]);
  const withRecipe = dishes?.filter((d) => d.lines.length).length ?? 0;

  return (
    <StockFrame tab="receitas" subtitle={dishes ? `${withRecipe} de ${dishes.length} pratos com receita` : 'A carregar…'}>
      <div className="stock__layout">
        <nav className="stock__list" aria-label="Pratos e bebidas">
          {groups.map(([cat, ds]) => (
            <div key={cat} style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
              <span className="stock__note" style={{ padding: '8px 10px 2px', fontWeight: 700 }}>{cat}</span>
              {ds.map((d) => (
                <button key={d.id} type="button" className="dish-btn" aria-pressed={d.id === dishId} onClick={() => pick(d)}>
                  <span><strong>{d.name}</strong><small>{kz(d.price)}</small></span>
                  {tagFor(d)}
                </button>
              ))}
            </div>
          ))}
          {dishes?.length === 0 && <p className="empty">Ainda não há pratos. Crie-os em Produtos.</p>}
        </nav>

        <section className="stock__main" aria-labelledby="h-receita">
          {dish ? (
            <div className="panel">
              <div className="panel__head">
                <div>
                  <h2 id="h-receita">{dish.name}</h2>
                  <span className="panel__sub">Quanto sai do stock por cada dose vendida. Sem receita, o prato não mexe no stock.</span>
                </div>
              </div>

              {items.length === 0 ? (
                <p className="empty">Ainda não há artigos no stock. Crie-os em Artigos para montar as receitas.</p>
              ) : (
                <>
                  <div className="tbl-wrap" style={{ border: 0 }}>
                    <table className="tbl" style={{ minWidth: 560 }}>
                      <thead>
                        <tr>
                          <th scope="col">Ingrediente</th>
                          <th scope="col" className="r">Por dose</th>
                          <th scope="col" className="r">Custo</th>
                          <th scope="col" className="r">Em stock</th>
                          <th scope="col"><span className="sr-only">Tirar</span></th>
                        </tr>
                      </thead>
                      <tbody>
                        {parsed.map((l, idx) => (
                          <tr key={l.itemId}>
                            <th scope="row">{l.item?.name ?? '—'}</th>
                            <td className="r">
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                                <input className="qty-input" inputMode="decimal" aria-label={`Quantidade de ${l.item?.name ?? ''} por dose`} value={l.qty} aria-invalid={!(l.n > 0)}
                                  onChange={(e) => { setLines(lines.map((x, i) => (i === idx ? { ...x, qty: e.target.value } : x))); setDirty(true); }} />
                                <span className="stock__note" style={{ width: 22, textAlign: 'left' }}>{l.item ? UNIT_LABEL[l.item.unit] : ''}</span>
                              </span>
                            </td>
                            <td className="r num">{l.n > 0 && l.item ? kz(l.n * l.item.avgCost) : '—'}</td>
                            <td className="r num" style={{ color: l.item && l.n > 0 && l.item.qty < l.n ? 'var(--danger)' : undefined, fontWeight: l.item && l.n > 0 && l.item.qty < l.n ? 800 : 400 }}>
                              {l.item ? `${qtyText(l.item.qty)} ${UNIT_LABEL[l.item.unit]}` : '—'}
                            </td>
                            <td className="r">
                              <button type="button" className="icon-btn" aria-label={`Tirar ${l.item?.name ?? ''} da receita`} onClick={() => { setLines(lines.filter((_, i) => i !== idx)); setDirty(true); }}>
                                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
                              </button>
                            </td>
                          </tr>
                        ))}
                        {lines.length === 0 && <tr><td colSpan={5} className="empty">Sem receita. Junte o primeiro ingrediente abaixo.</td></tr>}
                      </tbody>
                    </table>
                  </div>

                  {free.length > 0 && (
                    <label className="field" style={{ maxWidth: 360 }}>
                      Juntar ingrediente
                      <select value="" onChange={(e) => { if (e.target.value) { setLines([...lines, { itemId: e.target.value, qty: '' }]); setDirty(true); } }}>
                        <option value="">Escolher artigo…</option>
                        {free.map((i) => <option key={i.id} value={i.id}>{i.name} ({UNIT_LABEL[i.unit]})</option>)}
                      </select>
                    </label>
                  )}

                  <div className="stats">
                    <div className="stat"><span>Custo por dose</span><strong>{lines.length ? kz(cost) : '—'}</strong></div>
                    <div className="stat"><span>Preço sem IVA</span><strong>{kz(net)}</strong></div>
                    <div className="stat" data-tone={margin !== null && lines.length && margin < 0.6 ? 'warn' : undefined}>
                      <span>Margem{margin !== null && lines.length && margin < 0.6 ? ' (abaixo de 60%)' : ''}</span>
                      <strong>{margin !== null && lines.length ? `${Math.round(margin * 100)}%` : '—'}</strong>
                    </div>
                    <div className="stat" data-tone={doses === 0 ? 'bad' : doses !== null && doses < 5 ? 'warn' : undefined}>
                      <span>{doses === 0 ? `Falta ${shortName}` : 'O stock dá para'}</span>
                      <strong>{doses === null ? '—' : `${doses} dose${doses === 1 ? '' : 's'}`}</strong>
                    </div>
                  </div>

                  {error && <div className="alert alert--error" role="alert">{error}</div>}
                  <div className="row-btns" style={{ width: 360, maxWidth: '100%', alignSelf: 'flex-end' }}>
                    <button type="button" className="btn" disabled={!dirty || busy} onClick={() => { setLines(dish.lines.map((l) => ({ itemId: l.itemId, qty: qtyText(l.qty) }))); setDirty(false); setError(null); }}>Desfazer</button>
                    <button type="button" className="btn btn--primary" disabled={!dirty || !valid || busy} onClick={save}>{busy ? 'A guardar…' : 'Guardar receita'}</button>
                  </div>
                </>
              )}
            </div>
          ) : dishes && dishes.length > 0 ? <p className="empty">Escolha um prato à esquerda.</p> : null}

          {settings && (
            <div className="panel" style={{ padding: 0, gap: 0 }}>
              <div style={{ padding: '16px 20px 0' }}><h2>Regras do stock</h2></div>
              <div className="rules">
                <button type="button" role="switch" className="switch" aria-checked={settings.deduct} onClick={() => toggle('deduct')}>
                  <span className="switch__track" aria-hidden="true" />
                  <span><strong>Descontar do stock quando o pedido vai para a cozinha</strong><small>No POS, quando o pedido é lançado. Do QR, quando o empregado confirma. Pedidos recusados ou cancelados antes da cozinha não descontam.</small></span>
                </button>
                <button type="button" role="switch" className="switch" aria-checked={settings.autoOff} onClick={() => toggle('autoOff')}>
                  <span className="switch__track" aria-hidden="true" />
                  <span><strong>Pôr o prato esgotado no menu quando faltar um ingrediente</strong><small>Volta sozinho quando dá entrada do ingrediente.</small></span>
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
      <Toast message={toast} />
    </StockFrame>
  );
}
