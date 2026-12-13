# MesaViva: plano de arquitectura, requisitos, negócio e infra-estrutura

> Nome provisório: **MesaViva**. Troque à vontade.
> Proposta de valor: o cliente lê o QR da mesa, abre o menu e vê cada prato **em realidade aumentada (AR) em cima da própria mesa**, em vídeo ou em ilustração, antes de pedir. Tudo no browser, sem instalar nenhuma app.

---

## 1. Decisões principais

| Tema | Decisão | Porquê |
|---|---|---|
| Modelo de tenancy | **SaaS multi-tenant** (uma plataforma para todos os restaurantes) com **plano "Dedicado"** opcional para grandes cadeias | Uma única base de código e um único deploy: as correcções chegam a todos os clientes ao mesmo tempo, com custo por cliente muito baixo |
| Isolamento de dados | PostgreSQL partilhado com `tenant_id` + **Row-Level Security (RLS)** | O isolamento fica garantido pela base de dados e não depende de o programador se lembrar do `WHERE` |
| 9 marcas | **1 só interface + 9 marcas white-label** (tokens de cor, fonte e cantos) | O mesmo software revendido com 9 identidades, sem 9 sistemas para manter: lógica, API e segurança são as mesmas |
| AR | **WebAR com `<model-viewer>`**: GLB (Android/WebXR) + USDZ (iOS Quick Look) | Funciona no browser do telemóvel, sem app |
| Linguagem | **TypeScript** de ponta a ponta | Uma só linguagem, tipos partilhados entre a API e os frontends |
| Arquitectura do código | **Clean Architecture + DDD leve**, monólito modular | Simples de operar no início; os módulos podem ser separados em serviços mais tarde se for preciso |

---

## 2. Actores e aplicações

| Actor | Aplicação | Dispositivo |
|---|---|---|
| Cliente na mesa | **Menu Web (PWA)**, com as cores da marca do restaurante | Telemóvel (via QR) |
| Empregado de mesa | **App do Empregado (PWA)**: chamadas, confirmação de pedidos, fecho de conta | Telemóvel/tablet |
| Cozinha / bar | **KDS** (Kitchen Display System) | Tablet/TV na cozinha |
| Gerente / dono | **Backoffice**: menu, mesas, QR, temas, relatórios, equipa | Desktop/tablet |
| Equipa MesaViva | **Super-admin**: tenants, planos, faturação SaaS, suporte | Desktop |
| Estúdio 3D (interno ou parceiro) | Pipeline de conteúdo: upload e validação de modelos/vídeos | Desktop |

---

## 3. Fluxos principais

### 3.1 Cliente: do QR ao pagamento

```
[QR na mesa] ──► https://{restaurante}.mesaviva.app/t/{tokenMesa}
     │
     ▼
[Edge/CDN] valida o domínio ► resolve o tenant ► serve o tema escolhido (SSR, cache)
     │
     ▼
[Sessão de mesa] criada/recuperada (cookie + token assinado da mesa)
     │
     ▼
[Menu] categorias ► prato ► ┌─ Ver na mesa (AR)  ──► câmara + modelo 3D em escala real
                            ├─ Vídeo de demonstração (HLS, adaptativo)
                            └─ Galeria/ilustração
     │
     ▼
[Carrinho] observações, extras, alergénios ► [Enviar pedido]
     │
     ▼
(opcional) Empregado confirma (anti-pedido falso) ──► [KDS] em tempo real
     │
     ▼
Estado ao vivo no telemóvel: Recebido ► Em preparação ► Pronto ► Servido
     │
     ▼
[Chamar empregado] / [Pedir conta] ► Pagamento (Multicaixa Express / cartão / numerário) ► Avaliação
```

### 3.2 Cozinha (KDS)
1. O pedido entra por WebSocket e toca um alerta sonoro.
2. Cada estação (grelha, bar, sobremesas) vê apenas os seus itens.
3. Os estados avançam com toque: *Aceite → Em preparação → Pronto*.
4. O empregado e o cliente são notificados.
5. **Modo offline:** se a internet cair, o KDS guarda as acções numa fila local (IndexedDB) e sincroniza quando a ligação volta.

### 3.3 Gerente: publicar um prato com AR
1. Cria o prato (nome, preço, descrição, alergénios, tempo de preparação).
2. Faz upload das fotos. Para o 3D, pede **"Produção 3D"** (serviço pago) ou faz upload de um GLB/USDZ.
3. O pipeline valida e optimiza: compressão Draco/Meshopt, texturas KTX2, escala real em cm, tamanho máximo ~4 MB.
4. O vídeo vai para transcodificação HLS e ganha thumbnail automática.
5. Pré-visualiza no tema activo e publica.

### 3.4 Onboarding de um novo restaurante (self-service)
Registo → escolher plano → escolher 1 dos 9 temas → logótipo e cores → importar menu (CSV/Excel ou manual) → criar mesas → **gerar PDF dos QR para imprimir** → convidar equipa → em produção. **Objectivo: menos de 1 hora** (sem contar com a produção 3D).

---

## 4. Requisitos funcionais (RF)

**Menu e experiência do cliente**
- RF01: Abrir o menu da mesa pela leitura do QR, sem login.
- RF02: Listar categorias e pratos com preço, descrição, alergénios, selos (vegetariano, picante…) e disponibilidade.
- RF03: Visualizar o prato **em AR na mesa**, em escala real (GLB/USDZ).
- RF04: Ver o vídeo de demonstração e a galeria/ilustração do prato.
- RF05: Pesquisa e filtros (alergénios, preço, categoria).
- RF06: Multi-idioma (PT, EN, FR…) por tenant.
- RF07: Carrinho com extras, variações (tamanho, ponto da carne) e observações.
- RF08: Pedido partilhado da mesa: vários telemóveis na mesma sessão de mesa.
- RF09: Acompanhamento do estado do pedido em tempo real.
- RF10: Chamar empregado e pedir conta.
- RF11: Pagamento no telemóvel (Multicaixa Express, cartão) ou indicação de pagamento no local.
- RF12: Divisão de conta (por item ou em partes iguais).
- RF13: Avaliação do prato e do serviço.

**Operação**
- RF14: KDS por estação, com alertas sonoros e tempos de preparação.
- RF15: App do empregado: confirmar pedidos, ver chamadas, abrir e fechar mesas, transferir mesa.
- RF16: Impressão em impressora térmica (ESC/POS) através de um agente local.
- RF17: Marcar prato como esgotado, com efeito imediato em todos os menus.

**Gestão**
- RF18: CRUD de menu, categorias, pratos, extras e preços (com agendamento, ex.: menu de almoço).
- RF19: Gestão de mesas, zonas e **geração/rotação de QR**.
- RF20: Escolha e personalização do tema (1 dos 9): logótipo, cores, tipografia dentro dos limites do tema.
- RF21: Gestão de equipa e permissões (RBAC: dono, gerente, empregado, cozinha).
- RF22: Relatórios: vendas, pratos mais vistos vs. mais pedidos, **conversão do AR** (quem viu em AR e pediu), tempo médio de cozinha.
- RF23: Multi-unidade: um tenant com várias lojas.
- RF24: Exportação contabilística/fiscal (SAF-T AO, se o mercado for Angola).

**Plataforma (SaaS)**
- RF25: Registo de tenant, planos, trial e faturação recorrente.
- RF26: Domínio próprio opcional (`menu.restaurantex.ao`).
- RF27: Super-admin: suspender tenant, impersonar com auditoria, métricas.
- RF28: Pipeline de upload e validação de conteúdo 3D e vídeo.

---

## 5. Requisitos não funcionais (RNF)

| # | Categoria | Requisito | Como cumprir |
|---|---|---|---|
| RNF01 | Desempenho | Menu visível em **< 1,5 s em 4G** (LCP) | SSR + cache no CDN, imagens AVIF/WebP, lazy load |
| RNF02 | Desempenho | Modelo AR carregado em < 3 s | GLB ≤ 4 MB, Draco/Meshopt, KTX2, pré-carregamento ao abrir o prato |
| RNF03 | Tempo real | Pedido no KDS em **< 1 s** | WebSocket (Socket.IO + Redis adapter) |
| RNF04 | Disponibilidade | **99,9%** mensal | Multi-AZ, réplicas, health checks, deploy sem downtime |
| RNF05 | Resiliência | A cozinha continua a trabalhar sem internet | KDS/empregado PWA offline-first + fila de sincronização |
| RNF06 | Escalabilidade | Picos de almoço/jantar (10× a média) | API stateless em auto-scaling, menu servido pelo CDN |
| RNF07 | Segurança | Isolamento total entre tenants | RLS no Postgres + testes automáticos de fuga entre tenants |
| RNF08 | Segurança | QR não pode ser usado para pedidos à distância | Token de mesa assinado e rotativo, sessão aberta pelo empregado ou PIN da mesa, confirmação opcional |
| RNF09 | Segurança | OWASP Top 10, rate limiting, WAF | Cloudflare WAF, validação com Zod, Helmet, CSP |
| RNF10 | Privacidade | Conformidade com a Lei 22/11 (Angola) / RGPD | Dados mínimos do cliente, consentimento, retenção definida |
| RNF11 | Compatibilidade | AR em iOS 15+ e Android 9+ com ARCore; fallback 3D/vídeo nos restantes | `<model-viewer>` com detecção de capacidade |
| RNF12 | Acessibilidade | WCAG 2.1 AA em todos os 9 temas | Testes automáticos (axe) no CI para cada tema |
| RNF13 | Observabilidade | Logs, métricas e traces por tenant | OpenTelemetry + Grafana/Sentry, alertas |
| RNF14 | Backups | RPO ≤ 5 min, RTO ≤ 1 h | Postgres gerido com PITR + backups diários fora da região |
| RNF15 | Manutenibilidade | Cobertura de testes ≥ 80% no domínio | Clean Architecture, testes unitários do domínio, e2e com Playwright |
| RNF16 | i18n / moeda | Várias línguas e moedas (AOA, EUR, USD) | Preços em unidades mínimas (inteiros), ICU messages |

---

## 6. Arquitectura

### 6.1 Visão geral

```
                 ┌──────────────────────── Cloudflare ────────────────────────┐
 Telemóvel ─────►│ DNS · WAF · CDN · SSL wildcard + domínios próprios          │
 (QR)            │ R2 (imagens, GLB, USDZ)   ·   Stream (vídeo HLS)            │
                 └──────────────┬───────────────────────────────┬──────────────┘
                                │                               │
                    ┌───────────▼───────────┐       ┌───────────▼───────────┐
                    │  Next.js (Menu PWA)   │       │ Next.js (Backoffice,  │
                    │  9 temas, SSR/ISR     │       │ KDS, Empregado)       │
                    └───────────┬───────────┘       └───────────┬───────────┘
                                │   REST/JSON + WebSocket       │
                    ┌───────────▼───────────────────────────────▼───────────┐
                    │           API: NestJS (monólito modular)               │
                    │  Identity · Tenancy · Catalog · Media · Tables ·       │
                    │  Ordering · Kitchen · Billing · Payments · Analytics   │
                    └──────┬──────────────┬──────────────┬──────────────────┘
                           │              │              │
                   ┌───────▼─────┐ ┌──────▼──────┐ ┌─────▼─────────────┐
                   │ PostgreSQL  │ │   Redis     │ │ Fila (BullMQ)     │
                   │ (RLS, PITR) │ │ cache/pubsub│ │ workers: media,   │
                   └─────────────┘ └─────────────┘ │ e-mail, relatórios│
                                                   └───────────────────┘
   No restaurante:  [Agente local de impressão]  ◄── WebSocket ──  API
```

### 6.2 Módulos (bounded contexts)

| Módulo | Responsabilidade |
|---|---|
| **Tenancy** | Restaurantes, unidades, plano, tema, domínio, limites |
| **Identity** | Utilizadores, papéis (RBAC), autenticação (JWT + refresh), convites |
| **Catalog** | Menu, categorias, pratos, variações, extras, alergénios, disponibilidade |
| **Media** | Upload, validação e optimização de GLB/USDZ, vídeo, imagens |
| **Tables** | Mesas, zonas, QR (tokens assinados), sessões de mesa |
| **Ordering** | Carrinho, pedidos, itens, máquina de estados do pedido |
| **Kitchen** | Estações, tickets do KDS, tempos |
| **Payments** | Integração com gateways, conta, divisão, recibos |
| **Billing (SaaS)** | Assinaturas dos restaurantes, faturas, trial, suspensão |
| **Analytics** | Eventos (view, ar_open, add_to_cart, order), dashboards |
| **Notifications** | WebSocket, push, e-mail, SMS/WhatsApp |

Os módulos comunicam por **interfaces (ports)** e **eventos de domínio** (`OrderPlaced`, `OrderReady`…), nunca acedendo às tabelas uns dos outros. É isto que permite extrair, mais tarde, o *Kitchen* ou o *Media* para serviços próprios sem reescrever código.

### 6.3 Clean Architecture dentro de cada módulo

```
modules/ordering/
├── domain/            # Regras puras: entidades, value objects, eventos. Zero dependências.
│   ├── entities/order.entity.ts
│   ├── value-objects/money.vo.ts
│   ├── events/order-placed.event.ts
│   └── repositories/order.repository.ts      # interface (port)
├── application/       # Casos de uso: orquestram o domínio
│   ├── use-cases/place-order.use-case.ts
│   └── dto/
├── infrastructure/    # Adaptadores: Prisma, Redis, gateways
│   └── persistence/prisma-order.repository.ts
└── presentation/      # Controllers HTTP, gateways WebSocket, validação
    └── http/orders.controller.ts
```

**Regra de dependência:** `presentation → application → domain` e `infrastructure → domain`. O domínio nunca importa NestJS, Prisma nem nada externo.

### 6.4 Como funcionam os 9 designs

```
packages/
├── menu-core/        # HEADLESS: hooks, estado (carrinho, sessão), cliente da API, tracking, AR helpers
├── ui-primitives/    # Componentes acessíveis sem estilo (Radix) + <DishViewer3D/>
└── themes/
    ├── contract.ts   # Interface que TODOS os temas implementam
    ├── t01-classico/ ├── t02-minimal/ ├── t03-street/ ├── t04-gourmet/ ├── t05-tropical/
    ├── t06-dark-lux/ ├── t07-cafe/    ├── t08-fast/   └── t09-familia/
```

- Cada tema exporta as **mesmas páginas** (Home, Categoria, Prato, Carrinho, Estado do Pedido, Conta) definidas em `contract.ts`.
- Os temas **só fazem apresentação**: chamam os hooks do `menu-core` (`useMenu()`, `useCart()`, `useOrderStatus()`). Nenhum tema fala directamente com a API.
- O Next.js lê `tenant.themeId` e faz `import()` dinâmico do tema, por isso cada cliente só descarrega o seu.
- Cada tema tem **design tokens** (cores, raio, tipografia, espaçamento) que o restaurante ajusta dentro de limites, para não estragar o contraste nem a acessibilidade.
- Testes visuais (Playwright screenshots) e de acessibilidade correm para **os 9 temas** em cada PR.

Com isto, uma correcção de bug no carrinho resolve os 9 temas de uma vez, e um tema novo fica pronto em 1 a 2 semanas de trabalho de UI.

Sugestão de identidade para os 9 temas:

| # | Tema | Público |
|---|---|---|
| 1 | Clássico | Restaurante tradicional, marisqueira |
| 2 | Minimal | Moderno, fine casual |
| 3 | Street | Hamburgueria, food truck |
| 4 | Gourmet | Fine dining (vídeo e AR em destaque, fotografia grande) |
| 5 | Tropical | Praia, esplanada, cocktails |
| 6 | Dark Lux | Lounge, bar nocturno |
| 7 | Café | Pastelaria, brunch |
| 8 | Fast | Pedido rápido, grelha de fotos, carrinho sempre visível |
| 9 | Família | Pizzaria, menu infantil, ícones grandes |

### 6.5 Realidade aumentada: como funciona na prática
- **Formato:** `.glb` (Android/WebXR/visualizador 3D) + `.usdz` (iPhone, AR Quick Look). O `<model-viewer>` escolhe sozinho.
- **Escala real:** o modelo é exportado em metros (um prato de 28 cm mede 0,28 m), por isso aparece no tamanho certo em cima da mesa.
- **Produção do conteúdo** (o maior custo operacional):
  - Fotogrametria com iPhone Pro (Polycam, Luma, Object Capture da Apple): cerca de 20 a 40 min por prato, mais limpeza no Blender.
  - Alternativa barata: vídeo curto de 6 a 10 s + ilustração. Todos os pratos têm pelo menos uma das três formas.
- **Fallback:** sem AR, mostra um visualizador 3D rodável; sem WebGL, mostra vídeo; sem vídeo, mostra a foto.
- **Métrica de ouro:** *taxa de conversão AR* = pedidos do prato depois de abrir o AR ÷ aberturas do AR. É o argumento de venda principal.

---

## 7. Tecnologias recomendadas

| Camada | Escolha | Alternativa |
|---|---|---|
| Repositórios | **2 repositórios**: [frontend](https://github.com/joao-sapalo/restaurantes) (monorepo pnpm + Turborepo com as apps e os pacotes partilhados) e [backend](https://github.com/joao-sapalo/restaurante-back) (API, base de dados, infra), com deploy independente | 1 monorepo (Nx) |
| Frontend | **Next.js 15 (App Router) + React + TypeScript** | Remix |
| Estilos | **Tailwind CSS + CSS variables** (tokens por tema) | Vanilla Extract |
| Componentes base | **Radix UI** (acessível, sem estilo) | Ark UI |
| Estado/dados | **TanStack Query** + Zustand (carrinho) | |
| 3D/AR | **`<model-viewer>`** (Google); Three.js para efeitos | 8th Wall (pago) |
| Vídeo | **Cloudflare Stream** ou Mux (HLS adaptativo) | S3 + FFmpeg próprio |
| Backend | **NestJS** (TypeScript) | Fastify puro |
| ORM | **Prisma** (ou Drizzle) | TypeORM |
| Base de dados | **PostgreSQL 16** com RLS | |
| Cache/tempo real | **Redis** + Socket.IO (Redis adapter) | Ably/Pusher (gerido) |
| Filas | **BullMQ** | SQS |
| Ficheiros | **Cloudflare R2** (sem custos de saída) | S3 |
| Auth | JWT próprio no NestJS (ou **Clerk/Auth0** para acelerar) | Keycloak |
| Pagamentos | **Multicaixa Express via agregador** (ex.: ProxyPay, AppyPay); **Stripe** para internacional | |
| Faturação SaaS | Stripe Billing (internacional) ou módulo próprio + referência Multicaixa (Angola) | |
| Validação | **Zod** (partilhado entre front e back) | class-validator |
| Testes | **Vitest**, Playwright (e2e + visual), Testcontainers | Jest |
| Observabilidade | **OpenTelemetry + Grafana Cloud**, **Sentry** | Datadog |
| IaC | **Terraform** (ou Pulumi em TS) | |
| CI/CD | **GitHub Actions** | GitLab CI |
| Hospedagem | Ver secção 9 | |

> **Nota sobre pagamentos em Angola:** confirme as condições actuais (taxas, contrato, certificação) directamente com a EMIS e com os agregadores antes de decidir. Estas condições mudam com frequência.

---

## 8. Modelo de negócio e venda

### 8.1 Como se vende
1. **SaaS por assinatura mensal** por restaurante (por unidade).
2. **Taxa de setup/onboarding** (configuração, importação do menu, impressão dos QR em acrílico).
3. **Produção 3D por prato** (serviço próprio ou com parceiros fotógrafos). É aqui que está a margem e a barreira à entrada dos concorrentes.
4. **Opcional:** pequena taxa por transacção nos pagamentos feitos na app.

### 8.2 Planos (estrutura sugerida; valores a validar com o mercado)

| Plano | Para quem | Inclui |
|---|---|---|
| **Essencial** | Pequenos restaurantes | Menu QR, 3 temas à escolha, fotos + vídeo, pedidos, KDS, 1 unidade |
| **Pro** | O plano principal | Os 9 temas, **AR em até 30 pratos**, pagamentos, relatórios de conversão, multi-idioma |
| **Rede** | Cadeias/franquias | Multi-unidade, domínio próprio, AR ilimitado, API, SLA 99,9% |
| **Dedicado** | Grandes grupos/hotéis | Infra isolada (base de dados ou cluster próprios), SLA contratual, suporte prioritário |

### 8.3 Estratégia comercial
- **Piloto gratuito de 30 dias** em 3 a 5 restaurantes de referência; medir o aumento do ticket médio com e sem AR.
- Fazer **case studies com números** ("+18% no ticket médio nos pratos com AR"), só depois de os medir.
- **Canais:** venda directa porta-a-porta, parcerias com fornecedores de POS e de bebidas, hotéis.
- **Retenção:** relatórios mensais automáticos enviados ao dono mostram o valor do produto.
- **Métricas SaaS a acompanhar:** MRR, churn mensal (< 3%), CAC, LTV (alvo LTV/CAC > 3), tempo de onboarding.

### 8.4 Custos principais a modelar
Infra-estrutura (baixa por tenant no multi-tenant), produção 3D (por prato), suporte, comissões de pagamento, equipa comercial.

---

## 9. Deploy por cliente: multi-tenant ou instância própria?

### Recomendação: **multi-tenant "pool" por omissão + "silo" para o plano Dedicado**

| Opção | Prós | Contras | Uso |
|---|---|---|---|
| **Pool** (tudo partilhado, RLS) | Um deploy, custo mínimo, actualizações instantâneas | Um bug pode afectar todos (mitigado com testes e canary) | 95% dos clientes |
| **Bridge** (schema por tenant) | Isolamento médio | Migrações N vezes, mais complexo | Não recomendado |
| **Silo** (stack inteira por cliente) | Isolamento total, exigência contratual | Custo e operação elevados | Plano Dedicado |

**Regra de ouro:** o mesmo build e o mesmo código servem os dois modelos. O silo é apenas **outra instância do mesmo Terraform** com variáveis diferentes (`tenant_mode=dedicated`). Nunca há um fork de código por cliente.

### 9.1 Resolução do tenant
- `*.mesaviva.app` com certificado wildcard: o subdomínio identifica o tenant.
- Domínio próprio: o cliente aponta um CNAME e o Cloudflare for SaaS emite o SSL automaticamente.
- Middleware do Next.js e da API: `host → tenant` (com cache em Redis), que define `app.tenant_id` na sessão do Postgres para o RLS funcionar.

### 9.2 Infra-estrutura recomendada (fiável desde o dia 1)

**Fase 1 (MVP, até ~50 restaurantes):** gerida e simples
- Frontends: **Vercel** (ou Cloudflare Pages).
- API e workers: **Render / Railway / Fly.io** com 2+ instâncias.
- Postgres: **Neon ou Supabase** (gerido, com PITR).
- Redis: **Upstash**.
- Ficheiros/vídeo: **Cloudflare R2 + Stream**.

**Fase 2 (escala, 50+ restaurantes ou plano Dedicado):** AWS (região `eu-west` ou `af-south-1`, Cidade do Cabo, a mais perto de Luanda)
- **ECS Fargate** (API e workers) atrás de ALB, em multi-AZ, com auto-scaling.
- **RDS PostgreSQL Multi-AZ** + réplica de leitura + PITR.
- **ElastiCache Redis**.
- Cloudflare continua à frente (WAF, CDN).
- Tudo em **Terraform**: `envs/staging`, `envs/prod`, `envs/dedicated-<cliente>`.

> Escolha a região com base na latência medida a partir dos seus clientes reais. O menu é quase todo servido pelo CDN, por isso a região afecta sobretudo o tempo real e a API.

### 9.3 Práticas para não ter problemas com clientes
1. **Ambientes:** `dev → staging → produção`, com dados de teste realistas em staging.
2. **Deploy contínuo com canary:** a versão nova vai primeiro para 5% (ou para tenants "beta"); o rollback é automático se a taxa de erros subir.
3. **Feature flags por tenant** (ex.: Unleash/GrowthBook): ligar funcionalidades cliente a cliente.
4. **Migrações seguras:** sempre retrocompatíveis (expand → migrate → contract).
5. **Offline-first** no KDS e na app do empregado, porque a internet dos restaurantes falha.
6. **Monitorização sintética:** um robô faz um pedido de teste a cada 5 min e dispara um alerta se falhar.
7. **Status page pública** e **SLA** escrito no contrato.
8. **Backups testados:** restauro ensaiado todos os meses.
9. **Limites por tenant** (rate limit, armazenamento) para que um cliente não afecte os outros.
10. **Suporte:** WhatsApp Business + base de conhecimento; o super-admin tem "ver como o cliente" com auditoria.

---

## 10. Roteiro passo a passo (do início à conclusão)

| Fase | Semanas | Entregáveis |
|---|---|---|
| **0. Descoberta** | 1–2 | Entrevistas com 10 restaurantes, protótipo Figma de 2 temas, validação de preços, teste de AR com 3 pratos reais |
| **1. Fundação** | 3–4 | Monorepo, CI/CD, auth, tenancy + RLS, Terraform de staging, observabilidade |
| **2. Catálogo e media** | 5–7 | Backoffice do menu, upload e optimização GLB/USDZ/vídeo, `<DishViewer3D/>` |
| **3. Menu do cliente** | 8–10 | `menu-core` + **temas 1, 2 e 3**, sessão de mesa, QR, carrinho |
| **4. Pedidos e cozinha** | 11–13 | Pedidos, KDS em tempo real, app do empregado, impressão térmica |
| **5. Piloto** | 14–16 | 3 a 5 restaurantes reais, correcções, métricas de conversão AR |
| **6. Pagamentos e faturação** | 17–19 | Pagamento na mesa, divisão de conta, faturação SaaS, SAF-T |
| **7. Temas 4–9** | 17–22 (em paralelo) | Os restantes 6 temas, testes visuais e de acessibilidade |
| **8. Lançamento comercial** | 23–24 | Onboarding self-service, site de vendas, status page, contratos/SLA |
| **9. Escala** | contínuo | Plano Dedicado (silo), multi-unidade, API pública, migração para AWS se necessário |

**Equipa mínima sugerida:** 1 tech lead full-stack, 1 frontend (temas), 1 backend, 1 designer UI, 1 técnico/estúdio 3D (pode ser parceiro), 1 pessoa comercial/onboarding.

---

## 11. Riscos e mitigação

| Risco | Mitigação |
|---|---|
| Custo e tempo da produção 3D | Começar com vídeo + 3D só nos 5 pratos estrela; criar um kit de fotogrametria padronizado |
| AR não funciona em telemóveis antigos | Fallback 3D, depois vídeo, depois foto; medir a percentagem de dispositivos compatíveis |
| Pedidos falsos (QR fotografado) | Sessão aberta pelo empregado, PIN da mesa, confirmação, rotação do token |
| Internet instável no restaurante | PWA offline-first + agente local |
| Manter 9 temas | Núcleo headless + contrato de tema + testes visuais automáticos |
| Fuga de dados entre restaurantes | RLS + testes automáticos de isolamento no CI |

---

## 12. Actualização (12/12/2026): as 9 versões são 9 marcas white-label

Decisão: as "9 versões com designs diferentes" são **9 marcas para revenda** do mesmo software, e não 9 temas do menu do cliente (a secção 6.4 fica substituída por esta).

### Hierarquia
```
Plataforma (nós)
 └── Marca (9)          nome, logótipo, tokens visuais, domínio, site de vendas, planos/preços, e-mails, suporte
      └── Restaurante   cliente da marca (tenant)
           └── Loja     unidades
```

### Regras
- Um só código e um só deploy. A marca é resolvida pelo domínio (`app.<marca>`, `menu.<marca>`) e carrega os seus **design tokens**: cores, tipografia, raio dos cantos e logótipo.
- **Um design system** com componentes partilhados (POS, KDS, backoffice, menu). As marcas mudam os tokens, não os layouts dos ecrãs de gestão: assim a formação das equipas e a manutenção são uma só.
- O site de vendas de cada marca pode ter um layout totalmente próprio.
- Os antigos "temas" t01–t09 passam a "modelos de menu" que cada restaurante escolhe dentro da sua marca.
- Por decidir: se cada marca é operada por nós ou por um revendedor. No segundo caso é preciso um portal do revendedor (restaurantes, faturação, comissões).

### Proposta visual
Canvas com o design system (marcas de exemplo Brasa, Maré e Noir) e o fluxo do POS (salão → pedido → pagamento): https://claude.ai/artifact/4oS84kq3XYguRsnBkTwzMP
