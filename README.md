# MesaViva: menu QR com realidade aumentada

Leia primeiro: [docs/01-ARQUITECTURA-E-PLANO.md](docs/01-ARQUITECTURA-E-PLANO.md)

## Estrutura
```
apps/
  api/          NestJS, Clean Architecture (ver modules/ordering como exemplo)
  menu/         Menu do cliente (PWA), carrega 1 dos 9 temas
  backoffice/   Gestão do restaurante
  kds/          Ecrã da cozinha (offline-first)
  waiter/       App do empregado
packages/
  menu-core/      Lógica headless partilhada (hooks, carrinho, tracking)
  ui-primitives/  Componentes base + DishViewer3D (AR)
  themes/         contract.ts + 9 temas (t01…t09)
infra/terraform/  IaC: pool multi-tenant + silos dedicados
```

## Arranque local
Requisitos: Node 22+, pnpm 9 (`npm i -g pnpm@9`) e PostgreSQL 16+ (local, ou `docker compose up -d`).

### 1. Base de dados (uma vez)
Crie os papéis e a base. Use `apps/api/.env.example` como modelo do `apps/api/.env`.
- `mesaviva_owner`: dono da base, corre as migrações e o seed
- `mesaviva_app`: usado pela API, **sem** SUPERUSER nem BYPASSRLS (é o que faz o RLS aplicar-se)

```
pnpm install
pnpm --filter @mesaviva/api db:migrate   # aplica schema + RLS
pnpm --filter @mesaviva/api db:seed      # 2 restaurantes de demonstração
```

### 2. Correr
```
pnpm --filter @mesaviva/api dev     # API em http://localhost:3001
pnpm --filter @mesaviva/menu dev    # Menu em http://localhost:3000
pnpm --filter @mesaviva/kds dev     # Cozinha (KDS) em http://localhost:3002
pnpm --filter @mesaviva/api test    # unitários + teste de isolamento entre tenants
```

Abra http://localhost:3000. Cada restaurante abre com o tema que escolheu. Os temas 1 (Clássico) e 2 (Minimal) estão implementados; os restantes 7 estão por desenhar.

### Ecrã da cozinha (KDS)
Abra http://localhost:3002 e emparelhe com o identificador do restaurante (ex.: `demo`) e o código da cozinha.
Os códigos de desenvolvimento são gerados pelo seed em `apps/api/.kitchen-codes.local.json` (fora do git).
Na base só fica o hash SHA-256 do código.

- Pedidos novos aparecem em tempo real (Server-Sent Events) com alerta sonoro.
- Sem internet, o ecrã continua a funcionar: as alterações ficam numa fila e são enviadas quando a ligação volta.
- Só o KDS (com código) pode mudar o estado dos pedidos: `PATCH /kitchen/orders/:id/status`.
