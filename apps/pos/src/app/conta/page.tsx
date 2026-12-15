'use client';
import { useState, type FormEvent } from 'react';
import { Shell, Toast } from '../../components/Shell';
import { api, ROLE_LABEL } from '../../lib/api';
import { useBrand } from '../../lib/brand';
import { useSession } from '../../lib/session';

const MIN = 8;

/** A minha conta: quem sou e mudar a palavra-passe (por exemplo, a temporária que o dono entregou). */
export default function ContaPage() {
  const { session, handleError } = useSession();
  const brand = useBrand();
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const mismatch = again.length > 0 && next !== again;
  const valid = current.length > 0 && next.length >= MIN && next === again;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!valid || busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.changePassword(current, next);
      setCurrent('');
      setNext('');
      setAgain('');
      setToast('Palavra-passe mudada. Use a nova na próxima entrada.');
      setTimeout(() => setToast(null), 3500);
    } catch (err) {
      setError(handleError(err) || null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell title="A minha conta" subtitle={session ? `${session.staff.name} · ${ROLE_LABEL[session.staff.role]} · ${brand.restaurant}` : ''}>
      <div className="panel" style={{ maxWidth: 460 }}>
        <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }} aria-labelledby="h-pw">
          <h2 id="h-pw">Mudar a palavra-passe</h2>
          <label className="field">
            Palavra-passe actual
            <input className="input" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
          </label>
          <label className="field">
            Nova palavra-passe
            <input className="input" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} />
            <small data-error={next.length > 0 && next.length < MIN}>Pelo menos {MIN} caracteres.</small>
          </label>
          <label className="field">
            Repetir a nova
            <input className="input" type="password" autoComplete="new-password" value={again} onChange={(e) => setAgain(e.target.value)} />
            {mismatch && <small data-error="true">As duas não são iguais.</small>}
          </label>
          {error && <div className="alert alert--error" role="alert">{error}</div>}
          <button type="submit" className="btn btn--primary btn--lg" disabled={!valid || busy}>{busy ? 'A guardar…' : 'Mudar palavra-passe'}</button>
        </form>
      </div>
      <Toast message={toast} />
    </Shell>
  );
}
