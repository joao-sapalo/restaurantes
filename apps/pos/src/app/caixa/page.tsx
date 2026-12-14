'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useReceiptPrinter } from '../../components/Receipt';
import { Shell } from '../../components/Shell';
import { api, kz, PAYMENT_LABEL, since, subscribe, type CashDay } from '../../lib/api';
import { useBrand } from '../../lib/brand';
import { useNow, useSession } from '../../lib/session';

/** Hoje em Angola (AAAA-MM-DD) */
const today = () => new Date(Date.now() + 3600_000).toISOString().slice(0, 10);
const time = (iso: string) => new Date(iso).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Luanda' });
const longDate = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' });
/** "12 500" → 1250000 cêntimos */
const parseKz = (v: string) => Math.round(Number(v.replace(/[^\d]/g, '') || '0') * 100);

/**
 * Caixa do dia: o que entrou por método, cada pagamento (com o talão para reimprimir),
 * as contas ainda por cobrar e o fecho com a contagem do numerário da gaveta.
 */
export default function CaixaPage() {
  const { session, handleError } = useSession();
  const brand = useBrand();
  const now = useNow(30_000);
  const [date, setDate] = useState(today);
  const [data, setData] = useState<CashDay | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Fecho: fundo de caixa com que se abriu e o numerário contado na gaveta (só neste ecrã, para o papel do fecho)
  const [float, setFloat] = useState('');
  const [counted, setCounted] = useState('');
  const [printing, setPrinting] = useState(false);
  const printer = useReceiptPrinter((e) => setError(handleError(e) || null));
  const isToday = date === today();

  const load = useCallback(async () => {
    try {
      setData(await api.cash(date));
      setError(null);
    } catch (e) {
      setError(handleError(e) || null);
    }
  }, [date, handleError]);

  useEffect(() => {
    if (!session) return;
    setData(null);
    void load();
    if (!isToday) return;
    return subscribe((type) => {
      if (type.startsWith('tabs.') || type.startsWith('ordering.')) void load();
    });
  }, [session, load, isToday]);

  const cash = data?.byMethod.find((m) => m.method === 'CASH')?.amount ?? 0;
  const expected = parseKz(float) + cash;
  const diff = counted ? parseKz(counted) - expected : null;
  const max = useMemo(() => Math.max(1, ...(data?.byMethod.map((m) => m.amount) ?? [1])), [data]);

  useEffect(() => {
    if (!printing) return;
    const done = () => setPrinting(false);
    window.addEventListener('afterprint', done);
    const id = setTimeout(() => window.print(), 50);
    return () => { clearTimeout(id); window.removeEventListener('afterprint', done); };
  }, [printing]);

  const subtitle = !data ? 'A carregar…' : isToday ? `Hoje, ${longDate(date)} · ao vivo` : longDate(date);

  return (
    <Shell
      title="Caixa"
      subtitle={subtitle}
      actions={
        <>
          <label className="date-pick">
            <span className="sr-only">Dia</span>
            <input type="date" value={date} max={today()} onChange={(e) => e.target.value && setDate(e.target.value)} />
          </label>
          {!isToday && <button type="button" className="btn" onClick={() => setDate(today())}>Hoje</button>}
          <button type="button" className="btn btn--primary" disabled={!data} onClick={() => setPrinting(true)}>Imprimir fecho</button>
        </>
      }
    >
      <div className="page">
        {error && <div className="alert alert--error" role="alert">{error}</div>}
        {!data ? (
          <div className="skeleton" />
        ) : (
          <>
            <div className="kpis">
              <div className="kpi"><span className="kpi__label">Recebido</span><span className="kpi__value">{kz(data.received)}</span><span className="kpi__note">{data.payments.length} pagamentos</span></div>
              <div className="kpi"><span className="kpi__label">Contas fechadas</span><span className="kpi__value">{data.closedTabs}</span><span className="kpi__note">ticket médio {data.closedTabs ? kz(data.avgTicket) : '—'}</span></div>
              <div className="kpi"><span className="kpi__label">Consumo do dia</span><span className="kpi__value">{kz(data.sales)}</span><span className="kpi__note">o que se lançou, pago ou não</span></div>
              <div className={`kpi${data.openDue > 0 ? ' kpi--warn' : ''}`}>
                <span className="kpi__label">Por cobrar agora</span><span className="kpi__value">{kz(data.openDue)}</span>
                <span className="kpi__note">{data.openTabs.length} {data.openTabs.length === 1 ? 'conta aberta' : 'contas abertas'}</span>
              </div>
            </div>

            <div className="cash-grid">
              <section className="panel" aria-labelledby="h-met">
                <h2 id="h-met">Por método</h2>
                {data.byMethod.map((m) => (
                  <div key={m.method} className="method-row">
                    <div className="method-row__top">
                      <span>{PAYMENT_LABEL[m.method]} <span className="muted">· {m.count}</span></span>
                      <strong className="num">{kz(m.amount)}</strong>
                    </div>
                    <div className="bar"><span style={{ width: `${(m.amount / max) * 100}%` }} /></div>
                  </div>
                ))}
                {data.change > 0 && <span className="muted" style={{ fontSize: 13 }}>Troco dado em numerário: {kz(data.change)}</span>}
              </section>

              <section className="panel" aria-labelledby="h-fecho">
                <div>
                  <h2 id="h-fecho">Fecho da gaveta</h2>
                  <span className="panel__sub">Conte o numerário no fim do turno. A diferença aparece logo e sai no papel do fecho.</span>
                </div>
                <div className="form-grid" style={{ gridTemplateColumns: '1fr 1fr' }}>
                  <label className="field">Fundo de caixa (abertura)<input className="input" inputMode="numeric" placeholder="0" value={float} onChange={(e) => setFloat(e.target.value)} /></label>
                  <label className="field">Numerário contado<input className="input" inputMode="numeric" placeholder="0" value={counted} onChange={(e) => setCounted(e.target.value)} /></label>
                </div>
                <div className="close-sum">
                  <div><span>Esperado na gaveta</span><strong className="num">{kz(expected)}</strong></div>
                  <div data-tone={diff == null ? undefined : diff === 0 ? 'ok' : 'bad'}>
                    <span>Diferença</span>
                    <strong className="num">{diff == null ? '—' : diff === 0 ? 'Certo' : `${diff > 0 ? '+' : '−'}${kz(Math.abs(diff))}`}</strong>
                  </div>
                </div>
              </section>

              <section className="panel" aria-labelledby="h-abertas">
                <h2 id="h-abertas">Contas abertas</h2>
                {data.openTabs.length === 0 ? (
                  <p className="empty">Nenhuma conta aberta.</p>
                ) : (
                  <ul className="open-tabs">
                    {data.openTabs.map((t) => (
                      <li key={t.tabId}>
                        <Link href={t.billRequested ? `/mesa/${t.table.id}/pagamento` : `/mesa/${t.table.id}`}>
                          <span><strong>{t.table.label}</strong>{t.billRequested && <span className="status-pill" data-status="PENDING_CONFIRMATION">Conta pedida</span>}</span>
                          <span className="muted">aberta há {since(t.openedAt, now)}</span>
                          <strong className="num">{kz(t.due)}</strong>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </div>

            <section className="panel" aria-labelledby="h-pag">
              <h2 id="h-pag">Pagamentos {isToday ? 'de hoje' : 'do dia'}</h2>
              {data.payments.length === 0 ? (
                <p className="empty">Ainda não entrou nenhum pagamento {isToday ? 'hoje' : 'neste dia'}.</p>
              ) : (
                <div className="tbl-wrap" style={{ border: 0 }}>
                  <table className="tbl">
                    <thead><tr><th>Hora</th><th>Mesa</th><th>Método</th><th>Referência</th><th>Quem cobrou</th><th className="r">Valor</th><th /></tr></thead>
                    <tbody>
                      {data.payments.map((p) => (
                        <tr key={p.id}>
                          <td className="num">{time(p.at)}</td>
                          <td>{p.table}</td>
                          <td>{PAYMENT_LABEL[p.method]}{p.change ? <span className="sub">troco {kz(p.change)}</span> : null}</td>
                          <td className="muted">{p.reference ?? '—'}</td>
                          <td>{p.staff}</td>
                          <td className="r num"><strong>{kz(p.amount)}</strong></td>
                          <td className="r"><button type="button" className="btn btn--sm" disabled={printer.printing} onClick={() => printer.print(p.tabId)}>Talão</button></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </>
        )}
      </div>
      {printer.sheet}
      {printing && data && createPortal(
        <div className="print-only print-list">
          <h1>Fecho de caixa · {brand.restaurant}</h1>
          <p>{longDate(data.date)} · impresso às {time(new Date().toISOString())} por {session?.staff.name}</p>
          <table>
            <tbody>
              {data.byMethod.map((m) => <tr key={m.method}><td>{PAYMENT_LABEL[m.method]} ({m.count})</td><td>{kz(m.amount)}</td></tr>)}
              <tr><th>Total recebido</th><th>{kz(data.received)}</th></tr>
              <tr><td>Contas fechadas</td><td>{data.closedTabs}</td></tr>
              <tr><td>Por cobrar (contas abertas)</td><td>{kz(data.openDue)}</td></tr>
              <tr><td>Fundo de caixa</td><td>{kz(parseKz(float))}</td></tr>
              <tr><td>Numerário esperado na gaveta</td><td>{kz(expected)}</td></tr>
              <tr><td>Numerário contado</td><td>{counted ? kz(parseKz(counted)) : '—'}</td></tr>
              <tr><th>Diferença</th><th>{diff == null ? '—' : diff === 0 ? 'Certo' : `${diff > 0 ? '+' : '−'}${kz(Math.abs(diff))}`}</th></tr>
            </tbody>
          </table>
          <p style={{ marginTop: '12mm' }}>Assinatura: ______________________________</p>
        </div>,
        document.body,
      )}
    </Shell>
  );
}
