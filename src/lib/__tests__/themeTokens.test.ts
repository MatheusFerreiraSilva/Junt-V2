import { afterEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_PREFERENCES,
  THEME_PRESETS,
  applyThemeTokensToDocument,
  isAccountPreferences,
  resolveThemeTokens,
} from '../accountPreferences';

describe('theme tokens & visual studio preference contract', () => {
  afterEach(() => {
    delete document.documentElement.dataset.themePreset;
    delete document.documentElement.dataset.motion;
  });

  it('resolves safe Neo-Gothic Dark Fintech defaults when optional fields are absent', () => {
    const tokens = resolveThemeTokens(undefined);
    expect(tokens.themePreset).toBe('junto-default');
    expect(tokens.accentPrimary).toBe('#56F09A');
    expect(tokens.accentSecondary).toBe('#7182E3');
    expect(tokens.partnerAColor).toBe('#56F09A');
    expect(tokens.partnerBColor).toBe('#7182E3');
    expect(tokens.motionPreference).toBe('full');
  });

  it('applies CSS variables and data attributes to document.documentElement', () => {
    applyThemeTokensToDocument({
      themePreset: 'neo-gothic-stealth',
      partnerAColor: '#38bdf8',
      partnerBColor: '#f472b6',
      motionPreference: 'static',
    });

    const root = document.documentElement;
    expect(root.style.getPropertyValue('--accent-primary')).toBe(
      THEME_PRESETS['neo-gothic-stealth'].primary
    );
    expect(root.style.getPropertyValue('--accent-secondary')).toBe(
      THEME_PRESETS['neo-gothic-stealth'].secondary
    );
    expect(root.style.getPropertyValue('--partner-a-color')).toBe('#38BDF8');
    expect(root.style.getPropertyValue('--partner-b-color')).toBe('#F472B6');
    expect(root.dataset.themePreset).toBe('neo-gothic-stealth');
    expect(root.dataset.motion).toBe('static');
  });

  it('preserves 5-key backward compatibility while validating optional studio fields', () => {
    expect(isAccountPreferences(DEFAULT_PREFERENCES)).toBe(true);
    expect(
      isAccountPreferences({
        ...DEFAULT_PREFERENCES,
        themePreset: 'clinical-cyan',
        partnerAColor: '#34D399',
        partnerBColor: '#38BDF8',
        motionPreference: 'subtle',
      })
    ).toBe(true);

    expect(
      isAccountPreferences({
        ...DEFAULT_PREFERENCES,
        themePreset: 'unknown-theme',
      })
    ).toBe(false);

    expect(
      isAccountPreferences({
        ...DEFAULT_PREFERENCES,
        partnerAColor: 'red',
      })
    ).toBe(false);

    expect(
      isAccountPreferences({
        ...DEFAULT_PREFERENCES,
        motionPreference: 'turbo',
      })
    ).toBe(false);
  });
});
