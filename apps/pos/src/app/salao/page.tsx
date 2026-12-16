'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, kz, since, subscribe, type FloorTable, type TableState } from '../../lib/api';
import { useNow, useSession } from '../../lib/session';
import { Shell, Toast } from '../../components/Shell';

const STATE_LABEL: Record<TableState, string> = { FREE: 'Livre', OCCUPIED: 'Ocupada', BILL_REQUESTED: 'Conta pedida' };

export default function SalaoPage() {
  const { session, handleError } = useSession();
  const now = useNow();
  const [zones, setZones] = useState<string[]>([]);
  const [zone, setZone] = useState<string | null>(null);
  const [tables, setTables] = useState<FloorTable[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [people, setPeople] = useState(2);
  const [live, setLive] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const f = await api.floor();
      setZones(f.zones);
      setTables(f.tables);
      setZone((z) => z ?? f.zones[0] ?? null);
      setError(null);
    } catch (e) {
      setError(handleError(e) || null);
    }
  }, [handleError]);

  useEffect(() => {
    if (!session) return;
    void load();
    return subscribe(() => void load(), setLive);
  }, [session, load]);

  const visible = tables.filter((t) => t.zone === zone);

  // A planta escala para caber no ecrã (tablet 10" ou monitor), mantendo as proporções.
  const floorRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const bounds = useMemo(() => ({
    w: Math.max(400, ...visible.map((t) => t.x + t.w)) + 40,
    h: Math.max(300, ...visible.map((t) => t.y + t.h)) + 40,
  }), [visible]);
  useEffect(() => {
    const el = floorRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setScale(Math.min(1.25, width / bounds.w, height / bounds.h));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [bounds]);
  // Planta ou grelha: quando a planta fica pequena demais (mesas difíceis de tocar), mostra-se em grelha.
  const [view, setView] = useState<'auto' | 'plan' | 'grid'>('auto');
  useEffect(() => {
    const v = localStorage.getItem('pos.salao.view');
    if (v === 'plan' || v === 'grid') setView(v);
  }, []);
  const chooseView = (v: 'plan' | 'grid') => { setView(v); localStorage.setItem('pos.salao.view', v); };
  const grid = view === 'grid' || (view === 'auto' && scale < 0.7);
  const selected = tables.find((t) => t.id === selectedId) ?? null;
  const counts = useMemo(() => {
    const c: Record<TableState, number> = { FREE: 0, OCCUPIED: 0, BILL_REQUESTED: 0 };
    for (const t of visible) c[t.state]++;
    return c;
  }, [visible]);

  useEffect(() => {
    if (selected) setPeople(Math.min(selected.seats, 2));
  }, [selected?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function openTable() {
    if (!selected) return;
    try {
      await api.openTable(selected.id, people);
      setToast(`${selected.label} aberta para ${people} pessoa(s).`);
      setTimeout(() => setToast(null), 2500);
      await load();
    } catch (e) {
      setError(handleError(e) || null);
    }
  }

  async function answerWaiter() {
    if (!selected) return;
    try {
      await api.waiterAnswered(selected.id);
      await load();
    } catch (e) {
      setError(handleError(e) || null);
    }
  }

  async function closeEmpty() {
    if (!selected?.tab) return;
    try {
      await api.closeTab(selected.tab.id);
      setToast(`${selected.label} fechada sem consumo.`);
      setTimeout(() => setToast(null), 2500);
      await load();
    } catch (e) {
      setError(handleError(e) || null);
    }
  }

  return (
    <Shell
      active="salao"
      title="Salão"
      subtitle={live ? 'Ligado em tempo real' : 'A ligar…'}
      actions={
        <div className="segmented" role="tablist" aria-label="Zona">
          {zones.map((z) => (
            <button key={z} type="button" role="tab" className="segmented__btn" aria-selected={z === zone} onClick={() => { setZone(z); setSelectedId(null); }}>
              {z}
            </button>
          ))}
        </div>
      }
    >
      <section className="floor-wrap" aria-label="Planta da sala">
        <div className="legend">
          <div className="segmented segmented--sm" role="group" aria-label="Ver as mesas">
            <button type="button" className="segmented__btn" aria-pressed={!grid} onClick={() => chooseView('plan')}>Planta</button>
            <button type="button" className="segmented__btn" aria-pressed={grid} onClick={() => chooseView('grid')}>Grelha</button>
          </div>
          {(Object.keys(STATE_LABEL) as TableState[]).map((s) => (
            <span key={s} className="chip" data-state={s}>
              {STATE_LABEL[s]} · {counts[s]}
            </span>
          ))}
        </div>
        {error && <div className="alert alert--error" role="alert">{error}</div>}
        <div className={`floor${grid ? ' floor--grid' : ''}`} ref={floorRef}>
          <div className="floor__canvas" style={grid ? undefined : { width: bounds.w, height: bounds.h, transform: `scale(${scale})` }}>
          {visible.map((t) => (
            <button
              key={t.id}
              type="button"
              className="table-tile"
              data-state={t.state}
              data-shape={t.shape}
              aria-pressed={t.id === selectedId}
              aria-label={`${t.label}, ${STATE_LABEL[t.state]}, ${t.seats} lugares${t.waiterCalledAt ? ', chamou o empregado' : ''}${t.pendingOrders ? `, ${t.pendingOrders} pedido(s) do QR por confirmar` : ''}`}
              onClick={() => setSelectedId(t.id)}
              style={grid ? undefined : { left: t.x, top: t.y, width: t.w, height: t.h }}
            >
              <strong>{t.number}</strong>
              <span className="num">{t.tab ? `${since(t.tab.openedAt, now)} · ${kz(t.tab.total)}` : `${t.seats} lugares`}</span>
              {(t.pendingOrders > 0 || t.waiterCalledAt) && (
                <span className="tile-flag">{t.waiterCalledAt ? 'Chama' : ''}{t.waiterCalledAt && t.pendingOrders > 0 ? ' · ' : ''}{t.pendingOrders > 0 ? `QR ${t.pendingOrders}` : ''}</span>
              )}
            </button>
          ))}
          </div>
        </div>
      </section>

      <aside className="side" aria-label="Mesa seleccionada">
        {!selected ? (
          <div className="side__body">
            <p className="empty">Toque numa mesa para ver o estado, abrir a conta, lançar pedidos ou cobrar.</p>
          </div>
        ) : (
          <>
            <div className="side__body">
              <div className="row">
                <h2 className="topbar__title">{selected.label}</h2>
                <span className="chip" data-state={selected.state}>{STATE_LABEL[selected.state]}</span>
              </div>
              <div className="muted">{selected.zone} · {selected.seats} lugares</div>
              {selected.waiterCalledAt && (
                <div className="alert" role="status">
                  O cliente chamou o empregado há {since(selected.waiterCalledAt, now)}.
                  <button type="button" className="btn btn--block" style={{ marginTop: 8 }} onClick={answerWaiter}>Já fui à mesa</button>
                </div>
              )}
              {selected.pendingOrders > 0 && (
                <Link className="alert" style={{ display: 'block' }} href={`/mesa/${selected.id}`}>
                  {selected.pendingOrders} pedido(s) do QR por confirmar. Abrir a mesa para confirmar.
                </Link>
              )}
              {selected.tab ? (
                <div className="stats">
                  <div className="stat"><span>Pessoas</span><strong className="num">{selected.tab.people}</strong></div>
                  <div className="stat"><span>Aberta há</span><strong className="num">{since(selected.tab.openedAt, now)}</strong></div>
                  <div className="stat"><span>Total</span><strong className="num">{kz(selected.tab.total)}</strong></div>
                </div>
              ) : (
                <div className="field">
                  Pessoas
                  <div className="stepper">
                    <button type="button" className="icon-btn" aria-label="Menos uma pessoa" onClick={() => setPeople((p) => Math.max(1, p - 1))}>−</button>
                    <strong className="num" aria-live="polite">{people}</strong>
                    <button type="button" className="icon-btn" aria-label="Mais uma pessoa" onClick={() => setPeople((p) => Math.min(50, p + 1))}>+</button>
                  </div>
                </div>
              )}
            </div>
            <div className="side__foot">
              {selected.tab ? (
                <>
                  <Link className="btn btn--primary btn--lg btn--block" href={`/mesa/${selected.id}`}>Lançar pedido</Link>
                  {selected.tab.total > 0
                    ? <Link className="btn btn--lg btn--block" href={`/mesa/${selected.id}/pagamento`}>Cobrar {kz(selected.tab.total - selected.tab.paid)}</Link>
                    : <button type="button" className="btn btn--lg btn--block" onClick={closeEmpty}>Fechar mesa sem consumo</button>}
                </>
              ) : (
                <>
                  <button type="button" className="btn btn--primary btn--lg btn--block" onClick={openTable}>Abrir mesa</button>
                  <Link className="btn btn--lg btn--block" href={`/mesa/${selected.id}`}>Lançar pedido directo</Link>
                </>
              )}
            </div>
          </>
        )}
      </aside>
      <Toast message={toast} />
    </Shell>
  );
}
