export const theme = {
  bg: '#0B1220',
  surface: '#111A2C',
  surfaceAlt: '#16213A',
  border: '#233152',
  text: '#F1F5F9',
  textMuted: '#94A3B8',
  accent: '#38BDF8',
  accentSoft: '#0EA5E9',
  success: '#34D399',
  danger: '#F87171',
  radius: 16,
  space: { xs: 4, s: 8, m: 16, l: 24, xl: 32 },
} as const;

export type Theme = typeof theme;
