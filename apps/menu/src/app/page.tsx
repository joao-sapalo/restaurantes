import Link from 'next/link';

const THEMES = ['Clássico', 'Minimal', 'Street', 'Gourmet', 'Tropical', 'Dark Lux', 'Café', 'Fast', 'Família'];

/** Página de desenvolvimento: simula a leitura dos QR. */
export default function DevIndex() {
  return (
    <main style={{ fontFamily: 'system-ui, sans-serif', padding: 32, maxWidth: 560 }}>
      <h1>MesaViva: ambiente local</h1>
      <h2>Restaurantes (cada um com o seu tema)</h2>
      <ul>
        <li><Link href="/t/mesa-5?r=demo">Sabores da Banda, mesa 5</Link> <small>(tema Clássico)</small></li>
        <li><Link href="/t/mesa-1?r=marisqueira">Marisqueira da Ilha, mesa 1</Link> <small>(tema Minimal)</small></li>
      </ul>
      <h2>Pré-visualizar os 9 temas</h2>
      <ol>
        {THEMES.map((name, i) => (
          <li key={name} style={{ margin: '6px 0' }}>
            <Link href={`/t/mesa-5?r=demo&tema=t0${i + 1}`}>{name}</Link>
            {i > 1 && <small style={{ color: '#888' }}> (por desenhar)</small>}
          </li>
        ))}
      </ol>
    </main>
  );
}
