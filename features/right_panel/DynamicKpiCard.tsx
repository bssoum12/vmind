"use client";

import React, { useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { X, Table2, ChevronLeft, ChevronRight } from "lucide-react";

export interface DynamicKpiCardData {
  id: string;
  title: string;
  subtitle?: string;
  layout: "metric" | "kpi_grid" | "bar_list" | "trend_line";
  unit?: string;
  currency?: boolean;
  data?: any;
  details?: Array<Record<string, any>>;
  details_columns?: Array<{ key: string; label: string; format?: string }>;
  has_more?: boolean;
  ok?: boolean;
  unavailable?: boolean;
  unavailable_reason?: string;
  skill_slug?: string;
}

interface DynamicKpiCardProps {
  card: DynamicKpiCardData;
  accentColor?: string;
  currency?: string;
}

const formatNum = (val: unknown, decimals = 0): string => {
  const n = Number(val);
  if (!Number.isFinite(n)) return "0";
  const hasFraction = Math.abs(n % 1) > 0.0001;
  const maxDigits = hasFraction ? Math.max(decimals, 2) : decimals;
  return new Intl.NumberFormat("fr-FR", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: maxDigits,
  }).format(n);
};

export const DynamicKpiCard: React.FC<DynamicKpiCardProps> = ({
  card,
  accentColor = "#00E5C8",
  currency = "",
}) => {
  const [hovered, setHovered] = useState(false);
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [page, setPage] = useState(1);

  const details = Array.isArray(card.details) ? card.details : [];
  const pageSize = 5;
  const totalPages = Math.max(1, Math.ceil(details.length / pageSize));
  const pagedDetails = details.slice((page - 1) * pageSize, page * pageSize);

  const resolvedUnit = useMemo(() => {
    if (card.currency && currency) return currency;
    return card.unit || "";
  }, [card.currency, card.unit, currency]);

  const columns = useMemo<Array<{ key: string; label: string; format?: string }>>(() => {
    if (Array.isArray(card.details_columns) && card.details_columns.length > 0) {
      return card.details_columns;
    }
    if (details.length > 0 && typeof details[0] === "object" && details[0] !== null) {
      const unitLabel = card.unit
        ? card.unit.charAt(0).toUpperCase() + card.unit.slice(1)
        : (card.currency ? "Montant" : "Valeur");
      const FR_LABELS: Record<string, string> = {
        mois: "Mois",
        periode: "Période",
        month: "Mois",
        label: "Libellé",
        client: "Client",
        statut: "Statut",
        statut_dossier: "Statut",
        transporteur: "Transporteur",
        fournisseur: "Fournisseur",
        categorie: "Catégorie",
        nb: unitLabel,
        count: unitLabel,
        total: card.unit ? unitLabel : "Total",
        value: unitLabel,
        valeur: unitLabel,
        montant: "Montant",
      };
      const keys = Object.keys(details[0]).slice(0, 6);
      // K14: Label / string columns first, numeric value columns after
      const sortedKeys = [...keys].sort((a, b) => {
        const aNum = typeof details[0][a] === "number" ? 1 : 0;
        const bNum = typeof details[0][b] === "number" ? 1 : 0;
        return aNum - bNum;
      });
      return sortedKeys.map((k) => {
        const lower = k.toLowerCase();
        const mapped = FR_LABELS[lower] || (k.replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase()));
        return {
          key: k,
          label: mapped,
          ...(typeof details[0][k] === "number" && card.currency ? { format: "currency" } : {}),
        };
      });
    }
    return [];
  }, [card.details_columns, card.unit, card.currency, details]);

  const isUnavailable = Boolean(card.unavailable || card.ok === false);

  const renderMetric = () => {
    const val = card.data?.value ?? 0;
    const delta =
      card.data?.delta !== null && card.data?.delta !== undefined
        ? Number(card.data.delta)
        : null;
    const secondary = card.data?.secondary;

    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        <div
          style={{
            display: "flex",
            alignItems: "baseline",
            gap: "6px",
            fontVariantNumeric: "tabular-nums",
          }}
        >
          <span
            style={{
              fontSize: "24px",
              fontWeight: 700,
              color: "var(--white)",
              lineHeight: 1.1,
            }}
          >
            {formatNum(val, card.currency ? 2 : 0)}
          </span>
          {resolvedUnit && (
            <span
              style={{
                fontSize: "12px",
                color: "var(--muted)",
                fontWeight: 500,
              }}
            >
              {resolvedUnit}
            </span>
          )}
        </div>

        {delta !== null && Number.isFinite(delta) && (
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
              fontSize: "11px",
              fontWeight: 600,
              color: delta >= 0 ? "#10B981" : "#F87171",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            <span>{delta >= 0 ? "▲ +" : "▼ "}</span>
            <span>{Math.abs(delta).toFixed(1)}%</span>
          </div>
        )}

        {secondary !== null && secondary !== undefined && secondary !== "" && (
          <div style={{ fontSize: "11px", color: "var(--muted)" }}>
            {String(secondary)}
          </div>
        )}
      </div>
    );
  };

  const renderKpiGrid = () => {
    const items: Array<{ label: string; value: number; unit?: string; currency?: boolean }> =
      Array.isArray(card.data?.items) ? card.data.items : [];

    if (items.length === 0) {
      return (
        <div style={{ fontSize: "11px", color: "var(--muted)" }}>
          Aucune donnée sur la période sélectionnée.
        </div>
      );
    }

    return (
      <div
        style={{
          display: "grid",
          gridTemplateColumns: items.length === 1 ? "1fr" : "repeat(2, 1fr)",
          gap: "8px",
        }}
      >
        {items.slice(0, 6).map((item, idx) => {
          const itemUnit = item.currency && currency ? currency : item.unit || resolvedUnit;
          return (
            <div
              key={`${item.label}-${idx}`}
              style={{
                background: "rgba(255, 255, 255, 0.03)",
                border: "1px solid rgba(255, 255, 255, 0.06)",
                borderRadius: "6px",
                padding: "8px 10px",
              }}
            >
              <div
                style={{
                  fontSize: "10px",
                  color: "var(--muted)",
                  textTransform: "uppercase",
                  letterSpacing: "0.4px",
                  marginBottom: "4px",
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
                title={item.label}
              >
                {item.label}
              </div>
              <div
                style={{
                  fontSize: "15px",
                  fontWeight: 700,
                  color: "var(--white)",
                  fontVariantNumeric: "tabular-nums",
                  display: "flex",
                  alignItems: "baseline",
                  gap: "4px",
                }}
              >
                <span>{formatNum(item.value, item.currency ? 2 : 0)}</span>
                {itemUnit && (
                  <span style={{ fontSize: "10px", color: "var(--muted)", fontWeight: 500 }}>
                    {itemUnit}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderBarList = () => {
    const items: Array<{ label: string; value: number; secondary?: any; pct?: number }> =
      Array.isArray(card.data?.items) ? card.data.items : [];

    if (items.length === 0) {
      return (
        <div style={{ fontSize: "11px", color: "var(--muted)" }}>
          Aucune donnée sur la période sélectionnée.
        </div>
      );
    }

    const maxVal = Math.max(...items.map((it) => Math.max(0, Number(it.value) || 0)), 1);

    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
        {items.slice(0, 8).map((item, idx) => {
          const val = Number(item.value) || 0;
          const barPct = Math.min(100, Math.max(3, (Math.max(0, val) / maxVal) * 100));
          return (
            <div key={`${item.label}-${idx}`} style={{ display: "flex", flexDirection: "column", gap: "4px" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "baseline",
                  gap: "8px",
                  fontSize: "11px",
                }}
              >
                <span
                  style={{
                    color: "var(--white)",
                    fontWeight: 500,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                    minWidth: 0,
                  }}
                  title={item.label}
                >
                  {item.label}
                </span>
                <span
                  style={{
                    color: accentColor,
                    fontWeight: 700,
                    flexShrink: 0,
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {formatNum(val, card.currency ? 2 : 0)}
                  {resolvedUnit ? ` ${resolvedUnit}` : ""}
                </span>
              </div>
              <div
                style={{
                  height: "5px",
                  borderRadius: "3px",
                  background: "rgba(255,255,255,0.06)",
                  overflow: "hidden",
                }}
              >
                <div
                  style={{
                    height: "100%",
                    width: `${barPct}%`,
                    background: `linear-gradient(90deg, ${accentColor}66, ${accentColor})`,
                    borderRadius: "3px",
                    transition: "width 0.35s ease",
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderTrendLine = () => {
    const points: Array<{ label: string; value: number }> = Array.isArray(card.data?.points)
      ? card.data.points
      : [];

    if (points.length === 0) {
      return (
        <div style={{ fontSize: "11px", color: "var(--muted)" }}>
          Aucune série disponible sur cette période.
        </div>
      );
    }

    const width = 248;
    const height = 74;
    const padX = 10;
    const padY = 10;
    const plotW = width - padX * 2;
    const plotH = height - padY * 2;
    const vals = points.map((p) => Number(p.value) || 0);
    const maxV = Math.max(...vals, 1);
    const minV = Math.min(0, ...vals);
    const range = maxV - minV || 1;

    const coords = points.map((p, i) => {
      const x = padX + (points.length === 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
      const y = padY + plotH - (((Number(p.value) || 0) - minV) / range) * plotH;
      return { x, y, ...p };
    });

    const linePath = coords
      .map((pt, i) => `${i === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
      .join(" ");
    const areaPath =
      coords.length > 1
        ? `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${(padY + plotH).toFixed(1)} L ${coords[0].x.toFixed(1)} ${(padY + plotH).toFixed(1)} Z`
        : "";

    const activePt = hoveredIdx !== null ? coords[hoveredIdx] : coords[coords.length - 1];

    return (
      <div style={{ display: "flex", flexDirection: "column", gap: "6px" }}>
        {activePt && (
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "baseline",
              fontSize: "11px",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            <span style={{ color: "var(--muted)" }}>{activePt.label}</span>
            <span style={{ color: "var(--white)", fontWeight: 700 }}>
              {formatNum(activePt.value, card.currency ? 2 : 0)}
              {resolvedUnit ? ` ${resolvedUnit}` : ""}
            </span>
          </div>
        )}
        <svg
          width="100%"
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          style={{ display: "block", overflow: "visible" }}
        >
          {areaPath && <path d={areaPath} fill={`${accentColor}1A`} />}
          {linePath && (
            <path
              d={linePath}
              fill="none"
              stroke={accentColor}
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          )}
          {coords.map((pt, idx) => (
            <g key={`${pt.label}-${idx}`}>
              <circle
                cx={pt.x}
                cy={pt.y}
                r={hoveredIdx === idx ? 4 : 2.5}
                fill={accentColor}
                stroke="rgba(6,17,31,0.95)"
                strokeWidth="1"
              />
              <rect
                x={pt.x - Math.max(8, plotW / (coords.length * 2))}
                y={0}
                width={Math.max(16, plotW / coords.length)}
                height={height}
                fill="transparent"
                style={{ cursor: "pointer" }}
                onMouseEnter={() => setHoveredIdx(idx)}
                onMouseLeave={() => setHoveredIdx(null)}
              />
            </g>
          ))}
        </svg>
      </div>
    );
  };

  return (
    <>
      <div
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        style={{
          position: "relative",
          marginTop: "14px",
          padding: "14px 16px",
          backgroundColor: hovered ? "rgba(6, 17, 31, 0.88)" : "rgba(6, 17, 31, 0.72)",
          border: hovered ? `1px solid ${accentColor}66` : `1px solid ${accentColor}2E`,
          borderRadius: "10px",
          boxShadow: hovered
            ? `0 10px 28px rgba(0, 0, 0, 0.5), inset 0 0 14px ${accentColor}14`
            : "0 8px 24px rgba(0, 0, 0, 0.42)",
          transition: "border-color 0.2s ease, background-color 0.2s ease, box-shadow 0.2s ease",
          fontFamily: "var(--font-kpi, 'Inter', sans-serif)",
        }}
      >
        {/* Header */}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: "8px",
            marginBottom: "10px",
          }}
        >
          <div style={{ minWidth: 0 }}>
            <div
              style={{
                fontSize: "11px",
                fontWeight: 700,
                color: "var(--white)",
                letterSpacing: "0.2px",
                lineHeight: 1.3,
              }}
            >
              {card.title}
            </div>
            {card.subtitle && (
              <div style={{ fontSize: "10px", color: "var(--muted)", marginTop: "2px" }}>
                {card.subtitle}
              </div>
            )}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "6px", flexShrink: 0 }}>
            <span
              style={{
                fontSize: "9px",
                fontWeight: 600,
                color: accentColor,
                background: `${accentColor}16`,
                border: `1px solid ${accentColor}38`,
                borderRadius: "4px",
                padding: "1px 5px",
                textTransform: "uppercase",
                letterSpacing: "0.4px",
              }}
            >
              Perso
            </span>
            {!isUnavailable && details.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setPage(1);
                  setDetailsOpen(true);
                }}
                title="Voir les détails"
                style={{
                  background: "rgba(255,255,255,0.05)",
                  border: "1px solid rgba(255,255,255,0.12)",
                  borderRadius: "5px",
                  color: "var(--white)",
                  padding: "3px 6px",
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "4px",
                  fontSize: "10px",
                }}
              >
                <Table2 size={11} />
                <span>Détails</span>
              </button>
            )}
          </div>
        </div>

        {/* Body by layout (or clean unavailable notice for K9 / K12) */}
        {isUnavailable ? (
          <div
            role="status"
            style={{
              fontSize: "11px",
              lineHeight: 1.45,
              color: "#FDBA74",
              background: "rgba(249, 115, 22, 0.08)",
              border: "1px solid rgba(249, 115, 22, 0.28)",
              borderRadius: "6px",
              padding: "8px 10px",
            }}
          >
            {card.unavailable_reason || "Indicateur momentanément indisponible."}
          </div>
        ) : (
          <>
            {card.layout === "metric" && renderMetric()}
            {card.layout === "kpi_grid" && renderKpiGrid()}
            {card.layout === "bar_list" && renderBarList()}
            {card.layout === "trend_line" && renderTrendLine()}
          </>
        )}

        {!isUnavailable && card.has_more && (
          <div
            style={{
              marginTop: "10px",
              paddingTop: "8px",
              borderTop: "1px solid rgba(255,255,255,0.06)",
              fontSize: "10px",
              color: "#FBBF24",
            }}
          >
            Affichage limité aux 50 premières lignes.
          </div>
        )}
      </div>

      {/* Paginated Drill-down Modal */}
      {detailsOpen &&
        typeof document !== "undefined" &&
        createPortal(
          <div
            className="kpi-portal-surface"
            onClick={() => setDetailsOpen(false)}
            style={{
              position: "fixed",
              inset: 0,
              backgroundColor: "rgba(3, 10, 20, 0.72)",
              backdropFilter: "blur(6px)",
              zIndex: 999999,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              padding: "20px",
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                width: "min(680px, 94vw)",
                maxHeight: "82vh",
                background: "rgba(8, 20, 36, 0.98)",
                border: `1px solid ${accentColor}44`,
                borderRadius: "12px",
                boxShadow: "0 24px 64px rgba(0,0,0,0.65)",
                padding: "18px 20px",
                display: "flex",
                flexDirection: "column",
                gap: "12px",
                color: "var(--white)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <div style={{ fontSize: "14px", fontWeight: 700 }}>{card.title}</div>
                  <div style={{ fontSize: "11px", color: "var(--muted)", marginTop: "2px" }}>
                    {details.length} ligne{details.length > 1 ? "s" : ""} affichée{details.length > 1 ? "s" : ""}
                    {card.has_more ? " (tronqué aux 50 premières lignes)" : ""}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setDetailsOpen(false)}
                  style={{
                    background: "rgba(255,255,255,0.06)",
                    border: "1px solid rgba(255,255,255,0.12)",
                    borderRadius: "6px",
                    color: "var(--white)",
                    padding: "4px",
                    cursor: "pointer",
                  }}
                >
                  <X size={16} />
                </button>
              </div>

              <div style={{ overflowX: "auto" }}>
                <table
                  style={{
                    width: "100%",
                    borderCollapse: "collapse",
                    fontSize: "12px",
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  <thead>
                    <tr style={{ borderBottom: "1px solid rgba(255,255,255,0.1)" }}>
                      {columns.map((col) => (
                        <th
                          key={col.key}
                          style={{
                            textAlign: "left",
                            padding: "8px 10px",
                            fontSize: "10px",
                            textTransform: "uppercase",
                            letterSpacing: "0.4px",
                            color: "var(--muted)",
                          }}
                        >
                          {col.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {pagedDetails.map((row, rIdx) => (
                      <tr
                        key={rIdx}
                        style={{ borderBottom: "1px solid rgba(255,255,255,0.05)" }}
                      >
                        {columns.map((col) => {
                          const cell = row?.[col.key];
                          const formatted =
                            typeof cell === "number"
                              ? formatNum(cell, col.format === "currency" ? 2 : 0)
                              : cell === null || cell === undefined || cell === ""
                              ? "—"
                              : String(cell);
                          return (
                            <td key={col.key} style={{ padding: "8px 10px", color: "var(--white)" }}>
                              {formatted}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {totalPages > 1 && (
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    fontSize: "11px",
                    color: "var(--muted)",
                    paddingTop: "4px",
                  }}
                >
                  <span>
                    Page {page} / {totalPages}
                  </span>
                  <div style={{ display: "flex", gap: "6px" }}>
                    <button
                      type="button"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      style={{
                        background: "rgba(255,255,255,0.06)",
                        border: "1px solid rgba(255,255,255,0.12)",
                        borderRadius: "6px",
                        color: "var(--white)",
                        padding: "4px 8px",
                        cursor: page <= 1 ? "not-allowed" : "pointer",
                        opacity: page <= 1 ? 0.45 : 1,
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "4px",
                      }}
                    >
                      <ChevronLeft size={13} />
                      <span>Préc.</span>
                    </button>
                    <button
                      type="button"
                      disabled={page >= totalPages}
                      onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      style={{
                        background: "rgba(255,255,255,0.06)",
                        border: "1px solid rgba(255,255,255,0.12)",
                        borderRadius: "6px",
                        color: "var(--white)",
                        padding: "4px 8px",
                        cursor: page >= totalPages ? "not-allowed" : "pointer",
                        opacity: page >= totalPages ? 0.45 : 1,
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "4px",
                      }}
                    >
                      <span>Suiv.</span>
                      <ChevronRight size={13} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>,
          document.body
        )}
    </>
  );
};
