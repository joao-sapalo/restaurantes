'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from 'react';
import { SettingsFrame } from '../../../components/SettingsFrame';
import { Toast } from '../../../components/Shell';
import { Icon } from '../../../components/icons';
import { api, canManage, type AdminTable, type TableInput, type TableShape } from '../../../lib/api';
import { useSession } from '../../../lib/session';

/** Formas propostas: a planta guarda forma (RECT/ROUND) e tamanho; "comprida" é um rectângulo mais largo. */
const SHAPES: Array<{ id: string; label: string; shape: TableShape; w: number; h: number; icon: { w: number; r: string } }> = [
  { id: 'sq', label: 'Quadrada', shape: 'RECT', w: 132, h: 132, icon: { w: 22, r: '3px' } },
  { id: 'round', label: 'Redonda', shape: 'ROUND', w: 132, h: 132, icon: { w: 22, r: '999px' } },
  { id: 'long', label: 'Comprida', shape: 'RECT', w: 240, h: 120, icon: { w: 40, r: '3px' } },
];
const shapeOf = (t: { shape: TableShape; w: number; h: number }) => (t.shape === 'ROUND' ? 'round' : t.w > t.h * 1.3 ? 'long' : 'sq');
const GRID = 10;
const snap = (v: number) => Math.max(0, Math.round(v / GRID) * GRID);

type Draft = { number: string; label: string; seats: number; zone: string; shapeId: string };
const toDraft = (t: AdminTable): Draft => ({ number: String(t.number), label: t.label, seats: t.seats, zone: t.zone, shapeId: shapeOf(t) });

export default function MesasPage() {
  const { session, handleError } = useSession();
  const [tables, setTables] = useState<AdminTable[] | null>(null);
  const [zone, setZone] = useState<string | null>(null);
  const [extraZones, setExtraZones] = useState<string[]>([]);
  const [newZone, setNewZone] = useState<string | null>(null);
  const [selId, setSelId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [zoneInput, setZoneInput] = useState<string | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const drag = useRef<{ id: string; dx: number; dy: number; sx: number; sy: number; moved: boolean } | null>(null);
  const [dragPos, setDragPos] = useState<{ id: string; x: number; y: number } | null>(null);

  const flash = useCallback((m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 3000);
  }, []);

  const load = useCallback(async () => {
    try {
      const t = await api.adminTables();
      setTables(t);
      setZone((z) => z ?? t[0]?.zone ?? 'Sala principal');
      setError(null);
      return t;
    } catch (e) {
      setError(handleError(e) || null);
      return null;
    }
  }, [handleError]);

  useEffect(() => {
    if (session && canManage(session.staff.role)) void load();
  }, [session, load]);

  const zones = useMemo(() => {
    const z = [...new Set((tables ?? []).map((t) => t.zone))];
    for (const e of extraZones) if (!z.includes(e)) z.push(e);
    if (zone && !z.includes(zone)) z.push(zone);
    return z;
  }, [tables, extraZones, zone]);
  const visible = (tables ?? []).filter((t) => t.zone === zone);
  const sel = tables?.find((t) => t.id === selId) ?? null;

  useEffect(() => {
    setDraft(sel ? toDraft(sel) : null);
    setZoneInput(null);
    setConfirmRemove(false);
  }, [sel?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const canvas = useMemo(() => ({
    w: Math.max(900, ...visible.map((t) => t.x + t.w + 160)),
    h: Math.max(540, ...visible.map((t) => t.y + t.h + 120)),
  }), [visible]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(handleError(e) || null);
    } finally {
      setBusy(false);
    }
  };

  // ---------- arrastar ----------
  function onDown(e: RPointerEvent<HTMLButtonElement>, t: AdminTable) {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    drag.current = { id: t.id, dx: e.clientX - t.x, dy: e.clientY - t.y, sx: e.clientX, sy: e.clientY, moved: false };
  }
  function onMove(e: RPointerEvent<HTMLButtonElement>) {
    const d = drag.current;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.sx, e.clientY - d.sy) < 6) return;
    d.moved = true;
    setDragPos({ id: d.id, x: snap(e.clientX - d.dx), y: snap(e.clientY - d.dy) });
  }
  function onUp(t: AdminTable) {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (!d.moved || !dragPos) {
      setSelId(t.id);
      setDragPos(null);
      return;
    }
    const { x, y } = dragPos;
    setTables((all) => all?.map((m) => (m.id === t.id ? { ...m, x, y } : m)) ?? all);
    setDragPos(null);
    setSelId(t.id);
    void run(async () => {
      await api.updateTable(t.id, { x, y });
    });
  }
  /** Teclado: setas movem a mesa seleccionada 10 px (Shift: 50 px). */
  function onKey(e: React.KeyboardEvent, t: AdminTable) {
    const step = e.shiftKey ? 50 : GRID;
    const moves: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
    const m = moves[e.key];
    if (!m) return;
    e.preventDefault();
    const x = Math.max(0, t.x + m[0]);
    const y = Math.max(0, t.y + m[1]);
    setTables((all) => all?.map((r) => (r.id === t.id ? { ...r, x, y } : r)) ?? all);
    void api.updateTable(t.id, { x, y }).catch((err) => setError(handleError(err) || null));
  }

  // ---------- acções ----------
  const addTable = () => run(async () => {
    const z = zone ?? 'Sala principal';
    const t = await api.createTable({ zone: z });
    setExtraZones((e) => e.filter((x) => x !== z));
    await load();
    setSelId(t.id);
    flash(`${t.label} criada. Arraste-a para o sítio certo.`);
  });

  const saveDraft = () => sel && draft && run(async () => {
    const s = SHAPES.find((x) => x.id === draft.shapeId)!;
    const changedShape = draft.shapeId !== shapeOf(sel);
    const body: TableInput = {
      number: Number(draft.number) || 0, label: draft.label.trim(), seats: draft.seats, zone: (zoneInput ?? draft.zone).trim(),
      shape: s.shape, ...(changedShape ? { w: s.w, h: s.h } : {}),
    };
    await api.updateTable(sel.id, body);
    const list = await load();
    if (body.zone && body.zone !== sel.zone) setZone(body.zone);
    if (list) setSelId(sel.id);
    flash('Mesa guardada.');
  });

  const remove = () => sel && run(async () => {
    await api.removeTable(sel.id);
    setSelId(null);
    await load();
    flash(`${sel.label} saiu da sala. O QR dela já não abre o menu.`);
  });

  const dirty = !!(sel && draft && (JSON.stringify(draft) !== JSON.stringify(toDraft(sel)) || (zoneInput !== null && zoneInput.trim() !== sel.zone)));
  const seats = (tables ?? []).reduce((a, t) => a + t.seats, 0);
  const open = (tables ?? []).filter((t) => t.hasOpenTab).length;

  return (
    <SettingsFrame section="mesas">
      <section className="settings__main" aria-labelledby="h-sala">
        <div className="settings__head">
          <div>
            <h2 id="h-sala">Mesas e sala</h2>
            <span className="panel__sub">{tables ? `${tables.length} mesas · ${seats} lugares · ${open} com conta aberta` : 'A carregar…'}</span>
          </div>
          <div className="filters" role="tablist" aria-label="Zonas">
            {zones.map((z) => (
              <button key={z} type="button" role="tab" className="filter" aria-selected={z === zone} aria-checked={z === zone} onClick={() => { setZone(z); setSelId(null); }}>
                {z} <span>{(tables ?? []).filter((t) => t.zone === z).length}</span>
              </button>
            ))}
            {newZone === null ? (
              <button type="button" className="filter" style={{ borderStyle: 'dashed', color: 'var(--primary-text)' }} onClick={() => setNewZone('')}>+ Zona</button>
            ) : (
              <form
                style={{ display: 'flex', gap: 6 }}
                onSubmit={(e) => {
                  e.preventDefault();
                  const z = newZone.trim();
                  if (z) { setExtraZones((x) => [...x, z]); setZone(z); setSelId(null); }
                  setNewZone(null);
                }}
              >
                <input className="input" autoFocus aria-label="Nome da nova zona" placeholder="Ex.: Esplanada" maxLength={40} value={newZone} onChange={(e) => setNewZone(e.target.value)} style={{ minHeight: 40, width: 160 }} />
                <button type="submit" className="btn btn--sm">Criar</button>
                <button type="button" className="btn btn--sm" onClick={() => setNewZone(null)}>Cancelar</button>
              </form>
            )}
          </div>
        </div>
        {error && <div className="alert alert--error" role="alert">{error}</div>}
        <div className="panel" style={{ padding: 12 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
            <button type="button" className="btn btn--primary" onClick={addTable} disabled={busy || !tables}>
              <Icon name="plus" size={18} stroke={2.4} /> Nova mesa
            </button>
            <span className="muted" style={{ fontSize: 13, flex: 1 }}>
              Toque numa mesa para a editar. Arraste-a para a mudar de sítio (ou use as setas do teclado). As mudanças aparecem logo no Salão.
            </span>
          </div>
          {!tables ? (
            <div className="skeleton" style={{ minHeight: 560 }} />
          ) : (
            <div className="editor-floor" aria-label={`Planta: ${zone}`}>
              <div className="editor-floor__canvas" style={{ width: canvas.w, height: canvas.h }}>
                {visible.length === 0 && (
                  <p className="empty" style={{ position: 'absolute', left: 24, top: 24, right: 24 }}>
                    Ainda não há mesas em “{zone}”. Toque em “Nova mesa” para criar a primeira.
                  </p>
                )}
                {visible.map((t) => {
                  const p = dragPos?.id === t.id ? dragPos : t;
                  return (
                    <button
                      key={t.id} type="button" className="edit-tile" data-shape={t.shape} data-dragging={dragPos?.id === t.id}
                      aria-pressed={t.id === selId} aria-label={`${t.label}, ${t.seats} lugares${t.hasOpenTab ? ', conta aberta' : ''}`}
                      style={{ left: p.x, top: p.y, width: t.w, height: t.h }}
                      onPointerDown={(e) => onDown(e, t)} onPointerMove={onMove} onPointerUp={() => onUp(t)}
                      onPointerCancel={() => { drag.current = null; setDragPos(null); }}
                      onKeyDown={(e) => onKey(e, t)}
                    >
                      <strong>{t.number}</strong>
                      <span>{t.seats} lug.{t.hasOpenTab ? ' · aberta' : ''}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      <aside className="settings__aside">
        <div className="panel">
          {!sel || !draft ? (
            <>
              <h2>Nenhuma mesa seleccionada</h2>
              <p className="empty">Toque numa mesa da planta para mudar o número, o nome, os lugares, a forma ou a zona.</p>
            </>
          ) : (
            <>
              <div>
                <h2>{sel.label}</h2>
                <span className="panel__sub">{sel.hasOpenTab ? 'Tem uma conta aberta agora' : 'Livre'}</span>
              </div>
              <div className="form-grid" style={{ gridTemplateColumns: '90px 1fr' }}>
                <label className="field">
                  Número
                  <input className="input num" inputMode="numeric" value={draft.number} maxLength={4} onChange={(e) => setDraft({ ...draft, number: e.target.value.replace(/\D/g, '') })} />
                </label>
                <label className="field">
                  Nome no POS e no talão
                  <input className="input" value={draft.label} maxLength={40} onChange={(e) => setDraft({ ...draft, label: e.target.value })} />
                </label>
              </div>
              <div className="field">
                <span id="l-seats">Lugares</span>
                <div className="stepper" role="group" aria-labelledby="l-seats">
                  <button type="button" className="icon-btn" aria-label="Menos um lugar" onClick={() => setDraft({ ...draft, seats: Math.max(1, draft.seats - 1) })}>−</button>
                  <strong className="num" aria-live="polite" style={{ color: 'var(--text)', width: 40 }}>{draft.seats}</strong>
                  <button type="button" className="icon-btn" aria-label="Mais um lugar" onClick={() => setDraft({ ...draft, seats: Math.min(40, draft.seats + 1) })}>+</button>
                </div>
              </div>
              <fieldset style={{ margin: 0, padding: 0, border: 0 }}>
                <legend className="field" style={{ marginBottom: 6 }}>Forma</legend>
                <div role="radiogroup" style={{ display: 'flex', gap: 8 }}>
                  {SHAPES.map((s) => (
                    <button key={s.id} type="button" role="radio" className="shape-opt" aria-checked={draft.shapeId === s.id} onClick={() => setDraft({ ...draft, shapeId: s.id })}>
                      <i style={{ width: s.icon.w, borderRadius: s.icon.r }} />
                      {s.label}
                    </button>
                  ))}
                </div>
              </fieldset>
              <label className="field">
                Zona
                {zoneInput === null ? (
                  <select value={draft.zone} onChange={(e) => (e.target.value === '__new' ? setZoneInput('') : setDraft({ ...draft, zone: e.target.value }))}>
                    {zones.map((z) => <option key={z} value={z}>{z}</option>)}
                    <option value="__new">Nova zona…</option>
                  </select>
                ) : (
                  <input className="input" autoFocus placeholder="Nome da zona" maxLength={40} value={zoneInput} onChange={(e) => setZoneInput(e.target.value)} />
                )}
              </label>
              <button type="button" className="btn btn--primary btn--lg" disabled={!dirty || busy || !draft.label.trim()} onClick={saveDraft}>Guardar mesa</button>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 14, borderTop: '1px solid var(--line)' }}>
                <Link href={`/definicoes/qr#mesa-${sel.id}`} className="btn">Ver o QR desta mesa</Link>
                {confirmRemove ? (
                  <div className="confirm-box" role="alertdialog" aria-label={`Tirar ${sel.label} da sala`}>
                    <span>O QR desta mesa deixa de abrir o menu. O histórico das contas fica guardado.</span>
                    <div className="row-btns">
                      <button type="button" className="btn btn--sm btn--fill-danger" disabled={busy} onClick={remove}>Tirar da sala</button>
                      <button type="button" className="btn btn--sm" onClick={() => setConfirmRemove(false)}>Cancelar</button>
                    </div>
                  </div>
                ) : (
                  <button type="button" className="btn btn--danger" disabled={sel.hasOpenTab || busy} onClick={() => setConfirmRemove(true)}>Tirar mesa da sala</button>
                )}
                <span className="muted" style={{ fontSize: 12 }}>
                  {sel.hasOpenTab ? 'Só se pode tirar depois de fechar a conta.' : 'O QR desta mesa deixa de aceitar pedidos. O histórico fica guardado.'}
                </span>
              </div>
            </>
          )}
        </div>
      </aside>
      <Toast message={toast} />
    </SettingsFrame>
  );
}
