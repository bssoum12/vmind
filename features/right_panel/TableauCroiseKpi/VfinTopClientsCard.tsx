"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useKpis } from "../../../shared/contexts/KpiCacheContext";
import { SkeletonLoader } from "@/components/vmind/SkeletonLoader";
import { resolveKpiCurrency } from "./kpiCurrency";
import { KPI_THEME, kpiHeaderStyle, kpiFooterStyle, kpiEmptyStyle } from "./kpiCardTheme";

interface ClientRevenue {
  rank: number;
  client: string;
  caTotal: number;
  caTotalFormatted: string;
  nbDossiers: number;
}

interface VfinTopClientsCardProps {
  activeAgentId?: string;
}

export const VfinTopClientsCard: React.FC<VfinTopClientsCardProps> = ({ activeAgentId }) => {
  const { kpisByAgent, loadingByAgent, fetchKpis, error: globalError } = useKpis();
  const [hovered, setHovered] = useState(false);
  const [animProgress, setAnimProgress] = useState(0);

  // Read current active data from Context
  const agentData = kpisByAgent["vfin"] || {};
  const toolData = agentData.top_clients || {}; // bloc propre à la carte (skill vfin-kpis)
  const currency = resolveKpiCurrency(agentData, toolData);

  // Rang = position dans la liste (déjà triée par CA décroissant par le skill)
  const clients: ClientRevenue[] = useMemo(
    () => (Array.isArray(toolData.data) ? toolData.data : [])
      .map((c: any, i: number) => ({ ...c, rank: i + 1 })),
    [toolData.data]
  );
  const fmtDate = (d?: string) => { if (!d) return ""; const [y, m, j] = String(d).slice(0, 10).split("-"); return j ? `${j}/${m}/${y}` : String(d); };
  const period = toolData.summary?.periode_debut ? `${fmtDate(toolData.summary.periode_debut)} → ${fmtDate(toolData.summary.periode_fin)}` : "";

  const loading = loadingByAgent["vfin"] && !toolData.ok;
  const unavailable = !loading && toolData.ok === false;
  const error = !loading && !toolData.ok && globalError ? globalError : "";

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

      {/* scanline top */}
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
      <div style={kpiHeaderStyle}>
        <span>Top 5 Clients — CA</span>
      </div>

      {loading ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "8px", padding: "8px 0" }}>
          <SkeletonLoader height="36px" width="100%" />
          <SkeletonLoader height="36px" width="100%" />
          <SkeletonLoader height="36px" width="100%" />
        </div>
      ) : error || unavailable ? (
        <div style={{ display: "flex", flexDirection: "column", gap: "8px", padding: "6px 0" }}>
          <span style={{ color: error ? KPI_THEME.negative : KPI_THEME.warning, fontSize: "11.5px", fontWeight: 600, fontFamily: KPI_THEME.fontSans, lineHeight: 1.4 }}>
            {error || "Données temporairement indisponibles pour cette période."}
          </span>
          <button
            onClick={() => fetchKpis('vfin', true, 'top_clients')}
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
      ) : clients.length === 0 ? (
        <div style={kpiEmptyStyle}>
          Aucune donnée pour cette période
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
          {clients.map((c) => (
            <div
              key={c.rank}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                padding: "8px 10px",
                background: KPI_THEME.rowBg,
                border: `1px solid ${KPI_THEME.rowBorder}`,
                borderRadius: "6px",
                transition: "background 0.2s, border-color 0.2s",
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = KPI_THEME.rowBgHover;
                e.currentTarget.style.borderColor = `${themeColor}45`;
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = KPI_THEME.rowBg;
                e.currentTarget.style.borderColor = KPI_THEME.rowBorder;
              }}
            >
              {/* Client Info (Rank & Name) */}
              <div style={{ display: "flex", alignItems: "center", gap: "10px", overflow: "hidden", marginRight: "10px", minWidth: 0 }}>
                <span
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: "10.5px",
                    fontWeight: 800,
                    fontFamily: KPI_THEME.fontSans,
                    fontVariantNumeric: "tabular-nums",
                    color: c.rank === 1 ? "#FFD700" : (c.rank === 2 ? "#E2E8F0" : (c.rank === 3 ? "#FB923C" : (c.rank === 4 ? "#A5B4FC" : "#22D3EE"))),
                    backgroundColor: c.rank === 1 ? "rgba(255, 215, 0, 0.14)" : (c.rank === 2 ? "rgba(226, 232, 240, 0.12)" : (c.rank === 3 ? "rgba(251, 146, 60, 0.14)" : (c.rank === 4 ? "rgba(165, 180, 252, 0.14)" : "rgba(34, 211, 238, 0.14)"))),
                    border: c.rank === 1 ? "1px solid rgba(255, 215, 0, 0.35)" : (c.rank === 2 ? "1px solid rgba(226, 232, 240, 0.3)" : (c.rank === 3 ? "1px solid rgba(251, 146, 60, 0.35)" : (c.rank === 4 ? "1px solid rgba(165, 180, 252, 0.35)" : "1px solid rgba(34, 211, 238, 0.35)"))),
                    borderRadius: "6px",
                    width: "26px",
                    height: "26px",
                    flexShrink: 0,
                    boxShadow: "inset 0 0 4px rgba(0, 0, 0, 0.45)",
                  }}
                >
                  #{c.rank}
                </span>
                <span
                  style={{
                    fontSize: "12.5px",
                    fontWeight: 600,
                    color: KPI_THEME.textPrimary,
                    lineHeight: 1.25,
                    whiteSpace: "nowrap",
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    maxWidth: "140px",
                  }}
                  title={c.client}
                >
                  {c.client}
                </span>
              </div>

              {/* Client Metric (CA Total & Count) */}
              <div style={{ display: "flex", flexDirection: "column", flexShrink: 0, alignItems: "flex-end", gap: "2px" }}>
                <span style={{ fontSize: "13px", fontWeight: 700, color: KPI_THEME.textPrimary, fontFamily: KPI_THEME.fontSans, fontVariantNumeric: "tabular-nums", lineHeight: 1.25 }}>
                  {fmt(c.caTotal * animProgress)}{currency && <> <span style={{ fontSize: "10px", fontWeight: 600, color: KPI_THEME.textSecondary }}>{currency}</span></>}
                </span>
                <span style={{ fontSize: "10.5px", fontWeight: 500, color: KPI_THEME.textSecondary, fontFamily: KPI_THEME.fontSans, fontVariantNumeric: "tabular-nums" }}>
                  {Math.round(c.nbDossiers * animProgress)} dossier{Math.round(c.nbDossiers * animProgress) > 1 ? "s" : ""}
                </span>
              </div>
            </div>
          ))}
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
