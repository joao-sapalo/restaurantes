# Situação do projecto MesaViva

> Última actualização: 12/12/2026. O Claude actualiza este ficheiro no fim de cada etapa.

**MesaViva** (nome provisório) é um SaaS de gestão de pedidos para restaurantes. O cliente lê o QR da mesa e vê o menu com cada prato em realidade aumentada (o prato "em cima da mesa"), em vídeo ou em foto.
O produto é revendido como **9 marcas white-label**: o mesmo software, com 9 identidades diferentes.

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
| Stock, facturação AGT, relatórios, app do empregado, portal do revendedor | ⏳ Por fazer |

---

## O que está feito

### Commits
- `164b4e2`: estrutura inicial, com a API multi-tenant, o menu QR com 3D e o ecrã da cozinha.
- `cf45e41`: POS da sala:
  - contas de mesa;
  - login por PIN;
  - pagamentos (numerário, Multicaixa Express, cartão, transferência);
  - marcas white-label (Brasa, Maré, Noir).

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
- **Ficheiros enviados:** ficam em `apps/api/uploads/`, que está fora do git.
- **Dados de demonstração:** `pnpm --filter @mesaviva/api db:seed:history` cria 60 dias de histórico, só para o restaurante `demo`.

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

1. **Verificar o Painel, os Produtos e a Ficha** no browser com a conta de Gerente. O utilizador tem de entrar; o PIN está em `apps/api/.staff-pins.local.json`. Corrigir o que aparecer.
2. **Duas correcções pequenas:**
   - o servidor deve recusar pedidos de pratos escondidos do menu;
   - deve ser possível fechar uma conta vazia.
3. **Novo menu do cliente:** aprovar o design e programá-lo.
4. **Acrescentar as 6 marcas novas** ao seed e à base de dados.
5. **Stock:** controlo de stock, com alertas de mínimo.
6. **Facturação certificada AGT** (Angola).
7. **Redesenhar o ecrã da cozinha (KDS).**
8. **Relatórios.**
9. **App do empregado e reservas.**
10. **Portal do revendedor**, para gerir as marcas white-label.
11. **Infraestrutura:**
    - ficheiros na nuvem em vez do disco;
    - restaurante identificado pelo domínio;
    - deploy.

---

## Notas práticas
- **Arranque local:** ver o [README.md](README.md). Portas:

  | Serviço | Porta |
  |---|---|
  | API | 3001 |
  | Menu | 3000 |
  | KDS | 3002 |
  | POS | 3003 |

- **Credenciais de desenvolvimento** (nunca vão para o git):
  - `apps/api/.env`;
  - `apps/api/.staff-pins.local.json`;
  - `apps/api/.kitchen-codes.local.json`.
- **Valores monetários:** em cêntimos de Kz, com IVA de 14% incluído no preço.
- **Fuso horário:** Angola, UTC+1, sem hora de Verão.
- **Commits:** só quando o utilizador pedir, sempre em nome do joao-sapalo.
- **Repositório:** https://github.com/joao-sapalo/restaurantes (branch `main`).
