// @vitest-environment jsdom
import {describe, expect, it} from 'vitest';
import {applyAccentTheme} from './applyAccentTheme';
import {ORG_THEMES, hexToRgbTriplet} from './orgTheme';
import {getThemeTokens} from '../components/ui/themeTokens';

describe('shared accent theme', () => {
  for (const theme of ORG_THEMES.filter(theme => theme.id !== 'default')) {
    it(`updates button, hover and inline accents together for ${theme.label}`, () => {
      const root = document.createElement('div');
      applyAccentTheme(root, false, theme.id);
      expect(root.style.getPropertyValue('--ui-brand-dark')).toBe(theme.accent);
      expect(root.style.getPropertyValue('--ui-brand')).toBe(theme.accent);
      expect(root.style.getPropertyValue('--ui-brand-hover')).toContain(theme.accent);
      expect(root.style.getPropertyValue('--color-brand-dark-rgb')).toBe(hexToRgbTriplet(theme.accent));
      // Switching a second time must replace the prior palette as well.
      applyAccentTheme(root, false, 'rose');
      expect(root.style.getPropertyValue('--ui-brand-dark')).toBe('#E11D48');
    });
  }
  for (const [mode, dark] of [['default', false], ['dark', true]] as const) {
    it(`clears the custom palette when switching to ${mode}`, () => {
      const root = document.createElement('div');
      applyAccentTheme(root, false, 'rose');
      applyAccentTheme(root, dark, dark ? 'rose' : 'default');
      expect(root.style.length).toBe(0);
    });
  }
  it('uses the same dynamic variables in shared UI button tokens', () => {
    const tokens = getThemeTokens(false);
    expect(tokens.primary).toContain('--ui-brand');
    expect(tokens.primaryStrong).toContain('--ui-brand-dark');
    expect(tokens.gradientPrimary).toContain('--ui-brand-light');
    expect(tokens.gradientPrimary).toContain('--ui-brand-dark');
  });
});
