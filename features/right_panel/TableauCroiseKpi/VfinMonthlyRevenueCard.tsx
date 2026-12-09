"use client";

import React, { useEffect, useState } from "react";
import { useKpis } from "../../../shared/contexts/KpiCacheContext";
import { SkeletonLoader } from "@/components/vmind/SkeletonLoader";
import { resolveKpiCurrency } from "./kpiCurrency";
import { KPI_THEME, kpiHeaderStyle } from "./kpiCardTheme";

interface VfinMonthlyRevenueCardProps {
  activeAgentId?: string;
}

export const VfinMonthlyRevenueCard: React.FC<VfinMonthlyRevenueCardProps> = ({ activeAgentId }) => {
  const { kpisByAgent, loadingByAgent, fetchKpis, error: globalError } = useKpis();
  const [hovered, setHovered] = useState(false);
  const [animProgress, setAnimProgress] = useState(0);

  // Read current active data from Context
  const agentData = kpisByAgent["vfin"] || {};

  // Bloc propre à la carte (skill vfin-kpis) : lecture directe des champs typés (sans parsing de libellés)
  const revToolData = agentData.ca_valide || {};
  const summary = revToolData.ok && revToolData.summary ? revToolData.summary : null;

  const toNumOrNull = (val: unknown): number | null => {
    if (val === null || val === undefined || val === "") return null;
    const n = Number(val);
    return Number.isFinite(n) ? n : null;
  };

  const caTotal = toNumOrNull(summary?.ca);
  const margeTotal = toNumOrNull(summary?.marge);
  const tauxMarge = toNumOrNull(summary?.taux_marge);

  // Fallback to compare_monthly_margin details if summary.ca_n1 is missing
  const marginToolData = agentData.taux_marge || {};
  const marginDetails = marginToolData.data?.details || marginToolData.details || {};

  let caPrecedent = toNumOrNull(summary?.ca_n1);
  let evolutionPct = toNumOrNull(summary?.evolution_pct);

  if (caPrecedent === null && marginDetails.caPrecedent !== undefined) {
    caPrecedent = toNumOrNull(marginDetails.caPrecedent);
    if (caPrecedent !== null && caPrecedent > 0 && caTotal !== null) {
      evolutionPct = ((caTotal - caPrecedent) / caPrecedent) * 100;
    } else {
      evolutionPct = 0;
    }
  }

  const currency = resolveKpiCurrency(agentData, revToolData);

  const loading = loadingByAgent["vfin"] && !revToolData.ok;
  const unavailable = !loading && revToolData.ok === false;
  const error = !loading && !revToolData.ok && globalError ? globalError : "";

  // Count-up progress animation
  useEffect(() => {
    if (loading || caTotal === null) return;
    setAnimProgress(0);
    const duration = 1200;
    let start: number | null = null;
    let rafId = 0;
    const animate = (now: number) => {
      if (start === null) start = now;
      const t = Math.max(0, Math.min((now - start) / duration, 1));
      const ease = t * (2 - t);
      setAnimProgress(ease);
      if (t < 1) rafId = requestAnimationFrame(animate);
    };
    rafId = requestAnimationFrame(animate);
    return () => cancelAnimationFrame(rafId);
  }, [caTotal, loading]);

  if (activeAgentId !== "VFIN") {
    return null;
  }

  const themeColor = "#1D9E75"; // Green highlight matching active VFIN agent
  const fmt = (n: number) => n.toLocaleString("fr-TN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        position: "relative",
        marginTop: "16px",
        overflow: "hidden",
        padding: "16px 16px 14px",
        backgroundColor: hovered ? KPI_THEME.cardBgHover : KPI_THEME.cardBg,
        backgroundImage: `
          radial-gradient(${themeColor}08 1px, transparent 0),
          radial-gradient(${themeColor}03 1px, transparent 0)
        `,
        backgroundSize: "12px 12px",
        backgroundPosition: "0 0, 6px 6px",
        border: hovered ? `1px solid ${themeColor}70` : `1px solid ${themeColor}38`,
        borderRadius: "8px",
        boxShadow: hovered
          ? `0 10px 35px rgba(0, 0, 0, 0.55), inset 0 0 16px ${themeColor}15, 0 0 15px ${themeColor}20`
          : `0 10px 35px rgba(0, 0, 0, 0.55), inset 0 0 16px ${themeColor}08`,
        transform: hovered ? "translateY(-1px) scale(1.005)" : "none",
        transition: "all 0.3s cubic-bezier(0.4, 0, 0.2, 1)",
        cursor: "pointer",
      }}
    >
      {/* Glowing Corner Brackets */}
      <div style={{ position: "absolute", top: 0, left: 0, width: "10px", height: "10px", borderTop: `2px solid ${themeColor}`, borderLeft: `2px solid ${themeColor}`, borderRadius: "2px 0 0 0", boxShadow: `0 0 5px ${themeColor}60` }} />
      <div style={{ position: "absolute", top: 0, right: 0, width: "10px", height: "10px", borderTop: `2px solid ${themeColor}`, borderRight: `2px solid ${themeColor}`, borderRadius: "0 2px 0 0", boxShadow: `0 0 5px ${themeColor}60` }} />
      <div style={{ position: "absolute", bottom: 0, left: 0, width: "10px", height: "10px", borderBottom: `2px solid ${themeColor}`, borderLeft: `2px solid ${themeColor}`, borderRadius: "0 0 0 2px", boxShadow: `0 0 5px ${themeColor}60` }} />
      <div style={{ position: "absolute", bottom: 0, right: 0, width: "10px", height: "10px", borderBottom: `2px solid ${themeColor}`, borderRight: `2px solid ${themeColor}`, borderRadius: "0 0 2px 0", boxShadow: `0 0 5px ${themeColor}60` }} />

      {/* Linear top scanline */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          height: "1.5px",
          background: `linear-gradient(90deg, transparent, ${themeColor}, transparent)`,
          opacity: 0.7,
        }}
      />

      <div style={kpiHeaderStyle}>
        <span>CA période{currency ? ` (${currency})` : ""}</span>
      </div>

      {loading ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "8px", padding: "8px 0" }}>
          <SkeletonLoader height="28px" width="60%" />
          <SkeletonLoader height="12px" width="40%" />
          <div style={{ height: "1px", backgroundColor: "rgba(255,255,255,0.06)", margin: "4px 0" }} />
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
            <div>
              <SkeletonLoader height="8px" width="40%" style={{ marginBottom: "4px" }} />
              <SkeletonLoader height="12px" width="80%" />
            </div>
            <div>
              <SkeletonLoader height="8px" width="40%" style={{ marginBottom: "4px" }} />
              <SkeletonLoader height="12px" width="80%" />
            </div>
          </div>
        </div>
      ) : error || unavailable ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "8px", padding: "6px 0" }}>
          <span style={{ color: error ? KPI_THEME.negative : KPI_THEME.warning, fontSize: "11.5px", fontWeight: 600, fontFamily: KPI_THEME.fontSans, lineHeight: 1.4 }}>
            {error || "Données temporairement indisponibles pour cette période."}
          </span>
          <button
            onClick={() => fetchKpis('vfin', true, 'ca_valide')}
            style={{
              background: "none",
              border: "none",
              color: KPI_THEME.info,
              cursor: "pointer",
              fontSize: "11px",
              fontWeight: 600,
              fontFamily: KPI_THEME.fontSans,
              textDecoration: "underline",
              padding: 0,
              textAlign: "left",
            }}
          >
            Réessayer
          </button>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          {/* Main CA and Evolution Badge */}
          <div>
            <div
              style={{
                color: KPI_THEME.textPrimary,
                fontSize: "26px",
                fontWeight: 800,
                marginBottom: "4px",
                lineHeight: 1.05,
                letterSpacing: "-0.02em",
                fontFamily: KPI_THEME.fontSans,
                fontVariantNumeric: "tabular-nums",
                display: "flex",
                alignItems: "baseline",
                gap: "8px",
              }}
            >
              <span>{fmt((caTotal || 0) * animProgress)}</span>
              {currency && <span style={{ fontSize: "12.5px", color: KPI_THEME.textSecondary, fontWeight: 600 }}>{currency}</span>}
            </div>

            {/* Evolution vs prev month */}
            {evolutionPct !== null && (
              <div
                style={{
                  fontSize: "11px",
                  fontFamily: KPI_THEME.fontSans,
                  fontVariantNumeric: "tabular-nums",
                  color: KPI_THEME.textSecondary,
                  marginTop: "6px",
                  display: "flex",
                  flexWrap: "wrap",
                  alignItems: "center",
                  gap: "4px",
                }}
              >
                <span>vs N-1 :</span>
                <span style={{ color: KPI_THEME.textPrimary, fontWeight: 700 }}>
                  {fmt((caPrecedent || 0) * animProgress)}{currency ? ` ${currency}` : ""}
                </span>
                {(() => {
                  const isUp = evolutionPct >= 0;
                  const color = isUp ? KPI_THEME.positive : KPI_THEME.negative;
                  const sign = isUp ? "▲ +" : "▼ ";
                  const animEvo = (evolutionPct || 0) * animProgress;
                  return (
                    <span style={{ color, fontWeight: 700, marginLeft: "2px" }}>
                      ({sign}{Math.abs(animEvo).toFixed(1)}%)
                    </span>
                  );
                })()}
              </div>
            )}
          </div>

          {/* Divider line */}
          <div style={{ height: "1px", backgroundColor: KPI_THEME.divider, margin: "2px 0" }} />

          {/* Margins details grid */}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
            <div>
              <div style={{ fontSize: "10px", fontWeight: 600, color: KPI_THEME.textMuted, fontFamily: KPI_THEME.fontSans, textTransform: "uppercase", letterSpacing: "0.04em" }}>
                Marge brute
              </div>
              <div style={{
                fontSize: "13px",
                color: margeTotal !== null && margeTotal < 0 ? KPI_THEME.negative : KPI_THEME.textPrimary,
                fontWeight: 700,
                fontFamily: KPI_THEME.fontSans,
                fontVariantNumeric: "tabular-nums",
                marginTop: "3px"
              }}>
                {fmt((margeTotal || 0) * animProgress)}{currency && <> <span style={{ fontSize: "10px", color: KPI_THEME.textSecondary, fontWeight: 600 }}>{currency}</span></>}
              </div>
            </div>
            <div>
              <div style={{ fontSize: "10px", fontWeight: 600, color: KPI_THEME.textMuted, fontFamily: KPI_THEME.fontSans, textTransform: "uppercase", letterSpacing: "0.04em" }}>
                Taux de marge
              </div>
              <div style={{
                fontSize: "13px",
                color: tauxMarge !== null && tauxMarge < 0 ? KPI_THEME.negative : KPI_THEME.positive,
                fontWeight: 700,
                fontFamily: KPI_THEME.fontSans,
                fontVariantNumeric: "tabular-nums",
                marginTop: "3px"
              }}>
                {tauxMarge !== null ? `${((tauxMarge || 0) * animProgress).toFixed(1)}%` : "N/A"}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
