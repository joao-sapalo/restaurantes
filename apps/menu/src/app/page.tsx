/**
 * Página de desenvolvimento. Os QR das mesas têm tokens aleatórios (impossíveis de adivinhar),
 * por isso não há links fixos aqui: o seed do backend escreve-os num ficheiro local.
 */
export default function DevIndex() {
  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', padding: 32, maxWidth: 620, lineHeight: 1.5 }}>
      <h1>MesaViva: ambiente local</h1>
      <h2>Abrir o menu de uma mesa</h2>
      <p>
        Os links de todas as mesas estão em <code>backend/.qr-links.local.json</code>, criado pelo <code>pnpm db:seed</code>.
        Cada link é o que o QR impresso na mesa contém (<code>/t/&lt;token&gt;?r=&lt;restaurante&gt;</code>).
      </p>
      <p>O menu usa as cores da marca do restaurante. Em produção, o gerente vê e renova os QR das mesas na área de gestão.</p>
    </main>
  );
}
