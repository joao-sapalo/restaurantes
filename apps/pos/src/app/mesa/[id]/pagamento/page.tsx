'use client';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, kz, since, type PaymentMethod, type TableDetail } from '../../../../lib/api';
import { useNow, useSession } from '../../../../lib/session';
import { useBrand } from '../../../../lib/brand';
import { Shell, Toast } from '../../../../components/Shell';
import { Icon, type IconName } from '../../../../components/icons';
import { useReceiptPrinter } from '../../../../components/Receipt';

/** O cartão Multicaixa no TPA é o meio principal; os outros ficam disponíveis. */
const METHODS: Array<{ id: PaymentMethod; label: string; icon: IconName }> = [
  { id: 'CARD_TPA', label: 'Cartão Multicaixa (TPA)', icon: 'card' },
  { id: 'CASH', label: 'Numerário', icon: 'money' },
  { id: 'MULTICAIXA_EXPRESS', label: 'Multicaixa Express', icon: 'mcx' },
  { id: 'TRANSFER', label: 'Transferência', icon: 'transfer' },
];
const REFERENCE_LABEL: Partial<Record<PaymentMethod, string>> = {
  CARD_TPA: 'Nº do talão do TPA (opcional)',
  MULTICAIXA_EXPRESS: 'Referência da operação (opcional)',
  TRANSFER: 'Referência da transferência (opcional)',
};
const METHOD_LABEL = Object.fromEntries(METHODS.map((m) => [m.id, m.label])) as Record<string, string>;
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', 'back'] as const;

type Split = 'ALL' | 'PEOPLE';

export default function PagamentoPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { session, handleError } = useSession();
  const now = useNow();
  const [detail, setDetail] = useState<TableDetail | null>(null);
  const brand = useBrand();
  // Forma de pagamento por defeito: a que o restaurante escolheu nas Definições (TPA se nada for dito)
  const [chosen, setMethod] = useState<PaymentMethod | null>(null);
  const method = chosen ?? brand.defaultPayment;
  const [reference, setReference] = useState('');
  const [split, setSplit] = useState<Split>('ALL');
  const [parts, setParts] = useState(2);
  /** Valor recebido em numerário, em Kz inteiros (como se digita). */
  const [receivedKz, setReceivedKz] = useState('');
  const [withNif, setWithNif] = useState(false);
  const [nif, setNif] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  /** Conta acabada de fechar: fica no ecrã para imprimir o talão. */
  const [closed, setClosed] = useState<{ tabId: string; change: number } | null>(null);
  const [serviceBusy, setServiceBusy] = useState(false);
  const onPrintError = useCallback((e: unknown) => setError(handleError(e) || null), [handleError]);
  const printer = useReceiptPrinter(onPrintError);

  const load = useCallback(async () => {
    try {
      const d = await api.table(id);
      setDetail(d);
      if (d.tab) setParts(Math.max(2, d.tab.people));
    } catch (e) {
      setError(handleError(e) || null);
    }
  }, [id, handleError]);

  useEffect(() => {
    if (session) void load();
  }, [session, load]);

  const tab = detail?.tab;
  const remaining = tab?.remaining ?? 0;
  /**
   * Valor deste pagamento (unidades mínimas). Na divisão, cada parte é o total ÷ pessoas
   * (arredondado ao Kz para cima); a última paga o que faltar.
   */
  const total = tab?.total ?? 0;
  const amount = useMemo(() => {
    if (split === 'ALL') return remaining;
    const perPart = Math.ceil(total / parts / 100) * 100;
    return Math.min(perPart, remaining);
  }, [split, parts, remaining, total]);
  const received = method === 'CASH' ? (receivedKz ? Number(receivedKz) * 100 : amount) : amount;
  const change = Math.max(0, received - amount);
  const cashShort = method === 'CASH' && received < amount;
  const nifInvalid = withNif && !/^[0-9A-Z]{9,14}$/.test(nif);
  const referenceInvalid = method !== 'CASH' && !/^[0-9A-Za-z \-/]{0,40}$/.test(reference);

  const quick = useMemo(() => {
    const kzAmount = Math.ceil(amount / 100);
    const steps = [1000, 5000, 10000, 20000, 50000];
    const set = new Set<number>([kzAmount]);
    for (const s of steps) set.add(Math.ceil(kzAmount / s) * s);
    return [...set].sort((a, b) => a - b).slice(0, 4);
  }, [amount]);

  function press(k: (typeof KEYS)[number]) {
    if (k === 'back') return setReceivedKz((v) => v.slice(0, -1));
    setReceivedKz((v) => (v + k).replace(/^0+/, '').slice(0, 9));
  }

  async function confirm() {
    if (!tab || amount <= 0) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api.pay(tab.id, {
        method, amount,
        received: method === 'CASH' ? received : undefined,
        customerNif: withNif ? nif : undefined,
        reference: method !== 'CASH' && reference.trim() ? reference.trim() : undefined,
      });
      setReceivedKz('');
      setReference('');
      if (r.closed) {
        setClosed({ tabId: tab.id, change: r.change });
      } else {
        setToast(`Pagamento registado${r.change > 0 ? ` · troco ${kz(r.change)}` : ''}. Falta ${kz(r.remaining)}.`);
        setTimeout(() => setToast(null), 3000);
        await load();
      }
    } catch (e) {
      setError(handleError(e) || null);
    } finally {
      setBusy(false);
    }
  }

  /** Liga ou desliga a taxa de serviço nesta conta (só antes do primeiro pagamento). */
  async function toggleService(apply: boolean) {
    if (!tab) return;
    setServiceBusy(true);
    setError(null);
    try {
      await api.setService(tab.id, apply);
      await load();
    } catch (e) {
      setError(handleError(e) || null);
    } finally {
      setServiceBusy(false);
    }
  }

  return (
    <Shell
      active="salao"
      back={`/mesa/${id}`}
      title={detail ? `Cobrar · ${detail.table.label}` : 'Cobrar'}
      subtitle={tab ? `${tab.people} pessoa(s) · aberta há ${since(tab.openedAt, now)}` : ''}
    >
      <section className="pay-main" aria-label="Resumo da conta">
        {!tab && detail && !closed && <p className="empty">Esta mesa não tem nenhuma conta aberta.</p>}
        {closed && !tab && <p className="empty">Conta fechada. Pode imprimir o talão ao lado.</p>}
        {tab && (
          <>
            <div className="card">
              <h2>Consumo</h2>
              {tab.items.filter((i) => i.status !== 'CANCELLED').map((i) => (
                <div key={i.id} className="row">
                  <span>{i.quantity}× {i.name}</span>
                  <span className="num">{kz(i.unitPrice * i.quantity)}</span>
                </div>
              ))}
              {(tab.serviceOffer > 0 || tab.service > 0) && (
                <>
                  <div className="row"><span>Subtotal</span><span className="num">{kz(tab.subtotal)}</span></div>
                  <div className="row pay-service">
                    <label className="check" style={{ margin: 0 }}>
                      <input
                        type="checkbox"
                        checked={tab.service > 0 || tab.serviceRate > 0}
                        disabled={serviceBusy || tab.paid > 0 || !!closed}
                        onChange={(e) => toggleService(e.target.checked)}
                      />
                      Taxa de serviço {tab.serviceRate || tab.serviceOffer}%{tab.paid > 0 ? ' (já não se muda: há pagamentos)' : ' · só se o cliente aceitar'}
                    </label>
                    <span className="num">{tab.serviceRate > 0 ? kz(tab.service) : '—'}</span>
                  </div>
                </>
              )}
              <div className="row muted"><span>Inclui IVA (14%)</span><span className="num">{kz(Math.round((tab.subtotal * 14) / 114))}</span></div>
              <div className="row total-row"><span>Total</span><strong className="num">{kz(tab.total)}</strong></div>
              {tab.payments.map((p) => (
                <div key={p.id} className="row muted">
                  <span>Pago · {METHOD_LABEL[p.method] ?? p.method}{p.reference ? ` · ${p.reference}` : ''}</span>
                  <span className="num">−{kz(p.amount)}</span>
                </div>
              ))}
              {tab.paid > 0 && <div className="row total-row"><span>Em falta</span><strong className="num">{kz(remaining)}</strong></div>}
            </div>

            {!closed && <div className="card">
              <h2>Dividir a conta</h2>
              <div className="segmented" role="radiogroup" aria-label="Divisão">
                <button type="button" role="radio" className="segmented__btn" aria-checked={split === 'ALL'} onClick={() => setSplit('ALL')}>Pagar tudo</button>
                <button type="button" role="radio" className="segmented__btn" aria-checked={split === 'PEOPLE'} onClick={() => setSplit('PEOPLE')}>Por pessoas</button>
              </div>
              {split === 'PEOPLE' && (
                <div className="row">
                  <div className="stepper">
                    <button type="button" className="icon-btn" aria-label="Menos uma parte" onClick={() => setParts((p) => Math.max(2, p - 1))}>−</button>
                    <strong className="num">{parts}</strong>
                    <button type="button" className="icon-btn" aria-label="Mais uma parte" onClick={() => setParts((p) => Math.min(50, p + 1))}>+</button>
                  </div>
                  <span className="muted num">{kz(amount)} por pessoa</span>
                </div>
              )}
            </div>}
          </>
        )}
      </section>

      <aside className="pay-side" aria-label="Pagamento">
        {closed ? (
          <div className="pay-done" role="status">
            <strong>Conta fechada</strong>
            {closed.change > 0 && <span>Troco a entregar: <strong className="num">{kz(closed.change)}</strong></span>}
            <button type="button" className="btn btn--primary btn--lg btn--block" disabled={printer.printing} onClick={() => printer.print(closed.tabId)}>
              {printer.printing ? 'A preparar…' : 'Imprimir talão'}
            </button>
            <button type="button" className="btn btn--lg btn--block" onClick={() => router.replace('/salao')}>Voltar ao salão</button>
            {error && <div className="alert alert--error" role="alert">{error}</div>}
          </div>
        ) : (<>
        {tab && (
          <button type="button" className="btn btn--block" disabled={printer.printing} onClick={() => printer.print(tab.id)}>
            {printer.printing ? 'A preparar…' : 'Imprimir conta para o cliente conferir'}
          </button>
        )}
        <div className="field">
          Método de pagamento
          <div className="choices" role="radiogroup" aria-label="Método de pagamento">
            {METHODS.map((m) => (
              <button key={m.id} type="button" role="radio" className="choice" aria-checked={method === m.id} onClick={() => setMethod(m.id)}>
                <Icon name={m.icon} /> {m.label}
              </button>
            ))}
          </div>
        </div>

        <div className="display"><span className="muted">A pagar agora</span><strong className="num">{kz(amount)}</strong></div>

        {method === 'CASH' && (
          <>
            <div className="display">
              <span className="muted">Recebido</span>
              <strong className="num" aria-live="polite">{kz(received)}</strong>
            </div>
            <div className="quick">
              {quick.map((q) => (
                <button key={q} type="button" className="num" onClick={() => setReceivedKz(String(q))}>{kz(q * 100)}</button>
              ))}
            </div>
            <div className="keypad">
              {KEYS.map((k) => (
                <button key={k} type="button" onClick={() => press(k)} aria-label={k === 'back' ? 'Apagar' : k}>{k === 'back' ? '⌫' : k}</button>
              ))}
            </div>
            <div className="row total-row">
              <span>Troco</span>
              <strong className="num">{cashShort ? '—' : kz(change)}</strong>
            </div>
          </>
        )}

        {method === 'CARD_TPA' && (
          <div className="alert" role="note">
            Marque <strong className="num">{kz(amount)}</strong> no TPA e passe o cartão. Confirme aqui só depois de o TPA aprovar e imprimir o talão.
          </div>
        )}

        {method !== 'CASH' && (
          <label className="field">
            {REFERENCE_LABEL[method]}
            <input className="input" inputMode="numeric" maxLength={40} value={reference} onChange={(e) => setReference(e.target.value)} aria-invalid={referenceInvalid} />
          </label>
        )}

        <label className="check">
          <input type="checkbox" checked={withNif} onChange={(e) => setWithNif(e.target.checked)} />
          Factura com NIF do cliente
        </label>
        {withNif && (
          <input className="input" inputMode="numeric" placeholder="NIF" value={nif} onChange={(e) => setNif(e.target.value.toUpperCase().replace(/\s/g, ''))} aria-label="NIF do cliente" aria-invalid={nifInvalid} />
        )}

        {cashShort && <div className="alert" role="alert">O valor recebido não cobre o pagamento.</div>}
        {error && <div className="alert alert--error" role="alert">{error}</div>}

        <button type="button" className="btn btn--primary btn--lg btn--block" disabled={!tab || amount <= 0 || busy || cashShort || nifInvalid || referenceInvalid} onClick={confirm}>
          {busy ? 'A registar…' : method === 'CARD_TPA' ? `TPA aprovado · confirmar ${kz(amount)}` : `Confirmar ${kz(amount)}`}
        </button>
        <p className="muted">O recibo fiscal certificado (AGT) ainda não está ligado: este ecrã regista o pagamento e fecha a conta.</p>
        </>)}
      </aside>
      {printer.sheet}
      <Toast message={toast} />
    </Shell>
  );
}
