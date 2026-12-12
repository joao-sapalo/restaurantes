# MesaViva: menu QR com realidade aumentada

Leia primeiro: [docs/01-ARQUITECTURA-E-PLANO.md](docs/01-ARQUITECTURA-E-PLANO.md)

## Estrutura
```
apps/
  api/          NestJS, Clean Architecture (ver modules/ordering como exemplo)
  menu/         Menu do cliente (PWA), carrega 1 dos 9 temas
  backoffice/   Gestão do restaurante
  pos/          POS da sala: salão, pedidos, pagamentos (login por PIN)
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
pnpm --filter @mesaviva/pos dev     # POS em http://localhost:3003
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

### POS (sala e caixa)
Abra http://localhost:3003 e entre com o PIN de um membro da equipa.
Os PINs de desenvolvimento são gerados pelo seed em `apps/api/.staff-pins.local.json` (fora do git); na base só fica o hash (scrypt).
A API precisa de `JWT_SECRET` no `apps/api/.env` (ver `.env.example`).

- **Salão**: planta por zona com o estado de cada mesa (livre, ocupada, conta pedida), tempo aberta e total. Actualiza em tempo real.
- **Lançar pedido**: produtos por categoria, notas por item, envio para a cozinha; o estado de cada item (na cozinha, pronto, servido) chega em tempo real.
- **Cobrar**: conta inteira ou dividida por pessoas, numerário (com troco), Multicaixa Express, TPA ou transferência, NIF opcional. A conta fecha quando fica paga.
- O recibo fiscal certificado (AGT / SAF-T AO) ainda **não** está implementado.

### Marcas white-label
Cada restaurante pertence a uma marca (`brands`). Os tokens da marca (cores, tipografia, raio, logótipo) são aplicados a todo o software como variáveis CSS.
No seed: `demo` usa a marca **Brasa** e `marisqueira` usa a **Noir** (escura). A **Maré** também existe, ainda sem restaurante associado.
