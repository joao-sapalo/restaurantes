'use client';
import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { SettingsFrame } from '../../../components/SettingsFrame';
import { Toast } from '../../../components/Shell';
import { api, canManage, ROLE_LABEL, type Role, type StaffMember } from '../../../lib/api';
import { useSession } from '../../../lib/session';

const ROLES: Array<{ role: Exclude<Role, 'OWNER'>; desc: string }> = [
  { role: 'MANAGER', desc: 'Tudo menos mexer no dono. Painel, produtos, equipa e definições.' },
  { role: 'CASHIER', desc: 'Salão, pedidos e cobrar as contas.' },
  { role: 'WAITER', desc: 'Salão, lançar e confirmar pedidos.' },
  { role: 'KITCHEN', desc: 'Só o ecrã da cozinha.' },
];
type Filter = 'all' | Role;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

const initials = (name: string) => name.split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
function when(iso: string | null): string {
  if (!iso) return 'Ainda não entrou';
  const d = new Date(iso);
  const days = Math.floor((Date.now() - d.getTime()) / 86_400_000);
  const hm = d.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Luanda' });
  const today = new Date().toLocaleDateString('pt-PT', { timeZone: 'Africa/Luanda' }) === d.toLocaleDateString('pt-PT', { timeZone: 'Africa/Luanda' });
  if (today) return `hoje, ${hm}`;
  if (days < 2) return `ontem, ${hm}`;
  return `há ${days} dias`;
}
const since = (iso: string) => `desde ${new Date(iso).toLocaleDateString('pt-PT', { month: 'short', year: 'numeric', timeZone: 'Africa/Luanda' })}`;

export default function EquipaPage() {
  const { session, handleError } = useSession();
  const [staff, setStaff] = useState<StaffMember[] | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Exclude<Role, 'OWNER'>>('WAITER');
  const [reveal, setReveal] = useState<{ title: string; who: string; email: string; password: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState<StaffMember | null>(null);
  const [editing, setEditing] = useState<{ id: string; name: string; email: string; role: Role } | null>(null);
  const [busy, setBusy] = useState(false);
  const [kitchen, setKitchen] = useState<{ confirm: boolean; code: string | null }>({ confirm: false, code: null });

  async function renewKitchen() {
    setBusy(true);
    try {
      const r = await api.renewKitchenCode();
      setKitchen({ confirm: false, code: r.kitchenCode });
    } catch (e) {
      setKitchen({ confirm: false, code: null });
      setError(handleError(e) || null);
    } finally {
      setBusy(false);
    }
  }
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const flash = useCallback((m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 3000);
  }, []);

  const load = useCallback(async () => {
    try {
      setStaff(await api.staff());
      setError(null);
    } catch (e) {
      setError(handleError(e) || null);
    }
  }, [handleError]);

  useEffect(() => {
    if (session && canManage(session.staff.role)) void load();
  }, [session, load]);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(handleError(e) || null);
    } finally {
      setBusy(false);
    }
  };

  async function create(e: FormEvent) {
    e.preventDefault();
    const n = name.trim();
    if (n.length < 2 || !EMAIL_RE.test(email.trim())) return;
    await run(async () => {
      const r = await api.createStaff(n, email.trim(), role);
      setName('');
      setEmail('');
      setReveal({ title: `${r.staff.name} já faz parte da equipa`, who: r.staff.name, email: r.staff.email, password: r.password });
      await load();
    });
  }

  const toggle = (m: StaffMember) => run(async () => {
    await api.patchStaff(m.id, { active: !m.active });
    flash(m.active ? `${m.name} já não pode entrar. A sessão aberta termina logo.` : `${m.name} pode voltar a entrar, com a mesma palavra-passe.`);
    await load();
  });

  const newPassword = (m: StaffMember) => run(async () => {
    const r = await api.resetStaffPassword(m.id);
    setConfirmReset(null);
    setReveal({ title: 'Nova palavra-passe', who: m.name, email: m.email ?? '', password: r.password });
  });

  const saveEdit = () => editing && run(async () => {
    const m = staff?.find((s) => s.id === editing.id);
    if (!m) return;
    const newEmail = editing.email.trim().toLowerCase();
    const r = await api.patchStaff(m.id, {
      name: editing.name.trim(),
      ...(newEmail && newEmail !== m.email ? { email: newEmail } : {}),
      ...(m.role !== 'OWNER' && editing.role !== m.role ? { role: editing.role } : {}),
    });
    setEditing(null);
    // Quem ainda não tinha e-mail recebe logo uma palavra-passe
    if (r.password) setReveal({ title: `${m.name} já pode entrar`, who: m.name, email: r.staff.email ?? newEmail, password: r.password });
    else flash('Dados guardados.');
    await load();
  });

  const rows = useMemo(() => (staff ?? []).filter((s) => filter === 'all' || s.role === filter), [staff, filter]);
  const filters: Array<[Filter, string]> = [['all', 'Todos'], ...(['OWNER', 'MANAGER', 'CASHIER', 'WAITER', 'KITCHEN'] as Role[]).map((r) => [r, ROLE_LABEL[r]] as [Filter, string])];
  const iAmOwner = session?.staff.role === 'OWNER';
  const active = staff?.filter((s) => s.active).length ?? 0;

  return (
    <SettingsFrame section="equipa">
      <section className="settings__main" aria-labelledby="h-equipa">
        <div className="settings__head">
          <div>
            <h2 id="h-equipa">Equipa</h2>
            <span className="panel__sub">{staff ? `${staff.length} pessoas · ${active} podem entrar · cada uma entra com o seu e-mail e palavra-passe` : 'A carregar…'}</span>
          </div>
          <div className="filters" role="radiogroup" aria-label="Filtrar por função">
            {filters.map(([id, label]) => (
              <button key={id} type="button" role="radio" className="filter" aria-checked={filter === id} onClick={() => setFilter(id)}>
                {label} <span>{id === 'all' ? staff?.length ?? 0 : staff?.filter((s) => s.role === id).length ?? 0}</span>
              </button>
            ))}
          </div>
        </div>
        {error && <div className="alert alert--error" role="alert">{error}</div>}
        {!staff ? (
          <div className="skeleton" />
        ) : (
          <div className="table-card">
            <table className="tbl" style={{ minWidth: 680 }}>
              <thead>
                <tr>
                  <th scope="col" style={{ width: '34%' }}>Pessoa</th>
                  <th scope="col" style={{ width: '15%' }}>Função</th>
                  <th scope="col" style={{ width: '17%' }}>Última entrada</th>
                  <th scope="col" style={{ width: '15%' }}>Pode entrar</th>
                  <th scope="col" style={{ width: '19%' }} className="r"><span className="sr-only">Acções</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((m) => {
                  const ownerRow = m.role === 'OWNER';
                  const locked = ownerRow || m.isMe;
                  const canTouch = !ownerRow || iAmOwner;
                  return (
                    <tr key={m.id} data-off={!m.active}>
                      <th scope="row">
                        <div className="prod-name">
                          <span className="avatar" aria-hidden="true">{initials(m.name)}</span>
                          <span>
                            <strong>{m.name}{m.isMe ? ' (eu)' : ''}</strong>
                            <small>{m.email ?? <span style={{ color: 'var(--danger)' }}>Sem e-mail: ainda não consegue entrar</span>} · {since(m.createdAt)}</small>
                          </span>
                        </div>
                      </th>
                      <td><span className="role-tag" data-role={m.role}>{ROLE_LABEL[m.role]}</span></td>
                      <td className="muted">{m.active ? when(m.lastLoginAt) : '—'}</td>
                      <td>
                        <button
                          type="button" role="switch" className="switch" aria-checked={m.active} aria-label={`${m.name} pode entrar`}
                          disabled={locked || busy} title={ownerRow ? 'O dono entra sempre' : m.isMe ? 'Não pode bloquear a sua própria entrada' : undefined}
                          onClick={() => toggle(m)}
                        >
                          <span className="switch__track" />
                          {ownerRow ? 'Sempre' : m.active ? 'Sim' : 'Bloqueado'}
                        </button>
                      </td>
                      <td className="r">
                        <span style={{ display: 'inline-flex', gap: 6 }}>
                          <button type="button" className="btn btn--sm" disabled={!canTouch || busy} onClick={() => setEditing({ id: m.id, name: m.name, email: m.email ?? '', role: m.role })} aria-label={`Editar ${m.name}`}>Editar</button>
                          <button type="button" className="btn btn--sm" disabled={!canTouch || !m.active || !m.email || busy} onClick={() => setConfirmReset(m)} aria-label={`Gerar nova palavra-passe para ${m.name}`} title={!m.email ? 'Indique primeiro o e-mail (Editar)' : undefined}>Nova palavra-passe</button>
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <span className="muted" style={{ fontSize: 13 }}>
          Quem deixa de poder entrar fica no histórico das vendas e das contas. Ninguém vê a palavra-passe de outra pessoa, nem o dono: só se gera uma nova.
        </span>
      </section>

      <aside className="settings__aside">
        <div className="panel">
          {reveal ? (
            <div role="status" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <h2>{reveal.title}</h2>
              <div className="pin-reveal">
                <span>Entrada de {reveal.who}</span>
                <small className="muted">E-mail</small>
                <strong className="pin-reveal__text">{reveal.email}</strong>
                <small className="muted">Palavra-passe temporária</small>
                <strong className="pin-reveal__text mono">{reveal.password}</strong>
              </div>
              <span className="muted" style={{ fontSize: 13 }}>Entregue em mão. Quando fechar, a palavra-passe não volta a aparecer. A pessoa pode mudá-la depois de entrar, em A minha conta.</span>
              <button type="button" className="btn btn--primary btn--lg" onClick={() => setReveal(null)}>Já entreguei</button>
            </div>
          ) : confirmReset ? (
            <div role="alertdialog" aria-labelledby="h-cpin" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <h2 id="h-cpin">Nova palavra-passe para {confirmReset.name}?</h2>
              <span className="muted" style={{ fontSize: 14 }}>A palavra-passe actual deixa logo de funcionar e a sessão aberta desta pessoa termina.</span>
              <button type="button" className="btn btn--primary btn--lg" disabled={busy} onClick={() => newPassword(confirmReset)}>Gerar nova palavra-passe</button>
              <button type="button" className="btn" onClick={() => setConfirmReset(null)}>Cancelar</button>
            </div>
          ) : editing ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <h2>Editar {staff?.find((s) => s.id === editing.id)?.name}</h2>
              <label className="field">
                Nome
                <input className="input" value={editing.name} maxLength={60} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
              </label>
              <label className="field">
                E-mail de entrada
                <input className="input" type="email" autoCapitalize="none" value={editing.email} maxLength={120} onChange={(e) => setEditing({ ...editing, email: e.target.value })} placeholder="nome@exemplo.ao" />
              </label>
              {editing.role !== 'OWNER' && editing.id !== session?.staff.id && (
                <fieldset style={{ margin: 0, padding: 0, border: 0, display: 'flex', flexDirection: 'column', gap: 8 }} role="radiogroup">
                  <legend className="field" style={{ marginBottom: 6 }}>Função</legend>
                  {ROLES.map((o) => (
                    <button key={o.role} type="button" role="radio" className="role-opt" aria-checked={editing.role === o.role} onClick={() => setEditing({ ...editing, role: o.role })}>
                      <span className="role-opt__dot" />
                      <span><strong>{ROLE_LABEL[o.role]}</strong><small>{o.desc}</small></span>
                    </button>
                  ))}
                </fieldset>
              )}
              <button type="button" className="btn btn--primary btn--lg" disabled={busy || editing.name.trim().length < 2 || (!!editing.email.trim() && !EMAIL_RE.test(editing.email.trim()))} onClick={saveEdit}>Guardar</button>
              <button type="button" className="btn" onClick={() => setEditing(null)}>Cancelar</button>
            </div>
          ) : (
            <form onSubmit={create} style={{ display: 'flex', flexDirection: 'column', gap: 14 }} aria-labelledby="h-nova">
              <h2 id="h-nova">Nova pessoa</h2>
              <label className="field">
                Nome
                <input className="input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Joana Mbala" />
              </label>
              <label className="field">
                E-mail
                <input className="input" type="email" autoCapitalize="none" value={email} maxLength={120} onChange={(e) => setEmail(e.target.value)} placeholder="joana@exemplo.ao" />
                <small>É com ele que a pessoa entra. Não pode ser o de outra pessoa.</small>
              </label>
              <fieldset style={{ margin: 0, padding: 0, border: 0, display: 'flex', flexDirection: 'column', gap: 8 }} role="radiogroup">
                <legend className="field" style={{ marginBottom: 6 }}>Função</legend>
                {ROLES.map((o) => (
                  <button key={o.role} type="button" role="radio" className="role-opt" aria-checked={role === o.role} onClick={() => setRole(o.role)}>
                    <span className="role-opt__dot" />
                    <span><strong>{ROLE_LABEL[o.role]}</strong><small>{o.desc}</small></span>
                  </button>
                ))}
              </fieldset>
              <button type="submit" className="btn btn--primary btn--lg" disabled={busy || name.trim().length < 2 || !EMAIL_RE.test(email.trim())}>Criar e mostrar a palavra-passe</button>
              <span className="muted" style={{ fontSize: 12 }}>O sistema gera uma palavra-passe temporária. Aparece uma vez: entregue-a em mão.</span>
            </form>
          )}
        </div>
        {session?.staff.role === 'OWNER' && (
          <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 16 }} aria-labelledby="h-cozinha">
            <h2 id="h-cozinha">Código da cozinha</h2>
            <span className="muted" style={{ fontSize: 13 }}>Serve para abrir o ecrã da cozinha sem e-mail. Renovar faz o código antigo deixar logo de funcionar nos ecrãs já abertos.</span>
            {kitchen.code ? (
              <>
                <strong className="num" style={{ fontSize: 24, letterSpacing: 2 }} aria-live="polite">{kitchen.code}</strong>
                <span className="muted" style={{ fontSize: 12 }}>Aparece só agora. Anote-o e entregue-o à cozinha.</span>
                <button type="button" className="btn" onClick={() => setKitchen({ confirm: false, code: null })}>Já anotei</button>
              </>
            ) : kitchen.confirm ? (
              <>
                <button type="button" className="btn btn--primary" disabled={busy} onClick={() => void renewKitchen()}>Sim, gerar um código novo</button>
                <button type="button" className="btn" onClick={() => setKitchen({ confirm: false, code: null })}>Cancelar</button>
              </>
            ) : (
              <button type="button" className="btn" onClick={() => setKitchen({ confirm: true, code: null })}>Gerar código novo</button>
            )}
          </div>
        )}
      </aside>
      <Toast message={toast} />
    </SettingsFrame>
  );
}
