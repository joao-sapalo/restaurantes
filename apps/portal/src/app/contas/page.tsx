'use client';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CopyButton, Shell, usePortal } from '../../components/Shell';
import { ago, api, type AccountRow, type Brand, type Role } from '../../lib/api';

export default function AccountsPage() {
  return (
    <Shell>
      <Accounts />
    </Shell>
  );
}

/** Só para a equipa da plataforma: contas dos revendedores e domínio de cada marca. */
function Accounts() {
  const { user, flash } = usePortal();
  const [rows, setRows] = useState<AccountRow[]>([]);
  const [brands, setBrands] = useState<Brand[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState<{ email: string; name: string; role: Role; brandId: string }>({ email: '', name: '', role: 'RESELLER', brandId: '' });
  const [temp, setTemp] = useState<{ email: string; password: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const [a, b] = await Promise.all([api.accounts(), api.brands()]);
      setRows(a);
      setBrands(b);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => { if (user.role === 'ADMIN') void load(); }, [load, user.role]);

  if (user.role !== 'ADMIN') return <div className="alert alert--warn">Esta área é só da equipa da plataforma.</div>;

  async function create(e: FormEvent) {
    e.preventDefault();
    setError(null);
    try {
      const r = await api.createAccount({ email: form.email, name: form.name, role: form.role, brandId: form.role === 'RESELLER' ? form.brandId : undefined });
      setTemp({ email: r.email, password: r.tempPassword });
      setForm({ email: '', name: '', role: 'RESELLER', brandId: '' });
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  async function act(fn: () => Promise<unknown>, ok: string) {
    setError(null);
    try {
      await fn();
      flash(ok);
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <>
      <div className="page__head">
        <div>
          <h1 className="page__title">Contas e marcas</h1>
          <p className="page__sub">Quem entra no portal e o domínio de cada uma das marcas.</p>
        </div>
      </div>
      {error && <div className="alert alert--error" role="alert" style={{ marginBottom: 16 }}>{error}</div>}

      <div className="cols">
        <div className="stack">
          <section className="card">
            <div className="card__head"><h2 className="card__title">Contas do portal</h2><span className="muted">{rows.length}</span></div>
            <table className="table">
              <thead><tr><th>Pessoa</th><th>Acesso</th><th>Última entrada</th><th /></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} style={{ opacity: r.active ? 1 : 0.55 }}>
                    <td><div className="cell-title">{r.name}</div><div className="cell-sub">{r.email}</div></td>
                    <td>{r.role === 'ADMIN' ? <span className="chip chip--plain">Plataforma</span> : <span className="chip chip--plain">Revendedor · {r.brandName}</span>}</td>
                    <td className="muted">{r.lastLoginAt ? ago(r.lastLoginAt) : 'Nunca'}</td>
                    <td className="right">
                      <div className="row" style={{ justifyContent: 'flex-end' }}>
                        <button type="button" className="btn btn--ghost" onClick={() => act(async () => { const p = await api.resetAccountPassword(r.id); setTemp({ email: r.email, password: p.tempPassword }); }, 'Palavra-passe reposta.')}>Repor palavra-passe</button>
                        {r.id !== user.id && (
                          <button type="button" className="btn btn--ghost" onClick={() => act(() => api.setAccountActive(r.id, !r.active), r.active ? 'Conta desactivada.' : 'Conta activada.')}>
                            {r.active ? 'Desactivar' : 'Activar'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>

          <section className="card">
            <div className="card__head"><h2 className="card__title">Marcas</h2></div>
            <table className="table">
              <thead><tr><th>Marca</th><th>Domínio</th><th className="right">Restaurantes</th></tr></thead>
              <tbody>
                {brands.map((b) => <BrandRow key={b.id} brand={b} onSave={(d) => act(() => api.updateBrand(b.id, d), 'Domínio guardado.')} />)}
              </tbody>
            </table>
            <p className="muted" style={{ margin: 0, padding: '12px 16px', fontSize: 12.5 }}>
              Com domínio, cada restaurante fica em <span className="mono">{'{endereço}.{domínio}'}</span>. É preciso um registo DNS <span className="mono">*.{'{domínio}'}</span> a apontar para o servidor do menu.
            </p>
          </section>
        </div>

        <aside className="stack">
          <form className="card" onSubmit={create}>
            <div className="card__head"><h2 className="card__title">Nova conta</h2></div>
            <div className="card__body">
              <label className="field">Nome<input className="input" required minLength={2} maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
              <label className="field">Email<input className="input" type="email" required maxLength={120} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>
              <label className="field">Acesso
                <select className="select" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value as Role })}>
                  <option value="RESELLER">Revendedor de uma marca</option>
                  <option value="ADMIN">Equipa da plataforma (vê tudo)</option>
                </select>
              </label>
              {form.role === 'RESELLER' && (
                <label className="field">Marca
                  <select className="select" required value={form.brandId} onChange={(e) => setForm({ ...form, brandId: e.target.value })}>
                    <option value="">Escolha…</option>
                    {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                </label>
              )}
              <button className="btn btn--primary btn--block">Criar conta</button>
              <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>O sistema gera uma palavra-passe temporária. A pessoa muda-a em "A minha conta".</p>
            </div>
          </form>
        </aside>
      </div>

      {temp && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="temp-title">
          <div className="modal__panel">
            <h2 id="temp-title" className="modal__title">Palavra-passe temporária</h2>
            <div className="secret">
              <span className="secret__label">{temp.email}</span>
              <div className="secret__row"><span className="secret__value mono" style={{ fontSize: 18, letterSpacing: '0.02em' }}>{temp.password}</span><CopyButton text={temp.password} /></div>
            </div>
            <p className="muted" style={{ margin: 0 }}>Envie-a à pessoa por um canal seguro. Não volta a aparecer.</p>
            <button type="button" className="btn btn--primary btn--block" onClick={() => setTemp(null)}>Já enviei</button>
          </div>
        </div>
      )}
    </>
  );
}

function BrandRow({ brand, onSave }: { brand: Brand; onSave: (domain: string | null) => Promise<void> }) {
  const [domain, setDomain] = useState(brand.domain ?? '');
  const changed = domain !== (brand.domain ?? '');
  return (
    <tr>
      <td>
        <div className="row"><span style={{ width: 14, height: 14, borderRadius: 4, background: brand.primary, display: 'inline-block' }} /><span className="cell-title">{brand.name}</span></div>
      </td>
      <td>
        <div className="row" style={{ flexWrap: 'nowrap' }}>
          <input className="input mono" style={{ minHeight: 36 }} placeholder="marca.ao" value={domain} onChange={(e) => setDomain(e.target.value.toLowerCase().trim())} aria-label={`Domínio da marca ${brand.name}`} />
          {changed && <button type="button" className="btn" onClick={() => onSave(domain || null)}>Guardar</button>}
        </div>
      </td>
      <td className="right num">{brand.tenants}</td>
    </tr>
  );
}
