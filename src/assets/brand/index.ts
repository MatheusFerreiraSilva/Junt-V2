export type BrandLogoVariant =
  | 'primary-dark'
  | 'pwa-maskable'
  | 'color-light'
  | 'mono-white'
  | 'mono-black'
  | 'mono-mint';

export const LOGO_PRIMARY_DARK = '/brand/logo-primary-dark.png' as const;
export const LOGO_PWA_MASKABLE = '/brand/logo-pwa-maskable.png' as const;
export const LOGO_COLOR_LIGHT = '/brand/logo-color-light.png' as const;
export const LOGO_MONO_WHITE = '/brand/logo-mono-white.png' as const;
export const LOGO_MONO_BLACK = '/brand/logo-mono-black.png' as const;
export const LOGO_MONO_MINT = '/brand/logo-mono-mint.png' as const;

export interface BrandLogoAsset {
  readonly id: BrandLogoVariant;
  readonly src: string;
  readonly label: string;
  readonly background: string;
  readonly usage: string;
}

export const BRAND_ASSETS: Record<BrandLogoVariant, BrandLogoAsset> = {
  'primary-dark': {
    id: 'primary-dark',
    src: LOGO_PRIMARY_DARK,
    label: 'Juntô — Colorida Principal (Dark)',
    background: '#1E2024',
    usage: 'Favicon, apple-touch-icon, Hero e modais de autenticação.',
  },
  'pwa-maskable': {
    id: 'pwa-maskable',
    src: LOGO_PWA_MASKABLE,
    label: 'Juntô — PWA Maskable',
    background: '#1E2024',
    usage: 'Ícones PWA 192x192 e 512x512 com safe-zone de 60%.',
  },
  'color-light': {
    id: 'color-light',
    src: LOGO_COLOR_LIGHT,
    label: 'Juntô — Colorida Clara',
    background: '#FFFFFF',
    usage: 'Impressões e superfícies claras.',
  },
  'mono-white': {
    id: 'mono-white',
    src: LOGO_MONO_WHITE,
    label: 'Juntô — Monocromática Branca',
    background: '#1E2024',
    usage: 'Marcas d’água e rodapés escuros.',
  },
  'mono-black': {
    id: 'mono-black',
    src: LOGO_MONO_BLACK,
    label: 'Juntô — Monocromática Preta',
    background: '#FFFFFF',
    usage: 'Documentos em alto contraste claro.',
  },
  'mono-mint': {
    id: 'mono-mint',
    src: LOGO_MONO_MINT,
    label: 'Juntô — Monocromática Verde-Menta',
    background: '#1E2024',
    usage: 'Destaques e selos em verde-menta #56F09A.',
  },
};

export const BRAND_PALETTE = {
  bgCanvas: '#1E2024',
  bgSurface: '#26292E',
  bgSurfaceElevated: '#2F333A',
  bgSurfaceHover: '#353A42',
  borderSubtle: '#383D47',
  borderStrong: '#4A515E',
  accentPrimary: '#56F09A',
  accentSecondary: '#7182E3',
  textPrimary: '#F4F5F7',
  textSecondary: '#9CA3AF',
  textMuted: '#6B7280',
  textOnAccent: '#1E2024',
} as const;
