# Contexto do Segundo Cérebro (Obsidian)
- Este workspace possui duas pastas: o código do aplicativo e o vault do Obsidian (segundo cérebro).
- Antes de planejar arquitetura, criar componentes ou alterar regras de negócio, consulte as notas e especificações na pasta do Obsidian.
- Mantenha a consistência com as decisões documentadas no vault.

# Identidade Visual Oficial (Neo-Gótico Dark Fintech)
- Paleta oficial do sistema:
  - Canvas Principal (`--bg-canvas`): `#1E2024`
  - Superfície de Cards (`--bg-surface`): `#26292E`
  - Superfície Elevada (`--bg-surface-elevated`): `#2F333A`
  - Bordas Sutis (`--border-subtle`): `#383D47`
  - Acento Primário / Parceiro A (`--accent-primary`): `#56F09A` (Verde-Menta, texto sobre acento `#1E2024`)
  - Acento Secundário / Parceiro B (`--accent-secondary`): `#7182E3` (Azul-Índigo)
- Padrão obrigatório de marca:
  - Utilize sempre o componente `<JuntoLogo />` e os assets tipados de `src/assets/brand/index.ts` (arquivos PNG oficiais em `public/brand/`), nunca SVG legado `favicon.svg` ou marcas inline ad-hoc.