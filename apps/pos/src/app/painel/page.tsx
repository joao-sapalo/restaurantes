'use client';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Shell } from '../../components/Shell';
import { Icon, type IconName } from '../../components/icons';
import { api, canManage, kz, subscribe, type Dashboard, type PaymentMethod, type Period } from '../../lib/api';
import { useBrand } from '../../lib/brand';
import { useSession } from '../../lib/session';

const PERIODS: Array<{ id: Period; label: string }> = [
  { id: 'day', label: 'Hoje' },
  { id: 'week', label: '7 dias' },
  { id: 'month', label: '30 dias' },
];
const PAY: Record<PaymentMethod, { label: string; icon: IconName }> = {
  CASH: { label: 'Numerário', icon: 'money' },
  MULTICAIXA_EXPRESS: { label: 'Multicaixa Express', icon: 'mcx' },
  CARD_TPA: { label: 'Cartão Multicaixa (TPA)', icon: 'card' },
  TRANSFER: { label: 'Transferência', icon: 'transfer' },
};
const TZ = 'Africa/Luanda';
const int = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

/** Variação em relação ao período anterior. `upIsGood` define a cor (no tempo de cozinha, descer é bom). */
function delta(cur: number | null, prev: number | null, upIsGood: boolean, mode: 'pct' | 'min') {
  if (cur == null || prev == null || (mode === 'pct' && prev === 0)) return { text: '—', tone: 'flat', icon: 'minus' as IconName };
  const v = mode === 'pct' ? ((cur - prev) / prev) * 100 : cur - prev;
  const rounded = mode === 'pct' ? Math.round(v * 10) / 10 : Math.round(v);
  if (rounded === 0) return { text: mode === 'pct' ? '0%' : '0 min', tone: 'flat', icon: 'minus' as IconName };
  const abs = Math.abs(rounded).toLocaleString('pt-PT');
  return {
    text: `${rounded > 0 ? '+' : '−'}${abs}${mode === 'pct' ? '%' : ' min'}`,
    tone: rounded > 0 === upIsGood ? 'good' : 'bad',
    icon: (rounded > 0 ? 'up' : 'down') as IconName,
  };
}

/** Passo "redondo" para a escala (1, 2, 2,5 ou 5 × 10ⁿ). */
function niceStep(max: number, ticks = 4) {
  const raw = Math.max(max, 1) / ticks;
  const mag = 10 ** Math.floor(Math.log10(raw));
  return ([1, 2, 2.5, 5, 10].find((m) => m * mag >= raw) ?? 10) * mag;
}
/** Kz em formato curto para o eixo: 850 mil, 1,2 M. */
function shortKz(minor: number) {
  const v = minor / 100;
  if (v >= 1_000_000) return `${(v / 1_000_000).toLocaleString('pt-PT', { maximumFractionDigits: 1 })} M`;
  if (v >= 1000) return `${(v / 1000).toLocaleString('pt-PT', { maximumFractionDigits: 0 })} mil`;
  return String(Math.round(v));
}

export default function PainelPage() {
  const { session, handleError } = useSession();
  const brand = useBrand();
  const [period, setPeriod] = useState<Period>('day');
  const [data, setData] = useState<Dashboard | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hover, setHover] = useState<number | null>(null);
  const reloadTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const load = useCallback(
    async (p: Period) => {
      try {
        const d = await api.dashboard(p);
        setData(d);
        setError(null);
      } catch (e) {
        setError(handleError(e) || null);
      }
    },
    [handleError],
  );

  useEffect(() => {
    if (!session || !canManage(session.staff.role)) return;
    setData(null);
    setHover(null);
    void load(period);
    // Recarrega com os avisos em tempo real (agrupados) e, por segurança, a cada minuto.
    const unsub = subscribe(() => {
      clearTimeout(reloadTimer.current);
      reloadTimer.current = setTimeout(() => void load(period), 2000);
    });
    const id = setInterval(() => void load(period), 60_000);
    return () => {
      unsub();
      clearInterval(id);
      clearTimeout(reloadTimer.current);
    };
  }, [session, period, load]);

  const subtitle = useMemo(() => {
    if (!data) return brand.restaurant;
    const at = new Date(data.generatedAt);
    const day = at.toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long', timeZone: TZ });
    const time = at.toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
    return `${brand.restaurant} · ${day} · actualizado às ${time}`;
  }, [data, brand.restaurant]);

  if (!session) return null;

  if (!canManage(session.staff.role)) {
    return (
      <Shell active="painel" title="Painel">
        <div className="page">
          <p className="empty">O painel de gestão é só para o dono e o gerente. <Link href="/salao" className="text-link">Voltar ao salão</Link></p>
        </div>
      </Shell>
    );
  }

  const actions = (
    <>
      <div role="radiogroup" aria-label="Período" className="segmented">
        {PERIODS.map((p) => (
          <button key={p.id} type="button" role="radio" aria-checked={period === p.id} className="segmented__btn" onClick={() => setPeriod(p.id)}>
            {p.label}
          </button>
        ))}
      </div>
      <button type="button" className="btn" onClick={() => data && exportCsv(data)} disabled={!data}>
        <Icon name="download" size={18} />
        Exportar
      </button>
    </>
  );

  return (
    <Shell active="painel" title="Painel" subtitle={subtitle} actions={actions}>
      <div className="page" aria-busy={!data}>
        {error && <div className="alert alert--error" role="alert">{error}</div>}
        {!data ? (
          <>
            <div className="kpis">{Array.from({ length: 5 }, (_, i) => <div key={i} className="skeleton" style={{ minHeight: 104 }} />)}</div>
            <div className="skeleton" style={{ minHeight: 360 }} />
          </>
        ) : (
          <Overview data={data} hover={hover} setHover={setHover} />
        )}
      </div>
    </Shell>
  );
}

function Overview({ data, hover, setHover }: { data: Dashboard; hover: number | null; setHover: (i: number) => void }) {
  const { current: cur, previous: prev, occupancy } = data.kpis;
  const vs = data.labels.vs;
  const kpis = [
    { label: 'Vendas', value: kz(cur.sales), note: vs, d: delta(cur.sales, prev.sales, true, 'pct') },
    { label: 'Pedidos', value: int(cur.orders), note: vs, d: delta(cur.orders, prev.orders, true, 'pct') },
    { label: 'Ticket médio', value: cur.avgTicket ? kz(cur.avgTicket) : '—', note: 'por conta, ' + vs, d: delta(cur.avgTicket || null, prev.avgTicket || null, true, 'pct') },
    { label: 'Tempo médio na cozinha', value: cur.kitchenMinutes == null ? '—' : `${cur.kitchenMinutes} min`, note: 'meta: 15 min', d: delta(cur.kitchenMinutes, prev.kitchenMinutes, false, 'min') },
    { label: 'Mesas ocupadas', value: `${occupancy.occupied} de ${occupancy.total}`, note: 'agora, em tempo real', d: null },
  ];

  const payTotal = data.payments.reduce((s, p) => s + p.amount, 0);
  const payMax = Math.max(1, ...data.payments.map((p) => p.amount));
  const topMax = Math.max(1, ...data.top.map((t) => t.amount));

  return (
    <>
      <section aria-label="Indicadores" className="kpis">
        {kpis.map((k) => (
          <div key={k.label} className="kpi">
            <span className="kpi__label">{k.label}</span>
            <strong className="kpi__value">{k.value}</strong>
            <span className="kpi__note">
              {k.d && (
                <span className="delta" data-tone={k.d.tone}>
                  <Icon name={k.d.icon} size={14} stroke={2.4} />
                  {k.d.text}
                </span>
              )}
              {k.note}
            </span>
          </div>
        ))}
      </section>

      <div className="cols">
        <SalesChart data={data} hover={hover} setHover={setHover} />

        <section aria-labelledby="h-pag" className="panel narrow">
          <div>
            <h2 id="h-pag">Pagamentos por método</h2>
            <span className="panel__sub">Total recebido: {kz(payTotal)}</span>
          </div>
          {data.payments.map((p) => (
            <div key={p.method} className="pay">
              <div className="pay__row">
                <span>
                  <Icon name={PAY[p.method].icon} size={18} />
                  {PAY[p.method].label}
                </span>
                <span className="num">
                  <strong>{kz(p.amount)}</strong> <span className="muted">· {payTotal ? Math.round((p.amount / payTotal) * 100) : 0}%</span>
                </span>
              </div>
              <div className="meter" aria-hidden="true">
                <div style={{ width: `${(p.amount / payMax) * 100}%` }} />
              </div>
            </div>
          ))}
          <div className="note-box">
            <span>Contas fechadas</span>
            <strong>{int(data.closedTabs)}</strong>
          </div>
        </section>
      </div>

      <div className="cols">
        <section aria-labelledby="h-top" className="panel wide">
          <div className="panel__head">
            <h2 id="h-top">Produtos mais vendidos</h2>
            <Link href="/produtos" className="text-link">Ver todos os produtos</Link>
          </div>
          {data.top.length === 0 ? (
            <p className="empty">Ainda não há vendas neste período.</p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table className="tbl" style={{ minWidth: 520 }}>
                <thead>
                  <tr>
                    <th scope="col" style={{ width: '6%' }}>#</th>
                    <th scope="col" style={{ width: '38%' }}>Produto</th>
                    <th scope="col" className="r" style={{ width: '12%' }}>Qtd.</th>
                    <th scope="col" className="r" style={{ width: '18%' }}>Vendas</th>
                    <th scope="col" style={{ width: '26%' }}>Peso nas vendas</th>
                  </tr>
                </thead>
                <tbody>
                  {data.top.map((t, i) => {
                    const pct = cur.sales ? Math.round((t.amount / cur.sales) * 100) : 0;
                    return (
                      <tr key={t.dishId}>
                        <td className="muted num">{i + 1}</td>
                        <th scope="row">{t.name}</th>
                        <td className="r num">{int(t.qty)}</td>
                        <td className="r num"><strong>{kz(t.amount)}</strong></td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <div className="meter meter--thin" aria-hidden="true"><div style={{ width: `${(t.amount / topMax) * 100}%` }} /></div>
                            <span className="muted num" style={{ width: 40, textAlign: 'right', fontSize: 13 }}>{pct}%</span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section aria-labelledby="h-alertas" className="panel narrow">
          <h2 id="h-alertas">Precisa de atenção</h2>
          {data.alerts.length === 0 ? (
            <div className="alert-item" data-level="ok">
              <span className="alert-item__icon"><Icon name="check" size={16} stroke={2.4} /></span>
              <span className="alert-item__body">
                <span className="alert-item__level">Tudo em ordem</span>
                <strong>Nada a resolver agora</strong>
                <span>Sem produtos esgotados, atrasos na cozinha nem contas à espera.</span>
              </span>
            </div>
          ) : (
            data.alerts.map((a, i) => (
              <Link key={i} href={a.href} className="alert-item" data-level={a.level}>
                <span className="alert-item__icon">
                  <Icon name={a.kind === 'sold-out' ? 'alert' : a.kind === 'kitchen-late' ? 'clock' : 'cash'} size={16} stroke={2.2} />
                </span>
                <span className="alert-item__body">
                  <span className="alert-item__level">{a.level === 'critical' ? 'Crítico' : 'Atenção'}</span>
                  <strong>{a.title}</strong>
                  <span>{a.detail}</span>
                </span>
              </Link>
            ))
          )}
        </section>
      </div>
    </>
  );
}

/** Colunas = período actual; linha = período anterior. Um só eixo, em Kz com IVA. */
function SalesChart({ data, hover, setHover }: { data: Dashboard; hover: number | null; setHover: (i: number) => void }) {
  const { labels, current, previous } = data.series;
  const n = labels.length;
  const values = [...current.filter((v): v is number => v != null), ...previous];
  const step = niceStep(Math.max(0, ...values));
  const max = Math.max(step, Math.ceil(Math.max(0, ...values) / step) * step);
  const ticks = Array.from({ length: Math.round(max / step) + 1 }, (_, i) => i * step);
  const left = (i: number) => ((i + 0.5) / n) * 100;
  const best = current.reduce<number>((b, v, i) => (v != null && v > (current[b] ?? -1) ? i : b), 0);
  // Sem vendas em nenhum dos dois períodos não há "melhor" momento: a caixa só aparece ao passar o rato
  const empty = values.every((v) => v === 0);
  const active = hover ?? (empty ? -1 : best);
  const onRight = left(active) < 70;
  const every = n > 16 ? 5 : n > 8 ? 2 : 1;
  const lastPrev = previous.length - 1;
  const fmt = (v: number | null) => (v == null ? 'ainda sem vendas' : kz(v));
  const note =
    data.period === 'day'
      ? 'A hora actual ainda está a decorrer. Os indicadores comparam com o mesmo intervalo da semana passada, até à mesma hora.'
      : 'O dia de hoje ainda está a decorrer. Os indicadores comparam com o mesmo intervalo do período anterior.';

  return (
    <section aria-labelledby="h-vendas" className="panel wide">
      <div className="panel__head">
        <div>
          <h2 id="h-vendas">{data.labels.chartTitle}</h2>
          <span className="panel__sub">Kz, IVA incluído</span>
        </div>
        <div className="legend-key">
          <span><span className="swatch-bar" />{data.labels.current}</span>
          <span><span className="swatch-line" />{data.labels.previous}</span>
        </div>
      </div>
      <div className="chart">
        {ticks.map((t) => (
          <div key={t} className="chart__grid" data-zero={t === 0} style={{ bottom: `${(t / max) * 100}%` }}>
            <span className="chart__tick">{shortKz(t)}</span>
          </div>
        ))}
        {current.map((v, i) => (
          <button
            key={i} type="button" className="chart__slot" data-active={i === active}
            style={{ left: `${left(i)}%`, width: `${100 / n}%` }}
            onMouseEnter={() => setHover(i)} onFocus={() => setHover(i)} onClick={() => setHover(i)}
            aria-label={`${labels[i]}: ${fmt(v)}; ${data.labels.previous}: ${kz(previous[i])}`}
          >
            <span className="chart__bar" style={{ height: v == null ? 0 : `${(v / max) * 100}%` }} />
          </button>
        ))}
        <svg className="chart__line" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
          <polyline
            points={previous.map((v, i) => `${left(i) * 10},${100 - (v / max) * 100}`).join(' ')}
            fill="none" stroke="var(--chart2)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke"
          />
        </svg>
        {lastPrev >= 0 && <span className="chart__dot" style={{ left: `${left(lastPrev)}%`, bottom: `${(previous[lastPrev] / max) * 100}%` }} />}
        {active >= 0 && <div
          className="chart__tip" role="status"
          style={{ left: `${left(active) + (onRight ? 50 : -50) / n}%`, transform: onRight ? 'translateX(6px)' : 'translateX(calc(-100% - 6px))' }}
        >
          <strong>{labels[active]}</strong>
          <span><i><span className="swatch-bar" style={{ width: 8, height: 8 }} />{data.labels.current}</i><b>{current[active] == null ? '—' : kz(current[active]!)}</b></span>
          <span><i><span className="swatch-line" style={{ width: 10 }} />{data.labels.previous}</i><b>{kz(previous[active])}</b></span>
        </div>}
      </div>
      <div className="chart__x" aria-hidden="true">
        {labels.map((l, i) => (i % every === 0 ? <span key={i} style={{ left: `${left(i)}%` }}>{l}</span> : null))}
      </div>
      <span className="panel__sub" style={{ fontSize: 12 }}>{note}</span>
    </section>
  );
}

/** CSV para Excel (separador ";" e BOM, como o Excel em português espera). */
function exportCsv(d: Dashboard) {
  const kzPlain = (minor: number | null) => (minor == null ? '' : (minor / 100).toFixed(2).replace('.', ','));
  const rows: string[][] = [
    ['Período', d.labels.current], ['Gerado em', new Date(d.generatedAt).toLocaleString('pt-PT', { timeZone: TZ })], [],
    ['Indicador', d.labels.current, d.labels.previous],
    ['Vendas (Kz)', kzPlain(d.kpis.current.sales), kzPlain(d.kpis.previous.sales)],
    ['Pedidos', String(d.kpis.current.orders), String(d.kpis.previous.orders)],
    ['Ticket médio (Kz)', kzPlain(d.kpis.current.avgTicket), kzPlain(d.kpis.previous.avgTicket)],
    ['Tempo médio na cozinha (min)', String(d.kpis.current.kitchenMinutes ?? ''), String(d.kpis.previous.kitchenMinutes ?? '')], [],
    [d.series.unit === 'hour' ? 'Hora' : 'Dia', `${d.labels.current} (Kz)`, `${d.labels.previous} (Kz)`],
    ...d.series.labels.map((l, i) => [l, kzPlain(d.series.current[i]), kzPlain(d.series.previous[i])]), [],
    ['Método de pagamento', 'Total (Kz)'], ...d.payments.map((p) => [PAY[p.method].label, kzPlain(p.amount)]), [],
    ['Produto', 'Quantidade', 'Vendas (Kz)'], ...d.top.map((t) => [t.name, String(t.qty), kzPlain(t.amount)]),
  ];
  const csv = rows.map((r) => r.map((c) => (/[;"\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(';')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: `painel-${d.period}-${d.generatedAt.slice(0, 10)}.csv` });
  a.click();
  URL.revokeObjectURL(url);
}
