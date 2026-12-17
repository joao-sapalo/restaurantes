'use client';
import { useCallback, useRef, useState } from 'react';
import { kz, track, useCart, type ChosenOption, type Dish, type OptionGroup } from '@mesaviva/menu-core';
import { DishModel, type DishModelHandle } from '@mesaviva/ui-primitives';
import { Icon } from './icons';

type Media = '3d' | 'video' | 'foto';
const MEDIA_LABEL: Record<Media, string> = { '3d': '3D', video: 'Vídeo', foto: 'Foto' };

/** Um grupo de escolha única é obrigatório e com máximo 1: mostra-se como botões de rádio. */
const isRadio = (g: OptionGroup) => g.max === 1;

export function DishScreen({ dish, startInAr, onBack, onAdded }: { dish: Dish; startInAr?: boolean; onBack: () => void; onAdded: (name: string) => void }) {
  const cart = useCart();
  const model = useRef<DishModelHandle>(null);
  const available: Media[] = [
    ...(dish.media.modelGlbUrl ? (['3d'] as const) : []),
    ...(dish.media.videoHlsUrl ? (['video'] as const) : []),
    ...(dish.media.imageUrl ? (['foto'] as const) : []),
  ];
  const [media, setMedia] = useState<Media | undefined>(startInAr && dish.media.modelGlbUrl ? '3d' : available[0]);
  const [arSupported, setArSupported] = useState<boolean | null>(null);
  const [arNote, setArNote] = useState<string | null>(null);
  const [chosen, setChosen] = useState<ChosenOption[]>([]);
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState('');
  const onArSupport = useCallback((ok: boolean) => setArSupported(ok), []);

  const missing = dish.optionGroups.filter((g) => g.required && !chosen.some((c) => c.group === g.name));
  const unit = dish.price + chosen.reduce((s, o) => s + o.price, 0);

  function toggle(g: OptionGroup, label: string, price: number) {
    setChosen((cur) => {
      const on = cur.some((c) => c.group === g.name && c.label === label);
      if (isRadio(g)) return [...cur.filter((c) => c.group !== g.name), { group: g.name, label, price }];
      if (on) return cur.filter((c) => !(c.group === g.name && c.label === label));
      if (cur.filter((c) => c.group === g.name).length >= g.max) return cur;
      return [...cur, { group: g.name, label, price }];
    });
  }

  function openAR() {
    track('ar_open', { dishId: dish.id });
    setMedia('3d');
    if (model.current?.openAR()) return;
    setArNote('Este telemóvel não abre a vista na mesa. Rode o prato em 3D com o dedo.');
  }

  function add() {
    if (!dish.available || missing.length) return;
    // As opções seguem a ordem do prato, para a cozinha as ler sempre da mesma maneira.
    const ordered = dish.optionGroups.flatMap((g) => g.options.filter((o) => chosen.some((c) => c.group === g.name && c.label === o.label)).map((o) => ({ group: g.name, label: o.label, price: o.price })));
    cart.add(dish, qty, ordered, note);
    onAdded(dish.name);
  }

  const cta = !dish.available
    ? { label: 'Esgotado', disabled: true }
    : missing.length
      ? { label: `Falta ${missing[0].name.toLowerCase()}`, disabled: true }
      : { label: `Adicionar · ${kz(unit * qty)}`, disabled: false };

  return (
    <div className="mv-page">
      <div className={`mv-media${media === 'video' ? ' mv-media--video' : ''}`}>
        {dish.media.modelGlbUrl && (
          <div style={{ position: 'absolute', inset: 0, visibility: media === '3d' ? 'visible' : 'hidden' }}>
            <DishModel ref={model} glbUrl={dish.media.modelGlbUrl} usdzUrl={dish.media.modelUsdzUrl} posterUrl={dish.media.imageUrl || undefined} alt={`${dish.name} em 3D`} onArSupport={onArSupport} />
          </div>
        )}
        {media === 'video' && dish.media.videoHlsUrl && (
          <video src={dish.media.videoHlsUrl} poster={dish.media.imageUrl || undefined} controls playsInline onPlay={() => track('video_play', { dishId: dish.id })} />
        )}
        {media === 'foto' && <img src={dish.media.imageUrl} alt={dish.name} />}
        {!media && <Icon name="plate" size={120} stroke={1} />}
        {media === '3d' && <span className="mv-media__hint">{arNote ?? 'Arraste para rodar o prato'}</span>}

        <button type="button" className="mv-round mv-media__back" onClick={onBack} aria-label="Voltar ao menu"><Icon name="back" size={20} stroke={2.2} /></button>
        {available.length > 1 && (
          <div className="mv-tabs" role="tablist" aria-label="Ver o prato">
            {available.map((m) => (
              <button key={m} type="button" role="tab" className="mv-tab" aria-selected={media === m} onClick={() => setMedia(m)}>{MEDIA_LABEL[m]}</button>
            ))}
          </div>
        )}
        {dish.media.modelGlbUrl && arSupported !== false && (
          <button type="button" className="mv-ar-btn" onClick={openAR}><Icon name="ar" /> Ver na minha mesa</button>
        )}
      </div>

      <div className="mv-panel">
      <div className="mv-info">
        <div className="mv-info__top">
          <h1 className="mv-h1">{dish.name}</h1>
          <strong className="mv-price num" style={{ fontSize: 18, whiteSpace: 'nowrap' }}>{kz(dish.price)}</strong>
        </div>
        {dish.description && <p className="mv-desc">{dish.description}</p>}
        <div className="mv-tags">
          {dish.prepMinutes ? <span className="mv-tag"><Icon name="clock" size={14} />Cerca de {dish.prepMinutes} min</span> : null}
          {dish.allergens.length
            ? <span className="mv-tag mv-tag--warn"><Icon name="info" size={14} />Contém: {dish.allergens.join(', ')}</span>
            : <span className="mv-tag">Sem alergénios declarados</span>}
        </div>
      </div>

      {dish.optionGroups.map((g) => {
        const n = chosen.filter((c) => c.group === g.name).length;
        const state = g.required ? (n ? 'done' : 'required') : 'optional';
        const rule = g.required ? (n ? 'Escolhido' : `Obrigatório · escolher ${g.max === 1 ? '1' : `até ${g.max}`}`) : `Opcional · até ${g.max}`;
        return (
          <fieldset key={g.name} className="mv-group" role={isRadio(g) ? 'radiogroup' : 'group'}>
            <legend><strong style={{ fontSize: 16 }}>{g.name}</strong><span className="mv-rule" data-state={state}>{rule}</span></legend>
            <div className="mv-options">
              {g.options.map((o) => {
                const on = chosen.some((c) => c.group === g.name && c.label === o.label);
                const full = !on && !isRadio(g) && n >= g.max;
                return (
                  <button key={o.label} type="button" className="mv-option" role={isRadio(g) ? 'radio' : 'checkbox'} aria-checked={on} disabled={full} onClick={() => toggle(g, o.label, o.price)}>
                    <span className={`mv-check${isRadio(g) ? ' mv-check--radio' : ''}`}>{on && <Icon name="check" size={14} stroke={3} />}</span>
                    <span className="mv-option__label">{o.label}</span>
                    <span className="mv-option__price num">{o.price ? `+ ${kz(o.price)}` : g.required ? 'Incluído' : 'Grátis'}</span>
                  </button>
                );
              })}
            </div>
          </fieldset>
        );
      })}

      <label className="mv-field">
        Pedido especial
        <textarea rows={2} maxLength={120} placeholder="Ex.: sem picante, molho à parte" value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      </div>

      <div className="mv-dock mv-dock--solid">
        <div className="mv-dock__inner">
          <div className="mv-row">
            <div className="mv-qty" role="group" aria-label="Quantidade">
              <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="Menos um">−</button>
              <strong aria-live="polite">{qty}</strong>
              <button type="button" onClick={() => setQty((q) => Math.min(20, q + 1))} aria-label="Mais um">+</button>
            </div>
            <button type="button" className="mv-cta" onClick={add} aria-disabled={cta.disabled}>{cta.label}</button>
          </div>
        </div>
      </div>
    </div>
  );
}

