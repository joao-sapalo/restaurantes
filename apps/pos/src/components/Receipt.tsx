'use client';
import { useCallback, useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { api, type PaymentMethod, type Receipt } from '../lib/api';

const METHOD: Record<PaymentMethod, string> = {
  CARD_TPA: 'TPA (Multicaixa)',
  CASH: 'Numerário',
  MULTICAIXA_EXPRESS: 'Multicaixa Express',
  TRANSFER: 'Transferência',
};
/** Kz sem casas decimais, com espaço nos milhares (como nos talões de papel). */
const fmt = (minor: number) => String(Math.round(minor / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const when = (iso: string) =>
  new Date(iso).toLocaleString('pt-AO', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Luanda' });

/** Talão em papel de 80 mm: o mesmo desenho da pré-visualização nas Definições. */
export function ReceiptView({ r }: { r: Receipt }) {
  const { restaurant: rest } = r;
  return (
    <div className="receipt">
      <div className="receipt__head">
        {rest.logoUrl && <img src={rest.logoUrl} alt="" />}
        <strong style={{ fontSize: 14 }}>{rest.name}</strong>
        {rest.address && <span>{rest.address}</span>}
        {(rest.phone || rest.nif) && <span>{[rest.phone && `Tel. ${rest.phone}`, rest.nif && `NIF ${rest.nif}`].filter(Boolean).join(' · ')}</span>}
      </div>
      <div className="receipt__sec">
        <div className="receipt__row"><strong>{r.final ? 'TALÃO DE PAGAMENTO' : 'CONTA PARA CONFERIR'}</strong><span>Nº {r.number}</span></div>
        <div className="receipt__row"><span>{r.table} · {r.people} pess.</span><span>{when(r.closedAt ?? new Date().toISOString())}</span></div>
        {(r.waiter || r.cashier) && (
          <div className="receipt__row receipt__muted">
            <span>{r.waiter ? `Atendeu: ${r.waiter.split(' ')[0]}` : ''}</span>
            <span>{r.final && r.cashier ? `Caixa: ${r.cashier.split(' ')[0]}` : ''}</span>
          </div>
        )}
      </div>
      <div className="receipt__sec">
        {r.lines.map((l, i) => (
          <div key={i}>
            <div className="receipt__row"><span>{l.quantity} {l.name}</span><span>{fmt(l.total)}</span></div>
            {l.options.length > 0 && <div className="receipt__muted" style={{ paddingLeft: 12 }}>{l.options.join(', ')}</div>}
            {l.quantity > 1 && <div className="receipt__muted" style={{ paddingLeft: 12 }}>{l.quantity} × {fmt(l.unitPrice)}</div>}
          </div>
        ))}
        {r.lines.length === 0 && <span className="receipt__muted">Sem consumo.</span>}
      </div>
      <div className="receipt__sec">
        {r.service > 0 && (
          <>
            <div className="receipt__row"><span>Subtotal</span><span>{fmt(r.subtotal)}</span></div>
            <div className="receipt__row"><span>Taxa de serviço {r.serviceRate}%</span><span>{fmt(r.service)}</span></div>
          </>
        )}
        <div className="receipt__row receipt__total"><span>TOTAL Kz</span><span>{fmt(r.total)}</span></div>
        <div className="receipt__row receipt__muted"><span>IVA incluído</span><span>{fmt(r.vat)}</span></div>
        {r.payments.map((p, i) => (
          <div key={i}>
            <div className="receipt__row receipt__muted">
              <span>Pago · {METHOD[p.method] ?? p.method}{p.reference ? ` · ${p.reference}` : ''}</span><span>{fmt(p.amount)}</span>
            </div>
            {p.method === 'CASH' && p.received != null && p.received > p.amount && (
              <div className="receipt__row receipt__muted"><span style={{ paddingLeft: 12 }}>Recebido {fmt(p.received)} · troco</span><span>{fmt(p.change ?? 0)}</span></div>
            )}
          </div>
        ))}
        {!r.final && r.paid > 0 && <div className="receipt__row"><strong>Em falta</strong><strong>{fmt(r.remaining)}</strong></div>}
        {r.customerNif && <div className="receipt__row receipt__muted"><span>NIF do cliente</span><span>{r.customerNif}</span></div>}
      </div>
      {rest.receiptFooter && <div className="receipt__sec" style={{ textAlign: 'center' }}>{rest.receiptFooter}</div>}
      <div className="receipt__muted" style={{ textAlign: 'center', fontSize: 10 }}>Documento interno · não serve de factura</div>
    </div>
  );
}

/**
 * Imprime o talão de uma conta na impressora do aparelho (talão de 80 mm).
 * O talão é desenhado fora do ecrã (só aparece na impressão) e a janela de imprimir abre a seguir.
 */
export function useReceiptPrinter(onError: (e: unknown) => void) {
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [busy, setBusy] = useState(false);

  const print = useCallback(async (tabId: string) => {
    setBusy(true);
    try {
      setReceipt(await api.receipt(tabId));
    } catch (e) {
      onError(e);
    } finally {
      setBusy(false);
    }
  }, [onError]);

  useEffect(() => {
    if (!receipt) return;
    // Espera o logótipo carregar (se houver) antes de abrir a janela de imprimir
    const img = document.querySelector<HTMLImageElement>('.print-receipt img');
    const go = () => requestAnimationFrame(() => { window.print(); setReceipt(null); });
    if (img && !img.complete) {
      img.addEventListener('load', go, { once: true });
      img.addEventListener('error', go, { once: true });
      return;
    }
    const id = requestAnimationFrame(() => { window.print(); setReceipt(null); });
    return () => cancelAnimationFrame(id);
  }, [receipt]);

  const sheet = receipt ? createPortal(<div className="print-only print-receipt" aria-hidden="true"><ReceiptView r={receipt} /></div>, document.body) : null;
  return { print, printing: busy, sheet };
}
