/**
 * Design tokens shared by the storefront and the admin panel (workplan section 4.1).
 * Keep this file as the single source of truth for colours, radii and layout metrics.
 */

export const colors = {
  royalBlue: "#1D4ED8",
  primary: "#2563EB",
  accent: "#3B82F6",
  tint: "#DBEAFE",
  white: "#FFFFFF",
  background: "#F8FAFC",
  surfaceSoft: "#F1F5F9",
  border: "#E2E8F0",
  textMuted: "#64748B",
  textPrimary: "#0F172A",
  success: "#16A34A",
  warning: "#D97706",
  error: "#DC2626",
  info: "#0284C7",
} as const;

export const semanticColors = {
  "color-primary": colors.primary,
  "color-primary-strong": colors.royalBlue,
  "color-accent": colors.accent,
  "color-tint": colors.tint,
  "color-background": colors.background,
  "color-surface": colors.white,
  "color-surface-soft": colors.surfaceSoft,
  "color-border": colors.border,
  "color-text": colors.textPrimary,
  "color-text-muted": colors.textMuted,
  "color-success": colors.success,
  "color-warning": colors.warning,
  "color-error": colors.error,
  "color-info": colors.info,
} as const;

export const fontFamilies = {
  sans: [
    "Inter",
    '"Noto Sans Bengali"',
    '"Hind Siliguri"',
    "system-ui",
    "-apple-system",
    "Segoe UI",
    "sans-serif",
  ],
  mono: ['"JetBrains Mono"', "ui-monospace", "SFMono-Regular", "monospace"],
} as const;

export const radii = {
  card: "12px",
  control: "10px",
  badge: "8px",
} as const;

export const layout = {
  headerHeightPx: 68,
  spacingUnitPx: 4,
  contentMinWidthPx: 1200,
  contentMaxWidthPx: 1440,
  gridColumns: { mobile: 2, tablet: 3, desktop: 4, wide: 5 },
} as const;

/** Emits the semantic palette as CSS custom properties for stylesheets. */
export function designTokensToCssVariables(): string {
  return Object.entries(semanticColors)
    .map(([name, value]) => `  --${name}: ${value};`)
    .join("\n");
}

export const designTokens = {
  colors,
  semanticColors,
  fontFamilies,
  radii,
  layout,
} as const;

export type SemanticColorName = keyof typeof semanticColors;
