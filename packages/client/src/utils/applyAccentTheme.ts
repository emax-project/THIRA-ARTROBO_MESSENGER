import { getOrgTheme, hexToRgbTriplet, type OrgThemeId } from './orgTheme';

const properties = ['--color-brand-dark', '--color-brand-dark-rgb', '--ui-brand', '--ui-brand-light', '--ui-brand-dark', '--ui-brand-hover'] as const;

/** Keep Tailwind utilities, shared UI tokens and inline accents on the same theme. */
export function applyAccentTheme(root: HTMLElement, isDark: boolean, id: OrgThemeId) {
  const theme = getOrgTheme(id);
  if (isDark || theme.id === 'default') {
    properties.forEach(property => root.style.removeProperty(property));
    return;
  }
  const color = theme.accent;
  root.style.setProperty('--color-brand-dark', color);
  root.style.setProperty('--color-brand-dark-rgb', hexToRgbTriplet(color));
  root.style.setProperty('--ui-brand', color);
  root.style.setProperty('--ui-brand-light', `color-mix(in srgb, ${color} 80%, white)`);
  root.style.setProperty('--ui-brand-dark', color);
  root.style.setProperty('--ui-brand-hover', `color-mix(in srgb, ${color} 88%, black)`);
}
