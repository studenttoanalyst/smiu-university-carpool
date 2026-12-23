/**
 * Humraah Design Tokens — SMIU University Carpool
 * Source of truth: humraah-design-handoff/design/tokens.json
 */
export const TOKENS_VERSION = "2.0.0" as const;

export const humraahColors = {
  // Official tokens from design/tokens.json
  paper: "#F4F0E8",
  surface: "#FFFFFF",
  ink: "#181A18",
  inkMuted: "#525550",
  border: "#D6D0C4",
  pine: "#1C3B2B",
  sage: "#8F9E8B",
  terracotta: "#EB5E28",
  terracottaText: "#B23E0E",
  blush: "#ECD8CC",
  error: "#A82A20",
  errorTint: "#F9EAE7",
  warning: "#7A4F08",
  warningTint: "#FBF2E1",

  // Semantic aliases
  mattePrintBlack: "#181A18",
  persimmonTerracotta: "#EB5E28",
  deepForestPine: "#1C3B2B",
  warmCottonPaper: "#F4F0E8",
  crispCardWhite: "#FFFFFF",
  mutedSageGreen: "#8F9E8B",
  mutedInk: "#525550",
  hairlineBorder: "#D6D0C4",
  inkBorder: "#181A18",
  chipInactive: "#EAE4D8",
  tintSurface: "#ECD8CC",
  tintBorder: "#D6D0C4",
  overlay: "rgba(24, 26, 24, 0.42)",
  verifiedBg: "#E3ECE6",
  verifiedText: "#1C3B2B",
  pendingBg: "#FBF2E1",
  pendingText: "#7A4F08",
  danger: "#A82A20",
  dangerSoft: "#F9EAE7",
  dangerBorder: "#E5A99D",
  sageSurface: "#E7ECE5",
} as const;

export const humraahFonts = {
  display: "Fraunces",
  body: "Plus Jakarta Sans",
  mono: "JetBrains Mono",
  brush: "Caveat",
  urdu: "Noto Naskh Arabic",
  urduKufi: "Noto Kufi Arabic",
  webStacks: {
    display: '"Fraunces", Georgia, serif',
    body: '"Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
    mono: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
    brush: '"Caveat", cursive',
    urdu: '"Noto Naskh Arabic", serif',
  },
} as const;

export const humraahTypeScale = {
  display: { font: "Fraunces", weight: "700" as const, size: 32, lineHeight: 38 },
  headline: { font: "Fraunces", weight: "700" as const, size: 24, lineHeight: 30 },
  title: { font: "Plus Jakarta Sans", weight: "700" as const, size: 18, lineHeight: 24 },
  body: { font: "Plus Jakarta Sans", weight: "400" as const, size: 16, lineHeight: 24 },
  label: { font: "Plus Jakarta Sans", weight: "600" as const, size: 14, lineHeight: 20 },
  caption: { font: "Plus Jakarta Sans", weight: "400" as const, size: 12, lineHeight: 16 },
  data: { font: "JetBrains Mono", weight: "500" as const, size: 14, lineHeight: 20 },
  accent: { font: "Caveat", weight: "600" as const, size: 20, lineHeight: 24 },
  urdu: { font: "Noto Naskh Arabic", weight: "400" as const, size: 18, lineHeight: 32 },
} as const;

export const humraahSpacing = {
  gridBase: 4,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
} as const;

export const humraahRadius = {
  small: 8,
  medium: 12,
  large: 16,
  pill: 999,
  // Component role mappings (AGENTS.md: cards 12dp radius)
  card: 12,
  input: 12,
  button: 12,
} as const;

export const humraahElevation = {
  flat: {
    borderWidth: 1,
    borderColor: humraahColors.border,
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },
  inked: {
    borderWidth: 1,
    borderColor: humraahColors.ink,
    shadowOpacity: 0,
    shadowRadius: 0,
    elevation: 0,
  },
} as const;

export const humraahAccessibility = {
  minTouchTargetDp: 48,
} as const;

export const humraahTokens = {
  version: TOKENS_VERSION,
  colors: humraahColors,
  fonts: humraahFonts,
  typeScale: humraahTypeScale,
  spacing: humraahSpacing,
  radius: humraahRadius,
  elevation: humraahElevation,
  accessibility: humraahAccessibility,
} as const;
