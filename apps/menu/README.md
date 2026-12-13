# apps/menu
Menu do cliente (Next.js, App Router). Abre quando se lê o QR da mesa: `/t/[tableToken]`.

- **Um só layout para as 9 marcas.** As cores, a fonte e os cantos vêm dos tokens da marca do restaurante (`GET /tenant`) e passam a variáveis CSS `--mv-*` (`src/app/menu.css`).
- **Ecrãs** (`src/components`): menu → prato (3D, vídeo, foto, opções) → pedido → estado do pedido. O botão "voltar" do telemóvel navega entre eles.
- **Realidade aumentada:** "Ver na minha mesa" abre a AR nativa do telemóvel (Scene Viewer no Android, Quick Look no iOS), através do `<model-viewer>` em `packages/ui-primitives`. Sem suporte, fica o 3D rodável.
- **Dados** (`packages/menu-core`): menu, carrinho (guardado no telemóvel, por mesa), sessão da mesa (estado dos pedidos, conta), chamar o empregado, pedir a conta.
- **Pedidos do QR** ficam à espera que o empregado os confirme na caixa antes de irem para a cozinha.

Em desenvolvimento o restaurante vem de `?r={slug}`; em produção virá do domínio. Os links das mesas estão em `backend/.qr-links.local.json`.
