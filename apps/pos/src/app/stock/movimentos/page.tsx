'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { StockFrame, stockChanged } from '../../../components/StockFrame';
import { Toast } from '../../../components/Shell';
import { api, canManage, kz, LOSS_REASONS, parseQty, qtyText, UNIT_LABEL, type StockItem, type StockMove, type StockMoveKind } from '../../../lib/api';
import { useSession } from '../../../lib/session';

const KIND_LABEL: Record<StockMoveKind, string> = { IN: 'Entrada', SALE: 'Venda', LOSS: 'Quebra', COUNT: 'Contagem' };
const FILTERS: Array<[StockMoveKind | 'all', string]> = [['all', 'Todos'], ['IN', 'Entradas'], ['SALE', 'Vendas'], ['LOSS', 'Quebras'], ['COUNT', 'Contagens']];
const PERIODS = [[1, 'Hoje'], [7, 'Últimos 7 dias'], [30, 'Últimos 30 dias'], [90, 'Últimos 90 dias']] as const;

function when(iso: string) {
  const d = new Date(iso);
  const today = new Date();
  const y = new Date(); y.setDate(y.getDate() - 1);
  const hm = d.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' });
  if (d.toDateString() === today.toDateString()) return `Hoje ${hm}`;
  if (d.toDateString() === y.toDateString()) return `Ontem ${hm}`;
  return `${d.toLocaleDateString('pt-PT', { day: '2-digit', month: '2-digit' })} ${hm}`;
}

export default function MovesPage() {
  const { session, handleError } = useSession();
  const [kind, setKind] = useState<StockMoveKind | 'all'>('all');
  const [days, setDays] = useState(7);
  const [data, setData] = useState<{ counts: Partial<Record<StockMoveKind, number>>; moves: StockMove[] } | null>(null);
  const [items, setItems] = useState<StockItem[]>([]);
  const [panel, setPanel] = useState<'loss' | 'count'>('loss');
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // quebra
  const [lItem, setLItem] = useState('');
  const [lQty, setLQty] = useState('');
  const [lReason, setLReason] = useState<(typeof LOSS_REASONS)[number]>('Estragou');
  const [lNote, setLNote] = useState('');
  // contagem
  const [cCat, setCCat] = useState('');
  const [counted, setCounted] = useState<Record<string, string>>({});

  const loadMoves = useCallback(async () => {
    try {
      setData(await api.stockMoves(days, kind === 'all' ? undefined : kind));
    } catch (e) {
      setError(handleError(e) || null);
    }
  }, [days, kind, handleError]);
  const loadItems = useCallback(async () => {
    try {
      const s = await api.stock();
      setItems(s.items);
      setLItem((cur) => cur || s.items[0]?.id || '');
      setCCat((cur) => cur || s.categories[0] || '');
    } catch (e) {
      setError(handleError(e) || null);
    }
  }, [handleError]);
  const ok = !!session && canManage(session.staff.role);
  useEffect(() => { if (ok) void loadMoves(); }, [ok, loadMoves]);
  useEffect(() => { if (ok) void loadItems(); }, [ok, loadItems]);

  const flash = (m: string) => { setToast(m); setTimeout(() => setToast(null), 2600); };
  const categories = useMemo(() => [...new Set(items.map((i) => i.category))], [items]);

  // ---------- quebra ----------
  const lossItem = items.find((i) => i.id === lItem);
  const lq = parseQty(lQty);
  const lossValid = !!lossItem && lq > 0 && lq <= lossItem.qty;
  async function saveLoss() {
    if (!lossItem || !lossValid) return;
    setBusy(true); setError(null);
    try {
      const r = await api.stockLoss(lossItem.id, { qty: lq, reason: lReason, note: lNote.trim() || undefined });
      flash(`Quebra registada: ${qtyText(lq)} ${UNIT_LABEL[lossItem.unit]} de ${lossItem.name} (${kz(r.value)}).`);
      setLQty(''); setLNote('');
      await Promise.all([loadMoves(), loadItems()]); stockChanged();
    } catch (e) {
      setError(handleError(e) || null);
    } finally { setBusy(false); }
  }

  // ---------- contagem ----------
  const countItems = items.filter((i) => i.category === cCat);
  const countLines = countItems
    .map((i) => ({ i, n: counted[i.id] === undefined || counted[i.id] === '' ? null : parseQty(counted[i.id]!) }))
    .filter((x): x is { i: StockItem; n: number } => x.n !== null);
  const countInvalid = countLines.some((x) => !(x.n >= 0));
  const countDiff = countLines.filter((x) => x.n >= 0 && Math.round(x.n * 1000) !== Math.round(x.i.qty * 1000));
  const countValue = countDiff.reduce((v, x) => v + (x.n - x.i.qty) * x.i.avgCost, 0);
  async function saveCount() {
    if (!countLines.length || countInvalid) return;
    setBusy(true); setError(null);
    try {
      const r = await api.stockCount(countLines.map((x) => ({ itemId: x.i.id, counted: x.n })));
      flash(r.changed ? `Stock acertado em ${r.changed} artigo${r.changed === 1 ? '' : 's'}.` : 'Tudo certo: a contagem bate com o sistema.');
      setCounted({});
      await Promise.all([loadMoves(), loadItems()]); stockChanged();
    } catch (e) {
      setError(handleError(e) || null);
    } finally { setBusy(false); }
  }

  const total = Object.values(data?.counts ?? {}).reduce((a, b) => a + (b ?? 0), 0);

  return (
    <StockFrame tab="movimentos" subtitle="Tudo o que entrou e saiu, com quem e porquê">
      <div className="stock__layout">
        <section className="stock__main" aria-labelledby="h-mov">
          <div className="stock__head">
            <div>
              <h2 id="h-mov">Movimentos</h2>
              <span className="stock__note">Os movimentos não se apagam. Um engano corrige-se com uma contagem.</span>
            </div>
            <label className="field" style={{ minWidth: 180 }}>
              <span className="sr-only">Período</span>
              <select value={days} onChange={(e) => setDays(Number(e.target.value))}>
                {PERIODS.map(([d, l]) => <option key={d} value={d}>{l}</option>)}
              </select>
            </label>
          </div>
          <div className="filters" role="radiogroup" aria-label="Tipo de movimento">
            {FILTERS.map(([k, l]) => (
              <button key={k} type="button" role="radio" className="filter" aria-checked={kind === k} onClick={() => setKind(k)}>
                {l} <span>{k === 'all' ? total : data?.counts[k] ?? 0}</span>
              </button>
            ))}
          </div>

          <div className="tbl-wrap">
            <table className="tbl" style={{ minWidth: 720 }}>
              <thead>
                <tr>
                  <th scope="col" style={{ width: '13%' }}>Quando</th>
                  <th scope="col" style={{ width: '18%' }}>Artigo</th>
                  <th scope="col" style={{ width: '12%' }}>Movimento</th>
                  <th scope="col" className="r" style={{ width: '12%' }}>Quantidade</th>
                  <th scope="col" className="r" style={{ width: '12%' }}>Valor</th>
                  <th scope="col">Quem e porquê</th>
                </tr>
              </thead>
              <tbody>
                {data?.moves.map((m) => (
                  <tr key={m.id}>
                    <td className="num" style={{ whiteSpace: 'nowrap' }}>{when(m.at)}</td>
                    <th scope="row">{m.item}</th>
                    <td><span className="state" data-state={m.kind}>{KIND_LABEL[m.kind]}</span></td>
                    <td className={`r num${m.qty > 0 ? ' qty-in' : ''}`} style={{ fontWeight: 700 }}>{m.qty > 0 ? '+' : '−'}{qtyText(Math.abs(m.qty))} {UNIT_LABEL[m.unit]}</td>
                    <td className="r num">{kz(m.value)}</td>
                    <td><strong style={{ fontWeight: 700 }}>{m.who}</strong>{m.why && <span className="sub">{m.why}</span>}</td>
                  </tr>
                ))}
                {data && data.moves.length === 0 && <tr><td colSpan={6} className="empty">Sem movimentos neste período.</td></tr>}
              </tbody>
            </table>
          </div>
        </section>

        <aside className="stock__aside" aria-label="Registar">
          <div className="ptabs" role="tablist" aria-label="Registar">
            <button type="button" role="tab" aria-selected={panel === 'loss'} onClick={() => { setPanel('loss'); setError(null); }}>Quebra</button>
            <button type="button" role="tab" aria-selected={panel === 'count'} onClick={() => { setPanel('count'); setError(null); }}>Contagem física</button>
          </div>

          {items.length === 0 ? (
            <div className="pbody"><span className="stock__note">Ainda não há artigos no stock.</span></div>
          ) : panel === 'loss' ? (
            <div className="pbody">
              <h2>Registar quebra</h2>
              <span className="stock__note">O que se estragou, partiu ou passou do prazo. Sai do stock ao custo médio.</span>
              <label className="field">
                Artigo
                <select value={lItem} onChange={(e) => setLItem(e.target.value)}>
                  {items.map((i) => <option key={i.id} value={i.id}>{i.name} (tem {qtyText(Math.max(i.qty, 0))} {UNIT_LABEL[i.unit]})</option>)}
                </select>
              </label>
              <div className="grid2">
                <label className="field">
                  Quantidade ({lossItem ? UNIT_LABEL[lossItem.unit] : ''})
                  <input className="input" inputMode="decimal" value={lQty} onChange={(e) => setLQty(e.target.value)} aria-invalid={!!lQty && !lossValid} />
                  {lossItem && lq > lossItem.qty && <small data-error="true">Só há {qtyText(Math.max(lossItem.qty, 0))} {UNIT_LABEL[lossItem.unit]}.</small>}
                </label>
                <label className="field">
                  Motivo
                  <select value={lReason} onChange={(e) => setLReason(e.target.value as (typeof LOSS_REASONS)[number])}>
                    {LOSS_REASONS.map((r) => <option key={r} value={r}>{r}</option>)}
                  </select>
                </label>
              </div>
              <label className="field">
                Nota (opcional)
                <input className="input" value={lNote} maxLength={120} onChange={(e) => setLNote(e.target.value)} placeholder="Ex.: arca desligou durante a noite" />
              </label>
              {lossItem && (
                <div className="summary">
                  <div><span>Valor perdido</span><strong className="num">{lq > 0 ? kz(lq * lossItem.avgCost) : '—'}</strong></div>
                  <div><span>Fica com</span><strong className="num">{qtyText(Math.max(lossItem.qty - (lq > 0 ? lq : 0), 0))} {UNIT_LABEL[lossItem.unit]}</strong></div>
                </div>
              )}
              {error && <div className="alert alert--error" role="alert">{error}</div>}
              <button type="button" className="btn btn--primary btn--lg btn--block" disabled={!lossValid || busy} onClick={saveLoss}>{busy ? 'A registar…' : 'Registar quebra'}</button>
            </div>
          ) : (
            <div className="pbody">
              <h2>Contagem física</h2>
              <span className="stock__note">Conte o que está na prateleira. O contado passa a ser o stock e cada diferença fica registada.</span>
              <label className="field">
                Categoria
                <select value={cCat} onChange={(e) => { setCCat(e.target.value); setCounted({}); }}>
                  {categories.map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
              </label>
              <table className="tbl">
                <thead><tr><th scope="col">Artigo</th><th scope="col" className="r">Sistema</th><th scope="col" className="r">Contado</th><th scope="col" className="r">Dif.</th></tr></thead>
                <tbody>
                  {countItems.map((i) => {
                    const raw = counted[i.id] ?? '';
                    const n = raw === '' ? null : parseQty(raw);
                    const diff = n !== null && n >= 0 ? n - i.qty : null;
                    return (
                      <tr key={i.id}>
                        <th scope="row" style={{ fontSize: 13 }}>{i.name}</th>
                        <td className="r num" style={{ fontSize: 13 }}>{qtyText(i.qty)}</td>
                        <td className="r"><input className="qty-input" style={{ width: 72 }} inputMode="decimal" aria-label={`Contado de ${i.name} (${UNIT_LABEL[i.unit]})`} value={raw} aria-invalid={raw !== '' && !(n! >= 0)} onChange={(e) => setCounted({ ...counted, [i.id]: e.target.value })} /></td>
                        <td className="r num" style={{ fontSize: 13, fontWeight: 700, color: diff && diff < 0 ? 'var(--danger)' : diff && diff > 0 ? 'var(--ok)' : 'var(--muted)' }}>
                          {diff === null ? '' : Math.abs(diff) < 0.0005 ? '0' : `${diff > 0 ? '+' : '−'}${qtyText(Math.abs(diff))}`}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <div className="summary">
                <div><span>Artigos contados</span><strong>{countLines.length} de {countItems.length}</strong></div>
                <div><span>Com diferença</span><strong>{countDiff.length}</strong></div>
                <div><span>Valor da diferença</span><strong className="num" style={{ color: countValue < 0 ? 'var(--danger)' : undefined }}>{countValue < 0 ? '−' : ''}{kz(Math.abs(countValue))}</strong></div>
              </div>
              {error && <div className="alert alert--error" role="alert">{error}</div>}
              <button type="button" className="btn btn--primary btn--lg btn--block" disabled={!countLines.length || countInvalid || busy} onClick={saveCount}>{busy ? 'A guardar…' : 'Guardar e acertar o stock'}</button>
              <span className="stock__note">Deixe em branco o que não contou: fica como está.</span>
            </div>
          )}
        </aside>
      </div>
      <Toast message={toast} />
    </StockFrame>
  );
}
