const THEMES = ['Clássico', 'Minimal', 'Street', 'Gourmet', 'Tropical', 'Dark Lux', 'Café', 'Fast', 'Família'];

/**
 * Página de desenvolvimento. Os QR das mesas têm tokens aleatórios (impossíveis de adivinhar),
 * por isso já não há links fixos aqui: o seed do backend escreve-os num ficheiro local.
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
      <p>
        Em produção, o gerente vê e renova os QR das mesas na área de gestão. Renovar invalida o QR antigo.
      </p>
      <h2>Pré-visualizar os 9 temas</h2>
      <p>Acrescente <code>&amp;tema=t01</code> … <code>&amp;tema=t09</code> ao link de uma mesa:</p>
      <ol>
        {THEMES.map((name, i) => (
          <li key={name}>
            <code>t0{i + 1}</code> {name}
            {i > 1 && <small style={{ color: '#888' }}> (por desenhar)</small>}
          </li>
        ))}
      </ol>
    </main>
  );
}
