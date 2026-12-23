import {
  humraahAccessibility,
  humraahColors,
  humraahFonts,
  humraahRadius,
  humraahSpacing,
} from "@smiu/design-tokens";

export const colors = {
  background: humraahColors.paper,
  surface: humraahColors.surface,
  // Primary action button color is Pine (#1C3B2B) per AGENTS.md
  primary: humraahColors.pine,
  primaryPressed: "#142B1F",
  text: humraahColors.ink,
  textMuted: humraahColors.inkMuted,
  textSoft: humraahColors.inkMuted,
  border: humraahColors.border,
  inputBorder: humraahColors.border,
  inkBorder: humraahColors.ink,
  tint: humraahColors.blush,
  tintBorder: humraahColors.border,
  teal: humraahColors.pine,
  tealDark: humraahColors.pine,
  mint: humraahColors.verifiedBg,
  accent: humraahColors.terracotta,
  accentText: humraahColors.terracottaText,
  sage: humraahColors.sage,
  sageSoft: humraahColors.sageSurface,
  danger: humraahColors.error,
  dangerSoft: humraahColors.errorTint,
  dangerBorder: humraahColors.dangerBorder,
  pendingBg: humraahColors.warningTint,
  pendingText: humraahColors.warning,
  placeholder: humraahColors.inkMuted,
  white: humraahColors.surface,
  overlay: humraahColors.overlay,
  chipInactive: humraahColors.chipInactive,
};

export const radius = {
  card: humraahRadius.card,
  input: humraahRadius.input,
  button: humraahRadius.button,
  small: humraahRadius.small,
  large: humraahRadius.large,
  pill: humraahRadius.pill,
};

export const spacing = {
  xs: humraahSpacing.xs,
  sm: humraahSpacing.sm,
  md: humraahSpacing.md,
  lg: humraahSpacing.lg,
  xl: humraahSpacing.xl,
  xxl: humraahSpacing.xxl,
};

export const fonts = humraahFonts;
export const minTouchTarget = humraahAccessibility.minTouchTargetDp;
