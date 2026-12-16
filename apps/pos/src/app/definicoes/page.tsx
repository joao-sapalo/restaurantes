'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SettingsFrame } from '../../components/SettingsFrame';
import { Toast } from '../../components/Shell';
import { api, canManage, PAYMENT_LABEL, PAYMENT_METHODS, type DayHours, type PaymentMethod, type RestaurantInput, type RestaurantSettings } from '../../lib/api';
import { useBrand } from '../../lib/brand';
import { useSession } from '../../lib/session';

const DAYS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
const DEFAULT_DAY = { open: '11:00', close: '23:00' };
const PAYMENTS: Array<[PaymentMethod, string]> = PAYMENT_METHODS.map((m) => [m, PAYMENT_LABEL[m]]);

type Form = RestaurantInput;
const toForm = (r: RestaurantSettings): Form => ({
  name: r.name, nif: r.nif ?? '', phone: r.phone ?? '', address: r.address ?? '', receiptFooter: r.receiptFooter ?? '',
  openingHours: r.openingHours, defaultPayment: r.defaultPayment, serviceRate: r.serviceRate,
});
const SERVICE_RATES = [0, 5, 10, 15];
const same = (a: Form, b: Form) => JSON.stringify(a) === JSON.stringify(b);

/** Valores do talão de exemplo (cêntimos de Kz). */
const SAMPLE = [{ q: 2, name: 'Muamba de Galinha', total: 1_700_000 }, { q: 1, name: 'Mufete', total: 1_150_000 }, { q: 3, name: 'Cuca 33 cl', total: 240_000 }];
const fmt = (minor: number) => String(Math.round(minor / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

export default function RestaurantePage() {
  const { session, handleError } = useSession();
  const brand = useBrand();
  const [saved, setSaved] = useState<RestaurantSettings | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const flash = useCallback((m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 3500);
  }, []);

  const load = useCallback(async () => {
    try {
      const r = await api.restaurant();
      setSaved(r);
      setForm(toForm(r));
      setError(null);
    } catch (e) {
      setError(handleError(e) || null);
    }
  }, [handleError]);

  useEffect(() => {
    if (session && canManage(session.staff.role)) void load();
  }, [session, load]);

  const dirty = !!(saved && form && !same(form, toForm(saved)));

  // Avisa antes de sair da página com alterações por guardar
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));
  const days: DayHours[] = form?.openingHours?.days ?? Array.from({ length: 7 }, () => null);
  const alwaysOpen = !form?.openingHours;
  const setDay = (i: number, d: DayHours) => set('openingHours', { days: days.map((x, j) => (j === i ? d : x)) });

  async function save() {
    if (!form || !dirty) return;
    setBusy(true);
    try {
      const r = await api.saveRestaurant(form);
      await load();
      if (session) await brand.load(session.tenant);
      flash(r.openNow ? 'Alterações guardadas. O menu QR e o talão já usam os novos dados.' : 'Alterações guardadas. Neste momento o restaurante está fora do horário: o QR mostra o menu mas não aceita pedidos.');
    } catch (e) {
      setError(handleError(e) || null);
    } finally {
      setBusy(false);
    }
  }

  async function uploadLogo(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try {
      await api.uploadLogo(file);
      await load();
      if (session) await brand.load(session.tenant);
      flash('Logótipo actualizado.');
    } catch (e) {
      setError(handleError(e) || null);
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  }

  async function removeLogo() {
    setBusy(true);
    try {
      await api.removeLogo();
      await load();
      if (session) await brand.load(session.tenant);
      flash('Logótipo removido.');
    } catch (e) {
      setError(handleError(e) || null);
    } finally {
      setBusy(false);
    }
  }

  const receipt = useMemo(() => {
    const sub = SAMPLE.reduce((a, l) => a + l.total, 0);
    const rate = form?.serviceRate ?? 0;
    const service = rate > 0 ? Math.round((sub * rate) / 100 / 100) * 100 : 0;
    return { sub, service, total: sub + service, vat: Math.round((sub * 14) / 114) };
  }, [form?.serviceRate]);

  const subtitle = !saved ? 'A carregar…' : dirty ? <span className="dirty">Tem alterações por guardar</span> : saved.openNow ? 'Aberto agora · o QR aceita pedidos' : 'Fora do horário · o QR mostra o menu mas não aceita pedidos';

  return (
    <SettingsFrame
      section="restaurante"
      subtitle={subtitle}
      actions={
        <>
          <button type="button" className="btn" disabled={!dirty || busy} onClick={() => saved && setForm(toForm(saved))}>Descartar</button>
          <button type="button" className="btn btn--primary" disabled={!dirty || busy} onClick={save}>Guardar alterações</button>
        </>
      }
    >
      {!form || !saved ? (
        <div className="settings__main">{error ? <div className="alert alert--error" role="alert">{error}</div> : <div className="skeleton" />}</div>
      ) : (
        <>
          <div className="settings__main">
            {error && <div className="alert alert--error" role="alert">{error}</div>}
            <section className="panel" aria-labelledby="h-id">
              <div>
                <h2 id="h-id">Identificação</h2>
                <span className="panel__sub">Aparece no topo do menu QR e no talão.</span>
              </div>
              <div className="cols">
                <div className="logo-box">
                  <div className="logo-box__art">{saved.logoUrl ? <img src={saved.logoUrl} alt="Logótipo actual" /> : 'Sem logótipo'}</div>
                  <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" id="logo-file" onChange={(e) => uploadLogo(e.target.files?.[0])} />
                  <label htmlFor="logo-file" className="btn btn--sm" role="button" tabIndex={0} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && fileRef.current?.click()}>
                    {saved.logoUrl ? 'Trocar imagem' : 'Carregar imagem'}
                  </label>
                  {saved.logoUrl && <button type="button" className="link-btn" onClick={removeLogo} disabled={busy}>Remover</button>}
                </div>
                <div className="form-grid" style={{ flex: '1 1 320px', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
                  <label className="field">
                    Nome do restaurante
                    <input className="input" value={form.name} maxLength={80} onChange={(e) => set('name', e.target.value)} />
                  </label>
                  <label className="field">
                    NIF
                    <input className="input" value={form.nif ?? ''} inputMode="text" maxLength={14} onChange={(e) => set('nif', e.target.value.toUpperCase().replace(/\s/g, ''))} />
                  </label>
                  <label className="field">
                    Telefone
                    <input className="input" value={form.phone ?? ''} inputMode="tel" maxLength={30} onChange={(e) => set('phone', e.target.value)} />
                  </label>
                  <label className="field">
                    Morada
                    <input className="input" value={form.address ?? ''} maxLength={160} onChange={(e) => set('address', e.target.value)} />
                  </label>
                </div>
              </div>
              <div className="addr">
                <span>Endereço do menu</span>
                <strong>{saved.menuUrl.replace(/^https?:\/\//, '')}</strong>
                <span>· definido pelo revendedor</span>
              </div>
            </section>

            <section className="panel" aria-labelledby="h-hor">
              <div className="panel__head">
                <div>
                  <h2 id="h-hor">Horário</h2>
                  <span className="panel__sub">Fora do horário o menu QR mostra-se, mas não aceita pedidos. Hora de Angola.</span>
                </div>
                <button
                  type="button" role="switch" className="switch" aria-checked={!alwaysOpen}
                  onClick={() => set('openingHours', alwaysOpen ? { days: Array.from({ length: 7 }, () => ({ ...DEFAULT_DAY })) } : null)}
                >
                  <span className="switch__track" />
                  {alwaysOpen ? 'Sem horário (aceita sempre)' : 'Com horário'}
                </button>
              </div>
              {!alwaysOpen && (
                <div>
                  {days.map((d, i) => (
                    <div key={DAYS[i]} className="hours-row">
                      <strong>{DAYS[i]}</strong>
                      <button type="button" role="switch" className="switch" aria-checked={!!d} aria-label={`${DAYS[i]} aberto`} onClick={() => setDay(i, d ? null : { ...DEFAULT_DAY })}>
                        <span className="switch__track" />
                        {d ? 'Aberto' : 'Fechado'}
                      </button>
                      {d ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                          <input type="time" aria-label={`${DAYS[i]}: abre às`} value={d.open} onChange={(e) => e.target.value && setDay(i, { ...d, open: e.target.value })} />
                          <span className="muted">até</span>
                          <input type="time" aria-label={`${DAYS[i]}: fecha às`} value={d.close} onChange={(e) => e.target.value && setDay(i, { ...d, close: e.target.value })} />
                          {d.close <= d.open && <span className="muted" style={{ fontSize: 12 }}>(dia seguinte)</span>}
                        </span>
                      ) : (
                        <span className="muted">Sem pedidos pelo QR</span>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section className="panel" aria-labelledby="h-fat">
              <div>
                <h2 id="h-fat">Caixa e talão</h2>
                <span className="panel__sub">Preços com IVA a 14% incluído. Moeda: kwanza (Kz). A taxa de serviço só entra na conta se o cliente aceitar: a caixa liga-a em cada conta.</span>
              </div>
              <div className="form-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
                <label className="field">
                  Pagamento por defeito na caixa
                  <select value={form.defaultPayment} onChange={(e) => set('defaultPayment', e.target.value as PaymentMethod)}>
                    {PAYMENTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </label>
                <label className="field">
                  Taxa de serviço
                  <select value={form.serviceRate} onChange={(e) => set('serviceRate', Number(e.target.value))}>
                    {SERVICE_RATES.map((v) => <option key={v} value={v}>{v === 0 ? 'Não usar' : `${v}%`}</option>)}
                  </select>
                </label>
                <label className="field">
                  Mensagem no fim do talão
                  <input className="input" value={form.receiptFooter ?? ''} maxLength={80} onChange={(e) => set('receiptFooter', e.target.value)} placeholder="Ex.: Obrigado pela visita!" />
                </label>
              </div>
            </section>
          </div>

          <aside className="settings__aside" aria-labelledby="h-talao">
            <h2 id="h-talao" style={{ margin: 0, fontSize: 13, fontWeight: 800, color: 'var(--muted)' }}>Pré-visualização do talão</h2>
            <div className="receipt">
              <div className="receipt__head">
                {saved.logoUrl && <img src={saved.logoUrl} alt="" />}
                <strong style={{ fontSize: 14 }}>{form.name || '—'}</strong>
                {form.address && <span>{form.address}</span>}
                <span>{[form.phone && `Tel. ${form.phone}`, form.nif && `NIF ${form.nif}`].filter(Boolean).join(' · ') || ' '}</span>
              </div>
              <div className="receipt__sec">
                <div className="receipt__row"><span>Mesa 7 · {session?.staff.name.split(' ')[0]}</span><span>13/12 13:42</span></div>
              </div>
              <div className="receipt__sec">
                {SAMPLE.map((l) => <div key={l.name} className="receipt__row"><span>{l.q} {l.name}</span><span>{fmt(l.total)}</span></div>)}
              </div>
              <div className="receipt__sec">
                {receipt.service > 0 && (
                  <>
                    <div className="receipt__row"><span>Subtotal</span><span>{fmt(receipt.sub)}</span></div>
                    <div className="receipt__row"><span>Taxa de serviço {form.serviceRate}%</span><span>{fmt(receipt.service)}</span></div>
                  </>
                )}
                <div className="receipt__row receipt__total"><span>TOTAL Kz</span><span>{fmt(receipt.total)}</span></div>
                <div className="receipt__row receipt__muted"><span>IVA 14% incluído</span><span>{fmt(receipt.vat)}</span></div>
                <div className="receipt__row receipt__muted"><span>Pago · {PAYMENTS.find((p) => p[0] === form.defaultPayment)?.[1]}</span><span>{fmt(receipt.total)}</span></div>
              </div>
              {form.receiptFooter && <div className="receipt__sec" style={{ textAlign: 'center' }}>{form.receiptFooter}</div>}
            </div>
            <span className="muted" style={{ fontSize: 12 }}>Actualiza enquanto escreve. Documento interno: não é factura certificada pela AGT.</span>
          </aside>
        </>
      )}
      <Toast message={toast} />
    </SettingsFrame>
  );
}
