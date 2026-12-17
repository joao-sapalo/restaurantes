// Copia o menu do ABT Restaurante (da API local) para a versão de demonstração, que abre sem servidor.
// Uso: com a API a correr (porta 3001), `node scripts/demo-data.mjs`.
// Escreve src/demo/data.json e as fotografias em public/img/.
import { mkdir, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';

const API = process.env.API_URL ?? 'http://localhost:3001';
const TENANT = process.env.RESTAURANT ?? 'abt-restaurante';
const get = async (p) => {
  const r = await fetch(`${API}${p}`, { headers: { 'x-tenant': TENANT } });
  if (!r.ok) throw new Error(`${p}: ${r.status}`);
  return r.json();
};

await mkdir('public/img', { recursive: true });
const copy = async (url) => {
  if (!url) return url;
  const name = basename(new URL(url).pathname);
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${url}: ${r.status}`);
  await writeFile(`public/img/${name}`, Buffer.from(await r.arrayBuffer()));
  return `/img/${name}`;
};

const restaurant = await get('/tenant');
const menu = await get('/menu');
restaurant.logoUrl = await copy(restaurant.logoUrl);
let n = 0;
for (const c of menu) {
  for (const d of c.dishes) {
    d.media = { imageUrl: await copy(d.media?.imageUrl) };
    // Na demonstração todos os pratos se podem escolher; os preços ficam "a indicar" enquanto forem 0
    d.available = true;
    n++;
  }
}
await mkdir('src/demo', { recursive: true });
await writeFile('src/demo/data.json', JSON.stringify({ restaurant, menu, tableLabel: 'Mesa 1' }, null, 2));
console.log(`Demonstração: ${menu.length} categorias, ${n} pratos.`);
