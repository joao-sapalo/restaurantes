'use client';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { Shell, Toast } from '../../../components/Shell';
import { Icon, type IconName } from '../../../components/icons';
import {
  ALLERGENS, api, canManage, kz, type AdminCategory, type MediaKind, type OptionGroup, type ProductDetail, type ProductInput, type ProductMedia,
} from '../../../lib/api';
import { useSession } from '../../../lib/session';

const TZ = 'Africa/Luanda';
const DESC_MAX = 160;
const LIMITS: Record<MediaKind, { bytes: number; accept: string; label: string }> = {
  photo: { bytes: 5 * 1024 * 1024, accept: 'image/jpeg,image/png,image/webp', label: 'JPG, PNG ou WebP até 5 MB' },
  video: { bytes: 40 * 1024 * 1024, accept: 'video/mp4', label: 'MP4 vertical, até 30 s e 40 MB' },
  model: { bytes: 25 * 1024 * 1024, accept: '.glb,.usdz,model/gltf-binary,model/vnd.usdz+zip', label: 'GLB (e USDZ opcional para iPhone) até 25 MB' },
};

/** Estado do formulário: preços em Kz inteiros (o que se escreve), convertidos para cêntimos ao guardar. */
interface FormState {
  name: string; description: string; categoryId: string; code: string; prepMinutes: string; price: string; vatChoice: '14' | '0' | 'other'; vatOther: string;
  allergens: string[]; groups: Array<{ name: string; required: boolean; max: string; options: Array<{ label: string; price: string }> }>;
  available: boolean; showInMenu: boolean; showInPos: boolean;
}

const digits = (v: string) => v.replace(/\D/g, '');
const toMinor = (kzText: string) => (parseInt(digits(kzText) || '0', 10) || 0) * 100;
const fromMinor = (minor: number) => String(Math.round(minor / 100));
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function toForm(p: ProductDetail | null, categoryId: string): FormState {
  if (!p) {
    return {
      name: '', description: '', categoryId, code: '', prepMinutes: '', price: '', vatChoice: '14', vatOther: '', allergens: [], groups: [],
      available: true, showInMenu: true, showInPos: true,
    };
  }
  return {
    name: p.name, description: p.description, categoryId: p.categoryId, code: p.code ?? '', prepMinutes: p.prepMinutes == null ? '' : String(p.prepMinutes),
    price: fromMinor(p.price), vatChoice: p.vatRate === 14 ? '14' : p.vatRate === 0 ? '0' : 'other', vatOther: p.vatRate === 14 || p.vatRate === 0 ? '' : String(p.vatRate),
    allergens: p.allergens,
    groups: p.optionGroups.map((g) => ({ name: g.name, required: g.required, max: String(g.max), options: g.options.map((o) => ({ label: o.label, price: o.price ? fromMinor(o.price) : '' })) })),
    available: p.available, showInMenu: p.showInMenu, showInPos: p.showInPos,
  };
}

function vatRateOf(f: FormState) {
  return f.vatChoice === 'other' ? parseInt(digits(f.vatOther) || '-1', 10) : Number(f.vatChoice);
}

/** Validação no ecrã (a API valida tudo outra vez). Devolve erros por campo. */
function validate(f: FormState): Record<string, string> {
  const e: Record<string, string> = {};
  if (f.name.trim().length < 2) e.name = 'Escreva o nome do produto.';
  if (!f.categoryId) e.categoryId = 'Escolha uma categoria.';
  if (!digits(f.price)) e.price = 'Indique o preço.';
  if (f.code && !/^[A-Za-z0-9._-]+$/.test(f.code.trim())) e.code = 'Só letras, números, ponto, hífen e sublinhado.';
  if (f.prepMinutes && Number(f.prepMinutes) > 240) e.prepMinutes = 'No máximo 240 minutos.';
  const rate = vatRateOf(f);
  if (f.vatChoice === 'other' && !(rate >= 0 && rate <= 30)) e.vat = 'Indique uma taxa entre 0 e 30%.';
  f.groups.forEach((g, i) => {
    const filled = g.options.filter((o) => o.label.trim());
    if (!g.name.trim()) e[`g${i}`] = 'Dê um nome ao grupo.';
    else if (filled.length === 0) e[`g${i}`] = 'Adicione pelo menos uma opção.';
    else if ((parseInt(g.max, 10) || 0) < 1 || parseInt(g.max, 10) > filled.length) e[`g${i}`] = `O máximo de escolhas tem de estar entre 1 e ${filled.length}.`;
  });
  return e;
}

function toInput(f: FormState): ProductInput {
  return {
    name: f.name.trim(), description: f.description.trim(), categoryId: f.categoryId, code: f.code.trim(),
    prepMinutes: f.prepMinutes ? parseInt(f.prepMinutes, 10) : null, price: toMinor(f.price), vatRate: vatRateOf(f), allergens: f.allergens,
    optionGroups: f.groups.map((g): OptionGroup => ({
      name: g.name.trim(), required: g.required, max: parseInt(g.max, 10) || 1,
      options: g.options.filter((o) => o.label.trim()).map((o) => ({ label: o.label.trim(), price: toMinor(o.price) })),
    })),
    available: f.available, showInMenu: f.showInMenu, showInPos: f.showInPos,
  };
}

export default function ProdutoFichaPage() {
  const { id } = useParams<{ id: string }>();
  const isNew = id === 'novo';
  const router = useRouter();
  const { session, handleError } = useSession();
  const [categories, setCategories] = useState<AdminCategory[]>([]);
  const [product, setProduct] = useState<ProductDetail | null>(null);
  const [form, setForm] = useState<FormState | null>(null);
  const [saved, setSaved] = useState<string>('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const flash = useCallback((m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 3500);
  }, []);

  useEffect(() => {
    if (!session || !canManage(session.staff.role)) return;
    (async () => {
      try {
        const list = await api.products();
        setCategories(list.categories);
        const p = isNew ? null : await api.product(id);
        const f = toForm(p, list.categories[0]?.id ?? '');
        setProduct(p);
        setForm(f);
        setSaved(JSON.stringify(f));
      } catch (e) {
        setServerError(handleError(e) || null);
      }
    })();
  }, [session, id, isNew, handleError]);

  const dirty = form !== null && JSON.stringify(form) !== saved;

  // Aviso ao sair com alterações por guardar
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => (f ? { ...f, [key]: value } : f));

  async function save() {
    if (!form) return;
    const e = validate(form);
    setErrors(e);
    if (Object.keys(e).length) {
      setServerError('Corrija os campos assinalados antes de guardar.');
      return;
    }
    setSaving(true);
    setServerError(null);
    try {
      const input = toInput(form);
      if (isNew) {
        const r = await api.createProduct(input);
        setSaved(JSON.stringify(form));
        flash('Produto criado. Já pode carregar a foto, o vídeo e o modelo 3D.');
        router.replace(`/produtos/${r.id}`);
      } else {
        await api.updateProduct(id, input);
        const p = await api.product(id);
        const f = toForm(p, p.categoryId);
        setProduct(p);
        setForm(f);
        setSaved(JSON.stringify(f));
        flash('Alterações guardadas.');
      }
    } catch (err) {
      setServerError(handleError(err) || 'Não foi possível guardar.');
    } finally {
      setSaving(false);
    }
  }

  const onMedia = useCallback((media: ProductMedia) => setProduct((p) => (p ? { ...p, media } : p)), []);

  if (!session) return null;
  if (!canManage(session.staff.role)) {
    return (
      <Shell active="produtos" title="Produto">
        <div className="page"><p className="empty">O cadastro de produtos é só para o dono e o gerente.</p></div>
      </Shell>
    );
  }

  const catName = categories.find((c) => c.id === form?.categoryId)?.name ?? '';
  const subtitle = isNew
    ? 'Preencha o nome, a categoria e o preço. A foto, o vídeo e o 3D carregam-se depois de criar.'
    : product
      ? [catName, product.code, product.updatedBy ? `alterado por ${product.updatedBy}, ${when(product.updatedAt)}` : `alterado ${when(product.updatedAt)}`].filter(Boolean).join(' · ')
      : 'A carregar…';

  const actions = (
    <>
      {dirty && <span className="dirty">Alterações por guardar</span>}
      <Link href="/produtos" className="btn">Cancelar</Link>
      <button type="button" className="btn btn--primary" onClick={() => void save()} disabled={!form || saving || (!dirty && !isNew)}>
        {saving ? 'A guardar…' : isNew ? 'Criar produto' : 'Guardar'}
      </button>
    </>
  );

  return (
    <Shell active="produtos" title={form?.name.trim() || (isNew ? 'Novo produto' : 'Produto')} subtitle={subtitle} back="/produtos" backLabel="Voltar aos produtos" actions={actions}>
      <div className="page">
        {serverError && <div className="alert alert--error" role="alert">{serverError}</div>}
        {!form ? (
          !serverError && <div className="skeleton" style={{ minHeight: 480 }} />
        ) : (
          <div className="form-layout">
            <div className="form-col">
              <InfoSection form={form} set={set} errors={errors} categories={categories} />
              <PriceSection form={form} set={set} errors={errors} />
              <section aria-labelledby="h-media" className="panel">
                <div>
                  <h2 id="h-media">Média no menu do cliente</h2>
                  <span className="panel__sub">O cliente vê primeiro o modelo 3D na mesa (AR); sem ele, o vídeo; sem vídeo, a foto ou ilustração.</span>
                </div>
                {isNew || !product ? (
                  <p className="empty">Crie o produto primeiro. Depois pode carregar a foto, o vídeo e o modelo 3D aqui.</p>
                ) : (
                  <MediaSlots productId={product.id} media={product.media} onChange={onMedia} flash={flash} />
                )}
              </section>
              <section aria-labelledby="h-alerg" className="panel">
                <div>
                  <h2 id="h-alerg">Alergénios</h2>
                  <span className="panel__sub">Marque tudo o que o prato contém. O cliente pode filtrar o menu por alergénios.</span>
                </div>
                <div className="chips">
                  {ALLERGENS.map((a) => {
                    const on = form.allergens.includes(a);
                    return (
                      <button key={a} type="button" className="toggle-chip" aria-pressed={on} onClick={() => set('allergens', on ? form.allergens.filter((x) => x !== a) : [...form.allergens, a])}>
                        {on && <Icon name="check" size={14} stroke={2.6} />}
                        {cap(a)}
                      </button>
                    );
                  })}
                </div>
              </section>
              <OptionsSection form={form} set={set} errors={errors} />
              <section aria-labelledby="h-disp" className="panel" style={{ gap: 0 }}>
                <h2 id="h-disp" style={{ marginBottom: 6 }}>Disponibilidade</h2>
                {([
                  ['available', 'À venda', 'Desligado: aparece como esgotado e não pode ser pedido.'],
                  ['showInMenu', 'Mostrar no menu QR', 'O cliente vê e pede o prato pelo telemóvel.'],
                  ['showInPos', 'Mostrar no POS', 'Os empregados podem lançar o prato na sala.'],
                ] as const).map(([key, label, detail]) => (
                  <button key={key} type="button" role="switch" aria-checked={form[key]} className="sw-row" onClick={() => set(key, !form[key])}>
                    <span>
                      <strong>{label}</strong>
                      <small>{detail}</small>
                    </span>
                    <span className="switch__track" />
                  </button>
                ))}
              </section>
            </div>
            <Preview form={form} media={product?.media ?? null} />
          </div>
        )}
      </div>
      <Toast message={toast} />
    </Shell>
  );
}

function when(iso: string) {
  const d = new Date(iso);
  const day = (t: Date) => t.toLocaleDateString('pt-PT', { timeZone: TZ });
  const time = d.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
  return day(d) === day(new Date()) ? `hoje às ${time}` : `${d.toLocaleDateString('pt-PT', { day: 'numeric', month: 'short', timeZone: TZ })} às ${time}`;
}

type SetFn = <K extends keyof FormState>(key: K, value: FormState[K]) => void;

function Field({ label, error, hint, children }: { label: string; error?: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="field">
      {label}
      {children}
      {error ? <small data-error="true">{error}</small> : hint ? <small>{hint}</small> : null}
    </label>
  );
}

function InfoSection({ form, set, errors, categories }: { form: FormState; set: SetFn; errors: Record<string, string>; categories: AdminCategory[] }) {
  return (
    <section aria-labelledby="h-info" className="panel">
      <h2 id="h-info">Informação</h2>
      <Field label="Nome" error={errors.name}>
        <input className="input" value={form.name} maxLength={80} onChange={(e) => set('name', e.target.value)} aria-invalid={!!errors.name} />
      </Field>
      <Field label="Descrição no menu" hint={`${form.description.length} de ${DESC_MAX} caracteres. Aparece no menu QR por baixo do nome.`}>
        <textarea rows={3} value={form.description} maxLength={DESC_MAX} onChange={(e) => set('description', e.target.value.slice(0, DESC_MAX))} />
      </Field>
      <div className="form-grid">
        <Field label="Categoria" error={errors.categoryId}>
          <select value={form.categoryId} onChange={(e) => set('categoryId', e.target.value)}>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </Field>
        <Field label="Código" error={errors.code} hint="Opcional. Ex.: PR-009">
          <input className="input" value={form.code} maxLength={20} onChange={(e) => set('code', e.target.value.toUpperCase())} aria-invalid={!!errors.code} />
        </Field>
        <Field label="Preparação (min)" error={errors.prepMinutes}>
          <input className="input" inputMode="numeric" value={form.prepMinutes} maxLength={3} onChange={(e) => set('prepMinutes', digits(e.target.value))} />
        </Field>
      </div>
    </section>
  );
}

function PriceSection({ form, set, errors }: { form: FormState; set: SetFn; errors: Record<string, string> }) {
  const price = toMinor(form.price);
  const rate = vatRateOf(form);
  const valid = rate >= 0 && rate <= 30;
  const net = valid ? Math.round((price * 100) / (100 + rate)) : price;
  return (
    <section aria-labelledby="h-preco" className="panel">
      <h2 id="h-preco">Preço e IVA</h2>
      <div className="form-grid">
        <Field label="Preço de venda (IVA incluído)" error={errors.price}>
          <span className="input-affix">
            <input inputMode="numeric" value={digits(form.price).replace(/\B(?=(\d{3})+(?!\d))/g, '\u202f')} onChange={(e) => set('price', digits(e.target.value).slice(0, 9))} aria-invalid={!!errors.price} />
            <span>Kz</span>
          </span>
        </Field>
        <Field label="Taxa de IVA" error={errors.vat}>
          <select value={form.vatChoice} onChange={(e) => set('vatChoice', e.target.value as FormState['vatChoice'])}>
            <option value="14">14% (taxa geral)</option>
            <option value="0">Isento</option>
            <option value="other">Outra taxa…</option>
          </select>
        </Field>
        {form.vatChoice === 'other' && (
          <Field label="Outra taxa (%)">
            <input className="input" inputMode="numeric" maxLength={2} value={form.vatOther} onChange={(e) => set('vatOther', digits(e.target.value))} />
          </Field>
        )}
      </div>
      <div className="vat-split">
        <span>Sem IVA: <strong>{kz(net)}</strong></span>
        <span>IVA: <strong>{kz(price - net)}</strong></span>
        <span>Confirme a taxa com o seu contabilista. A taxa segue para a factura certificada (AGT).</span>
      </div>
    </section>
  );
}

function OptionsSection({ form, set, errors }: { form: FormState; set: SetFn; errors: Record<string, string> }) {
  const groups = form.groups;
  const update = (i: number, g: FormState['groups'][number]) => set('groups', groups.map((x, j) => (j === i ? g : x)));
  return (
    <section aria-labelledby="h-opc" className="panel">
      <div className="panel__head">
        <div>
          <h2 id="h-opc">Opções do prato</h2>
          <span className="panel__sub">Acompanhamentos, pontos de cozedura, extras pagos…</span>
        </div>
        <button type="button" className="btn btn--sm" onClick={() => set('groups', [...groups, { name: '', required: false, max: '1', options: [{ label: '', price: '' }] }])}>
          <Icon name="plus" size={16} stroke={2.4} /> Adicionar grupo
        </button>
      </div>
      {groups.length === 0 && <p className="empty">Sem opções. O prato é pedido tal como está.</p>}
      {groups.map((g, i) => (
        <div key={i} className="group" role="group" aria-label={g.name || `Grupo ${i + 1}`}>
          <div className="group__head">
            <Field label="Nome do grupo">
              <input className="input" value={g.name} maxLength={60} placeholder="Ex.: Acompanhamento" onChange={(e) => update(i, { ...g, name: e.target.value })} />
            </Field>
            <Field label="Máximo de escolhas">
              <input className="input" inputMode="numeric" style={{ width: 120 }} value={g.max} maxLength={2} onChange={(e) => update(i, { ...g, max: digits(e.target.value) })} />
            </Field>
            <button type="button" role="switch" aria-checked={g.required} className="switch" onClick={() => update(i, { ...g, required: !g.required })}>
              <span className="switch__track" />
              Obrigatório
            </button>
            <button type="button" className="icon-btn icon-btn--sm" aria-label={`Remover grupo ${g.name || i + 1}`} onClick={() => set('groups', groups.filter((_, j) => j !== i))}>
              <Icon name="trash" size={18} />
            </button>
          </div>
          {g.options.map((o, k) => (
            <div key={k} className="group__opt">
              <input className="input" aria-label={`Opção ${k + 1}`} placeholder="Nome da opção" value={o.label} maxLength={60}
                onChange={(e) => update(i, { ...g, options: g.options.map((x, j) => (j === k ? { ...x, label: e.target.value } : x)) })} />
              <span className="input-affix">
                <input aria-label={`Acréscimo da opção ${k + 1}`} inputMode="numeric" placeholder="Incluído" value={o.price}
                  onChange={(e) => update(i, { ...g, options: g.options.map((x, j) => (j === k ? { ...x, price: digits(e.target.value).slice(0, 7) } : x)) })} />
                <span>+Kz</span>
              </span>
              <button type="button" className="icon-btn icon-btn--sm" aria-label={`Remover opção ${o.label || k + 1}`} disabled={g.options.length === 1}
                onClick={() => update(i, { ...g, options: g.options.filter((_, j) => j !== k) })}>
                <Icon name="close" size={16} />
              </button>
            </div>
          ))}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <button type="button" className="link-btn" onClick={() => update(i, { ...g, options: [...g.options, { label: '', price: '' }] })}>+ Adicionar opção</button>
            <span className="panel__sub">
              {g.required ? 'Obrigatório' : 'Opcional'} · {g.max === '1' ? 'escolher 1' : `até ${g.max || '?'}`}
            </span>
          </div>
          {errors[`g${i}`] && <small className="field" style={{ color: 'var(--danger)' }}>{errors[`g${i}`]}</small>}
        </div>
      ))}
    </section>
  );
}

const fileName = (url: string | null) => (url ? decodeURIComponent(url.split('/').pop() ?? '') : '');

function MediaSlots({ productId, media, onChange, flash }: { productId: string; media: ProductMedia; onChange: (m: ProductMedia) => void; flash: (m: string) => void }) {
  const { handleError } = useSession();
  const [busy, setBusy] = useState<MediaKind | null>(null);
  const [drag, setDrag] = useState<MediaKind | null>(null);
  const inputs = useRef<Partial<Record<MediaKind, HTMLInputElement | null>>>({});

  async function upload(kind: MediaKind, file: File | undefined) {
    if (!file) return;
    if (file.size > LIMITS[kind].bytes) {
      flash(`Ficheiro demasiado grande. Aceita-se ${LIMITS[kind].label}.`);
      return;
    }
    setBusy(kind);
    try {
      const r = await api.uploadMedia(productId, kind, file);
      onChange({ ...media, [r.slot]: r.url });
      flash(kind === 'model' ? 'Modelo 3D carregado. O AR fica disponível no menu.' : kind === 'video' ? 'Vídeo carregado.' : 'Foto carregada.');
    } catch (e) {
      flash(handleError(e) || 'Não foi possível carregar o ficheiro.');
    } finally {
      setBusy(null);
      const el = inputs.current[kind];
      if (el) el.value = '';
    }
  }

  async function remove(kind: MediaKind) {
    setBusy(kind);
    try {
      await api.removeMedia(productId, kind);
      onChange(kind === 'photo' ? { ...media, imageUrl: null } : kind === 'video' ? { ...media, videoUrl: null } : { ...media, modelGlbUrl: null, modelUsdzUrl: null });
      flash('Ficheiro removido.');
    } catch (e) {
      flash(handleError(e) || 'Não foi possível remover.');
    } finally {
      setBusy(null);
    }
  }

  const slots: Array<{ kind: MediaKind; title: string; icon: IconName; has: boolean; badge: string; detail: string; art: ReactNode; cta: string }> = [
    {
      kind: 'model', title: 'Modelo 3D (AR)', icon: 'cube', has: !!(media.modelGlbUrl || media.modelUsdzUrl), badge: media.modelGlbUrl ? 'AR pronto' : 'Só iPhone',
      detail: media.modelGlbUrl || media.modelUsdzUrl
        ? [media.modelGlbUrl && `${fileName(media.modelGlbUrl)} (Android e web)`, media.modelUsdzUrl ? `${fileName(media.modelUsdzUrl)} (iPhone)` : 'Sem USDZ: no iPhone abre o visualizador 3D'].filter(Boolean).join(' · ')
        : `Ainda sem modelo. ${LIMITS.model.label}.`,
      art: null, cta: media.modelGlbUrl ? 'Substituir ou juntar USDZ' : 'Carregar modelo',
    },
    {
      kind: 'video', title: 'Vídeo de demonstração', icon: 'video', has: !!media.videoUrl, badge: 'Publicado',
      detail: media.videoUrl ? fileName(media.videoUrl) : `Ainda sem vídeo. ${LIMITS.video.label}.`,
      art: media.videoUrl ? <video src={media.videoUrl} muted loop playsInline preload="metadata" aria-label="Vídeo do prato" /> : null, cta: media.videoUrl ? 'Substituir vídeo' : 'Carregar vídeo',
    },
    {
      kind: 'photo', title: 'Foto ou ilustração', icon: 'photo', has: !!media.imageUrl, badge: 'Publicada',
      detail: media.imageUrl ? `${fileName(media.imageUrl)} · usada na lista e no POS` : `Ainda sem foto. ${LIMITS.photo.label}.`,
      art: media.imageUrl ? <img src={media.imageUrl} alt="Foto do prato" /> : null, cta: media.imageUrl ? 'Substituir foto' : 'Carregar foto',
    },
  ];

  const dropHandlers = (kind: MediaKind) => ({
    onDragOver: (e: DragEvent) => {
      e.preventDefault();
      setDrag(kind);
    },
    onDragLeave: () => setDrag(null),
    onDrop: (e: DragEvent) => {
      e.preventDefault();
      setDrag(null);
      void upload(kind, e.dataTransfer.files[0]);
    },
  });

  return (
    <div className="media-grid">
      {slots.map((s) => (
        <div key={s.kind} className="media-slot" data-empty={!s.has} data-drag={drag === s.kind} {...dropHandlers(s.kind)}>
          <div className="media-slot__art">
            {s.art}
            {!s.art && <Icon name={s.icon} size={38} stroke={1.4} />}
            {!s.art && <span>{busy === s.kind ? 'A carregar…' : s.has ? 'Ficheiro carregado' : 'Arraste o ficheiro para aqui'}</span>}
            {s.has && <span className="media-slot__badge">{s.badge}</span>}
          </div>
          <div className="media-slot__body">
            <strong>{s.title}</strong>
            <span>{s.detail}</span>
          </div>
          <div className="media-slot__actions">
            <input ref={(el) => { inputs.current[s.kind] = el; }} type="file" accept={LIMITS[s.kind].accept} className="sr-only" tabIndex={-1} aria-hidden="true"
              onChange={(e) => void upload(s.kind, e.target.files?.[0])} />
            <button type="button" className="btn btn--sm" disabled={busy !== null} onClick={() => inputs.current[s.kind]?.click()}>
              <Icon name="upload" size={16} /> {busy === s.kind ? 'A carregar…' : s.cta}
            </button>
            {s.has && (
              <button type="button" className="btn btn--sm" style={{ flex: '0 0 auto' }} disabled={busy !== null} onClick={() => void remove(s.kind)} aria-label={`Remover ${s.title.toLowerCase()}`}>
                <Icon name="trash" size={16} />
              </button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function Preview({ form, media }: { form: FormState; media: ProductMedia | null }) {
  const price = toMinor(form.price);
  const firstRequired = useMemo(() => form.groups.find((g) => g.required && g.options.some((o) => o.label.trim())), [form.groups]);
  const has3d = !!(media?.modelGlbUrl || media?.modelUsdzUrl);
  return (
    <aside aria-labelledby="h-prev" className="preview">
      <h2 id="h-prev" style={{ margin: 0, fontSize: 16, fontWeight: 800 }}>Como o cliente vê no menu QR</h2>
      <div className="phone" aria-hidden={!form.showInMenu}>
        <div className="phone__art">
          {media?.imageUrl ? <img src={media.imageUrl} alt="" /> : <Icon name={has3d ? 'cube' : 'dish'} size={72} stroke={1.2} />}
          {has3d && (
            <span className="phone__ar">
              <Icon name="ar" size={16} stroke={2} /> Ver na minha mesa
            </span>
          )}
        </div>
        <div className="phone__body">
          <div className="phone__title">
            <strong>{form.name.trim() || 'Nome do produto'}</strong>
            <strong>{kz(price)}</strong>
          </div>
          {form.description.trim() && <p>{form.description}</p>}
          {form.allergens.length > 0 && <span className="phone__allergens">Contém: {form.allergens.join(', ')}</span>}
          {firstRequired && (
            <>
              <span className="phone__label">{firstRequired.name}</span>
              <div className="phone__opts">
                {firstRequired.options.filter((o) => o.label.trim()).map((o, i) => <span key={i}>{o.label}{o.price ? ` (+${kz(toMinor(o.price))})` : ''}</span>)}
              </div>
            </>
          )}
          <span className="phone__cta" data-off={!form.available}>{form.available ? `Adicionar · ${kz(price)}` : 'Esgotado'}</span>
        </div>
      </div>
      <p className="panel__sub" style={{ margin: 0 }}>
        {form.showInMenu ? 'A pré-visualização usa a marca e o modelo de menu escolhidos pelo restaurante.' : 'Este produto está escondido no menu QR: o cliente não o vê.'}
      </p>
    </aside>
  );
}
