'use client';
import { useState, type FormEvent } from 'react';
import { Shell, usePortal } from '../../components/Shell';
import { api } from '../../lib/api';

export default function AccountPage() {
  return (
    <Shell>
      <Account />
    </Shell>
  );
}

function Account() {
  const { user } = usePortal();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [repeat, setRepeat] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (next !== repeat) return setMsg({ ok: false, text: 'As duas palavras-passe novas não são iguais.' });
    try {
      await api.changePassword(current, next);
      setMsg({ ok: true, text: 'Palavra-passe alterada.' });
      setCurrent(''); setNext(''); setRepeat('');
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    }
  }

  return (
    <>
      <div className="page__head">
        <div>
          <h1 className="page__title">A minha conta</h1>
          <p className="page__sub">{user.name} · {user.email} · {user.role === 'ADMIN' ? 'Equipa da plataforma' : `Revendedor ${user.brandName ?? ''}`}</p>
        </div>
      </div>
      <form className="card" style={{ maxWidth: 460 }} onSubmit={submit}>
        <div className="card__head"><h2 className="card__title">Mudar a palavra-passe</h2></div>
        <div className="card__body">
          {msg && <div className={`alert ${msg.ok ? 'alert--ok' : 'alert--error'}`} role="status">{msg.text}</div>}
          <label className="field">Palavra-passe actual<input className="input" type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} /></label>
          <label className="field">Nova palavra-passe<input className="input" type="password" autoComplete="new-password" required minLength={10} value={next} onChange={(e) => setNext(e.target.value)} />
            <span className="field__hint">Pelo menos 10 caracteres.</span></label>
          <label className="field">Repetir a nova<input className="input" type="password" autoComplete="new-password" required minLength={10} value={repeat} onChange={(e) => setRepeat(e.target.value)} /></label>
          <button className="btn btn--primary">Guardar</button>
        </div>
      </form>
    </>
  );
}
