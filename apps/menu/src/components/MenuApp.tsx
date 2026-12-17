'use client';
import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import {
  callWaiter, configureMenu, loadRestaurant, requestBill, useMenu, useTableSession,
  type BrandTokens, type DemoData, type Dish, type Restaurant,
} from '@mesaviva/menu-core';
import { clientApiUrl } from '../lib/net';
import { MenuScreen } from './MenuScreen';
import { DishScreen } from './DishScreen';
import { CartScreen } from './CartScreen';
import { StatusScreen } from './StatusScreen';

type Screen = { name: 'menu' } | { name: 'dish'; dishId: string; ar?: boolean } | { name: 'cart' } | { name: 'status' };

/** Marca neutra para quando o restaurante ainda não escolheu uma. */
const FALLBACK: BrandTokens = {
  font: 'system-ui, sans-serif', primary: '#1C1917', primaryText: '#1C1917', onPrimary: '#FFFFFF', bg: '#FAFAF9', surface: '#FFFFFF',
  text: '#1C1917', muted: '#57534E', line: '#E7E5E4', soft: '#F5F5F4', radius: '10px', dark: false, glyph: 'M4 13h16a8 8 0 0 1-16 0Z',
};

/** Variáveis CSS a partir dos tokens da marca. Os tokens opcionais derivam-se dos outros. */
function brandStyle(t: BrandTokens): CSSProperties {
  const px = Number.parseFloat(t.radius) || 10;
  return {
    '--mv-font': t.font, '--mv-primary': t.primary, '--mv-primary-text': t.primaryText, '--mv-on-primary': t.onPrimary,
    '--mv-bg': t.bg, '--mv-surface': t.surface, '--mv-text': t.text, '--mv-muted': t.muted, '--mv-line': t.line, '--mv-soft': t.soft,
    '--mv-radius': t.radius, '--mv-radius-lg': t.radiusLg ?? `${Math.round(px * 1.5)}px`,
    '--mv-warn': t.warn ?? (t.dark ? '#FCD34D' : '#B45309'),
    '--mv-off': t.off ?? (t.dark ? '#27272A' : t.line),
    '--mv-feature': t.feature ?? t.rail ?? t.text, '--mv-feature-fg': t.featureFg ?? t.soft,
    colorScheme: t.dark ? 'dark' : 'light',
  } as CSSProperties;
}

/**
 * O menu do cliente: o que abre quando se lê o QR da mesa.
 * Ecrãs: menu → prato → pedido → estado. O botão "voltar" do telemóvel funciona entre eles.
 */
export function MenuApp({ tenant, tableToken, demo }: { tenant: string; tableToken: string; demo?: DemoData }) {
  const [restaurant, setRestaurant] = useState<Restaurant>();
  const [fatal, setFatal] = useState<string>();

  useEffect(() => {
    configureMenu({ apiUrl: clientApiUrl(), tenant, tableToken, demo });
    loadRestaurant().then(setRestaurant).catch((e: Error) => setFatal(e.message));
    // O horário pode abrir ou fechar com o menu aberto: confirma a cada minuto
    const id = window.setInterval(() => { loadRestaurant().then(setRestaurant).catch(() => {}); }, 60_000);
    return () => window.clearInterval(id);
  }, [tenant, tableToken, demo]);

  const tokens = restaurant?.brand?.tokens ?? FALLBACK;
  useEffect(() => {
    if (!tokens.fontUrl) return;
    const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: tokens.fontUrl });
    document.head.appendChild(link);
    return () => link.remove();
  }, [tokens.fontUrl]);
  useEffect(() => {
    if (restaurant) document.title = `${restaurant.name} · Menu`;
  }, [restaurant]);

  if (fatal) return <p className="mv-center" role="alert">Não foi possível abrir o menu: {fatal}</p>;
  if (!restaurant) return <p className="mv-center">A abrir o menu…</p>;
  return (
    <div className="mv" style={brandStyle(tokens)}>
      {demo && <p className="mv-demo" role="note">Demonstração · os pedidos e as chamadas não chegam ao restaurante</p>}
      <TableMenu restaurant={restaurant} tokens={tokens} />
    </div>
  );
}

function TableMenu({ restaurant, tokens }: { restaurant: Restaurant; tokens: BrandTokens }) {
  const menu = useMenu();
  const { session, error: sessionError, refresh } = useTableSession();
  const [screen, setScreen] = useState<Screen>({ name: 'menu' });
  const [toast, setToast] = useState<string | null>(null);

  // Navegação ligada ao histórico do browser, para o "voltar" do telemóvel não sair do menu.
  useEffect(() => {
    history.replaceState({ mv: { name: 'menu' } }, '');
    const onPop = (e: PopStateEvent) => setScreen((e.state?.mv as Screen | undefined) ?? { name: 'menu' });
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  const go = useCallback((next: Screen) => {
    history.pushState({ mv: next }, '');
    setScreen(next);
    window.scrollTo(0, 0);
  }, []);
  const back = useCallback(() => history.back(), []);
  const home = useCallback(() => {
    history.pushState({ mv: { name: 'menu' } }, '');
    setScreen({ name: 'menu' });
    window.scrollTo(0, 0);
  }, []);

  const flash = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((m) => (m === msg ? null : m)), 2400);
  }, []);

  const onCallWaiter = useCallback(async () => {
    try {
      await callWaiter();
      flash('O garçon foi avisado.');
      void refresh();
    } catch (e) {
      flash((e as Error).message);
    }
  }, [flash, refresh]);
  const onRequestBill = useCallback(async () => {
    try {
      await requestBill();
      flash('Pedido de conta enviado ao garçon.');
      void refresh();
    } catch (e) {
      flash((e as Error).message);
    }
  }, [flash, refresh]);

  const dishes = useMemo(() => new Map(menu.categories.flatMap((c) => c.dishes.map((d) => [d.id, d] as [string, Dish]))), [menu.categories]);
  const tableLabel = session?.table.label ?? '';
  const waiterCalled = Boolean(session?.waiterCalledAt);

  if (sessionError?.status === 404) {
    return <p className="mv-center" role="alert">{sessionError.message}</p>;
  }

  let content;
  if (screen.name === 'dish' && dishes.get(screen.dishId)) {
    content = <DishScreen dish={dishes.get(screen.dishId)!} startInAr={screen.ar} onBack={back} onAdded={(name) => { flash(`${name} adicionado ao pedido`); back(); }} />;
  } else if (screen.name === 'cart') {
    content = <CartScreen restaurant={restaurant} tableLabel={tableLabel} onBack={back} onMenu={home} onSent={() => { void refresh(); go({ name: 'status' }); }} />;
  } else if (screen.name === 'status') {
    content = (
      <StatusScreen
        session={session} tableLabel={tableLabel} waiterCalled={waiterCalled}
        onMenu={home} onCallWaiter={onCallWaiter} onRequestBill={onRequestBill}
      />
    );
  } else {
    content = (
      <MenuScreen
        restaurant={restaurant} tokens={tokens} tableLabel={tableLabel} menu={menu} session={session} waiterCalled={waiterCalled}
        onOpenDish={(d, ar) => go({ name: 'dish', dishId: d.id, ar })} onCart={() => go({ name: 'cart' })} onStatus={() => go({ name: 'status' })}
        onCallWaiter={onCallWaiter} onRequestBill={onRequestBill} flash={flash}
      />
    );
  }

  return (
    <>
      {content}
      {toast && <div className="mv-toast" role="status">{toast}</div>}
    </>
  );
}
