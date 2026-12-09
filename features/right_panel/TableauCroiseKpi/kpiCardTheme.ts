/**
 * Shared readability tokens for VMIND right-panel KPI cards.
 * Preserves the cyber-dark visual design (glowing brackets, scanline, agent accent)
 * while enforcing crisp typography, high-contrast colors, opacity, boldness, and spacing.
 */
export const KPI_THEME = {
  fontSans: "var(--font-kpi, 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif)",

  // Surfaces & separation (higher opacity for legibility without losing glass depth)
  cardBg: "rgba(7, 19, 36, 0.92)",
  cardBgHover: "rgba(10, 26, 48, 0.97)",
  rowBg: "rgba(255, 255, 255, 0.045)",
  rowBgHover: "rgba(255, 255, 255, 0.09)",
  rowBorder: "rgba(255, 255, 255, 0.09)",
  divider: "rgba(255, 255, 255, 0.11)",
  trackBg: "rgba(255, 255, 255, 0.09)",

  // High-contrast text colors on obsidian dark
  textPrimary: "#F8FAFC",
  textSecondary: "#CBD5E1",
  textMuted: "#A3B4CA",

  // Luminous semantic colors (WCAG AA+ on #071324)
  positive: "#34D399",
  negative: "#FF6B7A",
  warning: "#FBBF24",
  info: "#38BDF8",
} as const;

export const kpiHeaderStyle: React.CSSProperties = {
  fontSize: "11px",
  color: KPI_THEME.textSecondary,
  fontFamily: KPI_THEME.fontSans,
  letterSpacing: "0.06em",
  textTransform: "uppercase",
  marginBottom: "12px",
  fontWeight: 700,
  lineHeight: 1.3,
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: "8px",
};

export const kpiTagStyle = (color: string): React.CSSProperties => ({
  color,
  fontSize: "10px",
  fontFamily: KPI_THEME.fontSans,
  fontWeight: 700,
  letterSpacing: "0.05em",
  flexShrink: 0,
});

export const kpiFooterStyle: React.CSSProperties = {
  fontSize: "10px",
  fontWeight: 600,
  color: KPI_THEME.textMuted,
  fontFamily: KPI_THEME.fontSans,
  letterSpacing: "0.03em",
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: "8px",
  fontVariantNumeric: "tabular-nums",
};

export const kpiEmptyStyle: React.CSSProperties = {
  fontSize: "11.5px",
  fontWeight: 500,
  fontFamily: KPI_THEME.fontSans,
  color: KPI_THEME.textMuted,
  padding: "8px 0",
  lineHeight: 1.45,
};
