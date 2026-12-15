'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api, ApiError, homeFor, setSession } from '../../lib/api';
import { useBrand } from '../../lib/brand';
import { Icon } from '../../components/icons';

/** Os PINs novos (Definições e portal) têm 6 dígitos; os antigos de demonstração têm 4. */
const PIN_MIN = 4;
const PIN_MAX = 6;
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back'] as const;

export default function LoginPage() {
  const router = useRouter();
  const brand = useBrand();
  const [tenant, setTenant] = useState('');
  // O código do restaurante pede-se uma vez por aparelho; depois fica guardado
  const [askTenant, setAskTenant] = useState(false);
  const [unknown, setUnknown] = useState(false);
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const saved = localStorage.getItem('pos.tenant');
    setTenant(saved ?? '');
    setAskTenant(!saved);
  }, []);

  async function checkTenant() {
    if (!tenant) return;
    setUnknown(!(await brand.load(tenant)));
  }

  // Confirma o código pouco depois de parar de escrever e mostra o nome do restaurante
  useEffect(() => {
    if (!askTenant || tenant.length < 3) return;
    const id = setTimeout(() => void checkTenant(), 600);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tenant, askTenant]);

  async function submit(code: string) {
    if (code.length < PIN_MIN) return;
    if (!tenant) { setError('Escreva primeiro o código do restaurante.'); return; }
    setBusy(true);
    setError(null);
    try {
      const r = await api.login(tenant, code);
      // O restaurante fica guardado neste aparelho só depois de uma entrada válida
      localStorage.setItem('pos.tenant', tenant);
      setSession({ tenant, token: r.token, staff: r.staff });
      void brand.load(tenant);
      const home = homeFor(r.staff.role);
      if (home.startsWith('http')) window.location.assign(home);
      else router.replace(home);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Sem ligação ao servidor.');
      setPin('');
    } finally {
      setBusy(false);
    }
  }

  function press(k: (typeof KEYS)[number]) {
    if (busy) return;
    if (k === 'clear') return setPin('');
    if (k === 'back') return setPin((p) => p.slice(0, -1));
    const next = (pin + k).slice(0, PIN_MAX);
    setPin(next);
    if (next.length === PIN_MAX) void submit(next);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Ao escrever o código do restaurante, as teclas não vão para o PIN
      if (e.target instanceof HTMLInputElement) return;
      if (/^\d$/.test(e.key)) press(e.key as (typeof KEYS)[number]);
      else if (e.key === 'Enter') void submit(pin);
      else if (e.key === 'Backspace') press('back');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <main className="login">
      <div className="login__card">
        <div className="rail__brand login__logo">
          <Icon d={brand.glyph} size={24} stroke={2} />
        </div>
        <div>
          <h1 className="topbar__title">{brand.restaurant || 'POS'}</h1>
          <p className="muted">Introduza o seu PIN</p>
        </div>

        {askTenant ? (
          <label className="field">
            Código do restaurante
            <input
              className="input"
              value={tenant}
              placeholder="ex.: kianda-ab12cd34"
              autoCapitalize="none"
              autoCorrect="off"
              onChange={(e) => { setTenant(e.target.value.trim().toLowerCase()); setUnknown(false); }}
              onBlur={() => void checkTenant()}
              onKeyDown={(e) => { if (e.key === 'Enter') void checkTenant(); }}
            />
            <span className="muted" style={{ fontSize: 12 }}>
              {unknown ? 'Não encontrámos este restaurante. Confirme o código na folha de entrega.' : 'Está na folha de entrega do restaurante. Só se pede uma vez neste aparelho.'}
            </span>
          </label>
        ) : (
          <button type="button" className="link-btn" style={{ alignSelf: 'center' }} onClick={() => setAskTenant(true)}>Mudar de restaurante</button>
        )}

        <div className="pin-dots" aria-label={`${pin.length} de ${PIN_MAX} dígitos`}>
          {Array.from({ length: PIN_MAX }, (_, i) => (
            <span key={i} data-on={i < pin.length} />
          ))}
        </div>
        {error && <div className="alert alert--error" role="alert">{error}</div>}

        <div className="pinpad">
          {KEYS.map((k) => (
            <button key={k} type="button" onClick={() => press(k)} disabled={busy} aria-label={k === 'clear' ? 'Limpar' : k === 'back' ? 'Apagar' : k}>
              {k === 'clear' ? 'C' : k === 'back' ? '⌫' : k}
            </button>
          ))}
        </div>
        {pin.length >= PIN_MIN && pin.length < PIN_MAX && (
          <button type="button" className="btn btn--primary btn--lg btn--block" disabled={busy} onClick={() => void submit(pin)}>Entrar</button>
        )}
      </div>
    </main>
  );
}
