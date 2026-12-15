'use client';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { CopyButton, Icon, Shell, usePortal } from '../../components/Shell';
import { QrSheet } from '../../components/QrSheet';
import { api, slugify, type Created, type NewTenantInput, type Plan } from '../../lib/api';

const PLANS: Array<{ id: Plan; name: string; desc: string }> = [
  { id: 'ESSENCIAL', name: 'Essencial', desc: 'Menu QR, caixa e cozinha.' },
  { id: 'PROFISSIONAL', name: 'Profissional', desc: 'Tudo do Essencial, com vídeo e painel de gestão.' },
  { id: 'PREMIUM', name: 'Premium', desc: 'Pratos em 3D e realidade aumentada, apoio prioritário.' },
];

export default function NewTenantPage() {
  return (
    <Shell>
      <NewTenant />
    </Shell>
  );
}

function NewTenant() {
  const { user, brands } = usePortal();
  const [form, setForm] = useState<NewTenantInput>({ name: '', slug: '', plan: 'ESSENCIAL', contactName: '', contactPhone: '', contactEmail: '', nif: '', tables: 10, sampleMenu: true });
  const [slugTouched, setSlugTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<Created | null>(null);

  const brandId = user.role === 'ADMIN' ? form.brandId : user.brandId ?? undefined;
  const brand = brands.find((b) => b.id === brandId);
  const set = <K extends keyof NewTenantInput>(k: K, v: NewTenantInput[K]) => setForm((f) => ({ ...f, [k]: v }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setCreated(await api.createTenant({ ...form, brandId }));
      window.scrollTo(0, 0);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (created) return <CreatedView created={created} brandName={brand?.name ?? user.brandName ?? ''} />;

  return (
    <form onSubmit={submit}>
      <Link href="/" className="crumb"><Icon name="back" size={16} /> Restaurantes</Link>
      <div className="page__head">
        <div>
          <h1 className="page__title">Novo restaurante</h1>
          <p className="page__sub">O sistema cria o restaurante com a conta do dono, o código da cozinha e as mesas com QR, prontos a usar.</p>
        </div>
      </div>
      {error && <div className="alert alert--error" role="alert" style={{ marginBottom: 16 }}>{error}</div>}

      <div className="cols">
        <div className="stack">
          <section className="card">
            <div className="card__head"><h2 className="card__title">Restaurante</h2></div>
            <div className="card__body">
              {user.role === 'ADMIN' && (
                <label className="field">Marca
                  <select className="select" required value={form.brandId ?? ''} onChange={(e) => set('brandId', e.target.value || undefined)}>
                    <option value="">Escolha a marca…</option>
                    {brands.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                </label>
              )}
              <label className="field">Nome do restaurante
                <input className="input" required maxLength={80} placeholder="Ex.: Sabores da Banda" value={form.name}
                  onChange={(e) => { set('name', e.target.value); if (!slugTouched) set('slug', slugify(e.target.value)); }} />
              </label>
              <label className="field">Endereço
                <div className="input-group">
                  {brand?.domain ? null : <span className="input-group__addon">…/</span>}
                  <input className="input mono" required pattern="[a-z0-9][a-z0-9\-]{1,38}[a-z0-9]" maxLength={40} value={form.slug}
                    onChange={(e) => { setSlugTouched(true); set('slug', e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '')); }} />
                  {brand?.domain && <span className="input-group__addon">.{brand.domain}</span>}
                </div>
                <span className="field__hint">É o endereço do menu que os clientes abrem pelo QR. Letras minúsculas, números e hífens. Não se muda depois.</span>
              </label>
            </div>
          </section>

          <section className="card">
            <div className="card__head"><h2 className="card__title">Responsável</h2></div>
            <div className="card__body">
              <div className="grid-2">
                <label className="field">Nome do dono ou gerente
                  <input className="input" required maxLength={80} value={form.contactName} onChange={(e) => set('contactName', e.target.value)} />
                  <span className="field__hint">Fica como a conta do dono na caixa e na cozinha.</span>
                </label>
                <label className="field">Telefone
                  <input className="input" type="tel" maxLength={30} placeholder="+244 9xx xxx xxx" value={form.contactPhone} onChange={(e) => set('contactPhone', e.target.value)} />
                </label>
                <label className="field">E-mail do dono
                  <input className="input" type="email" required maxLength={120} autoCapitalize="none" value={form.contactEmail} onChange={(e) => set('contactEmail', e.target.value)} />
                  <span className="field__hint">É com ele que o dono entra na caixa. Não pode ser de outra pessoa.</span>
                </label>
                <label className="field">NIF
                  <input className="input" maxLength={20} value={form.nif} onChange={(e) => set('nif', e.target.value)} />
                </label>
              </div>
            </div>
          </section>

          <section className="card">
            <div className="card__head"><h2 className="card__title">Plano</h2></div>
            <div className="card__body">
              <div className="grid-3" role="radiogroup" aria-label="Plano">
                {PLANS.map((p) => (
                  <label key={p.id} className="plan">
                    <input type="radio" name="plan" checked={form.plan === p.id} onChange={() => set('plan', p.id)} />
                    <span className="plan__name">{p.name}</span>
                    <span className="plan__desc">{p.desc}</span>
                  </label>
                ))}
              </div>
            </div>
          </section>
        </div>

        <aside className="stack">
          <section className="card">
            <div className="card__head"><h2 className="card__title">Arranque</h2></div>
            <div className="card__body">
              <label className="field">Número de mesas
                <input className="input num" type="number" min={0} max={100} required value={form.tables} onChange={(e) => set('tables', Math.max(0, Math.min(100, Number(e.target.value) || 0)))} />
                <span className="field__hint">Cada mesa recebe um QR próprio. Podem acrescentar-se mais depois.</span>
              </label>
              <label className="check">
                <input type="checkbox" checked={form.sampleMenu} onChange={(e) => set('sampleMenu', e.target.checked)} />
                <span>Começar com um menu de exemplo<br /><span className="muted" style={{ fontSize: 12.5 }}>4 pratos e bebidas para o dono ver como fica. Edita-se ou apaga-se na caixa.</span></span>
              </label>
            </div>
          </section>
          <div className="alert alert--warn">No fim aparecem a <strong>palavra-passe temporária do dono</strong> e o <strong>código da cozinha</strong>. Só se vêem uma vez: imprima ou anote a folha de entrega.</div>
          <button className="btn btn--primary btn--lg btn--block" disabled={busy}>{busy ? 'A criar…' : 'Criar restaurante'}</button>
        </aside>
      </div>
    </form>
  );
}

/** Folha de entrega: o que o revendedor passa ao dono do restaurante. Imprime-se com os QR das mesas. */
function CreatedView({ created, brandName }: { created: Created; brandName: string }) {
  const c = created.credentials;
  return (
    <>
      <div className="page__head no-print">
        <div>
          <h1 className="page__title">{created.tenant.name} está pronto</h1>
          <p className="page__sub">Entregue estes dados ao dono. A palavra-passe e o código não voltam a aparecer (pode gerar novos na ficha do restaurante).</p>
        </div>
        <div className="page__spacer" />
        <button type="button" className="btn btn--lg" onClick={() => window.print()}><Icon name="print" /> Imprimir folha e QR</button>
        <Link href={`/r/${created.tenant.id}`} className="btn btn--primary btn--lg">Abrir o restaurante</Link>
      </div>

      <div className="print-only" style={{ marginBottom: 16 }}>
        <h1 className="page__title">{created.tenant.name}</h1>
        <p className="page__sub">{brandName} · folha de entrega · guarde em lugar seguro</p>
      </div>

      <div className="cols" style={{ marginBottom: 24 }}>
        <section className="card">
          <div className="card__head"><h2 className="card__title">Acessos</h2></div>
          <div className="card__body">
            <div className="secret">
              <span className="secret__label">Entrada do dono · {c.ownerName}</span>
              <div className="secret__row"><span className="secret__value mono" style={{ fontSize: 16 }}>{c.ownerEmail}</span></div>
              <div className="secret__row"><span className="secret__value mono">{c.ownerPassword}</span><span className="no-print"><CopyButton text={c.ownerPassword} /></span></div>
              <span className="muted" style={{ fontSize: 12.5 }}>Entra na caixa (POS) com este e-mail e esta palavra-passe temporária, e muda-a em A minha conta. Depois cria a equipa.</span>
            </div>
            <div className="secret">
              <span className="secret__label">Código da cozinha</span>
              <div className="secret__row"><span className="secret__value mono">{c.kitchenCode}</span><span className="no-print"><CopyButton text={c.kitchenCode} /></span></div>
              <span className="muted" style={{ fontSize: 12.5 }}>Alternativa ao e-mail no ecrã da cozinha: escreve-se uma vez em cada ecrã, com o endereço <strong className="mono">{created.tenant.slug}</strong>.</span>
            </div>
          </div>
        </section>
        <section className="card">
          <div className="card__head"><h2 className="card__title">Próximos passos do dono</h2></div>
          <div className="card__body">
            <ol style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 6 }}>
              <li>Entrar na caixa com o e-mail e a palavra-passe, e criar a equipa.</li>
              <li>Pôr os pratos, preços e fotos (Produtos).</li>
              <li>Ajustar as mesas na planta da sala.</li>
              <li>Imprimir os QR e colá-los nas mesas.</li>
              <li>Abrir o ecrã da cozinha com a conta da cozinha (ou com o código).</li>
            </ol>
          </div>
        </section>
      </div>

      {created.tables.length > 0 && (
        <section style={{ breakBefore: 'page' }}>
          <h2 className="card__title" style={{ marginBottom: 12 }}>QR das mesas</h2>
          <QrSheet restaurant={created.tenant.name} tables={created.tables} />
        </section>
      )}
    </>
  );
}
