'use client';
import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { api, ApiError, getAdminToken, homeFor, setAdminToken, setSession, type AdminRestaurant, type Session } from '../../lib/api';
import { useBrand } from '../../lib/brand';

const EMAIL_KEY = 'pos.email';

/**
 * Entrada com e-mail e palavra-passe. O restaurante descobre-se pelo e-mail (não se pede código).
 * O administrador da plataforma escolhe a seguir em que restaurante quer entrar (?trocar=1 volta a esta escolha).
 */
export default function LoginPage() {
  const router = useRouter();
  const brand = useBrand();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // Passo 2, só para o administrador
  const [admin, setAdmin] = useState<{ token: string; restaurants: AdminRestaurant[] } | null>(null);
  const [query, setQuery] = useState('');

  useEffect(() => {
    setEmail(localStorage.getItem(EMAIL_KEY) ?? '');
    const token = getAdminToken();
    if (token && new URLSearchParams(window.location.search).has('trocar')) {
      api.adminRestaurants(token).then((restaurants) => setAdmin({ token, restaurants })).catch(() => {});
    }
  }, []);

  function go(tenant: string, token: string, staff: Session['staff'], isAdmin: boolean) {
    localStorage.setItem('pos.tenant', tenant);
    setSession({ tenant, token, staff, ...(isAdmin ? { admin: true } : {}) });
    void brand.load(tenant);
    const home = homeFor(staff.role);
    if (home.startsWith('http')) window.location.assign(home);
    else router.replace(home);
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api.login(email.trim(), password);
      localStorage.setItem(EMAIL_KEY, email.trim().toLowerCase());
      setPassword('');
      if (r.kind === 'admin') {
        setAdminToken(r.adminToken);
        // Com um só restaurante, entra directamente (sem passo de escolha)
        if (r.restaurants.length === 1) {
          const e = await api.adminEnter(r.adminToken, r.restaurants[0].slug);
          go(e.restaurant.slug, e.token, e.staff, true);
          return;
        }
        setAdmin({ token: r.adminToken, restaurants: r.restaurants });
      } else {
        go(r.restaurant.slug, r.token, r.staff, false);
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Sem ligação ao servidor.');
    } finally {
      setBusy(false);
    }
  }

  async function enter(slug: string) {
    if (!admin || busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api.adminEnter(admin.token, slug);
      go(r.restaurant.slug, r.token, r.staff, true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Sem ligação ao servidor.');
      setBusy(false);
    }
  }

  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (admin?.restaurants ?? []).filter((r) => !q || `${r.name} ${r.slug} ${r.brand ?? ''}`.toLowerCase().includes(q));
  }, [admin, query]);

  if (admin) {
    return (
      <main className="login">
        <div className="login__card">
          <img className="login__brand" src="/abt-logo-vertical.svg" alt="ABT Restaurante" width={170} height={208} />
          <div>
            <h1 className="topbar__title">Em que restaurante quer entrar?</h1>
            <p className="muted">Entra como administrador, com acesso de dono.</p>
          </div>
          {admin.restaurants.length > 6 && (
            <input className="input" placeholder="Procurar restaurante" value={query} onChange={(e) => setQuery(e.target.value)} autoFocus aria-label="Procurar restaurante" />
          )}
          {error && <div className="alert alert--error" role="alert">{error}</div>}
          <ul className="pick-list">
            {list.map((r) => (
              <li key={r.slug}>
                <button type="button" className="pick-list__item" disabled={busy} onClick={() => void enter(r.slug)}>
                  <span>
                    <strong>{r.name}</strong>
                    <span className="muted">{r.brand ? `${r.brand} · ` : ''}{r.slug}</span>
                  </span>
                  <span aria-hidden="true">›</span>
                </button>
              </li>
            ))}
            {!list.length && <li className="muted" style={{ padding: 12 }}>Nenhum restaurante encontrado.</li>}
          </ul>
          <button type="button" className="link-btn" style={{ alignSelf: 'center' }} onClick={() => { setAdmin(null); setError(null); }}>Entrar com outra conta</button>
        </div>
      </main>
    );
  }

  return (
    <main className="login">
      <form className="login__card login__form" onSubmit={submit}>
        <img className="login__brand" src="/abt-logo-vertical.svg" alt="ABT Restaurante" width={170} height={208} />
        <div>
          <h1 className="topbar__title">Entrar na caixa</h1>
          <p className="muted">Entre com o seu e-mail e palavra-passe.</p>
        </div>
        <label className="field">
          E-mail
          <input
            className="input" type="email" inputMode="email" autoComplete="username" autoCapitalize="none" autoCorrect="off" required
            value={email} onChange={(e) => setEmail(e.target.value)} autoFocus={!email}
          />
        </label>
        <label className="field">
          Palavra-passe
          <span className="input-affix">
            <input
              type={show ? 'text' : 'password'} autoComplete="current-password" required
              value={password} onChange={(e) => setPassword(e.target.value)} autoFocus={!!email}
            />
            <button type="button" className="link-btn input-affix__btn" onClick={() => setShow((v) => !v)} aria-pressed={show}>
              {show ? 'Esconder' : 'Mostrar'}
            </button>
          </span>
        </label>
        {error && <div className="alert alert--error" role="alert">{error}</div>}
        <button type="submit" className="btn btn--primary btn--lg btn--block" disabled={busy || !email.trim() || !password}>
          {busy ? 'A entrar…' : 'Entrar'}
        </button>
        <p className="muted" style={{ fontSize: 12, margin: 0 }}>Esqueceu-se da palavra-passe? Peça ao dono ou ao gerente uma nova, em Definições › Equipa.</p>
      </form>
    </main>
  );
}
