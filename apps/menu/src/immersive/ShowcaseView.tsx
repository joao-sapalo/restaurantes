'use client';
import { useEffect, useRef, type CSSProperties } from 'react';
import { kz } from '@mesaviva/menu-core';
import { mountImmersive } from './engine';
import './immersive.css';

export type Theme = 'NONE' | 'NATAL' | 'REVEILLON' | 'FESTAS';
export interface ShowcaseScene {
  id: string; imageUrl: string; label: string; kicker: string | null; title: string; body: string | null;
  move: 'in' | 'left' | 'right' | 'up'; side: 'l' | 'r'; cta: string | null; lines: Array<{ label: string; value: string }>;
}
export interface ShowcaseData {
  name: string; logoUrl: string | null; address: string | null; theme: Theme; whatsapp: string | null; hours: string | null;
  scenes: ShowcaseScene[];
  events: Array<{ date: string; name: string; price: string | null; body: string | null }>;
  dishes: Array<{ id: string; name: string; description: string; price: number; imageUrl: string; category: string }>;
}

const THEME_LABEL: Record<Theme, string | null> = { NONE: null, NATAL: 'Natal', REVEILLON: 'Réveillon', FESTAS: 'Natal e Réveillon' };
const FONTS = 'https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,500;0,600;1,500&family=Inter:wght@400;500;600&display=swap';
/** Paleta da montra: noite e dourado, para as fotos brilharem (o bordeaux só nas festas) */
const PALETTE = { '--bg': '#130a0a', '--ink': '#f6ecdc', '--accent': '#dcb86c', '--accent-deep': '#6e4f1c', '--glass': 'rgba(24, 10, 12, .5)' };

/** Ano Novo seguinte, à meia-noite de Luanda (até dia 6 de Janeiro mostra "Feliz <ano>!"). */
function newYear() {
  const now = new Date(Date.now() + 3600_000);
  const y = now.getUTCFullYear();
  const year = now.getUTCMonth() === 0 && now.getUTCDate() <= 6 ? y : y + 1;
  return { year, at: `${year}-01-01T00:00:00+01:00` };
}

const pad = (n: number) => String(n).padStart(2, '0');
/** Deslocações suaves da câmara dentro de cada foto, alternadas */
const DRIFT = ['0,-1.5', '-1.5,0', '1,-1', '0,0', '-1,0', '0,-1.2'];

/**
 * A montra imersiva do restaurante: viagem de câmara entre as fotos das cenas, o anel 3D com os pratos
 * do menu, as datas e preços e a reserva por WhatsApp. Renderiza no servidor (para a pesquisa no Google)
 * e o motor anima no browser.
 */
export function ShowcaseView({ data }: { data: ShowcaseData }) {
  const root = useRef<HTMLDivElement>(null);
  const festive = data.theme === 'REVEILLON' || data.theme === 'FESTAS';
  const particles = data.theme === 'NATAL' || data.theme === 'FESTAS' ? 'snow,gold' : data.theme === 'REVEILLON' ? 'gold' : 'none';
  const ny = newYear();

  useEffect(() => {
    if (!root.current) return;
    return mountImmersive(root.current, { whatsapp: data.whatsapp, sceneVh: 150, particles });
  }, [data.whatsapp, particles]);

  const [first, ...rest] = data.scenes;
  const dishes = data.dishes.length >= 3 ? data.dishes : [];
  const choices = [...new Set([
    ...data.scenes.map((s) => s.cta).filter((v): v is string => !!v),
    ...data.events.map((e) => `${e.name} (${e.date})`),
    'Mesa para jantar', 'Outro pedido',
  ])];
  const label = THEME_LABEL[data.theme];
  const polaroidAt = new Map<number, ShowcaseData['dishes'][number]>();
  if (dishes[0]) polaroidAt.set(2, dishes[0]);
  if (dishes[1]) polaroidAt.set(4, dishes[1]);

  return (
    <div className="im" ref={root} style={PALETTE as CSSProperties}>
      {/* React 19 põe estas folhas no <head> */}
      <link rel="preconnect" href="https://fonts.googleapis.com" />
      <link rel="stylesheet" href={FONTS} precedence="default" />
      <div className="loader"><span>a preparar a mesa…</span></div>
      <header className="nav">
        <a className="brand" href="#">
          {data.logoUrl ? <img src={data.logoUrl} alt="" className="brand-logo" /> : null}
          {data.name}{label ? <small>{label}</small> : null}
        </a>
        <nav>
          {dishes.length ? <a href="#colecao">Menu</a> : null}
          {data.events.length ? <a href="#eventos">Datas</a> : null}
          <a href="#pedido">Reservar</a>
        </nav>
        <a className="btn small" href="#pedido">Reservar mesa</a>
      </header>

      <main>
        <div className="journey">
          <div className="stage">
            {first ? (
              <section className="scene" data-img={first.imageUrl} data-label={first.label} data-particles={particles === 'none' ? 'gold' : particles} data-drift={DRIFT[0]}>
                <div className="fx">
                  <div className="giant" style={{ top: '16%' }} data-at data-fly data-in="-1">{data.name}</div>
                  <div className="hero-copy" data-at data-in="-1" data-out="0.45">
                    {first.kicker ? <span className="eyebrow">{first.kicker}</span> : null}
                    <h1>{first.title}</h1>
                    {first.body ? <p>{first.body}</p> : null}
                    <div className="btns">
                      <a className="btn" href="#pedido" data-prefill={first.cta ?? undefined}>Reservar mesa</a>
                      {dishes.length ? <a className="btn ghost" href="#colecao">Ver o menu</a> : null}
                    </div>
                  </div>
                  <div className="hint" data-at data-in="-1" data-out="0.2" data-from="none">Role para entrar</div>
                </div>
              </section>
            ) : null}
            {rest.map((s, k) => {
              const i = k + 1, last = i === data.scenes.length - 1;
              const dish = polaroidAt.get(i);
              const fireworks = last && festive;
              return (
                <section key={s.id} className="scene" data-img={s.imageUrl} data-label={s.label} data-move={s.move}
                  data-particles={particles} data-drift={DRIFT[i % DRIFT.length]} {...(fireworks ? { 'data-fireworks': '' } : {})}>
                  <div className="fx">
                    {fireworks ? (
                      <>
                        <div className="giant outline" style={{ top: '10%' }} data-at data-from="depth" data-in="-0.1">{ny.year}</div>
                        <div className={`count ${s.side === 'l' ? 'r' : ''}`} data-at data-from="up" data-in="0" data-countdown={ny.at} data-done={`Feliz ${ny.year}!`} />
                      </>
                    ) : null}
                    {dish && !fireworks ? (
                      <figure className="polaroid" style={s.side === 'l' ? { right: '9%', top: '15%' } : { left: '7%', top: '14%' }}
                        data-at data-from="depth" data-r={s.side === 'l' ? '6' : '-6'} data-depth="1.5" data-in="0.03">
                        <img src={dish.imageUrl} alt={dish.name} loading="lazy" />{dish.name}
                      </figure>
                    ) : null}
                    <div className={`card ${s.side}`} data-at data-from={s.side === 'l' ? 'left' : 'right'} data-in={fireworks ? '0.08' : '0'}>
                      <span className="num">{pad(i)} · {s.kicker ?? s.label}</span>
                      <h2>{s.title}</h2>
                      {s.body ? <p>{s.body}</p> : null}
                      {s.lines.length ? <ul>{s.lines.map((l, j) => <li key={j}>{l.label}<b>{l.value}</b></li>)}</ul> : null}
                      {s.cta ? <a className="btn" href="#pedido" data-prefill={s.cta}>{s.cta}</a> : null}
                    </div>
                  </div>
                </section>
              );
            })}
          </div>
        </div>

        {dishes.length ? (
          <section className="ring" id="colecao">
            <div className="ring-stage">
              <div className="ring-bg" />
              <div className="ring-head"><span className="eyebrow">O nosso menu</span><h2>Escolha em volta</h2></div>
              <div className="ring-wheel">
                {dishes.map((d) => (
                  <figure key={d.id} className="ring-card" data-desc={d.description || `${d.category} · ${kz(d.price)}`} data-prefill="Mesa para jantar">
                    <img src={d.imageUrl} alt={d.name} loading="lazy" />
                    <figcaption><small>{d.category} · {kz(d.price)}</small>{d.name}</figcaption>
                  </figure>
                ))}
              </div>
              <p className="ring-caption" />
            </div>
          </section>
        ) : null}

        {data.events.length ? (
          <section className={`sec${festive || data.theme === 'NATAL' ? ' wine' : ''}`} id="eventos">
            <div className="wrap">
              <div className="sec-head reveal"><span className="eyebrow">Datas</span><h2>Noites para marcar já</h2><p>Os lugares são limitados e confirmados por ordem de reserva.</p></div>
              <div className="prices">
                {data.events.map((e, j) => (
                  <article key={j} className="price reveal">
                    <small>{e.date}</small><h3>{e.name}</h3>{e.price ? <b>{e.price}</b> : null}{e.body ? <p>{e.body}</p> : null}
                    <a className="btn small" href="#pedido" data-prefill={`${e.name} (${e.date})`}>Reservar</a>
                  </article>
                ))}
              </div>
            </div>
          </section>
        ) : null}

        <section className="sec" id="pedido">
          <div className="wrap">
            <div className="sec-head reveal"><span className="eyebrow">Reservas</span><h2>Reserve a sua mesa</h2><p>O pedido segue pelo WhatsApp e respondemos a confirmar.</p></div>
            <form className="form reveal" data-whatsapp={`Olá ${data.name}! Gostaria de reservar:`}>
              <label><span>Nome</span><input name="nome" autoComplete="name" required /></label>
              <label><span>Reserva</span>
                <select name="pedido" required defaultValue="">
                  <option value="">Escolher…</option>
                  {choices.map((c) => <option key={c}>{c}</option>)}
                </select>
              </label>
              <label><span>Data</span><input name="data" type="date" /></label>
              <label><span>Pessoas</span><input name="pessoas" type="number" min={1} max={200} inputMode="numeric" /></label>
              <label className="full"><span>Mensagem</span><textarea name="mensagem" placeholder="Alergias, aniversário, uma mesa especial…" /></label>
              <div className="actions"><button className="btn" type="submit">Enviar por WhatsApp</button></div>
            </form>
          </div>
        </section>
      </main>

      <footer className="foot">
        <div className="cols">
          {data.address ? <div><h4>Morada</h4>{data.address}</div> : null}
          {data.hours ? <div><h4>Horário</h4>{data.hours}</div> : null}
          {data.whatsapp ? <div><h4>Reservas</h4><a href={`https://wa.me/${data.whatsapp}`} target="_blank" rel="noopener">WhatsApp +{data.whatsapp}</a></div> : null}
        </div>
        <div className="giant name">{data.name}</div>
        <p className="legal">© {new Date().getFullYear()} {data.name}</p>
      </footer>
    </div>
  );
}
