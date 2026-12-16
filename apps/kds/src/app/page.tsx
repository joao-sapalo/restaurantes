'use client';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import {
  clearPairing, enqueue, enterAsAdmin, enterAsStaff, fetchOrders, flushQueue, loadPairing, login, pair, pendingActions, playNewOrderChime,
  RejectedError, soundReady, subscribe, unlockSound, UnauthorizedError, type AdminRestaurant, type KitchenOrder, type KitchenStatus, type Pairing, type PendingAction,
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

// ======================= Entrada =======================
// ABT Restaurante: fundo preto #171717, texto creme #FFF3DC, laranja #F7801E nos botões principais
const RESTAURANT = process.env.NEXT_PUBLIC_RESTAURANT ?? 'abt-restaurante';
const input = { width: '100%', boxSizing: 'border-box', padding: 14, fontSize: 18, borderRadius: 10, border: '1px solid #3A3631', background: '#221F1C', color: '#FFF3DC', fontFamily: 'inherit' } as const;
const primary = { padding: 16, fontSize: 18, border: 0, borderRadius: 10, background: '#F7801E', color: '#171717', fontWeight: 800, cursor: 'pointer', fontFamily: 'inherit' } as const;
const linkBtn = { border: 0, background: 'transparent', color: '#A1A1AA', textDecoration: 'underline', cursor: 'pointer', fontSize: 15, justifySelf: 'center' } as const;

/** Entrada com e-mail e palavra-passe (cozinha, gerente, dono ou administrador). O código da cozinha fica como alternativa. */
function LoginScreen({ onPaired }: { onPaired(p: Pairing): void }) {
  const [mode, setMode] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState(() => (typeof window === 'undefined' ? '' : localStorage.getItem('kds.email') ?? ''));
  const [password, setPassword] = useState('');
  const slug = RESTAURANT;
  const [code, setCode] = useState('');
  const [admin, setAdmin] = useState<{ token: string; restaurants: AdminRestaurant[] } | null>(null);
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  async function attempt(fn: () => Promise<void>) {
    unlockSound(); // aproveitar o clique para autorizar o som
    setBusy(true);
    setError(undefined);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof UnauthorizedError || err instanceof RejectedError ? err.message : 'Sem ligação ao servidor.');
    } finally {
      setBusy(false);
    }
  }

  const submitEmail = (e: FormEvent) => {
    e.preventDefault();
    void attempt(async () => {
      const r = await login(email.trim(), password);
      localStorage.setItem('kds.email', email.trim().toLowerCase());
      setPassword('');
      // Com um só restaurante, o administrador entra directamente
      if (r.kind === 'admin' && r.restaurants.length === 1) onPaired(await enterAsAdmin(r.adminToken, r.restaurants[0].slug));
      else if (r.kind === 'admin') setAdmin({ token: r.adminToken, restaurants: r.restaurants });
      else onPaired(await enterAsStaff(r));
    });
  };
  const submitCode = (e: FormEvent) => {
    e.preventDefault();
    void attempt(async () => onPaired(await pair(slug.trim().toLowerCase(), code.trim().toUpperCase())));
  };

  const shell = (children: React.ReactNode) => (
    <main style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', padding: 24 }}>
      <div style={{ width: '100%', maxWidth: 400, display: 'grid', gap: 14 }}>
        <img src="/abt-logo-vertical-negativo.svg" alt="ABT Restaurante" width={150} height={183} style={{ justifySelf: 'center', marginBottom: 6 }} />
        {children}
      </div>
    </main>
  );
  const err = error && <p role="alert" style={{ margin: 0, color: '#F87171' }}>{error}</p>;

  if (admin) {
    return shell(<>
      <h1 style={{ margin: 0 }}>Que cozinha quer abrir?</h1>
      <p style={{ margin: 0, color: '#A1A1AA' }}>Entra como administrador.</p>
      {err}
      <div style={{ display: 'grid', gap: 8, maxHeight: '55vh', overflowY: 'auto' }}>
        {admin.restaurants.map((r) => (
          <button key={r.slug} disabled={busy} onClick={() => void attempt(async () => onPaired(await enterAsAdmin(admin.token, r.slug)))}
            style={{ textAlign: 'left', padding: 14, borderRadius: 8, border: '1px solid #3F3F46', background: '#18181B', color: '#fff', cursor: 'pointer', fontSize: 17 }}>
            <strong>{r.name}</strong>
            <div style={{ fontSize: 13, color: '#A1A1AA' }}>{r.brand ? `${r.brand} · ` : ''}{r.slug}</div>
          </button>
        ))}
      </div>
      <button type="button" style={linkBtn} onClick={() => setAdmin(null)}>Entrar com outra conta</button>
    </>);
  }

  if (mode === 'code') {
    return shell(
      <form onSubmit={submitCode} style={{ display: 'grid', gap: 14 }}>
        <h1 style={{ margin: 0 }}>Entrar com o código da cozinha</h1>
        <p style={{ margin: 0, color: '#A1A1AA' }}>O código do restaurante e o código da cozinha estão na folha de entrega do restaurante.</p>
        <label>Código da cozinha<input style={{ ...input, letterSpacing: 2, textTransform: 'uppercase' }} value={code} onChange={(e) => setCode(e.target.value)} placeholder="XXXX-XXXX-XXXX" required autoComplete="off" /></label>
        {err}
        <button disabled={busy} style={primary}>{busy ? 'A verificar…' : 'Iniciar turno'}</button>
        <button type="button" style={linkBtn} onClick={() => { setMode('email'); setError(undefined); }}>Entrar com e-mail</button>
      </form>,
    );
  }

  return shell(
    <form onSubmit={submitEmail} style={{ display: 'grid', gap: 14 }}>
      <h1 style={{ margin: 0 }}>Ecrã da cozinha</h1>
      <p style={{ margin: 0, color: '#A1A1AA' }}>Entre com o seu e-mail e palavra-passe.</p>
      <label>E-mail<input style={input} type="email" autoComplete="username" autoCapitalize="none" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus={!email} /></label>
      <label>Palavra-passe<input style={input} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required autoFocus={!!email} /></label>
      {err}
      <button disabled={busy} style={primary}>{busy ? 'A entrar…' : 'Iniciar turno'}</button>
      <button type="button" style={linkBtn} onClick={() => { setMode('code'); setError(undefined); }}>Usar o código da cozinha</button>
    </form>,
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
      <header style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12, padding: '12px 20px', borderBottom: '3px solid #F7801E' }}>
        <img src="/abt-logo.png" alt="" width={40} height={40} style={{ borderRadius: 10 }} />
        <strong style={{ fontSize: 20 }}>{pairing.restaurant}</strong>
        {pairing.who && <span style={{ color: '#A1A1AA', fontSize: 14 }}>{pairing.who}</span>}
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
        <button onClick={() => { if (confirm(pairing.token ? 'Sair deste ecrã?' : 'Desemparelhar este ecrã?')) onUnpair(); }} style={{ padding: '8px 14px', borderRadius: 8, border: '1px solid #3F3F46', background: 'transparent', color: '#A1A1AA', cursor: 'pointer' }}>
          {pairing.token ? 'Sair' : 'Desemparelhar'}
        </button>
      </header>

      {notice && (
        <div role="alert" onClick={() => setNotice(undefined)} style={{ background: '#422006', color: '#FDE68A', padding: '8px 20px', cursor: 'pointer' }}>{notice} (tocar para fechar)</div>
      )}

      <section style={{ flex: 1, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 16, padding: 16 }}>
        {COLUMNS.map((col) => {
          const list = orders.filter((o) => o.status === col.status);
          return (
            <div key={col.status} aria-label={col.title} style={{ background: '#221F1C', borderRadius: 12, padding: 12, display: 'flex', flexDirection: 'column', gap: 12, minHeight: 0 }}>
              <h2 style={{ margin: 0, fontSize: 18, display: 'flex', justifyContent: 'space-between', borderBottom: `3px solid ${col.color}`, paddingBottom: 8 }}>
                {col.title} <span style={{ color: '#A1A1AA' }}>{list.length}</span>
              </h2>
              {list.length === 0 && <p style={{ color: '#52525B', textAlign: 'center' }}>Sem pedidos</p>}
              {list.map((o) => {
                const mins = minutesSince(o.createdAt, now);
                const late = mins >= 20 ? '#EF4444' : mins >= 10 ? '#F59E0B' : '#A1A1AA';
                const isFresh = fresh.has(o.id);
                return (
                  <article key={o.id} style={{ background: '#2E2A26', borderRadius: 10, padding: 14, outline: isFresh ? `3px solid ${col.color}` : 'none', animation: isFresh ? 'kdsPulse 1s ease-in-out 3' : undefined }}>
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
  if (!pairing) return <LoginScreen onPaired={setPairing} />;
  return <Board pairing={pairing} onUnpair={unpair} />;
}
