'use client';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { api, setSession } from '../../lib/api';

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setSession(await api.login(email, password));
      router.replace('/');
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <form className="card login__card" onSubmit={submit}>
        <div>
          <h1 className="page__title">Portal do revendedor</h1>
          <p className="page__sub">Crie e acompanhe os restaurantes da sua marca.</p>
        </div>
        {error && <div className="alert alert--error" role="alert">{error}</div>}
        <label className="field">Email
          <input className="input" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        </label>
        <label className="field">Palavra-passe
          <input className="input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </label>
        <button className="btn btn--primary btn--lg btn--block" disabled={busy}>{busy ? 'A entrar…' : 'Entrar'}</button>
        <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>Esqueceu a palavra-passe? Peça à equipa da plataforma para a repor.</p>
      </form>
    </main>
  );
}
