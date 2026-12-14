/**
 * Motor imersivo (sem bibliotecas): viagem de câmara entre fotos, cartões, etiquetas, polaroids,
 * letras gigantes, partículas, fogo de artifício, anel 3D, contagem decrescente e reserva por WhatsApp.
 * Trabalha só dentro de `root` (.im) e devolve uma função que desfaz tudo (para o React).
 * Marcação e atributos: ver frontend/COMO_USAR_NO_MEU_SITE.md.
 */
export interface ImmersiveConfig {
  whatsapp?: string | null; sceneVh?: number; particles?: string; gold?: string;
  petals?: string[]; fireworks?: string[];
}

export function mountImmersive(root: HTMLElement, cfg: ImmersiveConfig = {}): () => void {
  const C = {
    whatsapp: '', sceneVh: 150, particles: 'gold', gold: '#f3d27a',
    petals: ['#a5102f', '#c92a4a', '#f1c4c9', '#ffffff'], fireworks: ['#ffd98a', '#fff4d6', '#e8b04a'],
    ...Object.fromEntries(Object.entries(cfg).filter(([, v]) => v != null)),
  } as Required<ImmersiveConfig>;
  const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches || /[?&]static\b/.test(location.search);
  const mobile = matchMedia('(max-width: 760px)').matches || matchMedia('(pointer: coarse)').matches;
  const off: Array<() => void> = [];
  const on = <K extends keyof WindowEventMap>(t: Window | Document | HTMLElement, ev: K | string, fn: (e: never) => void, opts?: AddEventListenerOptions) => {
    t.addEventListener(ev, fn as EventListener, opts);
    off.push(() => t.removeEventListener(ev, fn as EventListener, opts));
  };
  if (reduce) root.classList.add('im-static');

  // ---------- cenas ----------
  const journey = root.querySelector<HTMLElement>('.journey');
  const stage = journey?.querySelector<HTMLElement>('.stage') ?? null;
  type Item = { n: HTMLElement; from: string; a: number; b: number; r: number; depth: number; fly: boolean };
  type Scene = { el: HTMLElement; photo: HTMLElement; i: number; move: string; label: string; particles: string; fireworks: boolean; dx: number; dy: number; items: Item[] };
  const scenes: Scene[] = stage ? [...stage.querySelectorAll<HTMLElement>('.scene')].map((el, i) => {
    let photo = el.querySelector<HTMLElement>(':scope > .photo');
    if (!photo) {
      photo = document.createElement('div');
      photo.className = 'photo';
      const shade = document.createElement('div');
      shade.className = 'shade';
      el.prepend(photo, shade);
    }
    photo.style.backgroundImage = `url("${el.dataset.img}")`;
    if (el.dataset.focus) photo.style.backgroundPosition = el.dataset.focus;
    const [dx, dy] = (el.dataset.drift || '0,0').split(',').map(Number);
    return {
      el, photo, i, move: el.dataset.move || 'in', label: el.dataset.label || `Cena ${i + 1}`,
      particles: el.dataset.particles || C.particles, fireworks: el.hasAttribute('data-fireworks'), dx: dx || 0, dy: dy || 0,
      items: [...el.querySelectorAll<HTMLElement>('[data-at]')].map((n) => ({
        n, from: n.dataset.from || 'up', a: Number(n.dataset.in ?? -0.12), b: Number(n.dataset.out ?? 0.64),
        r: Number(n.dataset.r || 0), depth: Number(n.dataset.depth || 0), fly: n.hasAttribute('data-fly'),
      })),
    };
  }) : [];

  // ---------- carregamento ----------
  const done = () => root.classList.add('loaded');
  if (scenes[0]) {
    const img = new Image();
    img.onload = img.onerror = done;
    img.src = scenes[0].el.dataset.img || '';
    const t = setTimeout(done, 3000);
    off.push(() => clearTimeout(t));
  } else done();

  // ---------- medidas ----------
  let L = 1, jTop = 0, jEnd = 0, vh = innerHeight;

  // ---------- trilho de capítulos ----------
  let rail: HTMLElement | null = null;
  if (scenes.length > 1 && !reduce) {
    rail = document.createElement('nav');
    rail.className = 'rail';
    rail.setAttribute('aria-label', 'Capítulos');
    scenes.forEach((s, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', s.label);
      const span = document.createElement('span');
      span.textContent = s.label;
      b.append(span, document.createElement('i'));
      b.addEventListener('click', () => scrollTo({ top: jTop + (i + (i ? 0.25 : 0)) * L, behavior: 'smooth' }));
      rail!.append(b);
    });
    root.append(rail);
    off.push(() => rail!.remove());
  }

  // ---------- rato ----------
  let mx = 0, my = 0, tx = 0, ty = 0;
  if (!mobile) on(window, 'pointermove', (e: PointerEvent) => { tx = (e.clientX / innerWidth) * 2 - 1; ty = (e.clientY / innerHeight) * 2 - 1; }, { passive: true });

  const ease = (t: number) => 1 - (1 - t) ** 3;
  function paintScene(s: Scene, p: number, last: boolean) {
    const visible = p > -0.46 && p < 1;
    s.el.classList.toggle('on', visible);
    if (!visible) return;
    const enter = ease(clamp((p + 0.45) / 0.45));
    const leave = last ? 0 : clamp((p - 0.55) / 0.45);
    const nextIn = !last && scenes[s.i + 1].move === 'in';
    let t = '', o = 1, ph = '';
    if (p < 0) {
      if (s.move === 'in') ph = `scale(${1.14 - 0.14 * enter})`;
      else {
        const k = 1 - enter;
        t = s.move === 'left' ? `translateX(${-k * 100}%)` : s.move === 'right' ? `translateX(${k * 100}%)` : `translateY(${k * 100}%)`;
      }
    }
    if (leave > 0) {
      if (nextIn) { const e = leave ** 1.4; ph = `scale(${1 + e * 0.9})`; o = 1 - clamp((leave - 0.25) / 0.75); }
      else {
        const nm = scenes[s.i + 1].move, e = ease(leave) * 30;
        t = nm === 'left' ? `translateX(${e}%)` : nm === 'right' ? `translateX(${-e}%)` : `translateY(${-e}%)`;
        o = 1 - leave * 0.5;
      }
    }
    const d = clamp(p + 0.45);
    s.photo.style.transform = `translate(${s.dx * d}%, ${s.dy * d}%) ${ph || 'scale(1)'} translate(${mx * -6}px, ${my * -4}px)`;
    s.el.style.transform = t;
    s.el.style.opacity = String(o);
    // a cena que entra pelo voo fica por baixo; a que desliza fica por cima
    s.el.style.zIndex = String(p < 0 ? (s.move === 'in' ? 1 : 4) : leave > 0 && nextIn ? 3 : 2);
    for (const it of s.items) {
      const a = clamp((p - it.a) / 0.15), b = last ? 0 : clamp((p - it.b) / 0.2);
      const k = 1 - ease(a);
      let tr = '';
      if (it.from === 'up') tr = `translateY(${k * 80}px)`;
      else if (it.from === 'down') tr = `translateY(${-k * 80}px)`;
      else if (it.from === 'left') tr = `translateX(${-k * 140}px)`;
      else if (it.from === 'right') tr = `translateX(${k * 140}px)`;
      else if (it.from === 'depth') tr = `translateZ(${-k * 900}px)`;
      let op = ease(a) * (1 - b);
      tr += ` translateY(${-b * 60}px)`;
      if (it.fly) { const f = clamp(p, 0, 1); tr += ` scale(${1 + f * f * 7})`; op *= 1 - clamp((p - 0.15) / 0.35); }
      if (it.depth) tr += ` translate(${mx * it.depth * 22}px, ${my * it.depth * 14}px)`;
      if (it.r) tr += ` rotate(${it.r * (1 + k * 0.8)}deg)`;
      it.n.style.transform = tr;
      it.n.style.opacity = String(op);
      it.n.style.visibility = op < 0.01 ? 'hidden' : '';
    }
  }

  // ---------- partículas e fogo de artifício ----------
  const cv = stage && !reduce ? document.createElement('canvas') : null;
  const ctx = cv?.getContext('2d') ?? null;
  if (cv && stage) { cv.className = 'im-canvas'; cv.setAttribute('aria-hidden', 'true'); stage.append(cv); off.push(() => cv.remove()); }
  let W = 0, H = 0;
  function sizeCanvas() {
    if (!cv || !ctx) return;
    const dpr = Math.min(devicePixelRatio || 1, mobile ? 1.5 : 2);
    W = cv.clientWidth; H = cv.clientHeight;
    cv.width = W * dpr; cv.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  type P = { kind: string; x: number; y: number; life: number; max: number; ph: number; r: number; vx: number; vy: number; rot?: number; vr?: number; c?: string };
  const parts: P[] = [], sparks: Array<{ x: number; y: number; vx: number; vy: number; life: number; c: string }> = [];
  const MAX = mobile ? 45 : 110;
  const rnd = (a: number, b: number) => a + Math.random() * (b - a);
  const pick = <T,>(a: T[]) => a[Math.floor(Math.random() * a.length)];
  function spawn(kinds: string[]) {
    const kind = pick(kinds);
    const base = { kind, x: rnd(0, W), y: kind === 'gold' ? rnd(0, H) : rnd(-40, -5), life: 0, max: rnd(5, 11), ph: rnd(0, 6.28) };
    if (kind === 'snow') parts.push({ ...base, r: rnd(1, 3.2), vx: rnd(-0.2, 0.2), vy: rnd(0.35, 1.1) });
    else if (kind === 'gold') parts.push({ ...base, r: rnd(0.6, 2.2), vx: rnd(-0.12, 0.12), vy: rnd(-0.35, -0.08) });
    else parts.push({ ...base, r: rnd(4, 8), vx: rnd(-0.5, 0.5), vy: rnd(0.6, 1.4), rot: rnd(0, 6.28), vr: rnd(-0.03, 0.03), c: pick(C.petals) });
  }
  let lastBurst = 0;
  function burst() {
    const x = rnd(W * 0.2, W * 0.8), y = rnd(H * 0.12, H * 0.42), n = mobile ? 40 : 70, c = pick(C.fireworks);
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, v = rnd(1.4, 3.6); sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 1, c }); }
  }
  function drawFx(dt: number, kinds: string[], fireworks: boolean) {
    if (!ctx) return;
    ctx.clearRect(0, 0, W, H);
    if (kinds.length && parts.length < MAX && Math.random() < 0.6) spawn(kinds);
    for (let i = parts.length - 1; i >= 0; i--) {
      const p = parts[i];
      p.life += dt; p.ph += dt * 2;
      p.x += p.vx + Math.sin(p.ph) * (p.kind === 'gold' ? 0.15 : 0.35); p.y += p.vy;
      const fade = Math.min(1, p.life, p.max - p.life);
      if (fade <= 0 || p.y > H + 20 || p.y < -60) { parts.splice(i, 1); continue; }
      ctx.globalAlpha = clamp(fade) * (p.kind === 'gold' ? 0.55 + 0.45 * Math.sin(p.ph * 2) : 0.85);
      if (p.kind === 'petal') {
        p.rot = (p.rot ?? 0) + (p.vr ?? 0);
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = p.c ?? '#fff';
        ctx.beginPath(); ctx.ellipse(0, 0, p.r, p.r * 0.55, 0, 0, 6.28); ctx.fill(); ctx.restore();
      } else {
        ctx.fillStyle = p.kind === 'gold' ? C.gold : '#ffffff';
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.28); ctx.fill();
      }
    }
    const now = performance.now();
    if (fireworks && now - lastBurst > (mobile ? 1300 : 800)) { burst(); lastBurst = now; }
    ctx.globalCompositeOperation = 'lighter';
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i];
      s.vx *= 0.985; s.vy = s.vy * 0.985 + 0.035; s.x += s.vx; s.y += s.vy; s.life -= dt * 0.55;
      if (s.life <= 0) { sparks.splice(i, 1); continue; }
      ctx.globalAlpha = s.life; ctx.fillStyle = s.c;
      ctx.beginPath(); ctx.arc(s.x, s.y, 1.6, 0, 6.28); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
  }

  // ---------- reserva: escolher a opção no formulário ----------
  function prefill(value?: string) {
    const sec = root.querySelector<HTMLElement>('#pedido');
    const sel = sec?.querySelector<HTMLSelectElement | HTMLInputElement>('[name="pedido"]');
    if (sel && value) {
      if (sel instanceof HTMLSelectElement && ![...sel.options].some((o) => o.value === value || o.text === value)) sel.add(new Option(value, value));
      sel.value = value;
    }
    sec?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
  }
  on(root, 'click', (e: MouseEvent) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-prefill]:not(.ring-card)');
    if (b) { e.preventDefault(); prefill(b.dataset.prefill); }
  });

  // ---------- anel 3D ----------
  const ringEl = root.querySelector<HTMLElement>('.ring');
  const ring = ringEl ? (() => {
    const wheel = ringEl.querySelector<HTMLElement>('.ring-wheel')!, cards = [...ringEl.querySelectorAll<HTMLElement>('.ring-card')];
    const bg = ringEl.querySelector<HTMLElement>('.ring-bg'), cap = ringEl.querySelector<HTMLElement>('.ring-caption');
    // No máximo 40° entre cartões: com poucos pratos o anel fica um arco e os do lado continuam à vista
    const n = cards.length, step = Math.min(360 / Math.max(n, 1), 40);
    let R = 400, top = 0, span = 1, rot = 0, front = -1;
    const setFront = (i: number) => {
      if (i === front || !cards[i]) return;
      front = i;
      cards.forEach((c, k) => c.classList.toggle('front', k === i));
      const img = cards[i].querySelector('img');
      if (bg && img) bg.style.backgroundImage = `url("${img.currentSrc || img.src}")`;
      if (cap) cap.textContent = cards[i].dataset.desc || '';
    };
    if (!n) return null;
    const goTo = (i: number) => scrollTo({ top: top + (clamp(i, 0, n - 1) / Math.max(n - 1, 1)) * span + 1, behavior: 'smooth' });
    cards.forEach((c, i) => {
      c.tabIndex = 0;
      c.setAttribute('role', 'button');
      const act = () => { if (i === front || reduce) prefill(c.dataset.prefill); else goTo(i); };
      on(c, 'click', act);
      on(c, 'keydown', (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(); } });
    });
    if (reduce) { setFront(0); return null; }
    const nav = document.createElement('div');
    nav.className = 'ring-nav';
    for (const [label, d] of [['Anterior', -1], ['Seguinte', 1]] as const) {
      const b = document.createElement('button');
      b.type = 'button'; b.setAttribute('aria-label', label); b.textContent = d < 0 ? '‹' : '›';
      b.addEventListener('click', () => goTo(front + d));
      nav.append(b);
    }
    ringEl.querySelector('.ring-stage')?.append(nav);
    off.push(() => nav.remove());
    return {
      measure() {
        R = Math.round((wheel.offsetWidth / 2) / Math.tan((step * Math.PI) / 360) * 1.18);
        top = ringEl.getBoundingClientRect().top + scrollY;
        span = Math.max(1, ringEl.offsetHeight - vh);
        cards.forEach((c, i) => { c.style.transform = `rotateY(${i * step}deg) translateZ(${R}px)`; });
      },
      paint(y: number) {
        const target = -clamp((y - top) / span) * (n - 1) * step;
        rot += (target - rot) * 0.14;
        wheel.style.transform = `translateZ(${-R}px) rotateY(${rot}deg) rotateX(${my * -4}deg)`;
        setFront(((Math.round(-rot / step) % n) + n) % n);
      },
    };
  })() : null;

  // ---------- formulário → WhatsApp ----------
  root.querySelectorAll<HTMLFormElement>('form[data-whatsapp]').forEach((f) => {
    const out = document.createElement('p');
    out.className = 'sent';
    out.setAttribute('role', 'status');
    (f.querySelector('.actions') || f).append(out);
    off.push(() => out.remove());
    on(f, 'submit', (e: SubmitEvent) => {
      e.preventDefault();
      const lines = [f.dataset.whatsapp || ''];
      f.querySelectorAll('label').forEach((l) => {
        const field = l.querySelector<HTMLInputElement>('input,select,textarea'), name = l.querySelector('span');
        if (field && field.value.trim()) lines.push(`${name ? name.textContent : field.name}: ${field.value.trim()}`);
      });
      const url = `https://wa.me/${String(C.whatsapp).replace(/\D/g, '')}?text=${encodeURIComponent(lines.join('\n'))}`;
      out.textContent = 'Pedido pronto. ';
      const a = document.createElement('a');
      a.href = url; a.target = '_blank'; a.rel = 'noopener'; a.textContent = 'Abrir no WhatsApp';
      out.append(a);
      window.open(url, '_blank', 'noopener');
    });
  });

  // ---------- contagem decrescente ----------
  root.querySelectorAll<HTMLElement>('[data-countdown]').forEach((el) => {
    const end = new Date(el.dataset.countdown || '').getTime();
    const tick = () => {
      const s = Math.max(0, Math.floor((end - Date.now()) / 1000));
      el.replaceChildren();
      if (!s) {
        const d = document.createElement('div');
        d.className = 'done'; d.textContent = el.dataset.done || '';
        el.append(d);
        return true;
      }
      for (const [v, l] of [[Math.floor(s / 86400), 'dias'], [Math.floor(s / 3600) % 24, 'horas'], [Math.floor(s / 60) % 60, 'min'], [s % 60, 'seg']] as const) {
        const d = document.createElement('div'), b = document.createElement('b'), sm = document.createElement('small');
        b.textContent = String(v).padStart(2, '0'); sm.textContent = l;
        d.append(b, sm); el.append(d);
      }
      return false;
    };
    if (!tick()) { const id = setInterval(() => { if (tick()) clearInterval(id); }, 1000); off.push(() => clearInterval(id)); }
  });

  // ---------- entrada suave e inclinação ----------
  const io = 'IntersectionObserver' in window && !reduce
    ? new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('in-view'); io?.unobserve(e.target); } }), { threshold: 0.15 })
    : null;
  root.querySelectorAll('.reveal').forEach((el) => (io ? io.observe(el) : el.classList.add('in-view')));
  if (io) off.push(() => io.disconnect());
  if (!mobile && !reduce) root.querySelectorAll<HTMLElement>('.tilt').forEach((el) => {
    on(el, 'pointermove', (e: PointerEvent) => {
      const r = el.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      el.style.transform = `perspective(900px) rotateY(${x * 10}deg) rotateX(${-y * 10}deg)`;
    });
    on(el, 'pointerleave', () => { el.style.transform = ''; });
  });

  // ---------- ciclo ----------
  const measure = () => {
    vh = innerHeight;
    L = (C.sceneVh / 100) * vh;
    if (journey && !reduce) {
      journey.style.height = `${scenes.length * C.sceneVh}vh`;
      jTop = journey.getBoundingClientRect().top + scrollY;
      jEnd = jTop + journey.offsetHeight - vh;
    }
    ring?.measure();
    sizeCanvas();
  };
  measure();
  on(window, 'resize', measure);
  on(window, 'load', measure);
  if (!reduce) {
    let sm = (scrollY - jTop) / L, last = performance.now(), cur = -1, raf = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      mx += (tx - mx) * 0.06; my += (ty - my) * 0.06;
      const y = scrollY;
      if (scenes.length) {
        sm += (clamp((y - jTop) / L, 0, scenes.length) - sm) * 0.12;
        scenes.forEach((s) => paintScene(s, sm - s.i, s.i === scenes.length - 1));
        const idx = clamp(Math.round(sm), 0, scenes.length - 1);
        if (rail) {
          if (idx !== cur) { cur = idx; [...rail.children].forEach((b, i) => b.setAttribute('aria-current', String(i === idx))); }
          rail.classList.toggle('off', y > jEnd + vh * 0.3);
        }
        const inView = y < jEnd + vh;
        const s = scenes[idx], pc = sm - idx;
        const kinds = inView && s.particles !== 'none' ? s.particles.split(',').map((k) => k.trim()) : [];
        if (inView || parts.length || sparks.length) drawFx(dt, kinds, inView && s.fireworks && Math.abs(pc) < 0.6);
      }
      ring?.paint(y);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    off.push(() => cancelAnimationFrame(raf));
  }
  return () => { off.splice(0).reverse().forEach((f) => f()); root.classList.remove('loaded', 'im-static'); };
}
