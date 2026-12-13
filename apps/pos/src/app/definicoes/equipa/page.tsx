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
  const [role, setRole] = useState<Exclude<Role, 'OWNER'>>('WAITER');
  const [reveal, setReveal] = useState<{ title: string; who: string; pin: string } | null>(null);
  const [confirmPin, setConfirmPin] = useState<StaffMember | null>(null);
  const [editing, setEditing] = useState<{ id: string; name: string; role: Role } | null>(null);
  const [busy, setBusy] = useState(false);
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
    if (n.length < 2) return;
    await run(async () => {
      const r = await api.createStaff(n, role);
      setName('');
      setReveal({ title: `${r.staff.name} já faz parte da equipa`, who: r.staff.name, pin: r.pin });
      await load();
    });
  }

  const toggle = (m: StaffMember) => run(async () => {
    const r = await api.patchStaff(m.id, { active: !m.active });
    if (r.pin) setReveal({ title: `${m.name} pode voltar a entrar`, who: m.name, pin: r.pin });
    else flash(`${m.name} já não pode entrar. A sessão aberta termina logo.`);
    await load();
  });

  const newPin = (m: StaffMember) => run(async () => {
    const r = await api.resetStaffPin(m.id);
    setConfirmPin(null);
    setReveal({ title: 'Novo PIN', who: m.name, pin: r.pin });
  });

  const saveEdit = () => editing && run(async () => {
    const m = staff?.find((s) => s.id === editing.id);
    if (!m) return;
    await api.patchStaff(m.id, { name: editing.name.trim(), ...(m.role !== 'OWNER' && editing.role !== m.role ? { role: editing.role } : {}) });
    setEditing(null);
    flash('Dados guardados.');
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
            <span className="panel__sub">{staff ? `${staff.length} pessoas · ${active} podem entrar · cada uma entra na caixa com o seu PIN` : 'A carregar…'}</span>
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
                            <small>{since(m.createdAt)}</small>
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
                          <button type="button" className="btn btn--sm" disabled={!canTouch || busy} onClick={() => setEditing({ id: m.id, name: m.name, role: m.role })} aria-label={`Editar ${m.name}`}>Editar</button>
                          <button type="button" className="btn btn--sm" disabled={!canTouch || !m.active || busy} onClick={() => setConfirmPin(m)} aria-label={`Gerar novo PIN para ${m.name}`}>Novo PIN</button>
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
          Quem deixa de poder entrar fica no histórico das vendas e das contas. Ninguém vê o PIN de outra pessoa, nem o dono: só se gera um novo.
        </span>
      </section>

      <aside className="settings__aside">
        <div className="panel">
          {reveal ? (
            <div role="status" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <h2>{reveal.title}</h2>
              <div className="pin-reveal">
                <span>PIN de {reveal.who}</span>
                <strong>{reveal.pin}</strong>
              </div>
              <span className="muted" style={{ fontSize: 13 }}>Entregue em mão. Quando fechar, o PIN não volta a aparecer; se se perder, gera-se um novo.</span>
              <button type="button" className="btn btn--primary btn--lg" onClick={() => setReveal(null)}>Já entreguei</button>
            </div>
          ) : confirmPin ? (
            <div role="alertdialog" aria-labelledby="h-cpin" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <h2 id="h-cpin">Novo PIN para {confirmPin.name}?</h2>
              <span className="muted" style={{ fontSize: 14 }}>O PIN actual deixa logo de funcionar e a sessão aberta desta pessoa termina.</span>
              <button type="button" className="btn btn--primary btn--lg" disabled={busy} onClick={() => newPin(confirmPin)}>Gerar novo PIN</button>
              <button type="button" className="btn" onClick={() => setConfirmPin(null)}>Cancelar</button>
            </div>
          ) : editing ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <h2>Editar {staff?.find((s) => s.id === editing.id)?.name}</h2>
              <label className="field">
                Nome
                <input className="input" value={editing.name} maxLength={60} onChange={(e) => setEditing({ ...editing, name: e.target.value })} />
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
              <button type="button" className="btn btn--primary btn--lg" disabled={busy || editing.name.trim().length < 2} onClick={saveEdit}>Guardar</button>
              <button type="button" className="btn" onClick={() => setEditing(null)}>Cancelar</button>
            </div>
          ) : (
            <form onSubmit={create} style={{ display: 'flex', flexDirection: 'column', gap: 14 }} aria-labelledby="h-nova">
              <h2 id="h-nova">Nova pessoa</h2>
              <label className="field">
                Nome
                <input className="input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Joana Mbala" />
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
              <button type="submit" className="btn btn--primary btn--lg" disabled={busy || name.trim().length < 2}>Criar e mostrar o PIN</button>
              <span className="muted" style={{ fontSize: 12 }}>O sistema gera um PIN de 6 dígitos, diferente dos outros da equipa. Aparece uma vez: entregue-o em mão.</span>
            </form>
          )}
        </div>
      </aside>
      <Toast message={toast} />
    </SettingsFrame>
  );
}
