'use client';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useEffect, useState } from 'react';
import { Icon, Shell } from '../../../../components/Shell';
import { QrSheet } from '../../../../components/QrSheet';
import { api, type TenantDetail } from '../../../../lib/api';

export default function QrPage() {
  return (
    <Shell>
      <Qr />
    </Shell>
  );
}

function Qr() {
  const { id } = useParams<{ id: string }>();
  const [t, setT] = useState<TenantDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { api.tenant(id).then(setT).catch((e: Error) => setError(e.message)); }, [id]);

  if (error) return <div className="alert alert--error" role="alert">{error}</div>;
  if (!t) return <p className="empty">A carregar…</p>;
  return (
    <>
      <div className="no-print">
        <Link href={`/r/${t.id}`} className="crumb"><Icon name="back" size={16} /> {t.name}</Link>
        <div className="page__head">
          <div>
            <h1 className="page__title">QR das mesas</h1>
            <p className="page__sub">{t.tables.length} mesas · imprima em A4 (3 por linha) e cole um em cada mesa.</p>
          </div>
          <div className="page__spacer" />
          <button type="button" className="btn btn--primary btn--lg" onClick={() => window.print()}><Icon name="print" /> Imprimir</button>
        </div>
        {!t.menuHost && <div className="alert alert--warn" style={{ marginBottom: 16 }}>Estes QR apontam para o endereço de teste. Antes de imprimir para o restaurante, a marca precisa de um domínio (Contas e marcas).</div>}
      </div>
      <QrSheet restaurant={t.name} tables={t.tables} />
    </>
  );
}
