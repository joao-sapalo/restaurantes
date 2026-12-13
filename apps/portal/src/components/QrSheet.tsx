'use client';
import QRCode from 'qrcode';
import { useEffect, useState } from 'react';

/**
 * Cartões de QR para imprimir e colar nas mesas (3 por linha em A4).
 * O QR é gerado no browser: os links das mesas não saem para nenhum serviço externo.
 */
export function QrSheet({ restaurant, tables }: { restaurant: string; tables: Array<{ label: string; url: string }> }) {
  const [svgs, setSvgs] = useState<string[]>([]);

  useEffect(() => {
    let alive = true;
    Promise.all(tables.map((t) => QRCode.toString(t.url, { type: 'svg', errorCorrectionLevel: 'M', margin: 1 }))).then((s) => alive && setSvgs(s));
    return () => { alive = false; };
  }, [tables]);

  return (
    <div className="qr-sheet">
      {tables.map((t, i) => (
        <figure key={t.url} className="qr-card" style={{ margin: 0 }}>
          <span className="qr-card__name">{restaurant}</span>
          {/* SVG gerado pela biblioteca a partir do link da mesa */}
          <div style={{ width: '100%', display: 'grid', placeItems: 'center', minHeight: 150 }} dangerouslySetInnerHTML={{ __html: svgs[i] ?? '' }} role="img" aria-label={`QR da ${t.label}`} />
          <span className="qr-card__table">{t.label}</span>
          <figcaption className="qr-card__hint">Aponte a câmara para ver o menu e pedir</figcaption>
        </figure>
      ))}
    </div>
  );
}
