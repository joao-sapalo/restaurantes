// Compila a versão de demonstração do menu: um site estático (sem servidor) em .demo/out/.
// Monta em .demo/ uma cópia só com o menu da mesa (sem as páginas que precisam da API) e corre o next build lá.
// Antes: `node scripts/demo-data.mjs` com a API a correr, para copiar os pratos e as fotografias.
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';

if (!existsSync('src/demo/data.json')) {
  console.error('Falta src/demo/data.json: corra primeiro `node scripts/demo-data.mjs` com a API ligada.');
  process.exit(1);
}
rmSync('.demo', { recursive: true, force: true });
cpSync('src', '.demo/src', { recursive: true });
cpSync('public', '.demo/public', { recursive: true });
for (const p of ['app/page.tsx', 'app/t', 'app/robots.ts', 'app/sitemap.ts', 'demo/page.tsx']) rmSync(`.demo/src/${p}`, { recursive: true, force: true });
cpSync('src/demo/page.tsx', '.demo/src/app/page.tsx');
cpSync('tsconfig.json', '.demo/tsconfig.json');
cpSync('next-env.d.ts', '.demo/next-env.d.ts');
writeFileSync('.demo/next.config.mjs', `export default {
  transpilePackages: ['@mesaviva/menu-core', '@mesaviva/ui-primitives'],
  output: 'export',
  images: { unoptimized: true },
  poweredByHeader: false,
};
`);
writeFileSync('.demo/package.json', JSON.stringify({ name: 'menu-demo', private: true, type: 'module' }, null, 2));
const r = spawnSync('next', ['build'], { cwd: '.demo', stdio: 'inherit', shell: true });
if (r.status === 0) console.log('Pronto: .demo/out/ (copiar o conteúdo para a pasta do subdomínio).');
process.exit(r.status ?? 1);
