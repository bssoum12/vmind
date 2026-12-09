"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useKpis } from "../../../shared/contexts/KpiCacheContext";
import { SkeletonLoader } from "@/components/vmind/SkeletonLoader";
import { resolveKpiCurrency } from "./kpiCurrency";
import { KPI_THEME, kpiHeaderStyle, kpiTagStyle, kpiFooterStyle, kpiEmptyStyle } from "./kpiCardTheme";

interface ClientRevenue {
  rank: number;
  client: string;
  caTotal: number;
  caTotalFormatted: string;
  nbDossiers: number;
}

interface VsellRevenuClientBarChartProps {
  activeAgentId?: string;
}

export const VsellRevenuClientBarChart: React.FC<VsellRevenuClientBarChartProps> = ({ activeAgentId }) => {
  const { kpisByAgent, loadingByAgent, fetchKpis, error: globalError } = useKpis();
  const [hovered, setHovered] = useState(false);
  const [animProgress, setAnimProgress] = useState(0);

  // Read n8n context data
  const agentData = kpisByAgent["vsell"] || kpisByAgent["VSELL"] || {};
  const toolData = agentData.ca_par_client || {}; // bloc propre à la carte (skill vsell-kpis)
  const currency = resolveKpiCurrency(agentData, toolData);
  const fmtDate = (d?: string) => { if (!d) return ""; const [y, m, j] = String(d).slice(0, 10).split("-"); return j ? `${j}/${m}/${y}` : String(d); };
  // Rang = position ; montant formaté par la carte (le moteur ne fabrique pas de texte)
  const clients: ClientRevenue[] = useMemo(
    () => (toolData.ok && Array.isArray(toolData.data) ? toolData.data : [])
      .map((c: any, i: number) => ({ ...c, rank: i + 1, caTotalFormatted: Number(c.caTotal || 0).toLocaleString("fr-TN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) })),
    [toolData.ok, toolData.data]
  );
  const period: string = toolData.summary?.periode_debut ? `${fmtDate(toolData.summary.periode_debut)} → ${fmtDate(toolData.summary.periode_fin)}` : "";

  const loading = loadingByAgent["vsell"] || loadingByAgent["VSELL"] || false;
  const error = !loading && clients.length === 0 && globalError ? globalError : null;

  // Count-up progress animation
  useEffect(() => {
    if (loading || clients.length === 0) return;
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
  }, [clients, loading]);

  if (activeAgentId !== "VSELL") {
    return null;
  }

  const themeColor = "#FFB800"; // Warm Amber/Gold highlight matching VSELL theme
  const maxCa = clients.length > 0 ? Math.max(...clients.map(c => c.caTotal)) : 1;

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
      <div style={{ position: "absolute", bottom: 0, right: 0, width: "10px", height: "10px", borderBottom: `2px solid ${themeColor}`, borderRight: `2px solid ${themeColor}`, borderRadius: "0 0 2px 0", boxShadow: `0 0 2px 0` }} />

      {/* Scanline top */}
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

      {/* Header */}
      <div style={{ ...kpiHeaderStyle, marginBottom: "14px" }}>
        <span>Revenu par Client (Top 5)</span>
        <span style={kpiTagStyle(themeColor)}>GRAPH</span>
      </div>

      {loading ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "12px", padding: "8px 0" }}>
          <SkeletonLoader height="28px" width="100%" />
          <SkeletonLoader height="28px" width="100%" />
          <SkeletonLoader height="28px" width="100%" />
        </div>
      ) : error ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
          <span style={{ color: KPI_THEME.negative, fontSize: "11px", fontWeight: 500, fontFamily: KPI_THEME.fontSans }}>
            {error}
          </span>
          <button
            onClick={() => fetchKpis('vsell', true)}
            style={{
              background: "none",
              border: "none",
              color: themeColor,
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
      ) : clients.length === 0 ? (
        <div style={kpiEmptyStyle}>
          Aucune donnée pour cette période
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          {clients.map((c) => {
            const pct = maxCa > 0 ? (c.caTotal / maxCa) * 100 : 0;
            return (
              <div key={c.rank} style={{ display: "flex", flexDirection: "column", gap: "5px" }}>
                {/* Client Label and Value */}
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "8px", fontSize: "12px", fontFamily: KPI_THEME.fontSans, fontVariantNumeric: "tabular-nums" }}>
                  <span style={{ color: KPI_THEME.textPrimary, fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "155px" }} title={c.client}>
                    {c.client}
                  </span>
                  <span style={{ color: KPI_THEME.warning, fontWeight: 700, flexShrink: 0 }}>
                    {c.caTotalFormatted}{currency && <> <span style={{ fontSize: "10px", color: KPI_THEME.textSecondary, fontWeight: 600 }}>{currency}</span></>}
                  </span>
                </div>
                {/* Bar line */}
                <div 
                  style={{ 
                    height: "7px", 
                    background: KPI_THEME.trackBg, 
                    borderRadius: "4px", 
                    overflow: "hidden", 
                    border: `1px solid ${KPI_THEME.rowBorder}`,
                    position: "relative"
                  }}
                >
                  <div 
                    style={{ 
                      height: "100%", 
                      width: `${pct * animProgress}%`, 
                      background: `linear-gradient(90deg, ${themeColor}55, ${themeColor})`, 
                      borderRadius: "4px",
                      boxShadow: `0 0 8px ${themeColor}55`,
                      transition: "width 0.1s ease-out"
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Divider */}
      <div style={{ height: "1px", backgroundColor: KPI_THEME.divider, margin: "12px 0 8px" }} />

      {/* Footer */}
      <div style={kpiFooterStyle}>
        <span>{period ? period.toUpperCase() : "—"}</span>
        <span>SUIVI DE FRET</span>
      </div>
    </div>
  );
};
