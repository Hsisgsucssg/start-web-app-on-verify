/**
 * FormFit design tokens.
 *
 * Direction comes from the UI/UX Pro Max design-system run saved in
 * design-system/formfit/MASTER.md: Swiss-modern utility — paper canvas, trust
 * navy ink, a single green signal accent, hairline rules, tabular numerals.
 * Every colour, size and spacing value used by the UI lives here.
 */

export type ThemeMode = 'system' | 'light' | 'dark';
export type ColorSchemeName = 'light' | 'dark';

export interface Palette {
  scheme: ColorSchemeName;
  /** Page canvas. */
  bg: string;
  /** Raised panels and cards. */
  surface: string;
  /** Inset wells, chips, inactive segments. */
  surfaceAlt: string;
  border: string;
  borderStrong: string;
  /** Primary text. */
  text: string;
  /** Secondary text; still meets 4.5:1 on bg and surface. */
  textMuted: string;
  /** Disabled/placeholder text only — never body copy. */
  textSubtle: string;
  accent: string;
  onAccent: string;
  accentSoft: string;
  accentInk: string;
  success: string;
  danger: string;
  dangerSoft: string;
  warn: string;
  focusRing: string;
  shadow: string;
}

export const palettes: Record<ColorSchemeName, Palette> = {
  light: {
    scheme: 'light',
    bg: '#F7F9FC',
    surface: '#FFFFFF',
    surfaceAlt: '#EDF2F8',
    border: '#DCE4EE',
    borderStrong: '#C2CEDC',
    text: '#0F172A',
    textMuted: '#4B5B70',
    textSubtle: '#7C8CA1',
    accent: '#15803D',
    onAccent: '#FFFFFF',
    accentSoft: '#DCFCE7',
    accentInk: '#14532D',
    success: '#15803D',
    danger: '#B42318',
    dangerSoft: '#FEECEB',
    warn: '#B45309',
    focusRing: '#1D4ED8',
    shadow: '#0F172A',
  },
  dark: {
    scheme: 'dark',
    bg: '#080F19',
    surface: '#0F1B2A',
    surfaceAlt: '#16253A',
    border: '#243448',
    borderStrong: '#33475F',
    text: '#EAF0F8',
    textMuted: '#A3B3C9',
    textSubtle: '#7B8CA3',
    accent: '#4ADE80',
    onAccent: '#04220F',
    accentSoft: '#122B1E',
    accentInk: '#86EFAC',
    success: '#4ADE80',
    danger: '#FF8A7A',
    dangerSoft: '#2A1614',
    warn: '#FBBF24',
    focusRing: '#93C5FD',
    shadow: '#000000',
  },
};

/** 8 pt rhythm with a 4 pt half-step. */
export const space = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 40,
} as const;

export const radius = {
  sm: 8,
  md: 12,
  lg: 18,
  pill: 999,
} as const;

export const fonts = {
  display: 'Lexend_600SemiBold',
  displayMedium: 'Lexend_500Medium',
  displayRegular: 'Lexend_400Regular',
  body: 'SourceSans3_400Regular',
  bodySemi: 'SourceSans3_600SemiBold',
} as const;

export const fontFiles = {
  Lexend_400Regular: require('@expo-google-fonts/lexend/400Regular/Lexend_400Regular.ttf'),
  Lexend_500Medium: require('@expo-google-fonts/lexend/500Medium/Lexend_500Medium.ttf'),
  Lexend_600SemiBold: require('@expo-google-fonts/lexend/600SemiBold/Lexend_600SemiBold.ttf'),
  SourceSans3_400Regular: require('@expo-google-fonts/source-sans-3/400Regular/SourceSans3_400Regular.ttf'),
  SourceSans3_600SemiBold: require('@expo-google-fonts/source-sans-3/600SemiBold/SourceSans3_600SemiBold.ttf'),
};

/** Five-step type scale; `tabular` variants are for numbers that sit in columns. */
export const type = {
  display: { fontFamily: fonts.display, fontSize: 32, lineHeight: 38, letterSpacing: -0.7 },
  h1: { fontFamily: fonts.display, fontSize: 24, lineHeight: 30, letterSpacing: -0.4 },
  h2: { fontFamily: fonts.display, fontSize: 19, lineHeight: 25, letterSpacing: -0.2 },
  title: { fontFamily: fonts.displayMedium, fontSize: 16, lineHeight: 22, letterSpacing: -0.1 },
  body: { fontFamily: fonts.body, fontSize: 15.5, lineHeight: 23 },
  bodyStrong: { fontFamily: fonts.bodySemi, fontSize: 15.5, lineHeight: 23 },
  meta: { fontFamily: fonts.body, fontSize: 13.5, lineHeight: 19 },
  metaStrong: { fontFamily: fonts.bodySemi, fontSize: 13.5, lineHeight: 19 },
  micro: {
    fontFamily: fonts.displayMedium,
    fontSize: 11,
    lineHeight: 14,
    letterSpacing: 1.1,
    textTransform: 'uppercase' as const,
  },
  number: {
    fontFamily: fonts.displayMedium,
    fontSize: 26,
    lineHeight: 32,
    letterSpacing: -0.4,
    fontVariant: ['tabular-nums'] as const,
  },
  numberSmall: {
    fontFamily: fonts.displayMedium,
    fontSize: 17,
    lineHeight: 22,
    fontVariant: ['tabular-nums'] as const,
  },
};

export const shadow = {
  card: {
    shadowColor: '#0F172A',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  raised: {
    shadowColor: '#0F172A',
    shadowOpacity: 0.12,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 6,
  },
} as const;

export const layout = {
  /** Content stops growing on tablets and desktop web. */
  maxWidth: 720,
  gutter: space.xl,
  touchTarget: 44,
};

export const motion = {
  press: 120,
  enter: 220,
  reveal: 320,
} as const;
