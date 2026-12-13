# MesaViva: frontend

Menu QR com realidade aumentada, POS, ecrã da cozinha e gestão para restaurantes, revendido como **9 marcas white-label**.

- **Backend (API, base de dados, infra):** https://github.com/joao-sapalo/restaurante-back
- **Leia primeiro:** [docs/01-ARQUITECTURA-E-PLANO.md](docs/01-ARQUITECTURA-E-PLANO.md)
- **Estado do projecto:** [situation.md](situation.md)

## Estrutura
Monorepo pnpm + Turborepo. Cada app é publicada separadamente e fala com a API só por HTTP (`NEXT_PUBLIC_API_URL`).
```
apps/
  menu/         Menu do cliente (PWA), aberto pelo QR da mesa            porta 3000
  kds/          Ecrã da cozinha, offline-first                           porta 3002
  pos/          POS da sala: salão, pedidos, pagamentos, gestão (PIN)    porta 3003
  portal/       Portal do revendedor: criar e gerir restaurantes         porta 3005
  backoffice/   Gestão do restaurante (por criar)
  waiter/       App do empregado (por criar)
packages/
  menu-core/      Lógica partilhada sem interface (hooks, carrinho, tracking)
  ui-primitives/  Componentes base, incluindo o prato em 3D e a realidade aumentada
docs/           Arquitectura, requisitos e plano de negócio
```

## Arranque local
Requisitos: Node 22+ e pnpm 9 (`corepack enable`). A API tem de estar a correr: veja o README do backend.

**Pastas locais recomendadas** (os dois repositórios lado a lado):
```
restaurante/
  backend/    git clone https://github.com/joao-sapalo/restaurante-back.git backend
  frontend/   git clone https://github.com/joao-sapalo/restaurantes.git frontend
```

Em `frontend/`:
```
pnpm install
pnpm --filter @mesaviva/menu dev    # http://localhost:3000
pnpm --filter @mesaviva/kds dev     # http://localhost:3002
pnpm --filter @mesaviva/pos dev     # http://localhost:3003
pnpm --filter @mesaviva/portal dev  # http://localhost:3005
pnpm build                          # build de produção de todas as apps (verifica os tipos)
```

Cada app tem um `.env.example`. Sem `.env.local`, as apps usam a API em `http://localhost:3001`.

| Variável | Apps | Descrição |
|---|---|---|
| `NEXT_PUBLIC_API_URL` | menu, pos, kds | endereço público da API |
| `NEXT_PUBLIC_KDS_URL` | pos | endereço do ecrã da cozinha (atalho no menu lateral) |

## Deploy
- **Projectos:** cada app é um projecto separado no alojamento (Vercel, Netlify ou contentor), com a pasta raiz `apps/<app>` e o comando `pnpm build`.
- **Variáveis:** as `NEXT_PUBLIC_*` ficam embutidas no build, por isso cada ambiente (staging, produção) faz o seu próprio build.
- **CORS:** o domínio de cada app tem de constar em `CORS_ORIGINS` no backend.
- **CI** (`.github/workflows/ci.yml`): instala e faz o build de produção de todas as apps.

## Apps

### Menu do cliente
Abre em `/t/[tableToken]` (o link do QR da mesa). Um só layout para as 9 marcas, pintado com as cores da marca do restaurante. O cliente vê os pratos em 3D, vídeo ou foto, põe-nos "na mesa" com a realidade aumentada do telemóvel, escolhe as opções, envia o pedido e acompanha-o. O empregado confirma o pedido na caixa antes de ir para a cozinha.

### Ecrã da cozinha (KDS)
Emparelha com o identificador do restaurante (ex.: `demo`) e o código da cozinha. Os códigos de desenvolvimento são gerados pelo seed do backend.
- Pedidos novos aparecem em tempo real (Server-Sent Events), com alerta sonoro.
- Sem internet, o ecrã continua a funcionar: as alterações ficam numa fila e são enviadas quando a ligação volta.

### POS (sala, caixa e gestão)
Entra-se com o PIN de um membro da equipa. Os PINs de desenvolvimento são gerados pelo seed do backend.
- **Salão:** planta por zona com o estado de cada mesa (livre, ocupada, conta pedida), o tempo aberta e o total. Actualiza em tempo real.
- **Lançar pedido:** produtos por categoria, notas por item e envio para a cozinha. O estado de cada item (na cozinha, pronto, servido) chega em tempo real.
- **Cobrar:** conta inteira ou dividida por pessoas, em numerário (com troco), Multicaixa Express, TPA ou transferência, com NIF opcional. A conta fecha quando fica paga.
- **Painel e Produtos** (só Dono e Gerente): indicadores do dia, da semana e do mês, e cadastro de produtos com fotos, vídeo e 3D.
- O recibo fiscal certificado (AGT / SAF-T AO) ainda **não** está implementado.

### Portal do revendedor
Para vender o sistema a vários restaurantes. Entra-se com email e palavra-passe (contas de teste em `backend/.portal-accounts.local.json`).
- **Revendedor** (uma das 9 marcas): vê só os restaurantes da sua marca, com pedidos e pagamentos dos últimos 30 dias; cria restaurantes; suspende e reactiva; gera novo PIN do dono ou código da cozinha; acrescenta mesas; imprime os QR das mesas (gerados no browser).
- **Novo restaurante:** nome, endereço, responsável, plano, número de mesas e menu de exemplo. No fim mostra a folha de entrega (PIN do dono, código da cozinha, QR das mesas) para imprimir; esses segredos só aparecem uma vez.
- **Equipa da plataforma:** vê todas as marcas, cria contas de revendedor (palavra-passe temporária mostrada uma vez) e define o domínio de cada marca.
- O portal usa as cores da marca do revendedor.

### Marcas white-label
Cada restaurante pertence a uma marca. Os tokens da marca (cores, tipografia, raio, logótipo) chegam da API e são aplicados como variáveis CSS.
No seed, `demo` usa a marca **Brasa** e `marisqueira` usa a **Noir** (escura). As 9 marcas estão na base. Em produção, cada marca tem um domínio e cada restaurante fica em `{endereço}.{domínio da marca}`; o menu descobre o restaurante pelo endereço.
