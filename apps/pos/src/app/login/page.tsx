'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { api, ApiError, homeFor, lastTenant, setSession } from '../../lib/api';
import { useBrand } from '../../lib/brand';
import { Icon } from '../../components/icons';

const PIN_LENGTH = 4;
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back'] as const;

export default function LoginPage() {
  const router = useRouter();
  const brand = useBrand();
  const [tenant, setTenant] = useState('demo');
  const [pin, setPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => setTenant(lastTenant()), []);

  async function submit(code: string) {
    setBusy(true);
    setError(null);
    try {
      const r = await api.login(tenant, code);
      setSession({ tenant, token: r.token, staff: r.staff });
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
    const next = (pin + k).slice(0, PIN_LENGTH);
    setPin(next);
    if (next.length === PIN_LENGTH) void submit(next);
  }

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) press(e.key as (typeof KEYS)[number]);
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

        {process.env.NODE_ENV !== 'production' && (
          <label className="field">
            Restaurante (só em desenvolvimento; em produção vem do domínio)
            <input
              className="input"
              value={tenant}
              onChange={(e) => setTenant(e.target.value.trim())}
              onBlur={() => void brand.load(tenant)}
            />
          </label>
        )}

        <div className="pin-dots" aria-label={`${pin.length} de ${PIN_LENGTH} dígitos`}>
          {Array.from({ length: PIN_LENGTH }, (_, i) => (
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
      </div>
    </main>
  );
}
