'use client';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  clearPairing, enqueue, fetchOrders, flushQueue, loadPairing, pair, pendingActions, playNewOrderChime,
  soundReady, subscribe, unlockSound, UnauthorizedError, type KitchenOrder, type KitchenStatus, type Pairing, type PendingAction,
} from '../lib/kitchen-client';

const COLUMNS: Array<{ status: KitchenStatus; title: string; action: string; next: PendingAction['to']; color: string }> = [
  { status: 'CONFIRMED', title: 'Novos', action: 'Começar', next: 'IN_PREPARATION', color: '#3B82F6' },
  { status: 'IN_PREPARATION', title: 'Em preparação', action: 'Pronto', next: 'READY', color: '#F59E0B' },
  { status: 'READY', title: 'Prontos a servir', action: 'Servido', next: 'SERVED', color: '#22C55E' },
];
const NEXT: Record<KitchenStatus, PendingAction['to']> = { CONFIRMED: 'IN_PREPARATION', IN_PREPARATION: 'READY', READY: 'SERVED' };

/** Aplica as acções ainda por sincronizar por cima da lista do servidor (UI optimista). */
function withPending(orders: KitchenOrder[], pending: PendingAction[]): KitchenOrder[] {
  const result = orders.map((o) => ({ ...o }));
  for (const a of pending) {
    const o = result.find((x) => x.id === a.orderId);
    if (!o) continue;
    if (a.to === 'SERVED') result.splice(result.indexOf(o), 1);
    else o.status = a.to;
  }
  return result;
}

function minutesSince(iso: string, now: number) {
  return Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));
}

// ======================= Emparelhamento =======================
function PairingScreen({ onPaired }: { onPaired(p: Pairing): void }) {
  const [slug, setSlug] = useState('');
  const [code, setCode] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    unlockSound(); // aproveitar o clique para autorizar o som
    setBusy(true);
    setError(undefined);
    try {
      onPaired(await pair(slug.trim().toLowerCase(), code.trim().toUpperCase()));
    } catch (err) {
      setError(err instanceof UnauthorizedError ? err.message : 'Sem ligação ao servidor.');
    } finally {
      setBusy(false);
    }
  }

  const input = { width: '100%', boxSizing: 'border-box', padding: 14, fontSize: 18, borderRadius: 8, border: '1px solid #3F3F46', background: '#18181B', color: '#fff' } as const;
  return (
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 }}>
      <form onSubmit={submit} style={{ width: '100%', maxWidth: 380, display: 'grid', gap: 14 }}>
        <h1 style={{ margin: 0 }}>Emparelhar ecrã da cozinha</h1>
        <p style={{ margin: 0, color: '#A1A1AA' }}>Introduza o código do restaurante e o código da cozinha (estão na folha de entrega do restaurante).</p>
        <label>Restaurante<input style={input} value={slug} onChange={(e) => setSlug(e.target.value)} placeholder="ex.: demo" required autoFocus /></label>
        <label>Código da cozinha<input style={{ ...input, letterSpacing: 2, textTransform: 'uppercase' }} value={code} onChange={(e) => setCode(e.target.value)} placeholder="XXXX-XXXX-XXXX" required autoComplete="off" /></label>
        {error && <p role="alert" style={{ margin: 0, color: '#F87171' }}>{error}</p>}
        <button disabled={busy} style={{ padding: 16, fontSize: 18, border: 0, borderRadius: 8, background: '#22C55E', color: '#052E16', fontWeight: 700, cursor: 'pointer' }}>
          {busy ? 'A verificar…' : 'Iniciar turno'}
        </button>
      </form>
    </main>
  );
}

// ======================= Quadro =======================
function Board({ pairing, onUnpair }: { pairing: Pairing; onUnpair(): void }) {
  const [serverOrders, setServerOrders] = useState<KitchenOrder[]>([]);
  const [pending, setPending] = useState<PendingAction[]>(() => pendingActions());
  const [connected, setConnected] = useState(false);
  const [online, setOnline] = useState(true);
  const [now, setNow] = useState(() => Date.now());
  const [sound, setSound] = useState(false);
  const [notice, setNotice] = useState<string>();
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const known = useRef<Set<string> | null>(null);

  const refresh = useCallback(async () => {
    try {
      const list = await fetchOrders(pairing);
      // destacar pedidos que ainda não tinham aparecido neste ecrã
      if (known.current) {
        const added = list.filter((o) => !known.current!.has(o.id)).map((o) => o.id);
        if (added.length) {
          setFresh((s) => new Set([...s, ...added]));
          setTimeout(() => setFresh((s) => new Set([...s].filter((id) => !added.includes(id)))), 15_000);
        }
      }
      known.current = new Set(list.map((o) => o.id));
      setServerOrders(list);
    } catch (e) {
      if (e instanceof UnauthorizedError) onUnpair();
    }
  }, [pairing, onUnpair]);

  const flush = useCallback(async () => {
    if (!pendingActions().length) return;
    const r = await flushQueue(pairing);
    setPending(pendingActions());
    if (r.rejected.length) setNotice(`Alterado noutro ecrã: ${r.rejected[0]}`);
    if (r.sent || r.rejected.length) await refresh();
  }, [pairing, refresh]);

  // tempo real
  useEffect(() => {
    return subscribe(pairing, {
      onStatus: setConnected,
      onEvent: (type) => {
        if (type === 'ordering.order_placed') playNewOrderChime();
        void refresh();
      },
    });
  }, [pairing, refresh]);

  // relógio, rede, fila offline
  useEffect(() => {
    setSound(soundReady());
    setOnline(navigator.onLine);
    const tick = setInterval(() => setNow(Date.now()), 10_000);
    const retry = setInterval(() => void flush(), 5_000);
    const on = () => { setOnline(true); void flush(); };
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => { clearInterval(tick); clearInterval(retry); window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, [flush]);

  function advance(order: KitchenOrder) {
    enqueue({ orderId: order.id, to: NEXT[order.status] });
    setPending(pendingActions());
    void flush();
  }

  const orders = withPending(serverOrders, pending);
  const offline = !online || !connected;

  return (
    <main style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, padding: '12px 20px', borderBottom: '1px solid #27272A' }}>
        <strong style={{ fontSize: 20 }}>{pairing.restaurant}</strong>
        <span role="status" style={{ display: 'flex', alignItems: 'center', gap: 6, color: offline ? '#F87171' : '#86EFAC', fontSize: 14 }}>
          <span style={{ width: 10, height: 10, borderRadius: 99, background: offline ? '#EF4444' : '#22C55E' }} />
          {offline ? 'Sem ligação: a tentar religar' : 'Ligado em tempo real'}
        </span>
        {pending.length > 0 && <span style={{ fontSize: 14, color: '#FCD34D' }}>{pending.length} alteração(ões) por sincronizar</span>}
        <span style={{ flex: 1 }} />
        {!sound && (
          <button onClick={() => setSound(unlockSound())} style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #F59E0B', background: 'transparent', color: '#FCD34D', cursor: 'pointer' }}>
            Activar som
          </button>
        )}
        <button onClick={() => { if (confirm('Desemparelhar este ecrã?')) onUnpair(); }} style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #3F3F46', background: 'transparent', color: '#A1A1AA', cursor: 'pointer' }}>
          Desemparelhar
        </button>
      </header>

      {notice && (
        <div role="alert" onClick={() => setNotice(undefined)} style={{ background: '#422006', color: '#FDE68A', padding: '8px 20px', cursor: 'pointer' }}>{notice} (tocar para fechar)</div>
      )}

      <section style={{ flex: 1, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16, padding: 16 }}>
        {COLUMNS.map((col) => {
          const list = orders.filter((o) => o.status === col.status);
          return (
            <div key={col.status} aria-label={col.title} style={{ background: '#18181B', borderRadius: 12, padding: 12, display: 'flex', flexDirection: 'column', gap: 12, minHeight: 0 }}>
              <h2 style={{ margin: 0, fontSize: 18, display: 'flex', justifyContent: 'space-between', borderBottom: `3px solid ${col.color}`, paddingBottom: 8 }}>
                {col.title} <span style={{ color: '#A1A1AA' }}>{list.length}</span>
              </h2>
              {list.length === 0 && <p style={{ color: '#52525B', textAlign: 'center' }}>Sem pedidos</p>}
              {list.map((o) => {
                const mins = minutesSince(o.createdAt, now);
                const late = mins >= 20 ? '#EF4444' : mins >= 10 ? '#F59E0B' : '#A1A1AA';
                const isFresh = fresh.has(o.id);
                return (
                  <article key={o.id} style={{ background: '#27272A', borderRadius: 10, padding: 14, outline: isFresh ? `3px solid ${col.color}` : 'none', animation: isFresh ? 'kdsPulse 1s ease-in-out 3' : undefined }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
                      <strong style={{ fontSize: 22 }}>{o.table}</strong>
                      <span style={{ color: late, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{mins} min</span>
                    </div>
                    <small style={{ color: '#71717A' }}>#{o.shortId}</small>
                    <ul style={{ listStyle: 'none', padding: 0, margin: '10px 0', fontSize: 18, display: 'grid', gap: 6 }}>
                      {o.items.map((i, idx) => (
                        <li key={idx}>
                          <strong>{i.quantity}×</strong> {i.name}
                          {i.options && i.options.length > 0 && <div style={{ fontSize: 14, opacity: 0.85 }}>{i.options.join(' · ')}</div>}
                          {i.notes && <div style={{ fontSize: 14, color: '#FCD34D' }}>↳ {i.notes}</div>}
                        </li>
                      ))}
                    </ul>
                    <button onClick={() => advance(o)} style={{ width: '100%', padding: 14, fontSize: 18, fontWeight: 700, border: 0, borderRadius: 8, background: col.color, color: '#0A0A0A', cursor: 'pointer' }}>
                      {col.action}
                    </button>
                  </article>
                );
              })}
            </div>
          );
        })}
      </section>
      <style>{'@keyframes kdsPulse { 50% { transform: scale(1.02); } }'}</style>
    </main>
  );
}

export default function KitchenPage() {
  const [pairing, setPairing] = useState<Pairing | null | undefined>(undefined);
  useEffect(() => setPairing(loadPairing()), []);
  const unpair = useCallback(() => { clearPairing(); setPairing(null); }, []);

  if (pairing === undefined) return null;
  if (!pairing) return <PairingScreen onPaired={setPairing} />;
  return <Board pairing={pairing} onUnpair={unpair} />;
}
