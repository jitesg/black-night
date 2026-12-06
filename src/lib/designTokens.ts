/**
 * Design tokens — Material Design 3 roles on top of the app's own colours (owner, चरण 0 of the M3 plan; rules in docs/DESIGN.md).
 *
 * The base tokens (background / card / foreground / primary …) stay in theme.ts and are unchanged. This file adds:
 *  • M3 colour ROLES the base palette did not have (primaryContainer, surfaceContainer, errorContainer, …),
 *  • ONE colour per module (मुकदमा, न्यायालय, प्रार्थना पत्र, GD, निरोधात्मक, हल्का, रिपोर्ट) for light + dark,
 *  • the 6 text roles (Headline / Title / item title / Body / Body small / Label),
 *  • the minimum touch size, and a contrast helper (WCAG) the tests use to keep every pair ≥ 4.5:1.
 * Pure (no React Native import) — tests: scripts/test_design_tokens.ts.
 */

export type Scheme = 'light' | 'dark';

/** M3 colour roles not in theme.ts. Every on* colour is checked against its container in the tests (≥ 4.5:1). */
export const ROLES = {
  light: {
    primaryContainer: '#DCFCE7',
    onPrimaryContainer: '#14532D',
    surfaceContainer: '#F1F5F1',
    surfaceContainerLowest: '#FFFFFF',
    outlineVariant: '#E3E9E2',
    errorContainer: '#FEE2E2',
    onErrorContainer: '#991B1B',
    warningContainer: '#FEF3C7',
    onWarningContainer: '#92400E',
    /** green text / small numbers on white (the brand #16A34A is 3.3:1 — too light for small text) */
    successText: '#15803D',
    /** amber text on white (#D97706 is 3.2:1 — only for icons / big numbers) */
    warningText: '#B45309',
  },
  dark: {
    primaryContainer: '#163322',
    onPrimaryContainer: '#BBF7D0',
    surfaceContainer: '#18261E',
    surfaceContainerLowest: '#1C2B22',
    outlineVariant: '#324539',
    errorContainer: '#3A1F22',
    onErrorContainer: '#FECACA',
    warningContainer: '#3B2F12',
    onWarningContainer: '#FDE68A',
    successText: '#4ADE80',
    warningText: '#FBBF24',
  },
} as const;

export type ModuleKey = 'fir' | 'court' | 'pp' | 'gd' | 'nk' | 'halka' | 'report';

/** One colour per module, everywhere (owner, home v3). Light = readable on white, dark = readable on the dark card — both also on their
 *  own tinted tile (tests). GD / निरोधात्मक light and मुकदमा / निरोधात्मक dark are a step deeper / lighter than the old tiles for that. */
export const MODULE_COLORS: Record<ModuleKey, Record<Scheme, string>> = {
  fir: { light: '#7C3AED', dark: '#B9A3FB' },
  court: { light: '#1D4ED8', dark: '#60A5FA' },
  pp: { light: '#2D52B8', dark: '#93A8F4' },
  gd: { light: '#A14A07', dark: '#FBBF24' },
  nk: { light: '#C81E1E', dark: '#FCA5A5' },
  halka: { light: '#0F766E', dark: '#5EEAD4' },
  report: { light: '#15803D', dark: '#4ADE80' },
};

export function moduleColor(key: ModuleKey, scheme: Scheme): string {
  return MODULE_COLORS[key][scheme];
}

/** Tinted background for a module icon tile (the module colour at ~8 % — hex alpha; the label on it stays ≥ 4.5:1). */
export function moduleTint(key: ModuleKey, scheme: Scheme): string {
  return `${MODULE_COLORS[key][scheme]}14`;
}

/** Text roles (M3: Headline / Title / Body / Label). Use these, not one-off sizes. Hindi line height is raised further by selectableText. */
export const TYPE = {
  headline: { fontSize: 22, fontWeight: '600' as const, lineHeight: 32 },
  title: { fontSize: 16, fontWeight: '600' as const, lineHeight: 24 },
  itemTitle: { fontSize: 14, fontWeight: '600' as const, lineHeight: 21 },
  body: { fontSize: 14, fontWeight: '400' as const, lineHeight: 21 },
  bodySmall: { fontSize: 13, fontWeight: '400' as const, lineHeight: 20 },
  label: { fontSize: 12, fontWeight: '600' as const, lineHeight: 18 },
  /** a big count in a stat tile */
  stat: { fontSize: 22, fontWeight: '600' as const, lineHeight: 30 },
};

/** Android minimum touch size (dp). Smaller visible controls get hitSlop up to this. */
export const MIN_TOUCH = 48;

/** Corner radius scale (M3 shape: small / medium / large). */
export const SHAPE = { small: 8, medium: 12, large: 16 } as const;

/** hitSlop that makes a control of the given visible height reach MIN_TOUCH. */
export function touchSlop(visibleHeight: number): number {
  return Math.max(0, Math.ceil((MIN_TOUCH - visibleHeight) / 2));
}

/** WCAG relative luminance of "#RRGGBB". */
function luminance(hex: string): number {
  const h = hex.replace('#', '');
  const ch = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

/** WCAG contrast ratio of two "#RRGGBB" colours (1 … 21). Normal text needs ≥ 4.5, big / bold text and icons ≥ 3. */
export function contrastRatio(a: string, b: string): number {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

/** The TYPE roles at another size (tablet split Home, owner: ~15 % bigger). Line heights follow; weights unchanged. */
export function scaleType(k: number): typeof TYPE {
  if (!Number.isFinite(k) || k <= 0 || k === 1) return TYPE;
  const out = {} as Record<keyof typeof TYPE, (typeof TYPE)[keyof typeof TYPE]>;
  for (const key of Object.keys(TYPE) as (keyof typeof TYPE)[]) {
    const r = TYPE[key];
    out[key] = { ...r, fontSize: Math.round(r.fontSize * k), lineHeight: Math.round(r.lineHeight * k) };
  }
  return out as typeof TYPE;
}
