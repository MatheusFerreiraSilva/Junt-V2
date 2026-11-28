import type { AccentTheme } from '../types/finance';

export type ThemePresetId =
  | 'junto-default'
  | 'junto-inverted'
  | 'neo-gothic-stealth'
  | 'clinical-cyan'
  | 'midnight-amethyst';

export type MotionPreference = 'full' | 'subtle' | 'static';

export interface ThemePresetDefinition {
  id: ThemePresetId;
  name: string;
  description: string;
  primary: string;
  secondary: string;
  stealthLogo?: boolean;
}

export const THEME_PRESETS: Record<ThemePresetId, ThemePresetDefinition> = {
  'junto-default': {
    id: 'junto-default',
    name: 'Junto Oficial',
    description: 'Verde-Menta e Azul-Índigo sobre grafite escuro',
    primary: '#56F09A',
    secondary: '#7182E3',
  },
  'junto-inverted': {
    id: 'junto-inverted',
    name: 'Junto Invertido',
    description: 'Azul-Índigo como destaque principal e Menta secundário',
    primary: '#7182E3',
    secondary: '#56F09A',
  },
  'neo-gothic-stealth': {
    id: 'neo-gothic-stealth',
    name: 'Neo-Gótico Stealth',
    description: 'Branco Gelo de alto contraste com logo monocromática nos cabeçalhos',
    primary: '#F4F5F7',
    secondary: '#56F09A',
    stealthLogo: true,
  },
  'clinical-cyan': {
    id: 'clinical-cyan',
    name: 'Clínico Esmeralda & Ciano',
    description: 'Esmeralda clínico e Ciano hospitalar',
    primary: '#34D399',
    secondary: '#38BDF8',
  },
  'midnight-amethyst': {
    id: 'midnight-amethyst',
    name: 'Noturno Menta & Ametista',
    description: 'Verde-Menta e Ametista noturno',
    primary: '#56F09A',
    secondary: '#A78BFA',
  },
};

export const COUPLE_COLOR_SWATCHES = [
  { hex: '#56F09A', label: 'Verde-Menta' },
  { hex: '#7182E3', label: 'Azul-Índigo' },
  { hex: '#38BDF8', label: 'Ciano Clínico' },
  { hex: '#34D399', label: 'Esmeralda' },
  { hex: '#A78BFA', label: 'Ametista' },
  { hex: '#F472B6', label: 'Rosa Quartzo' },
  { hex: '#FBBF24', label: 'Âmbar Solar' },
] as const;

export const DEFAULT_THEME_PRESET: ThemePresetId = 'junto-default';
export const DEFAULT_PARTNER_A_COLOR = '#56F09A';
export const DEFAULT_PARTNER_B_COLOR = '#7182E3';
export const DEFAULT_MOTION_PREFERENCE: MotionPreference = 'full';

export interface AccountPreferences {
  themeMode: 'light' | 'dark';
  accentTheme: AccentTheme;
  coupleTheme: AccentTheme;
  partner1Theme: AccentTheme;
  partner2Theme: AccentTheme;
  themePreset?: ThemePresetId;
  partnerAColor?: string;
  partnerBColor?: string;
  motionPreference?: MotionPreference;
}

export const DEFAULT_PREFERENCES: AccountPreferences = {
  themeMode: 'light',
  accentTheme: 'emerald',
  coupleTheme: 'emerald',
  partner1Theme: 'sapphire',
  partner2Theme: 'rose',
};

export type PreferencePatch = Partial<AccountPreferences>;
export type AppearanceSyncStatus = 'local' | 'loading' | 'not-saved' | 'saving' | 'saved' | 'error';
export interface PreferenceRecord {
  ownerUid: string;
  version: 1;
  revision: number;
  preferences: AccountPreferences;
}
export interface PreferenceStore {
  subscribe: (
    uid: string,
    receive: (value: unknown, confirmed: boolean) => void,
    fail: (error: unknown) => void
  ) => () => void;
  patch: (uid: string, patch: PreferencePatch) => Promise<PreferenceRecord>;
}

const colors = ['emerald', 'sapphire', 'violet', 'rose', 'amber', 'slate'];
const BASE_KEYS = ['themeMode', 'accentTheme', 'coupleTheme', 'partner1Theme', 'partner2Theme'] as const;
const OPTIONAL_KEYS = ['themePreset', 'partnerAColor', 'partnerBColor', 'motionPreference'] as const;
const ALLOWED_KEYS = new Set<string>([...BASE_KEYS, ...OPTIONAL_KEYS]);
const VALID_THEME_PRESETS = new Set<string>(Object.keys(THEME_PRESETS));
const VALID_MOTION_PREFS = new Set<string>(['full', 'subtle', 'static']);
const HEX_COLOR_RE = /^#[0-9A-Fa-f]{6}$/;

export function isValidThemePreset(value: unknown): value is ThemePresetId {
  return typeof value === 'string' && VALID_THEME_PRESETS.has(value);
}

export function isValidMotionPreference(value: unknown): value is MotionPreference {
  return typeof value === 'string' && VALID_MOTION_PREFS.has(value);
}

export function isValidHexColor(value: unknown): value is string {
  return typeof value === 'string' && HEX_COLOR_RE.test(value);
}

export function hexToRgba(hex: string, alpha: number): string {
  const clean = isValidHexColor(hex) ? hex.slice(1) : '56F09A';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export interface ResolvedThemeTokens {
  themePreset: ThemePresetId;
  accentPrimary: string;
  accentSecondary: string;
  accentPrimarySoft: string;
  accentPrimaryGlow: string;
  accentSecondarySoft: string;
  accentSecondaryGlow: string;
  partnerAColor: string;
  partnerBColor: string;
  motionPreference: MotionPreference;
}

export function resolveThemeTokens(
  prefs?: Partial<
    Pick<
      AccountPreferences,
      'themePreset' | 'partnerAColor' | 'partnerBColor' | 'motionPreference'
    >
  > | null
): ResolvedThemeTokens {
  const themePreset = isValidThemePreset(prefs?.themePreset)
    ? prefs!.themePreset
    : DEFAULT_THEME_PRESET;
  const preset = THEME_PRESETS[themePreset];
  const partnerAColor = isValidHexColor(prefs?.partnerAColor)
    ? prefs!.partnerAColor.toUpperCase()
    : DEFAULT_PARTNER_A_COLOR;
  const partnerBColor = isValidHexColor(prefs?.partnerBColor)
    ? prefs!.partnerBColor.toUpperCase()
    : DEFAULT_PARTNER_B_COLOR;
  const motionPreference = isValidMotionPreference(prefs?.motionPreference)
    ? prefs!.motionPreference
    : DEFAULT_MOTION_PREFERENCE;

  return {
    themePreset,
    accentPrimary: preset.primary,
    accentSecondary: preset.secondary,
    accentPrimarySoft: hexToRgba(preset.primary, 0.14),
    accentPrimaryGlow: hexToRgba(preset.primary, 0.28),
    accentSecondarySoft: hexToRgba(preset.secondary, 0.16),
    accentSecondaryGlow: hexToRgba(preset.secondary, 0.28),
    partnerAColor,
    partnerBColor,
    motionPreference,
  };
}

export function applyThemeTokensToDocument(
  prefs?: Partial<
    Pick<
      AccountPreferences,
      'themePreset' | 'partnerAColor' | 'partnerBColor' | 'motionPreference'
    >
  > | null
): ResolvedThemeTokens {
  const tokens = resolveThemeTokens(prefs);
  if (typeof document === 'undefined' || !document.documentElement) {
    return tokens;
  }

  const root = document.documentElement;
  root.style.setProperty('--accent-primary', tokens.accentPrimary);
  root.style.setProperty('--accent-secondary', tokens.accentSecondary);
  root.style.setProperty('--accent-primary-soft', tokens.accentPrimarySoft);
  root.style.setProperty('--accent-primary-glow', tokens.accentPrimaryGlow);
  root.style.setProperty('--accent-secondary-soft', tokens.accentSecondarySoft);
  root.style.setProperty('--accent-secondary-glow', tokens.accentSecondaryGlow);
  root.style.setProperty('--partner-a-color', tokens.partnerAColor);
  root.style.setProperty('--partner-b-color', tokens.partnerBColor);
  root.dataset.themePreset = tokens.themePreset;
  root.dataset.motion = tokens.motionPreference;

  return tokens;
}

export function isAccountPreferences(value: unknown): value is AccountPreferences {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const data = value as Record<string, unknown>;
  const keys = Object.keys(data);
  if (keys.length < BASE_KEYS.length || keys.some((k) => !ALLOWED_KEYS.has(k))) return false;
  if (data.themeMode !== 'light' && data.themeMode !== 'dark') return false;
  if (
    !['accentTheme', 'coupleTheme', 'partner1Theme', 'partner2Theme'].every(
      (key) => typeof data[key] === 'string' && colors.includes(data[key] as string)
    )
  ) {
    return false;
  }
  if (data.themePreset !== undefined && !isValidThemePreset(data.themePreset)) return false;
  if (data.partnerAColor !== undefined && !isValidHexColor(data.partnerAColor)) return false;
  if (data.partnerBColor !== undefined && !isValidHexColor(data.partnerBColor)) return false;
  if (data.motionPreference !== undefined && !isValidMotionPreference(data.motionPreference)) {
    return false;
  }
  return true;
}

export function preferenceRecord(value: unknown, uid: string): PreferenceRecord | null {
  if (!value || typeof value !== 'object') return null;
  const data = value as PreferenceRecord;
  return data.ownerUid === uid &&
    data.version === 1 &&
    Number.isSafeInteger(data.revision) &&
    data.revision > 0 &&
    data.revision < Number.MAX_SAFE_INTEGER &&
    isAccountPreferences(data.preferences)
    ? data
    : null;
}

/** One owner-bound session. Only explicit appearance changes write; financial cache hydration never does. */
export function createPreferenceSync(
  uid: string,
  store: PreferenceStore,
  apply: (value: AccountPreferences) => void,
  status: (value: AppearanceSyncStatus) => void,
  initialPreferences: AccountPreferences = DEFAULT_PREFERENCES
) {
  const scopedInitial = isAccountPreferences(initialPreferences)
    ? { ...initialPreferences }
    : { ...DEFAULT_PREFERENCES };
  let active = true;
  let ready = false;
  let busy = false;
  let confirmed: PreferenceRecord | null = null;
  let pending: PreferencePatch = {};
  let stop: (() => void) | undefined;
  const current = () => ({ ...(confirmed?.preferences || scopedInitial), ...pending });
  const render = () => {
    if (active) apply(current());
  };
  const flush = async () => {
    if (!active || !ready || busy || !Object.keys(pending).length) return;
    // An explicit first change saves the visible, UID-scoped fields together.
    // No write occurs merely because this device has a cached appearance.
    const sending = confirmed ? { ...pending } : { ...current() };
    busy = true;
    status('saving');
    let succeeded = false;
    try {
      const result = await store.patch(uid, sending);
      if (!active) return;
      const saved = preferenceRecord(result, uid);
      if (!saved) throw new Error('Invalid account preference acknowledgement');
      if (!confirmed || saved.revision >= confirmed.revision) confirmed = saved;
      for (const key of Object.keys(sending) as (keyof AccountPreferences)[]) {
        if (pending[key] === sending[key]) delete pending[key];
      }
      succeeded = true;
      render();
      status(Object.keys(pending).length ? 'saving' : 'saved');
    } catch {
      if (active) status('error');
    } finally {
      busy = false;
      if (succeeded && active) void flush();
    }
  };
  const connect = () => {
    stop?.();
    ready = false;
    status('loading');
    stop = store.subscribe(
      uid,
      (value, serverConfirmed) => {
        if (!active || !serverConfirmed) return;
        const record = value == null ? null : preferenceRecord(value, uid);
        if (value != null && !record) {
          ready = false;
          status('error');
          return;
        }
        if (record && confirmed && record.revision < confirmed.revision) return;
        confirmed = record;
        ready = true;
        render();
        if (Object.keys(pending).length) {
          if (!busy) void flush();
        } else if (!busy) status(confirmed ? 'saved' : 'not-saved');
      },
      () => {
        if (active) {
          ready = false;
          status('error');
        }
      }
    );
  };
  connect();
  return {
    change: (change: PreferencePatch | ((value: AccountPreferences) => PreferencePatch)) => {
      if (!active) return;
      const patch = typeof change === 'function' ? change(current()) : change;
      if (!isAccountPreferences({ ...current(), ...patch })) {
        throw new Error('Preferências visuais inválidas.');
      }
      pending = { ...pending, ...patch };
      render();
      if (ready) void flush();
    },
    saveCurrent: () => {
      if (!active) return;
      pending = { ...current() };
      render();
      if (ready) void flush();
    },
    retry: () => {
      if (!active) return;
      if (!ready) connect();
      else void flush();
    },
    dispose: () => {
      active = false;
      stop?.();
    },
  };
}
