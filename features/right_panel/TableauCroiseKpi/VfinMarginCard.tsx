"use client";

import React, { useEffect, useState } from "react";
import { VfinMarginTooltip } from "./VfinMarginTooltip";
import { useKpis } from "../../../shared/contexts/KpiCacheContext";
import { SkeletonLoader } from "@/components/vmind/SkeletonLoader";
import { resolveKpiCurrency } from "./kpiCurrency";
import { KPI_THEME, kpiHeaderStyle } from "./kpiCardTheme";

interface VfinMarginCardProps {
  activeAgentId?: string;
}

export const VfinMarginCard: React.FC<VfinMarginCardProps> = ({ activeAgentId }) => {
  const { kpisByAgent, loadingByAgent, fetchKpis, error: globalError } = useKpis();
  const [hovered, setHovered] = useState(false);
  const [animProgress, setAnimProgress] = useState(0);

  const [coords, setCoords] = useState<{ top: number; left: number; height?: number }>({ top: 0, left: 0 });
  const cardRef = React.useRef<HTMLDivElement>(null);
  const hideTimeout = React.useRef<NodeJS.Timeout | null>(null);

  // Read current active data from Context
  const agentData = kpisByAgent["vfin"] || {};
  const toolData = agentData.taux_marge || {}; // bloc propre à la carte (skill vfin-kpis)

  const summary = toolData.ok && toolData.summary ? toolData.summary : null;
  const toNumOrNull = (val: unknown): number | null => {
    if (val === null || val === undefined || val === "") return null;
    const n = Number(val);
    return Number.isFinite(n) ? n : null;
  };

  const tauxCourant = toNumOrNull(summary?.taux);
  const tauxPrecedent = toNumOrNull(summary?.taux_n1);
  const ecartTaux = toNumOrNull(summary?.variation);
  const currency = resolveKpiCurrency(agentData, toolData);

  const detailsObj = toolData.data?.details || {};
  const caCourant = detailsObj.caCourant ?? 0;
  const margeCourant = detailsObj.margeCourant ?? 0;
  const caPrecedent = detailsObj.caPrecedent ?? 0;
  const margePrecedent = detailsObj.margePrecedent ?? 0;

  const loading = loadingByAgent["vfin"] && !toolData.ok;
  const unavailable = !loading && toolData.ok === false;
  const error = !loading && !toolData.ok && globalError ? globalError : "";

  const updateCoords = () => {
    if (cardRef.current) {
      const rect = cardRef.current.getBoundingClientRect();
      setCoords({
        top: rect.top,
        left: rect.left,
        height: rect.height,
      });
    }
  };

  const handleMouseEnter = () => {
    if (hideTimeout.current) {
      clearTimeout(hideTimeout.current);
      hideTimeout.current = null;
    }
    updateCoords();
    setHovered(true);
  };

  const handleMouseLeave = () => {
    hideTimeout.current = setTimeout(() => {
      setHovered(false);
    }, 250);
  };

  const handleTooltipMouseEnter = () => {
    if (hideTimeout.current) {
      clearTimeout(hideTimeout.current);
      hideTimeout.current = null;
    }
    setHovered(true);
  };

  const handleTooltipMouseLeave = () => {
    hideTimeout.current = setTimeout(() => {
      setHovered(false);
    }, 250);
  };

  useEffect(() => {
    if (!hovered) return;
    const handleUpdate = () => {
      updateCoords();
    };
    const panel = document.querySelector(".right-panel");
    if (panel) {
      panel.addEventListener("scroll", handleUpdate, { passive: true });
    }
    window.addEventListener("scroll", handleUpdate, { passive: true });
    window.addEventListener("resize", handleUpdate, { passive: true });
    return () => {
      if (panel) {
        panel.removeEventListener("scroll", handleUpdate);
      }
      window.removeEventListener("scroll", handleUpdate);
      window.removeEventListener("resize", handleUpdate);
    };
  }, [hovered]);

  // Count-up progress animation
  useEffect(() => {
    if (loading || tauxCourant === null) return;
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
  }, [tauxCourant, loading]);

  if (activeAgentId !== "VFIN") {
    return null;
  }

  const themeColor = "#1D9E75"; // Green highlight matching active VFIN agent

  return (
    <div
      ref={cardRef}
      style={{
        position: "relative",
        marginTop: "16px",
        overflow: "visible",
        zIndex: 11,
      }}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={handleMouseLeave}
    >
      <VfinMarginTooltip
        visible={hovered && !unavailable && !error}
        coords={coords}
        tauxCourant={tauxCourant !== null ? tauxCourant * animProgress : null}
        tauxCourantFormatted={tauxCourant !== null ? (tauxCourant * animProgress).toFixed(1) : "0.0"}
        tauxPrecedent={tauxPrecedent !== null ? tauxPrecedent * animProgress : null}
        tauxPrecedentFormatted={tauxPrecedent !== null ? (tauxPrecedent * animProgress).toFixed(1) : "0.0"}
        ecartTaux={ecartTaux !== null ? ecartTaux * animProgress : null}
        caCourant={caCourant * animProgress}
        margeCourant={margeCourant * animProgress}
        caPrecedent={caPrecedent * animProgress}
        margePrecedent={margePrecedent * animProgress}
        currency={currency}
        onMouseEnter={handleTooltipMouseEnter}
        onMouseLeave={handleTooltipMouseLeave}
      />

      <div
        style={{
          position: "relative",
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
          overflow: "hidden",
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

        <div style={kpiHeaderStyle}>
          <span>Marge brute (%)</span>
        </div>

        {loading ? (
          <div style={{ display: "flex", flexDirection: "column", gap: "8px", padding: "8px 0" }}>
            <SkeletonLoader height="28px" width="50%" />
            <SkeletonLoader height="12px" width="70%" />
          </div>
        ) : error || unavailable ? (
          <div style={{ display: "flex", flexDirection: "column", gap: "8px", padding: "6px 0" }}>
            <span style={{ color: error ? KPI_THEME.negative : KPI_THEME.warning, fontSize: "11.5px", fontWeight: 600, fontFamily: KPI_THEME.fontSans, lineHeight: 1.4 }}>
              {error || "Données temporairement indisponibles pour cette période."}
            </span>
            <button
              onClick={() => fetchKpis('vfin', true, 'taux_marge')}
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
            {/* Main Margin % and Evolution Badge */}
            <div>
              <div
                style={{
                  color: tauxCourant !== null && tauxCourant < 0 ? KPI_THEME.negative : KPI_THEME.textPrimary,
                  fontSize: "26px",
                  fontWeight: 800,
                  marginBottom: "4px",
                  lineHeight: 1.05,
                  letterSpacing: "-0.02em",
                  fontFamily: KPI_THEME.fontSans,
                  fontVariantNumeric: "tabular-nums",
                  display: "flex",
                  alignItems: "baseline",
                  gap: "4px",
                }}
              >
                <span>{tauxCourant !== null ? ((tauxCourant * animProgress).toFixed(1)) : "0.0"}</span>
                <span style={{ fontSize: "14px", color: KPI_THEME.textSecondary, fontWeight: 700 }}>%</span>
              </div>

              {/* Evolution vs prev month */}
              {ecartTaux !== null && (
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
                  <span style={{ color: tauxPrecedent !== null && tauxPrecedent < 0 ? KPI_THEME.negative : KPI_THEME.textPrimary, fontWeight: 700 }}>
                    {tauxPrecedent !== null ? ((tauxPrecedent * animProgress).toFixed(1)) : "0.0"}%
                  </span>
                  {(() => {
                    const isUp = ecartTaux >= 0;
                    const color = isUp ? KPI_THEME.positive : KPI_THEME.negative;
                    const sign = isUp ? "▲ +" : "▼ ";
                    const animEcart = ecartTaux * animProgress;
                    return (
                      <span style={{ color, fontWeight: 700, marginLeft: "2px" }}>
                        ({sign}{Math.abs(animEcart).toFixed(1)} pt{Math.abs(animEcart) > 1 ? "s" : ""})
                      </span>
                    );
                  })()}
                </div>
              )}
            </div>

            {/* Divider line */}
            <div style={{ height: "1px", backgroundColor: KPI_THEME.divider, margin: "2px 0" }} />

            {/* Sub-label */}
            <div style={{ fontSize: "10px", fontWeight: 600, color: KPI_THEME.textMuted, fontFamily: KPI_THEME.fontSans, letterSpacing: "0.02em" }}>
              Ratio de marge brute totale sur chiffre d&apos;affaires
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
