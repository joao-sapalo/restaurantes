# apps/menu
Next.js (App Router). Criar com:
`pnpm create next-app@latest apps/menu --ts --tailwind --app --src-dir`

Rota principal: `/t/[tableToken]`. O middleware resolve `host → tenant`, lê `tenant.themeId`
e carrega o tema via `themeRegistry` (packages/themes/registry.ts).
