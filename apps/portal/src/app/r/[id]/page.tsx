'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CopyButton, Icon, Shell, StatusChip, usePortal } from '../../../components/Shell';
import { api, date, PLAN_LABEL, ROLE_LABEL, type Plan, type TenantDetail } from '../../../lib/api';

export default function TenantPage() {
  return (
    <Shell>
      <Tenant />
    </Shell>
  );
}

type Secret = { title: string; label: string; value: string; note: string };

function Tenant() {
  const { id } = useParams<{ id: string }>();
  const { flash } = usePortal();
  const [t, setT] = useState<TenantDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [secret, setSecret] = useState<Secret | null>(null);
  const [confirm, setConfirm] = useState<null | 'suspend' | 'owner' | 'kitchen'>(null);
  const [ownerEmail, setOwnerEmail] = useState('');
  const [reason, setReason] = useState('');
  const [more, setMore] = useState(5);

  const load = useCallback(() => api.tenant(id).then(setT).catch((e: Error) => setError(e.message)), [id]);
  useEffect(() => { void load(); }, [load]);

  async function run(fn: () => Promise<unknown>, ok?: string) {
    setError(null);
    try {
      await fn();
      if (ok) flash(ok);
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (error && !t) return <div className="alert alert--error" role="alert">{error}</div>;
  if (!t) return <p className="empty">A carregar…</p>;
  const owner = t.staff.find((s) => s.role === 'OWNER');

  return (
    <>
      <Link href="/" className="crumb"><Icon name="back" size={16} /> Restaurantes</Link>
      <div className="page__head">
        <div>
          <div className="row"><h1 className="page__title">{t.name}</h1><StatusChip status={t.status} /><span className="chip chip--plain">{PLAN_LABEL[t.plan]}</span></div>
          <p className="page__sub">{t.brand?.name ?? 'Sem marca'} · criado a {date(t.createdAt)} · endereço <span className="mono">{t.slug}</span></p>
        </div>
        <div className="page__spacer" />
        <Link className="btn" href={`/r/${t.id}/qr`}><Icon name="print" /> QR das mesas</Link>
        {t.status === 'ACTIVE'
          ? <button type="button" className="btn btn--danger" onClick={() => { setReason(''); setConfirm('suspend'); }}>Suspender</button>
          : <button type="button" className="btn btn--primary" onClick={() => run(() => api.reactivate(t.id), 'Restaurante reactivado.')}>Reactivar</button>}
      </div>

      {t.status === 'SUSPENDED' && (
        <div className="alert alert--error" style={{ marginBottom: 16 }}>
          Suspenso desde {date(t.suspendedAt)}{t.suspendReason ? ` · ${t.suspendReason}` : ''}. O menu, a caixa e a cozinha estão parados; os dados estão guardados.
        </div>
      )}
      {error && <div className="alert alert--error" role="alert" style={{ marginBottom: 16 }}>{error}</div>}

      <div className="cols">
        <div className="stack">
          <Details t={t} onSave={(d) => run(() => api.updateTenant(t.id, d), 'Dados guardados.')} />

          <section className="card">
            <div className="card__head">
              <h2 className="card__title">Mesas e QR</h2>
              <span className="muted">{t.tables.length} mesas</span>
              <div className="page__spacer" />
              <input className="input num" style={{ width: 72 }} type="number" min={1} max={50} value={more} onChange={(e) => setMore(Math.max(1, Math.min(50, Number(e.target.value) || 1)))} aria-label="Quantas mesas acrescentar" />
              <button type="button" className="btn" onClick={() => run(() => api.addTables(t.id, more), `${more} mesas acrescentadas.`)}><Icon name="plus" size={16} /> Acrescentar</button>
            </div>
            {t.tables.length === 0 ? <p className="empty">Sem mesas.</p> : (
              <table className="table">
                <thead><tr><th>Mesa</th><th>Zona</th><th>Link do QR</th></tr></thead>
                <tbody>
                  {t.tables.map((m) => (
                    <tr key={m.id}>
                      <td className="cell-title">{m.label}</td>
                      <td className="muted">{m.zone}</td>
                      <td><span className="mono" style={{ fontSize: 12 }}>{m.url.replace(/[0-9a-f]{24}([0-9a-f]{8})/, '…$1')}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </section>
        </div>

        <aside className="stack">
          <section className="card">
            <div className="card__head"><h2 className="card__title">Endereço do menu</h2></div>
            <div className="card__body">
              {t.menuHost
                ? <div className="row"><Icon name="globe" /><strong className="mono">{t.menuHost}</strong></div>
                : <p className="muted" style={{ margin: 0 }}>A marca ainda não tem domínio. Os QR usam o endereço de teste até a equipa da plataforma configurar o domínio da marca.</p>}
            </div>
          </section>

          <section className="card">
            <div className="card__head"><h2 className="card__title">Acessos</h2></div>
            <div className="card__body">
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <div><strong>Palavra-passe do dono</strong><div className="muted" style={{ fontSize: 12.5 }}>{owner?.email ?? 'O dono ainda não tem e-mail de entrada.'}</div></div>
                <button type="button" className="btn" onClick={() => { setOwnerEmail(owner?.email ?? t.contactEmail ?? ''); setConfirm('owner'); }}>Gerar nova</button>
              </div>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <div><strong>Código da cozinha</strong><div className="muted" style={{ fontSize: 12.5 }}>{t.kitchenPaired ? 'Definido.' : 'Ainda não definido.'} Os ecrãs têm de voltar a entrar.</div></div>
                <button type="button" className="btn" onClick={() => setConfirm('kitchen')}>Gerar novo</button>
              </div>
            </div>
          </section>

          <section className="card">
            <div className="card__head"><h2 className="card__title">Equipa</h2><span className="muted">{t.staff.filter((s) => s.active).length} activos</span></div>
            <div className="card__body">
              {t.staff.map((s) => (
                <div key={s.id} className="row" style={{ justifyContent: 'space-between' }}>
                  <span style={{ opacity: s.active ? 1 : 0.5 }}>{s.name}{s.email && <span className="muted" style={{ display: 'block', fontSize: 12.5 }}>{s.email}</span>}</span>
                  <span className="chip chip--plain">{ROLE_LABEL[s.role] ?? s.role}</span>
                </div>
              ))}
              <p className="muted" style={{ margin: 0, fontSize: 12.5 }}>A equipa gere-se na caixa, pelo dono ou gerente.</p>
            </div>
          </section>
        </aside>
      </div>

      {confirm && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
          <div className="modal__panel">
            {confirm === 'suspend' && <>
              <h2 id="confirm-title" className="modal__title">Suspender {t.name}?</h2>
              <p style={{ margin: 0 }}>O menu, a caixa e a cozinha deixam de funcionar até reactivar. Os dados ficam guardados.</p>
              <label className="field">Motivo (opcional)
                <input className="input" maxLength={200} placeholder="Ex.: mensalidade de Dezembro em atraso" value={reason} onChange={(e) => setReason(e.target.value)} />
              </label>
            </>}
            {confirm === 'owner' && <>
              <h2 id="confirm-title" className="modal__title">Gerar nova palavra-passe do dono?</h2>
              <p style={{ margin: 0 }}>A palavra-passe actual deixa de funcionar.</p>
              <label className="field">E-mail de entrada do dono
                <input className="input" type="email" maxLength={120} autoCapitalize="none" value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)} />
              </label>
            </>}
            {confirm === 'kitchen' && <>
              <h2 id="confirm-title" className="modal__title">Gerar novo código da cozinha?</h2>
              <p style={{ margin: 0 }}>Os ecrãs da cozinha já emparelhados terão de entrar com o código novo.</p>
            </>}
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button type="button" className="btn" onClick={() => setConfirm(null)}>Cancelar</button>
              <button type="button" className={`btn ${confirm === 'suspend' ? 'btn--danger' : 'btn--primary'}`} onClick={async () => {
                const what = confirm;
                setConfirm(null);
                if (what === 'suspend') return run(() => api.suspend(t.id, reason), 'Restaurante suspenso.');
                if (what === 'owner') return run(async () => { const r = await api.ownerPassword(t.id, ownerEmail.trim() || undefined); setSecret({ title: 'Nova palavra-passe do dono', label: `${r.ownerName} · ${r.ownerEmail}`, value: r.ownerPassword, note: 'Entregue ao dono. Não volta a aparecer. Ele muda-a em A minha conta.' }); });
                return run(async () => { const r = await api.kitchenCode(t.id); setSecret({ title: 'Novo código da cozinha', label: `Endereço: ${t.slug}`, value: r.kitchenCode, note: 'Escreva-o em cada ecrã da cozinha. Não volta a aparecer.' }); });
              }}>{confirm === 'suspend' ? 'Suspender' : 'Gerar'}</button>
            </div>
          </div>
        </div>
      )}

      {secret && (
        <div className="modal" role="dialog" aria-modal="true" aria-labelledby="secret-title">
          <div className="modal__panel">
            <h2 id="secret-title" className="modal__title">{secret.title}</h2>
            <div className="secret">
              <span className="secret__label">{secret.label}</span>
              <div className="secret__row"><span className="secret__value mono">{secret.value}</span><CopyButton text={secret.value} /></div>
            </div>
            <p className="muted" style={{ margin: 0 }}>{secret.note}</p>
            <button type="button" className="btn btn--primary btn--block" onClick={() => setSecret(null)}>Já anotei</button>
          </div>
        </div>
      )}
    </>
  );
}

function Details({ t, onSave }: { t: TenantDetail; onSave: (d: Parameters<typeof api.updateTenant>[1]) => Promise<void> }) {
  const [edit, setEdit] = useState(false);
  const [f, setF] = useState({ name: t.name, plan: t.plan, contactName: t.contactName ?? '', contactPhone: t.contactPhone ?? '', contactEmail: t.contactEmail ?? '', nif: t.nif ?? '', domain: t.domain ?? '' });
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }));

  async function save(e: FormEvent) {
    e.preventDefault();
    await onSave({ ...f, plan: f.plan as Plan, nif: f.nif || null, contactPhone: f.contactPhone || null, contactEmail: f.contactEmail || null, domain: f.domain || null });
    setEdit(false);
  }

  return (
    <section className="card">
      <div className="card__head">
        <h2 className="card__title">Dados</h2>
        <div className="page__spacer" />
        {!edit && <button type="button" className="btn btn--ghost" onClick={() => setEdit(true)}>Editar</button>}
      </div>
      {!edit ? (
        <div className="card__body">
          <dl className="dl">
            <dt>Responsável</dt><dd>{t.contactName ?? '—'}</dd>
            <dt>Telefone</dt><dd>{t.contactPhone ?? '—'}</dd>
            <dt>Email</dt><dd>{t.contactEmail ?? '—'}</dd>
            <dt>NIF</dt><dd>{t.nif ?? '—'}</dd>
            <dt>Domínio próprio</dt><dd>{t.domain ?? <span className="muted">Não tem (usa o da marca)</span>}</dd>
          </dl>
        </div>
      ) : (
        <form className="card__body" onSubmit={save}>
          <div className="grid-2">
            <label className="field">Nome<input className="input" required minLength={2} maxLength={80} value={f.name} onChange={(e) => set('name', e.target.value)} /></label>
            <label className="field">Plano
              <select className="select" value={f.plan} onChange={(e) => set('plan', e.target.value)}>
                {Object.entries(PLAN_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </label>
            <label className="field">Responsável<input className="input" required minLength={2} maxLength={80} value={f.contactName} onChange={(e) => set('contactName', e.target.value)} /></label>
            <label className="field">Telefone<input className="input" type="tel" maxLength={30} value={f.contactPhone} onChange={(e) => set('contactPhone', e.target.value)} /></label>
            <label className="field">Email<input className="input" type="email" maxLength={120} value={f.contactEmail} onChange={(e) => set('contactEmail', e.target.value)} /></label>
            <label className="field">NIF<input className="input" maxLength={20} value={f.nif} onChange={(e) => set('nif', e.target.value)} /></label>
          </div>
          <label className="field">Domínio próprio (opcional)
            <input className="input mono" placeholder="menu.restaurante.ao" value={f.domain} onChange={(e) => set('domain', e.target.value.toLowerCase().trim())} />
            <span className="field__hint">Só se o restaurante tiver domínio seu. Depois é preciso apontar o DNS (CNAME) para os servidores da plataforma.</span>
          </label>
          <div className="row" style={{ justifyContent: 'flex-end' }}>
            <button type="button" className="btn" onClick={() => setEdit(false)}>Cancelar</button>
            <button className="btn btn--primary">Guardar</button>
          </div>
        </form>
      )}
    </section>
  );
}
