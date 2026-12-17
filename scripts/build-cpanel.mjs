#!/usr/bin/env node
/**
 * Compila o menu, a caixa (POS) e a cozinha (KDS) para um alojamento cPanel com Node (Passenger).
 *
 *   node scripts/build-cpanel.mjs --api https://api-restaurante.exemplo.ao --cozinha https://cozinha-restaurante.exemplo.ao [menu pos kds]
 *
 * Cada app sai em .cpanel/<app>/ como versão autónoma do Next (output: 'standalone'): já traz as
 * dependências de que precisa, por isso no servidor não se instala nem compila nada. O ficheiro de
 * arranque para o cPanel ("Application startup file") é app.js.
 * Os endereços entram no "next build" (NEXT_PUBLIC_*): mudá-los obriga a compilar de novo.
 */
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args.splice(i, 2)[1] : undefined;
};
const api = opt('api');
const kds = opt('cozinha');
const restaurant = opt('restaurante') ?? 'abt-restaurante';
if (!api?.startsWith('https://') || !kds?.startsWith('https://')) {
  console.error('Uso: node scripts/build-cpanel.mjs --api https://api.… --cozinha https://cozinha.… [menu pos kds]');
  process.exit(1);
}
const APPS = { menu: '@mesaviva/menu', pos: '@mesaviva/pos', kds: '@mesaviva/kds' };
const chosen = args.length ? args : Object.keys(APPS);

for (const app of chosen) {
  if (!APPS[app]) { console.error(`App desconhecida: ${app}`); process.exit(1); }
  const dir = join('apps', app);
  console.log(`\n==> ${app}: next build (standalone)`);
  rmSync(join(dir, '.next'), { recursive: true, force: true });
  const r = spawnSync('pnpm', ['--filter', APPS[app], 'build'], {
    stdio: 'inherit',
    shell: true,
    env: {
      ...process.env,
      NODE_ENV: 'production',
      NEXT_STANDALONE: '1',
      NEXT_TELEMETRY_DISABLED: '1',
      NEXT_PUBLIC_API_URL: api,
      NEXT_PUBLIC_KDS_URL: kds,
      NEXT_PUBLIC_RESTAURANT: restaurant,
    },
  });
  if (r.status !== 0) process.exit(r.status ?? 1);

  // Monta a pasta para enviar: servidor autónomo + ficheiros estáticos + public/
  const out = join('.cpanel', app);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  cpSync(join(dir, '.next', 'standalone'), out, { recursive: true, dereference: true });
  cpSync(join(dir, '.next', 'static'), join(out, 'apps', app, '.next', 'static'), { recursive: true });
  if (existsSync(join(dir, 'public'))) cpSync(join(dir, 'public'), join(out, 'apps', app, 'public'), { recursive: true });
  // Ficheiro de arranque do Passenger: corre o servidor do Next na pasta da app
  writeFileSync(join(out, 'app.js'), `// Arranque no cPanel (Passenger). Gerado por scripts/build-cpanel.mjs.
process.env.NODE_ENV = 'production';
process.chdir(__dirname + '/apps/${app}');
require('./apps/${app}/server.js');
`);
  writeFileSync(join(out, 'package.json'), JSON.stringify({ name: `abt-${app}`, private: true, main: 'app.js' }, null, 2));
  console.log(`Pronto: ${out}`);
}
