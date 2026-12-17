# Situação do projecto MesaViva

> Última actualização: 16/12/2026. O Claude actualiza este ficheiro no fim de cada etapa.

**MesaViva** (nome provisório) é um SaaS de gestão de pedidos para restaurantes. O cliente lê o QR da mesa e vê o menu com cada prato em realidade aumentada (o prato "em cima da mesa"), em vídeo ou em foto.
**Desde 16/12/2026 o sistema serve um só restaurante: o ABT Restaurante** (laranja #F7801E, preto #171717, creme #FFF3DC, Montserrat, logótipo do restaurante). As 9 marcas white-label e os restaurantes de demonstração foram retirados da base e do seed; o portal do revendedor foi retirado; o isolamento por restaurante (RLS) continua na API.

**Repositórios** (separados em 12/12/2026 para deploy independente):

| Pasta local | Repositório | Conteúdo |
|---|---|---|
| `restaurante/backend/` | https://github.com/joao-sapalo/restaurante-back | API NestJS, Prisma, migrações, seed, infra (Terraform, script da base) |
| `restaurante/frontend/` | https://github.com/joao-sapalo/restaurantes | apps menu, POS, KDS; pacotes partilhados; docs; este ficheiro |

---

## Estado num relance

| Área | Estado |
|---|---|
| API multi-tenant (NestJS + Prisma + PostgreSQL com RLS) | ✅ Feito, com commit |
| Ecrã da cozinha (KDS), offline-first | ✅ Feito, com commit |
| POS da sala: salão, pedidos, pagamentos | ✅ Feito, com commit `cf45e41` |
| Entrada com e-mail e palavra-passe em todos os painéis + administrador geral | ✅ Com commit (`4b22616` backend · "Entrada com e-mail" frontend) |
| Painel de gestão (dashboard) | 🟡 Programado, com commit; falta verificar como Gerente |
| Cadastro de produtos (lista + ficha com fotos, vídeo e 3D) | 🟡 Programado, com commit; falta verificar como Gerente |
| Novo menu do cliente + confirmação do pedido pelo empregado | 🟡 Com commit; falta testar a caixa com PIN e a AR num telemóvel |
| Propostas visuais das 9 marcas (imagens) | ✅ Pasta `propostas-visuais/` pronta |
| Separação frontend / backend em 2 repositórios | ✅ Feito: builds, testes e arranque verificados |
| Portal do revendedor | 🗑️ Retirado a 16/12/2026 (só há o ABT Restaurante) |
| Definições do restaurante no POS: dados, horário, equipa e PINs, mesas e planta, QR | ✅ Com commit (`f0254e7` backend · `19e7d03` frontend) |
| Definições completas: taxa de serviço, talão impresso, logótipo e aviso "fechado" no menu QR | ✅ Com commit (`15a6067` backend · "Talão impresso" no frontend) |
| Stock: artigos, receitas, desconto automático, quebras e contagens | ✅ Com commit (`1eb3c36` backend · "Stock" no frontend) |
| Montra imersiva: página de apresentação 3D do restaurante, com editor no POS | ✅ Com commit (`31b115d` backend · "Montra imersiva" no frontend) |
| Só o ABT Restaurante: seed, tema, logótipo e ementa com as fotos do convite | ✅ 16/12/2026 |
| Facturação AGT, relatórios, app do empregado | ⏳ Por fazer |

---

## O que está feito

### Em produção no cPanel (17/12/2026)
- **Endereços:**
  - caixa: https://caixa-restaurante.africabuildstech.ao
  - cozinha: https://cozinha-restaurante.africabuildstech.ao
  - menu: https://menu.africabuildstech.ao
  - API: https://api-restaurante.africabuildstech.ao
- **Alojamento:** cPanel com CloudLinux; Node 22 pelo "Setup Node.js App"; PostgreSQL 13 do cPanel. Entra-se por SSH com chave.
- **Base de dados:** 14 migrações aplicadas e permissões do papel da API dadas por `deploy/permissoes-app.mjs` (no cPanel os papéis têm prefixo). O seed de produção criou:
  - o ABT Restaurante com o domínio do menu;
  - 19 pratos com fotos e 10 mesas;
  - as contas reais de gerente, caixa e garçon, e o código da cozinha.
- **Credenciais:**
  - administrador geral: o que já foi entregue, no `.env` da API;
  - contas da equipa: em `backend/deploy/producao.local/`, fora do git.
- **Apps web:** compiladas no computador como versão autónoma do Next (`scripts/build-cpanel.mjs`) e enviadas já prontas. No servidor a instalação é morta por falta de memória.
- **Problema do Prisma no CloudLinux:** o motor rebentava ("timer has gone away"). Resolve-se com `TOKIO_WORKER_THREADS=2`.
- **Guia:** `backend/deploy/README.md`.
- **Falta:**
  - preços dos pratos (no POS);
  - cópias de segurança automáticas;
  - testar o tempo real (cozinha e caixa) através do LiteSpeed;
  - imprimir os QR novos.

### Menu do cliente com novo design (17/12/2026)
- **Design aprovado:** três ecrãs com as cores e a letra da marca (laranja, creme e Montserrat).
- **Início:**
  - capa com a fotografia do primeiro prato, o logótipo, a mesa e "Bem-vindo ao …";
  - botões **Chamar o garçon** e **Pedidos · N** / **Pedir a conta** / **Os meus pedidos**;
  - pesquisa e categorias em separadores sublinhados, presos no topo;
  - **Sugestões da casa**: até 6 pratos à venda e com fotografia, os que têm 3D primeiro;
  - cartões dos pratos com o botão **+** redondo, "Escolher" ou "Esgotado";
  - barra escura **Ver pedido**.
- **Ficha do prato:** fotografia maior, painel de cantos redondos por cima, etiquetas de tempo e alergénios, e opções em cartões.
- **Pedido:** linhas com miniatura num cartão e botão escuro **Enviar pedido · total**.
- **Estado:** cabeçalho escuro e linha de progresso horizontal (Enviado → Confirmado → Na cozinha → Pronto → Servido).
- **Ficheiros:** `MenuScreen.tsx`, `DishScreen.tsx`, `CartScreen.tsx`, `StatusScreen.tsx`, `MenuApp.tsx`, `icons.tsx` e `menu.css`.
- **Testado** no Edge com 390×844, sem erros. Os preços e o pedido "na cozinha" foram simulados só no navegador.
- **Atenção:** no ABT todos os pratos estão a 0 Kz, por isso aparecem esgotados e as sugestões não se mostram. É preciso pôr os preços no POS.

### Portal do revendedor retirado (16/12/2026)
- **Frontend:** saiu a app `apps/portal` (porta 3005).
- **API:** saíram as rotas `/platform/*` (login do portal, restaurantes, marcas, contas), o serviço que criava restaurantes, o script `pnpm portal:user` e o teste do portal (ficam 57 testes, todos a passar).
- **O que o portal fazia e passou para a caixa:**
  - o administrador geral muda a palavra-passe em **Conta** (o botão voltou à barra para ele);
  - o dono renova o **código da cozinha** em Definições → Equipa (`POST /admin/settings/kitchen-code`; o código aparece uma vez, com confirmação antes).
- O administrador geral continua a vir do `.env` (`pnpm superadmin`).

### Só o ABT Restaurante (16/12/2026)
- **Base de dados:** apagados os restaurantes Sabores da Banda (`demo`), Marisqueira da Ilha e Kianda (com pedidos, contas e ficheiros), as 9 marcas antigas e as contas de teste do portal. Ficam o ABT Restaurante, a marca ABT e o administrador geral do `.env`.
- **Seed (`pnpm db:seed`):** cria só o ABT Restaurante: marca, logótipo, 10 mesas de teste, 3 contas de teste (gerente, caixa, empregado de mesa, em `.staff-logins.local.json`) e a ementa com **19 pratos e fotos** em 5 categorias: Da terra, Grelhados, Para todos, Mesa de Natal e Mesa de Ano Novo (fotos do convite, em `backend/prisma/abt/`). Pode repetir-se: só cria o que falta e não toca no que o restaurante alterou. O histórico de vendas fictício (`db:seed:history`) e o script `pnpm abt` saíram.
- **Restaurante por defeito:** API, caixa, cozinha e menu usam `abt-restaurante` (pode mudar-se com `NEXT_PUBLIC_RESTAURANT`).
- **Tema ABT:** caixa e cozinha com as cores da casa e Montserrat logo ao abrir, logótipo no ecrã de entrada (mesmo num aparelho novo), na barra lateral, no cabeçalho da cozinha e como ícone do separador. Títulos "ABT Restaurante" e "Cozinha · ABT Restaurante".
- **Entrada mais curta:** o administrador entra directamente (sem escolher restaurante) na caixa e na cozinha; o botão "Trocar" saiu da barra; a cozinha já não pede o código do restaurante, só o da cozinha.
- **Testes:** os testes de integração criam os seus próprios restaurantes e marcas temporários e apagam-nos; 64 testes passam.
- **Por indicar pelo restaurante:** preços (19 pratos a 0 Kz e fora de venda), mesas reais, morada, telefone e horário. Nomes e descrições a rever por um falante angolano; confirmar o direito de uso das fotos das festas.


### ABT Restaurante: logótipo, marca e manuseio do POS (16/12/2026)
- **Restaurante ABT na base local:** `pnpm abt` no backend (com a API a correr) cria a marca **ABT Restaurante** (laranja #F7801E, preto #171717, creme, Montserrat), o restaurante `abt-restaurante` (plano Profissional, 10 mesas de teste), carrega o logótipo e cria 3 categorias e 8 pratos com fotos (ementa do site do restaurante). Pode correr-se de novo sem duplicar. As credenciais do dono ficam em `backend/.abt-restaurante.local.json` (fora do git).
- **Por indicar pelo restaurante:** preços (os pratos entram a 0 Kz e fora de venda), e-mail real do dono, número de mesas, morada, telefone e horário. Nomes e descrições a rever por um falante angolano.
- **Logótipo do restaurante no POS:** a barra lateral e o ecrã de entrada mostram o logótipo de Definições → Restaurante; sem logótipo, fica o símbolo da marca. Trocar ou remover o logótipo actualiza logo a barra.
- **Barra lateral:** cabe em ecrãs baixos (portátil, tablet deitado); o logótipo já não encolhe.
- **Salão:** novo modo **Grelha** com mesas grandes e fáceis de tocar. Abre sozinho quando a planta ficaria pequena demais; a escolha Planta/Grelha fica guardada no aparelho.
- **Produtos:** filtro **Sem preço**, etiqueta "Sem preço" que leva à ficha, e um prato a 0 Kz já não se põe à venda por engano: o interruptor abre a ficha para indicar o preço.
- **Testado** no browser (1024x768): painel, salão em grelha, produtos e o interruptor de um prato sem preço. Typecheck do POS sem erros.


### Vistoria de segurança, robots.txt e SEO (15/12/2026, sem commit)
- **Já estava bem:**
  - SQL injection: todas as queries usam parâmetros, sem concatenar texto do utilizador;
  - palavras-passe guardadas com scrypt e comparadas em tempo constante;
  - sessões assinadas (HS256) e verificadas na base a cada 15 s;
  - RLS por restaurante, e o token tem de ser do restaurante do pedido;
  - permissões por função em todas as rotas de gestão;
  - uploads verificados pelos primeiros bytes, com tamanho limitado e nomes aleatórios;
  - bloqueio do login ao fim de 8 falhas (por IP e por e-mail) e do código da cozinha ao fim de 10;
  - CORS fechado em produção;
  - JSON-LD da montra escapado.
- **Novo no backend** (`src/infrastructure/http-security.ts`):
  - cabeçalhos de segurança: nosniff, X-Frame-Options DENY, CSP `default-src 'none'`, Referrer-Policy, CORP (a média continua `cross-origin`) e HSTS em produção;
  - o cabeçalho `x-powered-by` deixou de ser enviado;
  - limite de pedidos por IP e por minuto: geral 600, login 20, acções do cliente na mesa 30. Ajusta-se com `RATE_LIMIT_*` e responde 429 com Retry-After;
  - `TRUST_PROXY` para usar atrás de Nginx ou Cloudflare;
  - corpo JSON até 100 KB;
  - limpeza de minuto a minuto das tentativas de login guardadas em memória;
  - em produção, um pedido sem `x-tenant` já não cai no restaurante demo.
- **Bibliotecas do backend:**
  - multer, body-parser, qs e file-type forçados para versões corrigidas;
  - zod passou de 3 para 4.6.
  - **Falta:** @nestjs/core (moderada, precisa do NestJS 11) e deepmerge-ts/effect (vêm com o Prisma CLI e só correm nas migrações).
- **Frontend:**
  - cabeçalhos de segurança em todas as apps (`security-headers.mjs`); o menu pode usar a câmara para a realidade aumentada;
  - robots.txt: o POS, a cozinha e o portal pedem para não ser indexados (`Disallow: /` e noindex). O menu deixa indexar a montra, mas não as mesas (`/t/`);
  - sitemap.xml no menu;
  - SEO da montra: canonical, Open Graph pt_AO e cartão do Twitter;
  - o PostCSS foi forçado para 8.5.23: `pnpm audit` não encontra vulnerabilidades.
- **Testes:**
  - 64 testes do backend, com 6 novos;
  - tipos das 4 apps;
  - API, menu e POS temporários: cabeçalhos, 413 para corpos grandes, CORS da rede local, robots e sitemap;
  - a mesa do Kianda abriu no Edge com fotos e sem erros;
  - login de administrador no POS até ao Painel, com os avisos em tempo real a funcionar.
- **Fica para a infraestrutura:** DDoS a sério (Cloudflare ou o fornecedor do servidor), HTTPS e backups.

### QR das mesas pela rede local e guia actualizado (15/12/2026, sem commit)
- **Pedido:** abrir o menu num telemóvel ligado ao mesmo Wi-Fi que o computador. Cada QR deve levar o IP e a porta.
- **Backend:** `src/infrastructure/dev-network.ts`. Em desenvolvimento:
  - os links dos QR trocam `localhost` pelo IP do computador na rede, detectado sozinho (ex.: `http://192.168.0.120:3000/t/…`). `LAN_IP` no `.env` força outro IP; um `MENU_DEV_URL` que não seja localhost fica como está;
  - o CORS aceita os IPs privados (10.x, 192.168.x, 172.16–31.x) em qualquer porta;
  - as respostas JSON trocam `http://localhost:<porta>/media/` pelo endereço por onde o pedido chegou, porque as fotos ficaram gravadas com localhost;
  - ao arrancar, a API escreve o endereço na rede.
  - Nada disto corre em produção.
- **Menu** (`apps/menu/src/lib/net.ts`): chama a API pelo mesmo endereço por onde foi aberto e aceita `?r=` também num IP da rede. O `next.config` permite os IPs da rede como origens de desenvolvimento; isto só conta depois de reiniciar o menu.
- **POS e portal:** por baixo de cada QR aparece o endereço (ex.: `192.168.0.120:3000`), só quando é um IP da rede local.
- **Guia de utilização:**
  - entrada com e-mail e palavra-passe, mudar a palavra-passe e administrador geral;
  - ecrã da cozinha, Equipa e palavras-passe, folha de entrega e portal;
  - novas secções "Testar no telemóvel" e problemas comuns.
- **Verificado:**
  - 59 testes do backend, com 5 novos da rede local;
  - CORS com origem `192.168.0.120:3000`;
  - os QR do Kianda saem com o IP;
  - Edge (modo invisível) aberto em `http://192.168.0.120:3000/t/…`: o menu carrega, com fotos e sem pedidos falhados;
  - tipos do menu, do POS e do portal.
- **Firewall:** o Wi-Fi está no perfil Público e o Windows já deixa entrar o Node.js nesse perfil.
- **Falta:** experimentar num telemóvel real.

### Entrada com e-mail e palavra-passe e administrador geral (15/12/2026, commit `4b22616` backend · "Entrada com e-mail" frontend)
- **Pedido:** acabar com o PIN; entrar em todos os painéis com e-mail e palavra-passe; uma conta de administrador que entra em tudo, para testes.
- **Como funciona:**
  - **Equipa:** entra no POS e no ecrã da cozinha só com e-mail e palavra-passe. O e-mail é único em toda a plataforma, por isso já não se pede o código do restaurante.
  - **Administrador geral** (conta ADMIN do portal, definida em `backend/.env`: `SUPERADMIN_EMAIL` / `SUPERADMIN_PASSWORD`; recriar com `pnpm superadmin`): entra no portal e, com o mesmo e-mail, no POS e na cozinha de **qualquer** restaurante, como dono. Escolhe o restaurante depois de entrar; "Trocar" na barra lateral volta à escolha.
  - **Por dentro:** o administrador fica com uma entrada própria em cada restaurante onde entra (`staff_users.platform_user_id`). Não aparece na lista da equipa e deixa de funcionar se a conta do portal for desactivada.
  - **Login sem restaurante:** uma política RLS `staff_login` deixa ler só a linha do e-mail indicado na transacção (`app.login_email`).
- **Mudanças no backend** (migração `20261215090000_login_email`):
  - `POST /auth/login`, `GET /auth/admin/restaurants`, `POST /auth/admin/enter` e `POST /auth/password`. O `/auth/pin` saiu.
  - Equipa: e-mail obrigatório e palavra-passe temporária mostrada uma vez (`POST /admin/settings/staff/:id/password`).
  - Portal: o e-mail do dono passa a ser obrigatório; `POST /platform/tenants/:id/owner-password`.
  - O ecrã da cozinha aceita a sessão de cozinha, gerente, dono ou administrador; o código da cozinha fica como alternativa.
- **Mudanças no frontend:**
  - POS: nova entrada; escolha do restaurante para o administrador; Equipa com e-mail; nova página "A minha conta" para mudar a palavra-passe.
  - KDS: entrada por e-mail.
  - Portal: e-mail do dono e folha de entrega com e-mail e palavra-passe.
- **Equipa antiga:** quem foi criado com PIN não tem e-mail e não consegue entrar até o dono lho pôr em Definições › Equipa › Editar. Nesse momento gera-se a palavra-passe.
- **Seed:** a equipa de demonstração passa a ter e-mails `nome.funcao@slug.mesaviva.test`, com palavras-passe em `backend/.staff-logins.local.json`. O seed não foi corrido, porque apaga os dados dos restaurantes de demonstração.
- **Incidente corrigido:** a primeira corrida dos testes, ainda com o PIN, suspendeu os restaurantes `demo` e `kianda` por engano. Um teste falhado passou um id vazio e o Prisma ignorou o filtro. Ambos foram reactivados. Agora o `find()` recusa um id vazio e os testes param se o restaurante de teste não existir.
- **Verificado:**
  - 54 testes do backend;
  - 23 verificações da API ponta a ponta: administrador em 2 restaurantes, Definições, Relatórios e cozinha, token de um restaurante recusado noutro, criação de pessoa com e-mail, e-mail repetido recusado, permissões da Caixa, pessoa bloqueada;
  - no Edge: entrada e escolha do restaurante, Painel, Equipa e ecrã da cozinha ao vivo;
  - tipos do POS, KDS e portal.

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

### Guia de utilização e entrada com PIN de 6 dígitos (14/12/2026, commit "Entrada com PIN de 6 dígitos" frontend)
- **Guia de utilização** para todas as funções (dono, gerente, caixa, empregado, cozinha, revendedor), num doc privado: https://claude.ai/artifact/DLNUCMu1QbmgcDdEV7QJB6. Tem o ciclo de um pedido em diagrama, cada ecrã passo a passo, problemas comuns e segurança.
- **Erro corrigido na entrada do POS:** os PINs novos (Definições e portal) têm 6 dígitos, mas a entrada enviava o PIN aos 4, por isso quem recebia um PIN novo não conseguia entrar. Agora aceita 4 a 6 dígitos: entra sozinho aos 6, e com o botão Entrar ou a tecla Enter nos mais curtos.
- **Código do restaurante:** num aparelho novo, a entrada pede o código do restaurante (o que está na folha de entrega) e mostra o nome quando está certo. Antes, escondia o campo em produção e usava o restaurante de demonstração. O código só fica guardado depois de uma entrada válida.
- **Ecrã da cozinha:** a ajuda de emparelhamento passa a apontar para a folha de entrega (antes falava num "backoffice" que não existe).
- **Verificado:** no Edge, num aparelho limpo (código errado, código certo, PIN errado de 4 e de 6 dígitos); tipos do POS.

### Fluxo do POS: navegação sem recarregar, Pedidos, Caixa e Relatórios (14/12/2026, commit `85929e2` backend · "Fluxo do POS" frontend)
Vistoria feita como cliente. O que mudou:
- **Navegação sem recarregar.** Antes, cada página montava a sua barra lateral e a sessão começava vazia: ao clicar, o ecrã piscava e os dados voltavam a carregar.
  - Agora a barra lateral é uma só (`components/AppFrame.tsx`, no layout raiz) e fica montada entre ecrãs.
  - A sessão vem de um store síncrono (`useSyncExternalStore`), que também acompanha o login e o logout noutros separadores.
  - Há uma única ligação ao vivo (SSE) partilhada por todos os ecrãs.
  - Verificado no browser: 8 ecrãs seguidos sem recarregar e sem nenhum instante em branco.
- **Barra lateral viva:**
  - Pedidos mostra quantos pedidos do QR estão por confirmar;
  - Stock mostra os alertas;
  - aparece "Sem ligação" quando o ao vivo cai;
  - o título do separador acompanha o ecrã ("Caixa · Kianda").
- **Pedidos** (`/pedidos`, todas as funções menos cozinha):
  - a vista "Em curso" tem três colunas: Por confirmar (QR, com Confirmar ou Recusar), Na cozinha, e Prontos (com Servido);
  - os pedidos atrasados ficam a vermelho;
  - a vista "Todos de hoje" é uma tabela;
  - API: `GET /pos/orders?view=active|today`.
- **Caixa** (`/caixa`, Dono, Gerente e Caixa):
  - o dia (ou um dia passado): recebido, contas fechadas, ticket médio, consumo e o que está por cobrar;
  - totais por método e cada pagamento, com o talão para reimprimir;
  - as contas abertas, com ligação à mesa;
  - o fecho da gaveta: fundo de caixa mais numerário, comparado com o contado, e a diferença;
  - imprimir o fecho;
  - API: `GET /pos/cash?date=`.
- **Relatórios** (`/relatorios`, Dono e Gerente):
  - períodos: 7 dias, 30 dias, este mês, mês passado, ou de/até;
  - vendas por dia, produtos, categorias, métodos e quem cobrou;
  - exporta para Excel (CSV com ";");
  - API: `GET /admin/reports?from&to` (até 366 dias).
- **Incoerências corrigidas:**
  - nomes dos métodos de pagamento num só sítio (`PAYMENT_LABEL`);
  - o gráfico do Painel já não mostra a caixa de detalhe fixa quando não há vendas;
  - "Novo produto" já não repete o título;
  - depois de entrar, cada função vai para o seu ecrã: gerentes para o Painel, sala para o Salão, cozinha para o KDS.
- **Verificado:**
  - 26 verificações da API com dados reais (valores da caixa e do relatório iguais aos do Painel, permissões por função);
  - 53 testes do backend;
  - tipos do backend e do POS;
  - fotos dos ecrãs.

### Montra imersiva (14/12/2026, commit `31b115d` backend · "Montra imersiva" frontend)
Feita a partir do guia `COMO_USAR_NO_MEU_SITE.md` e das fotos de `restaurante-img/`. Desenho aprovado no protótipo `propostas-visuais/montra-imersiva/` (página privada nos artefactos).
- **O que é:** a página de apresentação do restaurante, na raiz do endereço do menu (em local: `localhost:3000/?r=<restaurante>`). Ao rolar, a câmara viaja entre as fotos das cenas, com cartões, polaroids dos pratos, letras gigantes, partículas e, no Réveillon, contagem decrescente e fogo de artifício. Depois vêm o anel 3D com os pratos do menu que têm foto, as datas com preço e a reserva pelo WhatsApp.
- **Motor:** escrito de raiz, sem bibliotecas, em `apps/menu/src/immersive/engine.ts`. Os estilos estão em `immersive.css` e ficam todos dentro de `.im`. Desmonta-se sozinho (React). Com "reduzir movimento" ou `?static` mostra as cenas sem animação.
- **Editor no POS** (`/definicoes/montra`): publicar ou deixar em rascunho, tema (Sem tema, Natal, Réveillon, Natal e Réveillon), WhatsApp, horário, 2 a 10 cenas (foto, títulos, texto, até 3 linhas de preço, entrada da câmara, lado do cartão, botão de reserva, ordem) e até 6 datas com preço.
- **API:** coluna `tenants.showcase` (JSON validado por `showcase-schema.ts`), migração `20261214120000_showcase`.
  - `GET /showcase` é público: 404 sem montra publicada.
  - `GET|PUT /admin/settings/showcase` e `POST /admin/settings/showcase/photo` são só para o dono e o gerente.
  - As fotos têm de ser carregadas no próprio restaurante. As que deixam de ser usadas são apagadas.
  - `/tenant` diz se há montra.
- **Menu QR:** quando há montra, aparece a ligação "Conhecer o restaurante" ao lado do nome da mesa.
- **Testes:**
  - backend: 50 testes (4 da montra) e 20 verificações ponta a ponta;
  - fotos no Edge em computador e telemóvel, e no modo sem animação;
  - no editor: guardar e aviso de erro.

### Stock (13/12/2026, commit `1eb3c36` backend · "Stock" frontend)
Feito como no desenho aprovado (canvas, 3 quadros "Stock").
- **Artigos** (`/stock`):
  - 4 indicadores: artigos, precisam de compra, valor em stock, quebras do mês.
  - Filtros por categoria e "Precisam de compra".
  - Tabela: em stock com barra, mínimo, "dá para ≈ N dias" (consumo médio de 14 dias), estado com ícone e texto, custo médio.
  - Painel **Entrada**: mostra o preço da compra e o novo custo médio antes de gravar.
  - Painel **Lista de compras**: até ao dobro do mínimo; imprimir e enviar por WhatsApp.
  - Novo artigo, editar e arquivar. A unidade não muda depois de criado.
  - Aviso no menu lateral com o número de artigos a comprar.
- **Receitas** (`/stock/receitas`):
  - Por dose de cada prato. Custo, preço sem IVA e margem calculados ao vivo; aviso abaixo de 60%.
  - Mostra quantas doses o stock dá ou o ingrediente que falta.
  - Duas regras: descontar quando o pedido vai para a cozinha; esgotar o prato no menu quando falta um ingrediente.
- **Movimentos** (`/stock/movimentos`):
  - Histórico por tipo e período, com quem e porquê. Nas vendas aparecem a mesa e os pratos.
  - Painel **Quebra**: motivo, valor perdido; não deixa tirar mais do que há.
  - Painel **Contagem física** por categoria: o contado passa a ser o stock e cada diferença fica registada.
- **Desconto automático:**
  - POS: quando o pedido é lançado. QR: quando o empregado confirma.
  - Desconta uma só vez por pedido (marca `stock_deducted_at`).
  - Cancelar depois da cozinha não devolve stock.
  - O prato esgotado pelo stock fica indisponível no menu QR e no POS, e os pedidos são recusados. Volta sozinho com a entrada do ingrediente.
- **Segurança:**
  - Os movimentos só se lêem e acrescentam: a base recusa alterá-los ou apagá-los.
  - Tudo com isolamento RLS por restaurante. Só o dono e o gerente vêem o stock.
- **Verificado:**
  - 46 testes do backend, 6 deles novos, das contas do stock.
  - 38 verificações da API com um restaurante temporário.
  - Capturas dos 3 ecrãs no Edge, sem erros na consola. O restaurante temporário foi apagado.
- **Fica para depois:**
  - as opções dos pratos (ex.: "com batata frita") ainda não descontam;
  - a cozinha registar quebras (por agora só o dono e o gerente);
  - o envio da lista por WhatsApp abre o WhatsApp com o texto, sem envio automático.

### Definições completas (13/12/2026, commit `15a6067` backend · "Talão impresso" frontend)
- **Taxa de serviço:** nas Definições escolhe-se 0 (não usar), 5, 10 ou 15%. Na caixa, cada conta tem uma caixa "Taxa de serviço · só se o cliente aceitar".
  - A taxa calcula-se sobre o consumo e arredonda ao kwanza. Entra no total, no salão e no talão.
  - Só se liga ou desliga antes do primeiro pagamento, para o total não mudar a meio da cobrança.
  - Base: migração `taxa_servico` (`tenants.service_rate` e `tabs.service_rate`, entre 0 e 20%).
  - O IVA mostrado é o do consumo; a taxa fica fora. **A confirmar com o contabilista** se a taxa de serviço leva IVA.
- **Talão impresso** (papel de 80 mm, pela impressora do aparelho):
  - "Imprimir conta para o cliente conferir" no ecrã de cobrar;
  - depois do pagamento, a conta fica no ecrã com "Imprimir talão" e "Voltar ao salão" (antes saltava logo para o salão);
  - o talão leva logótipo, dados do restaurante, mesa, quem atendeu e quem cobrou, linhas iguais juntas, opções, taxa, total, IVA, pagamentos e troco, NIF do cliente e a mensagem do fim;
  - diz "Documento interno · não serve de factura": a factura certificada (AGT) continua por fazer.
  - API: `GET /pos/tabs/:id/receipt` e `POST /pos/tabs/:id/service`.
- **Menu QR:** mostra o logótipo do restaurante no topo (sem logótipo, o símbolo da marca) e o aviso "Estamos fechados agora" fora do horário. No carrinho, o botão fica "Fechado agora · não aceita pedidos" e o pedido fica guardado no telemóvel. O menu confirma o horário a cada minuto.
- **Verificado:** 40 testes (3 novos da taxa); 25 verificações da API ponta a ponta num restaurante temporário (já apagado): taxa, talão aberto e final, pagamentos parciais, isolamento entre restaurantes, carregar e remover o logótipo, ficheiro que não é imagem recusado; no Edge, cobrar com taxa (29 800 + 10% = 32 780 Kz), talão e conta impressos, Definições, menu fechado com logótipo.

### Definições do restaurante no POS (13/12/2026, commits `f0254e7` backend · `19e7d03` frontend)
Desenho aprovado no canvas (fila "Definições"). Menu **Definições** no POS, só para o Dono e o Gerente, com 4 secções:
- **Restaurante** (`/definicoes`): nome, NIF, telefone, morada, logótipo, horário por dia (pode passar da meia-noite), pagamento por defeito na caixa e mensagem do talão, com pré-visualização do talão.
  - Fora do horário, o menu QR mostra-se mas a API recusa pedidos ("O restaurante está fechado agora…"). Sem horário = aceita sempre. Hora de Angola (UTC+1).
  - O ecrã de pagamento passa a abrir na forma escolhida (TPA por defeito).
- **Equipa** (`/definicoes/equipa`): lista com função, última entrada e "pode entrar"; nova pessoa (Gerente, Caixa, Empregado, Cozinha); editar nome e função; novo PIN.
  - PIN de 6 dígitos gerado pelo sistema, único na equipa, mostrado uma só vez.
  - Bloquear alguém ou mudar-lhe a função termina logo a sessão dessa pessoa (o guard confirma na base, com 15 s de cache). Reactivar dá sempre um PIN novo.
  - O Gerente não mexe no Dono; ninguém se bloqueia a si próprio; não se cria outro Dono.
- **Mesas e sala** (`/definicoes/mesas`): planta por zona; criar, arrastar (ou mover com as setas), número, nome, lugares, forma (quadrada, redonda, comprida) e zona; zonas novas.
  - Tirar uma mesa da sala não a apaga (o histórico fica): fica inactiva e o QR deixa de funcionar. Recusado com conta aberta.
- **QR das mesas** (`/definicoes/qr`): cartões A6 ou autocolantes 8 cm, gerados no aparelho; imprimir todas ou as escolhidas; copiar o link; "Novo código" com confirmação (o QR antigo morre logo).
- **Base** (migração `definicoes`): restaurante com morada, telefone, logótipo, mensagem do talão, horário (JSON) e pagamento por defeito; equipa com última entrada; mesa com "activa".
- **API:** `/admin/settings/restaurant` (+ `/logo`), `/admin/settings/staff` (+ `/:id`, `/:id/pin`), `/admin/tables` (criar, editar, `/layout`, tirar, `/:id/rotate-qr`). O `/tenant` público passa a dizer `orderingOpen`, `logoUrl` e `defaultPayment`.
- **Verificado:** 37 testes (4 novos do horário); 36 verificações da API ponta a ponta num restaurante temporário (já apagado), incluindo a sessão terminada ao bloquear e o QR morto ao tirar a mesa; os 4 ecrãs no Edge (guardar dados, criar pessoa com PIN, arrastar e editar mesa, trocar QR, folha de impressão).
- **Falta:** feito depois, em "Definições completas".

### Portal do revendedor e venda a vários restaurantes (13/12/2026, commits `eb38141` backend · `d60295a` frontend)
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
- Definições: restaurante, equipa e PINs, mesas e sala, QR das mesas.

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

1. **Verificar com uma conta de gerente** (ou com o administrador geral): Painel, Produtos e Ficha (Gerente); ecrã de pagamento TPA; confirmar/recusar pedidos do QR e o aviso "chama o empregado" no salão.
2. **Testar a AR num telemóvel real** (Android e iPhone).
3. **Decidir os planos e o preço** e o que cada plano inclui; depois o sistema passa a aplicar os limites.
4. ~~Completar as Definições~~ (feito). Falta confirmar com o contabilista se a taxa de serviço leva IVA.
5. ~~Stock~~ (feito). Depois: descontar as opções dos pratos e deixar a cozinha registar quebras.
5b. ~~Montra imersiva~~ (feita). Depois: comprimir as fotos ao carregar (hoje aceitam-se até 5 MB) e guardar as reservas no POS em vez de só WhatsApp.
6. ~~Relatórios, Pedidos e Caixa~~ (feitos). Depois: guardar o fecho de caixa no servidor (hoje só se imprime) e o envio automático do relatório por e-mail.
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

- **Credenciais de desenvolvimento** (nunca vão para o git):
  - `backend/.env`;
  - `backend/.staff-logins.local.json` (equipa de demonstração, depois de correr o seed);
  - `backend/.kitchen-codes.local.json`;
  - `backend/infra/db/setup-local.sql`.
- **Valores monetários:** em cêntimos de Kz, com IVA de 14% incluído no preço.
- **Fuso horário:** Angola, UTC+1, sem hora de Verão.
- **Commits:** só quando o utilizador pedir, sempre em nome do joao-sapalo.
- **Repositórios:** frontend https://github.com/joao-sapalo/restaurantes e backend https://github.com/joao-sapalo/restaurante-back (branch `main` em ambos).

## Menu de demonstração online (17/12/2026)

- **Endereço:** https://menu.africabuildstech.ao (cPanel africabuildstech, pasta `~/menu.africabuildstech.ao`). O convite está em https://convite.africabuildstech.ao.
- **Sem servidor:** `configureMenu({ demo })` em `menu-core` responde a partir dos dados guardados no site. O pedido avança sozinho (enviado → confirmado → cozinha → pronto → servido) e a chamada do garçon apaga-se ao fim de 1 minuto. Tudo fica só no telemóvel (sessionStorage).
- **Faixa no topo:** "Demonstração · os pedidos e as chamadas não chegam ao restaurante".
- **Preços:** enquanto um prato estiver a 0 Kz, a demonstração mostra "A indicar". Nenhum preço é inventado.
- **Atualizar:** com a API local ligada, em `apps/menu`:
  1. `node scripts/demo-data.mjs` (copia os pratos e as fotos para `src/demo/data.json` e `public/img/`);
  2. `pnpm build:demo` (gera `.demo/out/`);
  3. copiar `.demo/out/` para `~/menu.africabuildstech.ao` por SSH. O `.htaccess` do servidor tem um bloco `# BEGIN ABT` (HTTPS, cache, 404) que não se deve apagar.
- **Correção:** a linha da pesquisa já não empurra o botão "Alergénios" para fora do ecrã em telemóveis de 375 px.
