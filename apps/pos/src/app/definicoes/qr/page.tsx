'use client';
import QRCode from 'qrcode';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { SettingsFrame } from '../../../components/SettingsFrame';
import { Toast } from '../../../components/Shell';
import { Icon } from '../../../components/icons';
import { api, canManage, type AdminTable } from '../../../lib/api';
import { useBrand } from '../../../lib/brand';
import { useSession } from '../../../lib/session';

type Format = 'tent' | 'sticker';

/** Em desenvolvimento o QR aponta para o IP do computador na rede (ex.: 192.168.0.120:3000): mostra-se no cartão. */
function lanAddress(url: string): string | null {
  const m = /^http:\/\/((?:10|192\.168|172\.(?:1[6-9]|2\d|3[01]))\.[\d.]+:\d+)\//.exec(url);
  return m ? m[1] : null;
}

/** Cartão impresso: o mesmo desenho no ecrã e na folha. */
function PrintCard({ t, svg, format, restaurant }: { t: AdminTable; svg: string | undefined; format: Format; restaurant: string }) {
  return (
    <div className="qr-print" data-format={format}>
      {format === 'tent' && <span className="qr-print__brand" style={{ color: 'var(--primary-text)' }}>{restaurant}</span>}
      {/* SVG gerado localmente pela biblioteca qrcode a partir do link da mesa */}
      <div className="qr-print__svg" role="img" aria-label={`Código QR da ${t.label}`} dangerouslySetInnerHTML={{ __html: svg ?? '' }} />
      <span className="qr-print__name">{format === 'tent' ? t.label : t.number}</span>
      {format === 'tent' && <span className="qr-print__hint">Aponte a câmara para ver o menu<br />e pedir daqui mesmo</span>}
      {lanAddress(t.url) && <span className="qr-print__addr">{lanAddress(t.url)}</span>}
    </div>
  );
}

export default function QrPage() {
  const { session, handleError } = useSession();
  const brand = useBrand();
  const [tables, setTables] = useState<AdminTable[] | null>(null);
  const [svgs, setSvgs] = useState<Record<string, string>>({});
  const [format, setFormat] = useState<Format>('tent');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [asking, setAsking] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const [printSet, setPrintSet] = useState<AdminTable[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const flash = useCallback((m: string) => {
    setToast(m);
    setTimeout(() => setToast(null), 4000);
  }, []);

  const load = useCallback(async () => {
    try {
      setTables(await api.adminTables());
      setError(null);
    } catch (e) {
      setError(handleError(e) || null);
    }
  }, [handleError]);

  useEffect(() => {
    if (session && canManage(session.staff.role)) void load();
  }, [session, load]);

  // QR gerados no próprio aparelho (o link nunca sai para um serviço externo)
  useEffect(() => {
    if (!tables) return;
    let alive = true;
    Promise.all(tables.map(async (t) => [t.id, await QRCode.toString(t.url, { type: 'svg', errorCorrectionLevel: 'M', margin: 1 })] as const))
      .then((pairs) => alive && setSvgs(Object.fromEntries(pairs)));
    return () => { alive = false; };
  }, [tables]);

  // Vindo de "Ver o QR desta mesa": desce até ao cartão
  useEffect(() => {
    if (!tables || !location.hash) return;
    document.getElementById(location.hash.slice(1))?.scrollIntoView({ block: 'center' });
  }, [tables]);

  // Imprime depois de o React desenhar a folha
  useEffect(() => {
    if (!printSet) return;
    const id = requestAnimationFrame(() => {
      window.print();
      setPrintSet(null);
    });
    return () => cancelAnimationFrame(id);
  }, [printSet]);

  const rotate = (t: AdminTable) => {
    setBusy(true);
    api.rotateQr(t.id)
      .then(async () => {
        setAsking(null);
        setFresh((f) => new Set(f).add(t.id));
        setSelected((s) => new Set(s).add(t.id));
        await load();
        flash(`${t.label}: código trocado. O QR antigo já não abre o menu. Imprima o novo e troque-o na mesa.`);
      })
      .catch((e) => setError(handleError(e) || null))
      .finally(() => setBusy(false));
  };

  const copy = async (t: AdminTable) => {
    try {
      await navigator.clipboard.writeText(t.url);
      setCopied(t.id);
      setTimeout(() => setCopied(null), 2000);
    } catch {
      setError('Não foi possível copiar. Copie o link à mão: ' + t.url);
    }
  };

  const chosen = useMemo(() => (tables ?? []).filter((t) => selected.has(t.id)), [tables, selected]);
  const restaurant = brand.restaurant;

  return (
    <SettingsFrame section="qr">
      <section className="settings__main" aria-labelledby="h-qr" style={{ flexBasis: 760 }}>
        <div className="settings__head">
          <div>
            <h2 id="h-qr">QR das mesas</h2>
            <span className="panel__sub">
              {tables ? `${tables.length} mesas · ${fresh.size ? `${fresh.size} com código novo por imprimir` : 'todos os QR em uso'}` : 'A carregar…'}
            </span>
          </div>
          <label className="field">
            Formato
            <select value={format} onChange={(e) => setFormat(e.target.value as Format)}>
              <option value="tent">Cartão de mesa · A6</option>
              <option value="sticker">Autocolante · 8 × 8 cm</option>
            </select>
          </label>
          <button type="button" className="btn" disabled={!chosen.length} onClick={() => setPrintSet(chosen)}>
            {chosen.length ? `Imprimir ${chosen.length} escolhida${chosen.length === 1 ? '' : 's'}` : 'Imprimir escolhidas'}
          </button>
          <button type="button" className="btn btn--primary" disabled={!tables?.length} onClick={() => tables && setPrintSet(tables)}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9V3h12v6M6 18H4v-7h16v7h-2M7 14h10v7H7z" /></svg>
            Imprimir todas
          </button>
        </div>
        {error && <div className="alert alert--error" role="alert">{error}</div>}
        {!tables ? (
          <div className="skeleton" style={{ minHeight: 360 }} />
        ) : tables.length === 0 ? (
          <p className="empty">Ainda não há mesas. Crie-as em Definições → Mesas e sala.</p>
        ) : (
          <div className="qr-grid">
            {tables.map((t) => (
              <article key={t.id} id={`mesa-${t.id}`} className="qr-card" data-selected={selected.has(t.id)} aria-label={`QR da ${t.label}`}>
                <div className="qr-card__head">
                  <input
                    type="checkbox" checked={selected.has(t.id)} aria-label={`Escolher ${t.label} para imprimir`}
                    onChange={() => setSelected((s) => { const n = new Set(s); if (n.has(t.id)) n.delete(t.id); else n.add(t.id); return n; })}
                  />
                  <strong>{t.label}</strong>
                  {fresh.has(t.id) && <span className="new-tag">Novo · imprimir</span>}
                </div>
                <PrintCard t={t} svg={svgs[t.id]} format={format} restaurant={restaurant} />
                {asking === t.id ? (
                  <div className="confirm-box" role="alertdialog" aria-label={`Trocar o código da ${t.label}`}>
                    <span>O QR que está na mesa deixa de funcionar logo. Use quando um QR for copiado ou levado.</span>
                    <div className="row-btns">
                      <button type="button" className="btn btn--sm btn--fill-danger" disabled={busy} onClick={() => rotate(t)}>Trocar código</button>
                      <button type="button" className="btn btn--sm" onClick={() => setAsking(null)}>Cancelar</button>
                    </div>
                  </div>
                ) : (
                  <div className="row-btns">
                    <button type="button" className="btn btn--sm" onClick={() => copy(t)}>{copied === t.id ? 'Copiado' : 'Copiar link'}</button>
                    <button type="button" className="btn btn--sm" onClick={() => setAsking(t.id)}>Novo código</button>
                  </div>
                )}
              </article>
            ))}
          </div>
        )}
        <span className="muted" style={{ fontSize: 13, display: 'inline-flex', gap: 8, alignItems: 'flex-start' }}>
          <Icon name="alert" size={16} />
          Cada QR leva um código aleatório, não o número da mesa: não dá para adivinhar o de outra mesa. Os pedidos pelo QR esperam que um empregado os confirme.
        </span>
      </section>

      {/* Folha de impressão fora da estrutura do POS (que tem overflow escondido) */}
      {printSet && createPortal(
        <div className="print-only" data-format={format} aria-hidden="true">
          {printSet.map((t) => <PrintCard key={t.id} t={t} svg={svgs[t.id]} format={format} restaurant={restaurant} />)}
        </div>,
        document.body,
      )}
      <Toast message={toast} />
    </SettingsFrame>
  );
}
