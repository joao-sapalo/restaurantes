# Situação do projecto MesaViva

> Última actualização: 12/12/2026. O Claude actualiza este ficheiro no fim de cada etapa.

**MesaViva** (nome provisório) é um SaaS de gestão de pedidos para restaurantes. O cliente lê o QR da mesa e vê o menu com cada prato em realidade aumentada (o prato "em cima da mesa"), em vídeo ou em foto.
O produto é revendido como **9 marcas white-label**: o mesmo software, com 9 identidades diferentes.

**Repositórios** (separados em 12/12/2026 para deploy independente):

| Pasta local | Repositório | Conteúdo |
|---|---|---|
| `restaurante/backend/` | https://github.com/joao-sapalo/restaurante-back | API NestJS, Prisma, migrações, seed, infra (Terraform, script da base) |
| `restaurante/frontend/` | https://github.com/joao-sapalo/restaurantes | apps menu, POS, KDS, backoffice, empregado; pacotes partilhados; docs; este ficheiro |

---

## Estado num relance

| Área | Estado |
|---|---|
| API multi-tenant (NestJS + Prisma + PostgreSQL com RLS) | ✅ Feito, com commit |
| Menu QR do cliente (versão inicial, com 3D) | ✅ Feito, com commit (vai ser redesenhado) |
| Ecrã da cozinha (KDS), offline-first | ✅ Feito, com commit |
| POS da sala: salão, pedidos, pagamentos, login por PIN | ✅ Feito, com commit `cf45e41` |
| Painel de gestão (dashboard) | 🟡 Programado, com commit; falta verificar como Gerente |
| Cadastro de produtos (lista + ficha com fotos, vídeo e 3D) | 🟡 Programado, com commit; falta verificar como Gerente |
| Novo menu do cliente | 🎨 Desenhado no canvas, à espera de aprovação |
| Propostas visuais das 9 marcas (imagens) | ✅ Pasta `propostas-visuais/` pronta |
| Separação frontend / backend em 2 repositórios | ✅ Feito: builds, testes e arranque verificados |
| Stock, facturação AGT, relatórios, app do empregado, portal do revendedor | ⏳ Por fazer |

---

## O que está feito

### Commits (ids do repositório do frontend; o backend tem o mesmo histórico da API com outros ids)
- `164b4e2`: estrutura inicial, com a API multi-tenant, o menu QR com 3D e o ecrã da cozinha.
- `cf45e41`: POS da sala:
  - contas de mesa;
  - login por PIN;
  - pagamentos (numerário, Multicaixa Express, cartão, transferência);
  - marcas white-label (Brasa, Maré, Noir).

### Separação frontend / backend (12/12/2026)
- **Backend:** projecto independente, com:
  - `pnpm build` / `pnpm start` para produção;
  - CI com Postgres real, que corre as migrações, o seed e o teste de isolamento RLS;
  - CORS configurável (`CORS_ORIGINS`, obrigatório em produção);
  - modelo do script da base (`infra/db/setup-local.example.sql`).
- **Frontend:** monorepo só com as apps e os pacotes.
  - A CI faz o build de produção das 3 apps.
  - Cada app publica-se separadamente.
- **Correcções que a instalação limpa revelou:**
  - os pacotes partilhados não declaravam os tipos do React;
  - o `<model-viewer>` estava declarado à maneira antiga, incompatível com o React 19.
- **Verificado:**
  - backend: tipos, build, 16 testes (incluindo o RLS) e a versão compilada a responder;
  - frontend: build de produção das 3 apps;
  - o POS a falar com a API a partir das pastas novas.

### Duas correcções nas contas e nos pedidos (12/12/2026)
- **Pratos escondidos:** o servidor recusa pedidos de pratos escondidos. Pelo QR, conta o "visível no menu"; pela caixa, o "visível no POS". Antes, um cliente podia pedir um prato escondido enviando o id directamente à API.
- **Conta vazia:** uma mesa aberta sem consumo (por engano, ou com todos os pedidos cancelados) fecha-se sem pagamento.
  - Novo endpoint `POST /pos/tabs/:id/close`.
  - O servidor recusa se houver um pedido activo ou um pagamento; a verificação é feita dentro da transacção, com a conta bloqueada.
  - Na caixa aparece o botão "Fechar mesa sem consumo" no salão e no ecrã da mesa.
- **Testes:** 23 no total. Inclui um novo teste de integração contra a base real (`test/tabs-and-orders.int.spec.ts`), que cria e apaga uma mesa e um prato temporários.
- **Falta:** ver o botão na caixa com login (precisa de PIN).

### Painel e cadastro de produtos (commit `fd133e0`, 12/12/2026)
**API**

- **Novos campos dos pratos:**
  - código e tempo de preparação;
  - taxa de IVA (14% por omissão);
  - vídeo;
  - mostrar no menu / mostrar no POS;
  - grupos de opções (acompanhamento obrigatório, extras).
- **Migração:** `20261212135634_products_dashboard`.
- **Painel:** `GET /admin/dashboard?period=day|week|month`.
  - Indicadores: vendas, pedidos, ticket médio e tempo de cozinha, cada um comparado com o período anterior.
  - Também devolve: ocupação, pagamentos por método, top 5 de produtos, gráfico por hora/dia e alertas.
- **Produtos e categorias:** rotas `/admin/products` e `/admin/categories`.
  - Criar, editar, disponibilidade e envio de fotos, vídeo e modelos 3D.
  - Os ficheiros são verificados pelo conteúdo real, não pela extensão.
- **Permissões:** só Dono e Gerente acedem ao painel e aos produtos; os outros recebem 403.
- **Ficheiros enviados:** ficam em `backend/uploads/`, que está fora do git.
- **Dados de demonstração:** `pnpm db:seed:history` (no backend) cria 60 dias de histórico, só para o restaurante `demo`.

**POS**

- **Painel** (`/painel`):
  - escolha do período;
  - exportação para CSV;
  - gráfico de hoje contra a semana passada;
  - alertas;
  - actualização em tempo real.
- **Produtos** (`/produtos`):
  - categorias, filtros e pesquisa;
  - interruptor "À venda".
- **Ficha do produto** (`/produtos/[id]`, `novo` para criar):
  - preço e IVA;
  - fotos, vídeo e 3D;
  - alergénios;
  - opções;
  - pré-visualização no telemóvel.
- **Menu lateral:** Painel e Produtos só aparecem a Dono e Gerente.

**Verificações já feitas:**
- Tipos (tsc) limpos na API e no POS.
- 16 testes passam.
- Testes à API com curl.
- Verificado no browser com o perfil Caixa: as páginas de gestão ficam bloqueadas.

---

## Design (canvas)

**Ficheiro do canvas:** artefacto Claude "Design", https://claude.ai/artifact/4oS84kq3XYguRsnBkTwzMP

**Ecrãs desenhados:**
- POS: salão, pedido, pagamento.
- Painel.
- Produtos e ficha do produto.
- Menu do cliente: menu, prato, AR, pedido e estado do pedido.

**As 9 marcas:**

| # | Marca | Tipo de restaurante |
|---|---|---|
| 1 | Brasa | grelhados / cozinha angolana |
| 2 | Maré | marisqueira |
| 3 | Noir | lounge, modo escuro |
| 4 | Savana | gourmet |
| 5 | Múcua | tropical / bar de praia |
| 6 | Cacimbo | minimalista |
| 7 | Kianda | street food |
| 8 | Quitanda | café / pastelaria |
| 9 | Mulemba | familiar |

- **Marcas no software:** só as 3 primeiras estão na base de dados. As outras 6 existem para já só no design e nas imagens.
- **Cores dos gráficos:** foram verificadas para daltonismo em todas as marcas.

**Imagens para apresentação** (`propostas-visuais/`, fora do git):
- 3 imagens de visão geral;
- 6 ecrãs por marca;
- um LEIA-ME.

---

## Próximos passos

1. **Verificar o Painel, os Produtos e a Ficha** no browser com a conta de Gerente. O utilizador tem de entrar; o PIN está em `backend/.staff-pins.local.json`. Corrigir o que aparecer.
2. **Novo menu do cliente:** aprovar o design e programá-lo.
3. **Acrescentar as 6 marcas novas** ao seed e à base de dados.
4. **Stock:** controlo de stock, com alertas de mínimo.
5. **Facturação certificada AGT** (Angola).
6. **Redesenhar o ecrã da cozinha (KDS).**
7. **Relatórios.**
8. **App do empregado e reservas.**
9. **Portal do revendedor**, para gerir as marcas white-label.
10. **Infraestrutura:**
    - ficheiros na nuvem em vez do disco;
    - restaurante identificado pelo domínio;
    - deploy: API num servidor Node (`pnpm build` + `pnpm start`, sem Docker), cada frontend como projecto separado.

---

## Notas práticas
- **Arranque local:** ver o README de cada repositório. Na pasta `restaurante/`, o `.claude/launch.json` arranca os 4 serviços. Portas:

  | Serviço | Porta |
  |---|---|
  | API | 3001 |
  | Menu | 3000 |
  | KDS | 3002 |
  | POS | 3003 |

- **Credenciais de desenvolvimento** (nunca vão para o git):
  - `backend/.env`;
  - `backend/.staff-pins.local.json`;
  - `backend/.kitchen-codes.local.json`;
  - `backend/infra/db/setup-local.sql`.
- **Valores monetários:** em cêntimos de Kz, com IVA de 14% incluído no preço.
- **Fuso horário:** Angola, UTC+1, sem hora de Verão.
- **Commits:** só quando o utilizador pedir, sempre em nome do joao-sapalo.
- **Repositórios:** frontend https://github.com/joao-sapalo/restaurantes e backend https://github.com/joao-sapalo/restaurante-back (branch `main` em ambos).
