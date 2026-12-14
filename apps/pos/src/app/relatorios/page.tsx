'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Icon } from '../../components/icons';
import { Shell } from '../../components/Shell';
import { api, kz, PAYMENT_LABEL, type SalesReport } from '../../lib/api';
import { useBrand } from '../../lib/brand';
import { useSession } from '../../lib/session';

const DAY = 86_400_000;
/** Datas de Angola (UTC+1) em AAAA-MM-DD */
const ao = (t: number) => new Date(t + 3600_000).toISOString().slice(0, 10);
const todayAo = () => ao(Date.now());
function preset(key: string): [string, string] {
  const t = todayAo(), now = Date.now();
  const [y, m] = t.split('-').map(Number);
  if (key === '7') return [ao(now - 6 * DAY), t];
  if (key === '30') return [ao(now - 29 * DAY), t];
  if (key === 'month') return [`${t.slice(0, 7)}-01`, t];
  // mês passado
  const first = new Date(Date.UTC(m === 1 ? y - 1 : y, m === 1 ? 11 : m - 2, 1));
  const last = new Date(Date.UTC(y, m - 1, 0));
  return [first.toISOString().slice(0, 10), last.toISOString().slice(0, 10)];
}
const PRESETS: Array<[string, string]> = [['7', '7 dias'], ['30', '30 dias'], ['month', 'Este mês'], ['prev', 'Mês passado']];
const short = (d: string) => { const [, m, day] = d.split('-'); return `${Number(day)}/${Number(m)}`; };
const long = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('pt-PT', { weekday: 'short', day: 'numeric', month: 'short' });
/** Kz sem símbolo, para a folha de cálculo */
const plain = (minor: number) => String(Math.round(minor / 100));

/** Uma folha CSV (separador ";" e BOM, para abrir bem no Excel em português) */
function download(name: string, rows: Array<Array<string | number>>) {
  const csv = '﻿' + rows.map((r) => r.map((c) => (/[;"\n]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : c)).join(';')).join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Relatórios de vendas por período: dias, produtos, categorias, métodos e equipa. Exporta para Excel (CSV). */
export default function RelatoriosPage() {
  const { session, handleError } = useSession();
  const brand = useBrand();
  const [range, setRange] = useState<[string, string]>(() => preset('7'));
  const [active, setActive] = useState('7');
  const [data, setData] = useState<SalesReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await api.report(range[0], range[1]));
      setError(null);
    } catch (e) {
      setError(handleError(e) || null);
    }
  }, [range, handleError]);

  useEffect(() => {
    if (!session) return;
    setData(null);
    void load();
  }, [session, load]);

  const pick = (k: string) => { setActive(k); setRange(preset(k)); };
  const setFrom = (v: string) => { if (!v) return; setActive('custom'); setRange(([, to]) => [v, v > to ? v : to]); };
  const setTo = (v: string) => { if (!v) return; setActive('custom'); setRange(([from]) => [v < from ? v : from, v]); };

  const maxDay = useMemo(() => Math.max(1, ...(data?.days.map((d) => d.sales) ?? [1])), [data]);
  const best = useMemo(() => data?.days.reduce((a, d) => (d.sales > a.sales ? d : a), data.days[0]), [data]);
  const products = showAll ? data?.products ?? [] : (data?.products ?? []).slice(0, 10);
  const total = data?.totals.sales || 1;

  function exportCsv() {
    if (!data) return;
    const name = `${brand.restaurant || 'restaurante'}-${data.from}-a-${data.to}`.toLowerCase().replace(/[^a-z0-9-]+/g, '-');
    download(`${name}.csv`, [
      [`Relatório de vendas · ${brand.restaurant}`, `${data.from} a ${data.to}`],
      [],
      ['Dia', 'Vendas (Kz)', 'Recebido (Kz)', 'Pedidos', 'Contas'],
      ...data.days.map((d) => [d.date, plain(d.sales), plain(d.received), d.orders, d.tickets]),
      ['Total', plain(data.totals.sales), plain(data.totals.received), data.totals.orders, data.totals.tickets],
      [],
      ['Produto', 'Categoria', 'Quantidade', 'Vendas (Kz)'],
      ...data.products.map((p) => [p.name, p.category, p.qty, plain(p.amount)]),
      [],
      ['Método', 'Pagamentos', 'Recebido (Kz)'],
      ...data.methods.map((m) => [PAYMENT_LABEL[m.method] ?? m.method, m.count, plain(m.amount)]),
      [],
      ['Quem cobrou', 'Contas', 'Recebido (Kz)'],
      ...data.staff.map((s) => [s.name, s.tabs, plain(s.amount)]),
    ]);
  }

  return (
    <Shell
      title="Relatórios"
      subtitle={data ? `${long(data.from)} a ${long(data.to)} · valores com IVA` : 'A carregar…'}
      actions={<button type="button" className="btn" disabled={!data} onClick={exportCsv}><Icon name="download" />Exportar para Excel</button>}
    >
      <div className="page">
        <div className="toolbar">
          <div className="segmented" role="radiogroup" aria-label="Período">
            {PRESETS.map(([k, l]) => <button key={k} type="button" role="radio" className="segmented__btn" aria-checked={active === k} onClick={() => pick(k)}>{l}</button>)}
          </div>
          <span className="date-pick range-pick">
            <input type="date" aria-label="De" value={range[0]} max={todayAo()} onChange={(e) => setFrom(e.target.value)} />
            <span className="muted">a</span>
            <input type="date" aria-label="Até" value={range[1]} max={todayAo()} onChange={(e) => setTo(e.target.value)} />
          </span>
        </div>
        {error && <div className="alert alert--error" role="alert">{error}</div>}
        {!data ? (
          <div className="skeleton" />
        ) : (
          <>
            <div className="kpis">
              <div className="kpi"><span className="kpi__label">Vendas</span><span className="kpi__value">{kz(data.totals.sales)}</span><span className="kpi__note">{data.totals.orders} pedidos</span></div>
              <div className="kpi"><span className="kpi__label">Recebido na caixa</span><span className="kpi__value">{kz(data.totals.received)}</span><span className="kpi__note">pagamentos registados</span></div>
              <div className="kpi"><span className="kpi__label">Ticket médio</span><span className="kpi__value">{data.totals.tickets ? kz(data.totals.avgTicket) : '—'}</span><span className="kpi__note">{data.totals.tickets} contas</span></div>
              <div className="kpi"><span className="kpi__label">Pedidos recusados</span><span className="kpi__value">{data.totals.cancelledOrders}</span><span className="kpi__note">{kz(data.totals.cancelledAmount)} que não entraram</span></div>
            </div>

            <section className="panel" aria-labelledby="h-dias">
              <div className="panel__head">
                <div>
                  <h2 id="h-dias">Vendas por dia</h2>
                  <span className="panel__sub">{best && best.sales > 0 ? `Melhor dia: ${long(best.date)}, ${kz(best.sales)}` : 'Sem vendas neste período.'}</span>
                </div>
              </div>
              <div className="day-bars" role="img" aria-label={`Vendas por dia de ${data.from} a ${data.to}`} style={{ gridTemplateColumns: `repeat(${data.days.length}, minmax(0, 1fr))` }}>
                {data.days.map((d, i) => (
                  <div key={d.date} className="day-bars__col" tabIndex={0}>
                    <span className="day-bars__bar" style={{ height: `${(d.sales / maxDay) * 100}%` }} />
                    <span className="day-bars__tip" role="tooltip"><b>{long(d.date)}</b>{kz(d.sales)} · {d.tickets} contas</span>
                    {(data.days.length <= 14 || i % Math.ceil(data.days.length / 10) === 0) && <span className="day-bars__label">{short(d.date)}</span>}
                  </div>
                ))}
              </div>
            </section>

            <div className="cash-grid">
              <section className="panel" aria-labelledby="h-prod" style={{ gridColumn: 'span 2' }}>
                <h2 id="h-prod">Produtos</h2>
                {data.products.length === 0 ? <p className="empty">Sem vendas neste período.</p> : (
                  <>
                    <table className="tbl">
                      <thead><tr><th>Produto</th><th>Categoria</th><th className="r">Qtd.</th><th className="r">Vendas</th><th className="r">Peso</th></tr></thead>
                      <tbody>
                        {products.map((p) => (
                          <tr key={p.name}>
                            <th>{p.name}</th><td className="muted">{p.category}</td><td className="r num">{p.qty}</td><td className="r num">{kz(p.amount)}</td>
                            <td className="r num">{Math.round((p.amount / total) * 100)}%</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {data.products.length > 10 && <button type="button" className="link-btn" onClick={() => setShowAll((v) => !v)}>{showAll ? 'Mostrar só os 10 primeiros' : `Ver todos (${data.products.length})`}</button>}
                  </>
                )}
              </section>
              <section className="panel" aria-labelledby="h-cat">
                <h2 id="h-cat">Categorias</h2>
                {data.categories.length === 0 ? <p className="empty">—</p> : data.categories.map((c) => (
                  <div key={c.name} className="method-row">
                    <div className="method-row__top"><span>{c.name}</span><strong className="num">{kz(c.amount)}</strong></div>
                    <div className="bar"><span style={{ width: `${(c.amount / total) * 100}%` }} /></div>
                  </div>
                ))}
              </section>
              <section className="panel" aria-labelledby="h-met">
                <h2 id="h-met">Métodos de pagamento</h2>
                {data.methods.length === 0 ? <p className="empty">Sem pagamentos.</p> : data.methods.map((m) => (
                  <div key={m.method} className="method-row">
                    <div className="method-row__top"><span>{PAYMENT_LABEL[m.method] ?? m.method} <span className="muted">· {m.count}</span></span><strong className="num">{kz(m.amount)}</strong></div>
                    <div className="bar"><span style={{ width: `${(m.amount / (data.totals.received || 1)) * 100}%` }} /></div>
                  </div>
                ))}
              </section>
              <section className="panel" aria-labelledby="h-staff">
                <h2 id="h-staff">Quem cobrou</h2>
                {data.staff.length === 0 ? <p className="empty">Sem pagamentos.</p> : (
                  <table className="tbl">
                    <thead><tr><th>Pessoa</th><th className="r">Contas</th><th className="r">Recebido</th></tr></thead>
                    <tbody>{data.staff.map((s) => <tr key={s.name}><th>{s.name}</th><td className="r num">{s.tabs}</td><td className="r num">{kz(s.amount)}</td></tr>)}</tbody>
                  </table>
                )}
              </section>
            </div>
          </>
        )}
      </div>
    </Shell>
  );
}
