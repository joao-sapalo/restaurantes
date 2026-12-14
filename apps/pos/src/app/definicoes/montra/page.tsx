'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { SettingsFrame } from '../../../components/SettingsFrame';
import { Toast } from '../../../components/Shell';
import { api, canManage, type SceneMove, type Showcase, type ShowcaseScene, type ShowcaseTheme } from '../../../lib/api';
import { useSession } from '../../../lib/session';

const THEMES: Array<[ShowcaseTheme, string]> = [['NONE', 'Sem tema'], ['NATAL', 'Natal'], ['REVEILLON', 'Réveillon'], ['FESTAS', 'Natal e Réveillon']];
const THEME_HINT: Record<ShowcaseTheme, string> = {
  NONE: 'Só fotos e texto, sem partículas.',
  NATAL: 'Neve e brilho dourado a cair sobre as fotos.',
  REVEILLON: 'Brilho dourado e, na última cena, o ano novo com contagem decrescente e fogo de artifício.',
  FESTAS: 'Neve e brilho dourado e, na última cena, o ano novo com contagem decrescente e fogo de artifício.',
};
const MOVES: Array<[SceneMove, string]> = [['in', 'Atravessar a foto'], ['left', 'Deslizar da esquerda'], ['right', 'Deslizar da direita'], ['up', 'Subir de baixo']];
const MAX_SCENES = 10;
const MAX_EVENTS = 6;
const same = (a: Showcase, b: Showcase) => JSON.stringify(a) === JSON.stringify(b);
/** Campos de texto opcionais: vazio = null (como a API guarda) */
const opt = (v: string) => (v.trim() ? v : null);

/**
 * Montra imersiva: a página de apresentação do restaurante, na raiz do endereço do menu.
 * O dono escolhe as fotos das cenas, os textos, o tema das festas, as datas com preço e o WhatsApp das reservas.
 * O anel 3D usa sozinho os pratos do menu que têm foto.
 */
export default function MontraPage() {
  const { session, handleError } = useSession();
  const [saved, setSaved] = useState<Showcase | null>(null);
  const [form, setForm] = useState<Showcase | null>(null);
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const addRef = useRef<HTMLInputElement>(null);

  const flash = useCallback((m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 3500);
  }, []);

  const load = useCallback(async () => {
    try {
      const r = await api.showcase();
      setSaved(r.showcase);
      setForm(r.showcase);
      setUrl(r.url);
      setError(null);
    } catch (e) {
      setError(handleError(e) || null);
    }
  }, [handleError]);

  useEffect(() => {
    if (session && canManage(session.staff.role)) void load();
  }, [session, load]);

  const dirty = !!(saved && form && !same(form, saved));
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  const set = <K extends keyof Showcase>(k: K, v: Showcase[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));
  const setScene = (id: string, patch: Partial<ShowcaseScene>) =>
    setForm((f) => (f ? { ...f, scenes: f.scenes.map((s) => (s.id === id ? { ...s, ...patch } : s)) } : f));
  const moveScene = (i: number, d: -1 | 1) =>
    setForm((f) => {
      if (!f) return f;
      const scenes = [...f.scenes];
      [scenes[i], scenes[i + d]] = [scenes[i + d], scenes[i]];
      return { ...f, scenes };
    });

  async function upload(file: File | undefined, target: string | 'new') {
    if (!file) return;
    setUploading(target);
    setError(null);
    try {
      const { imageUrl } = await api.uploadShowcasePhoto(file);
      if (target === 'new') {
        setForm((f) => {
          if (!f) return f;
          const n = f.scenes.length;
          const scene: ShowcaseScene = {
            id: crypto.randomUUID(), imageUrl, label: n === 0 ? 'Chegada' : `Cena ${n + 1}`, kicker: null, title: '', body: null,
            // alterna a entrada da câmara e o lado do cartão, para a viagem não se repetir
            move: (['in', 'right', 'in', 'up', 'left'] as const)[n % 5], side: n % 2 ? 'l' : 'r', cta: null, lines: [],
          };
          return { ...f, scenes: [...f.scenes, scene] };
        });
      } else setScene(target, { imageUrl });
    } catch (e) {
      setError(handleError(e) || null);
    } finally {
      setUploading(null);
    }
  }

  async function save() {
    if (!form || !dirty) return;
    const untitled = form.scenes.findIndex((s) => s.title.trim().length < 2);
    if (untitled >= 0) {
      setError(`A cena ${untitled + 1} precisa de um título.`);
      document.getElementById(`scene-${form.scenes[untitled].id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    setBusy(true);
    try {
      const r = await api.saveShowcase(form);
      await load();
      flash(r.enabled ? 'Montra publicada. Pode demorar até 1 minuto a aparecer.' : 'Rascunho guardado. A montra ainda não está publicada.');
    } catch (e) {
      setError(handleError(e) || null);
    } finally {
      setBusy(false);
    }
  }

  const live = saved?.enabled;
  const subtitle = !saved ? 'A carregar…' : dirty ? <span className="dirty">Tem alterações por guardar</span> : live ? 'Publicada · visível no endereço do restaurante' : 'Rascunho · ainda não está visível';

  return (
    <SettingsFrame
      section="montra"
      subtitle={subtitle}
      actions={
        <>
          {live && url ? <a className="btn" href={url} target="_blank" rel="noopener">Abrir a montra</a> : null}
          <button type="button" className="btn" disabled={!dirty || busy} onClick={() => saved && setForm(saved)}>Descartar</button>
          <button type="button" className="btn btn--primary" disabled={!dirty || busy} onClick={save}>Guardar</button>
        </>
      }
    >
      {!form ? (
        <div className="settings__main">{error ? <div className="alert alert--error" role="alert">{error}</div> : <div className="skeleton" />}</div>
      ) : (
        <>
          <div className="settings__main">
            {error && <div className="alert alert--error" role="alert">{error}</div>}

            <section className="panel" aria-labelledby="h-pub">
              <div className="panel__head">
                <div>
                  <h2 id="h-pub">Publicação</h2>
                  <span className="panel__sub">Página de apresentação na raiz do endereço do menu, com as fotos em viagem 3D e reservas pelo WhatsApp.</span>
                </div>
                <button type="button" role="switch" className="switch" aria-checked={form.enabled} onClick={() => set('enabled', !form.enabled)}>
                  <span className="switch__track" />
                  {form.enabled ? 'Publicada' : 'Rascunho'}
                </button>
              </div>
              <div className="field">
                Tema
                <div className="segmented" role="radiogroup" aria-label="Tema">
                  {THEMES.map(([v, l]) => (
                    <button key={v} type="button" role="radio" className="segmented__btn" aria-checked={form.theme === v} onClick={() => set('theme', v)}>{l}</button>
                  ))}
                </div>
                <small>{THEME_HINT[form.theme]}</small>
              </div>
              <div className="form-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
                <label className="field">
                  WhatsApp das reservas
                  <input className="input" inputMode="numeric" placeholder="244923000000" maxLength={15} value={form.whatsapp ?? ''}
                    onChange={(e) => set('whatsapp', opt(e.target.value.replace(/\D/g, '')))} />
                  <small>Com o indicativo do país, só algarismos.</small>
                </label>
                <label className="field">
                  Horário (texto do rodapé)
                  <input className="input" maxLength={80} placeholder="Todos os dias, das 12h às 23h" value={form.hours ?? ''} onChange={(e) => set('hours', opt(e.target.value))} />
                </label>
              </div>
              <div className="addr">
                <span>Endereço da montra</span>
                <strong>{url.replace(/^https?:\/\//, '')}</strong>
              </div>
            </section>

            <section className="panel" aria-labelledby="h-cenas">
              <div className="panel__head">
                <div>
                  <h2 id="h-cenas">Cenas</h2>
                  <span className="panel__sub">Uma foto por cena, de 2 a {MAX_SCENES}. Ao rolar, a câmara viaja de uma para a outra. Fotos largas (horizontais) e com até 5 MB.</span>
                </div>
                <input ref={addRef} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" id="scene-add" onChange={(e) => { void upload(e.target.files?.[0], 'new'); e.target.value = ''; }} />
                <label htmlFor="scene-add" className="btn btn--sm" role="button" tabIndex={0} aria-disabled={form.scenes.length >= MAX_SCENES || !!uploading}
                  style={form.scenes.length >= MAX_SCENES ? { pointerEvents: 'none', opacity: 0.5 } : undefined}
                  onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && addRef.current?.click()}>
                  {uploading === 'new' ? 'A carregar…' : 'Adicionar cena'}
                </label>
              </div>
              {form.scenes.length === 0 ? (
                <p className="empty" style={{ margin: 0 }}>Ainda sem cenas. Comece pela foto de chegada: a fachada, a esplanada ou a sala.</p>
              ) : (
                <ol className="scenes">
                  {form.scenes.map((s, i) => (
                    <li key={s.id} id={`scene-${s.id}`} className="scene-row">
                      <div className="scene-row__art">
                        <img src={s.imageUrl} alt="" />
                        <span className="scene-row__n">{i === 0 ? 'Abertura' : String(i + 1).padStart(2, '0')}</span>
                        <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" id={`ph-${s.id}`} onChange={(e) => { void upload(e.target.files?.[0], s.id); e.target.value = ''; }} />
                        <label htmlFor={`ph-${s.id}`} className="scene-row__swap" role="button" tabIndex={0}>{uploading === s.id ? 'A carregar…' : 'Trocar foto'}</label>
                      </div>
                      <div className="scene-row__fields">
                        <div className="form-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
                          <label className="field">
                            {i === 0 ? 'Título de abertura (em grande)' : 'Título'}
                            <input className="input" maxLength={80} value={s.title} onChange={(e) => setScene(s.id, { title: e.target.value })} placeholder={i === 0 ? 'Jantar com o mar aos pés.' : 'A ceia, à mesa comprida.'} />
                          </label>
                          <label className="field">
                            Linha pequena por cima
                            <input className="input" maxLength={40} value={s.kicker ?? ''} onChange={(e) => setScene(s.id, { kicker: opt(e.target.value) })} placeholder={i === 0 ? 'Ilha de Luanda' : '24 de Dezembro'} />
                          </label>
                        </div>
                        <label className="field">
                          Texto
                          <textarea rows={2} maxLength={280} value={s.body ?? ''} onChange={(e) => setScene(s.id, { body: opt(e.target.value) })} />
                        </label>
                        {i > 0 && (
                          <div className="lines">
                            {s.lines.map((l, j) => (
                              <div key={j} className="lines__row">
                                <input className="input" aria-label="Linha de preço: descrição" maxLength={40} placeholder="Menu de Natal, 4 tempos" value={l.label}
                                  onChange={(e) => setScene(s.id, { lines: s.lines.map((x, k) => (k === j ? { ...x, label: e.target.value } : x)) })} />
                                <input className="input" aria-label="Linha de preço: valor" maxLength={20} placeholder="45 000 Kz" value={l.value}
                                  onChange={(e) => setScene(s.id, { lines: s.lines.map((x, k) => (k === j ? { ...x, value: e.target.value } : x)) })} />
                                <button type="button" className="link-btn" onClick={() => setScene(s.id, { lines: s.lines.filter((_, k) => k !== j) })}>Tirar</button>
                              </div>
                            ))}
                            {s.lines.length < 3 && (
                              <button type="button" className="link-btn" onClick={() => setScene(s.id, { lines: [...s.lines, { label: '', value: '' }] })}>+ Linha de preço</button>
                            )}
                          </div>
                        )}
                        <div className="form-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
                          <label className="field">
                            Nome no trilho
                            <input className="input" maxLength={24} value={s.label} onChange={(e) => setScene(s.id, { label: e.target.value })} />
                          </label>
                          {i > 0 && (
                            <label className="field">
                              Entrada da câmara
                              <select value={s.move} onChange={(e) => setScene(s.id, { move: e.target.value as SceneMove })}>
                                {MOVES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                              </select>
                            </label>
                          )}
                          {i > 0 && (
                            <label className="field">
                              Cartão
                              <select value={s.side} onChange={(e) => setScene(s.id, { side: e.target.value as 'l' | 'r' })}>
                                <option value="l">À esquerda</option>
                                <option value="r">À direita</option>
                              </select>
                            </label>
                          )}
                          <label className="field">
                            Botão de reserva
                            <input className="input" maxLength={40} value={s.cta ?? ''} onChange={(e) => setScene(s.id, { cta: opt(e.target.value) })} placeholder="Ceia de Natal (24/12)" />
                          </label>
                        </div>
                        <div className="scene-row__tools">
                          <button type="button" className="link-btn" disabled={i === 0} onClick={() => moveScene(i, -1)}>Subir</button>
                          <button type="button" className="link-btn" disabled={i === form.scenes.length - 1} onClick={() => moveScene(i, 1)}>Descer</button>
                          <button type="button" className="link-btn link-btn--danger" onClick={() => set('scenes', form.scenes.filter((x) => x.id !== s.id))}>Apagar cena</button>
                        </div>
                      </div>
                    </li>
                  ))}
                </ol>
              )}
            </section>

            <section className="panel" aria-labelledby="h-datas">
              <div className="panel__head">
                <div>
                  <h2 id="h-datas">Datas e preços</h2>
                  <span className="panel__sub">Noites especiais com preço, cada uma com o seu botão de reserva. Opcional.</span>
                </div>
                <button type="button" className="btn btn--sm" disabled={form.events.length >= MAX_EVENTS}
                  onClick={() => set('events', [...form.events, { date: '', name: '', price: null, body: null }])}>Adicionar data</button>
              </div>
              {form.events.map((ev, j) => {
                const put = (patch: Partial<typeof ev>) => set('events', form.events.map((x, k) => (k === j ? { ...x, ...patch } : x)));
                return (
                  <div key={j} className="event-row">
                    <div className="form-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))' }}>
                      <label className="field">Data<input className="input" maxLength={30} placeholder="24 de Dezembro" value={ev.date} onChange={(e) => put({ date: e.target.value })} /></label>
                      <label className="field">Nome<input className="input" maxLength={40} placeholder="Ceia de Natal" value={ev.name} onChange={(e) => put({ name: e.target.value })} /></label>
                      <label className="field">Preço<input className="input" maxLength={30} placeholder="45 000 Kz" value={ev.price ?? ''} onChange={(e) => put({ price: opt(e.target.value) })} /></label>
                    </div>
                    <label className="field">Descrição<input className="input" maxLength={160} value={ev.body ?? ''} onChange={(e) => put({ body: opt(e.target.value) })} /></label>
                    <button type="button" className="link-btn link-btn--danger" onClick={() => set('events', form.events.filter((_, k) => k !== j))}>Apagar data</button>
                  </div>
                );
              })}
            </section>
          </div>

          <aside className="settings__aside" aria-labelledby="h-viagem">
            <h2 id="h-viagem" style={{ margin: 0, fontSize: 13, fontWeight: 800, color: 'var(--muted)' }}>A viagem</h2>
            {form.scenes.length ? (
              <ol className="storyboard">
                {form.scenes.map((s, i) => (
                  <li key={s.id}>
                    <img src={s.imageUrl} alt="" />
                    <span><strong>{s.label || `Cena ${i + 1}`}</strong>{i === 0 ? 'abertura' : MOVES.find((m) => m[0] === s.move)?.[1].toLowerCase()}</span>
                  </li>
                ))}
              </ol>
            ) : (
              <span className="muted" style={{ fontSize: 13 }}>As cenas aparecem aqui pela ordem da viagem.</span>
            )}
            <span className="muted" style={{ fontSize: 12 }}>
              Depois das cenas, o anel 3D mostra os pratos do menu que têm foto. A seguir vêm as datas, o formulário de reserva e o rodapé com a morada (das definições do restaurante).
            </span>
          </aside>
        </>
      )}
      <Toast message={toast} />
    </SettingsFrame>
  );
}
