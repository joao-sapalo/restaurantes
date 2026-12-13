# Situação do projecto MesaViva

> Última actualização: 13/12/2026. O Claude actualiza este ficheiro no fim de cada etapa.

**MesaViva** (nome provisório) é um SaaS de gestão de pedidos para restaurantes. O cliente lê o QR da mesa e vê o menu com cada prato em realidade aumentada (o prato "em cima da mesa"), em vídeo ou em foto.
O produto é revendido como **9 marcas white-label**: o mesmo software, com 9 identidades diferentes.

**Repositórios** (separados em 12/12/2026 para deploy independente):

| Pasta local | Repositório | Conteúdo |
|---|---|---|
| `restaurante/backend/` | https://github.com/joao-sapalo/restaurante-back | API NestJS, Prisma, migrações, seed, infra (Terraform, script da base) |
| `restaurante/frontend/` | https://github.com/joao-sapalo/restaurantes | apps menu, POS, KDS, portal do revendedor; pacotes partilhados; docs; este ficheiro |

---

## Estado num relance

| Área | Estado |
|---|---|
| API multi-tenant (NestJS + Prisma + PostgreSQL com RLS) | ✅ Feito, com commit |
| Ecrã da cozinha (KDS), offline-first | ✅ Feito, com commit |
| POS da sala: salão, pedidos, pagamentos, login por PIN | ✅ Feito, com commit `cf45e41` |
| Painel de gestão (dashboard) | 🟡 Programado, com commit; falta verificar como Gerente |
| Cadastro de produtos (lista + ficha com fotos, vídeo e 3D) | 🟡 Programado, com commit; falta verificar como Gerente |
| Novo menu do cliente + confirmação do pedido pelo empregado | 🟡 Com commit; falta testar a caixa com PIN e a AR num telemóvel |
| Propostas visuais das 9 marcas (imagens) | ✅ Pasta `propostas-visuais/` pronta |
| Separação frontend / backend em 2 repositórios | ✅ Feito: builds, testes e arranque verificados |
| Portal do revendedor: criar e gerir restaurantes, contas, domínios | 🟡 Programado e testado (API, testes, portal no Edge); sem commit |
| Stock, facturação AGT, relatórios, app do empregado | ⏳ Por fazer |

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

### Portal do revendedor e venda a vários restaurantes (13/12/2026, sem commit)
- **Níveis:** plataforma (vê tudo) → revendedor de uma marca (só os restaurantes dessa marca) → restaurante → equipa.
- **Base** (migração `revenda`): tabela `platform_users` (contas do portal, palavra-passe scrypt); restaurante com estado (activo/suspenso), plano (Essencial/Profissional/Premium, ainda só um rótulo), NIF, contacto e domínio próprio; marca com domínio. Saiu o `theme_id` (os 9 "temas" antigos).
- **Criar restaurante:** numa transacção cria o restaurante, o dono com PIN de 6 dígitos, o código da cozinha, as mesas com QR aleatórios e, opcionalmente, um menu de exemplo. O PIN e o código só aparecem uma vez (folha de entrega para imprimir, com os QR).
- **Suspender:** menu, caixa e cozinha respondem "restaurante suspenso"; os dados ficam. Reactivar desfaz.
- **Endereços:** `{slug}.{domínio da marca}` ou domínio próprio; o menu descobre o restaurante em `GET /resolve?host=`. A API aceita pedidos (CORS) de qualquer endereço que pertença a um restaurante. A caixa e a cozinha continuam a pedir o endereço do restaurante uma vez por aparelho.
- **App `apps/portal`** (porta 3005): restaurantes com indicadores de 30 dias, novo restaurante, ficha (dados, mesas, QR, PIN, código, suspender), QR para imprimir, contas e domínios das marcas (só plataforma), mudar palavra-passe.
- **Contas:** em desenvolvimento, `plataforma@mesaviva.local` e `revenda.brasa@mesaviva.local` (palavras-passe em `backend/.portal-accounts.local.json`). Em produção, a primeira conta cria-se com `pnpm portal:user`.
- **Verificado:** 33 testes (6 novos do portal: criação, segredos só em hash, endereço repetido/reservado, isolamento entre marcas, suspensão, endereços, novo PIN); API do portal ponta a ponta; portal no Edge (entrar → criar → folha de entrega → ficha → QR).
- **Por decidir:** preço e o que cada plano inclui (hoje o plano não limita nada); cobrança da mensalidade (manual por agora).

### Novo menu do cliente (13/12/2026, commits `8012d50` backend · `45c776b` frontend)
- **Um só layout para as 9 marcas:** cores, fonte e cantos vêm dos tokens da marca. O pacote antigo dos "9 temas" (`packages/themes`) foi apagado.
- **Ecrãs** (`apps/menu/src/components`): menu (pesquisa, filtro de alergénios, categorias, destaque AR) → prato (3D / vídeo / foto, opções, pedido especial) → pedido → estado. O "voltar" do telemóvel navega entre ecrãs.
- **Realidade aumentada:** "Ver na minha mesa" abre a AR nativa do telemóvel (`<model-viewer>` → Scene Viewer / Quick Look). Sem suporte, fica o 3D rodável.
- **Opções dos pratos** (acompanhamento obrigatório, extras pagos): validadas no servidor, guardadas em `order_items.options`, mostradas na caixa e na cozinha.
- **Pedidos do QR ficam por confirmar:** a caixa mostra-os na mesa com "Confirmar e enviar" / "Recusar". Só depois vão para a cozinha. Não contam para o total nem para o painel, e não se pode cobrar uma mesa com pedidos por confirmar.
- **Sessão da mesa** (público, pelo token do QR): `GET /tables/:token/session`, `POST …/call-waiter` (30 s entre chamadas), `POST …/request-bill`. No salão, a mesa mostra um aviso a piscar ("Chama" / "QR n") e o botão "Já fui à mesa".
- **Verificado:** testes do backend (27), tsc das 3 apps, fluxo completo no browser em 375 px (escolher opções → carrinho → enviar → estado → chamar empregado), endpoints da sessão com curl.
- **Por verificar:** confirmar/recusar na caixa e o aviso no salão (precisa do PIN do utilizador); AR num telemóvel real.
- **Porta:** como a 3001 está ocupada por outro projecto, o `launch.json` tem `api-3011`, `menu-3011` e `pos-3011` (API na porta 3011).

### Pagamento por TPA, 9 marcas e QR seguro (13/12/2026)
- **Decisão do utilizador:** implementar tudo, **menos a facturação AGT**. No restaurante paga-se com o **TPA (máquina que lê cartões Multicaixa)**. O TPA não está ligado ao sistema: a caixa só regista o pagamento.
- **Pagamento:**
  - "Cartão Multicaixa (TPA)" passa a ser o método por omissão e o primeiro da lista;
  - o ecrã diz para marcar o valor no TPA e só confirmar depois de o TPA aprovar;
  - campo opcional com o nº do talão (ou a referência do Multicaixa Express / transferência), guardado em `payments.reference` para conferir o fecho do dia.
- **Marcas:** as 9 estão na base (`pnpm db:seed:brands`). As 6 novas ainda não têm restaurante de demonstração.
- **QR das mesas:**
  - os tokens eram previsíveis (`mesa-7`), o que permitia pedir para qualquer mesa de fora do restaurante;
  - passam a ser aleatórios (128 bits); a migração `qr_tokens_aleatorios` converteu as mesas existentes;
  - novos endpoints do gerente: `GET /admin/tables` (lista com tokens) e `POST /admin/tables/:id/rotate-qr` (renova o QR e invalida o antigo);
  - os links de teste das mesas estão em `backend/.qr-links.local.json` (no .gitignore).
- **Testes:** 25, todos a passar.
- **Atenção em desenvolvimento:** se a porta 3001 estiver ocupada (por outro projecto), a API arranca noutra porta e os frontends deixam de a encontrar.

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

Decisão (13/12/2026): fazer tudo **menos a facturação AGT**. Pagamento pelo TPA Multicaixa, registado na caixa.

1. **Verificar com PIN:** Painel, Produtos e Ficha (Gerente); ecrã de pagamento TPA; confirmar/recusar pedidos do QR e o aviso "chama o empregado" no salão.
2. **Testar a AR num telemóvel real** (Android e iPhone).
3. **Decidir os planos e o preço** e o que cada plano inclui; depois o sistema passa a aplicar os limites.
4. **Área de configuração do restaurante:** mesas e planta, QR para imprimir (já há endpoints), equipa e PINs, marca. Desenhar primeiro.
5. **Stock**, com alertas de mínimo.
6. **Relatórios.**
7. **Novo ecrã da cozinha (KDS).**
8. **App do empregado e reservas.**
9. **Infraestrutura:**
   - média na nuvem;
   - registar os domínios das marcas, DNS wildcard e certificados HTTPS;
   - deploy (Node, sem Docker), com backups e alertas.
10. **Piloto** num restaurante real.
11. **Legal e comercial** (fora do código): contrato, termos, privacidade, preço, suporte.

---

## Notas práticas
- **Arranque local:** ver o README de cada repositório. Na pasta `restaurante/`, o `.claude/launch.json` arranca os 4 serviços. Portas:

  | Serviço | Porta |
  |---|---|
  | API | 3001 |
  | Menu | 3000 |
  | KDS | 3002 |
  | POS | 3003 |
  | Portal do revendedor | 3005 |

- **Credenciais de desenvolvimento** (nunca vão para o git):
  - `backend/.env`;
  - `backend/.staff-pins.local.json`;
  - `backend/.kitchen-codes.local.json`;
  - `backend/infra/db/setup-local.sql`.
- **Valores monetários:** em cêntimos de Kz, com IVA de 14% incluído no preço.
- **Fuso horário:** Angola, UTC+1, sem hora de Verão.
- **Commits:** só quando o utilizador pedir, sempre em nome do joao-sapalo.
- **Repositórios:** frontend https://github.com/joao-sapalo/restaurantes e backend https://github.com/joao-sapalo/restaurante-back (branch `main` em ambos).
