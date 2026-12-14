'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Download, FileSpreadsheet, FileText, ChevronDown } from 'lucide-react';
import type { ExportFormat } from '@/shared/utils/leadExport';

interface LeadExportMenuProps {
  onExport: (format: ExportFormat) => void;
  count: number;
  label?: string;
  className?: string;
  style?: React.CSSProperties;
  icon?: 'download' | 'spreadsheet';
  prefixNode?: React.ReactNode;
}

export default function LeadExportMenu({
  onExport,
  count,
  label,
  className = 'btn-export',
  style,
  icon = 'download',
  prefixNode,
}: LeadExportMenuProps) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; minWidth: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const updatePosition = useCallback(() => {
    const btn = buttonRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const menuWidth = 264;
    const left = Math.max(12, Math.min(rect.right - menuWidth, window.innerWidth - menuWidth - 12));
    const top = Math.min(rect.bottom + 8, window.innerHeight - 160);
    setCoords({ top, left, minWidth: menuWidth });
  }, []);

  useEffect(() => {
    if (!open) return;
    updatePosition();

    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        buttonRef.current &&
        !buttonRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const handleReposition = () => setOpen(false);

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open, updatePosition]);

  const handleSelect = (format: ExportFormat) => {
    setOpen(false);
    onExport(format);
  };

  const disabled = count === 0;
  const buttonLabel = label ?? `Exporter (${count})`;

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={className}
        style={{
          ...style,
          opacity: disabled ? 0.5 : undefined,
          cursor: disabled ? 'not-allowed' : 'pointer',
        }}
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => {
          if (disabled) return;
          setOpen((prev) => !prev);
        }}
      >
        {prefixNode}
        {icon === 'spreadsheet' ? (
          <FileSpreadsheet size={15} style={{ flexShrink: 0 }} />
        ) : (
          <Download size={14} style={{ flexShrink: 0 }} />
        )}
        <span>{buttonLabel}</span>
        <ChevronDown
          size={13}
          style={{
            flexShrink: 0,
            opacity: 0.8,
            transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
            transition: 'transform 0.18s ease',
          }}
        />
      </button>

      {open &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: coords.minWidth,
              zIndex: 999999,
              background: 'rgba(6, 17, 31, 0.97)',
              border: '1px solid rgba(0, 229, 200, 0.28)',
              borderRadius: '12px',
              padding: '6px',
              boxShadow: '0 18px 44px rgba(0, 0, 0, 0.55), 0 0 0 1px rgba(255, 255, 255, 0.04)',
              backdropFilter: 'blur(20px)',
              WebkitBackdropFilter: 'blur(20px)',
              display: 'flex',
              flexDirection: 'column',
              gap: '4px',
            }}
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => handleSelect('xlsx')}
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '10px',
                width: '100%',
                padding: '10px 11px',
                borderRadius: '8px',
                border: '1px solid rgba(0, 229, 200, 0.22)',
                background: 'rgba(0, 229, 200, 0.09)',
                color: '#F0F4F8',
                textAlign: 'left',
                cursor: 'pointer',
                transition: 'background 0.15s ease, border-color 0.15s ease',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = 'rgba(0, 229, 200, 0.16)';
                e.currentTarget.style.borderColor = 'rgba(0, 229, 200, 0.45)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'rgba(0, 229, 200, 0.09)';
                e.currentTarget.style.borderColor = 'rgba(0, 229, 200, 0.22)';
              }}
            >
              <FileSpreadsheet
                size={17}
                style={{ color: '#00E5C8', flexShrink: 0, marginTop: '2px' }}
              />
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span style={{ fontSize: '0.84rem', fontWeight: 600, color: '#F0F4F8' }}>
                    Excel (.xlsx)
                  </span>
                  <span
                    style={{
                      fontSize: '0.66rem',
                      fontWeight: 700,
                      color: '#06111F',
                      background: '#00E5C8',
                      borderRadius: '999px',
                      padding: '1px 6px',
                      letterSpacing: '0.02em',
                    }}
                  >
                    Recommandé
                  </span>
                </div>
                <span style={{ fontSize: '0.73rem', color: '#8FA3B8', lineHeight: 1.3 }}>
                  Colonnes ajustées, filtres et mise en forme
                </span>
              </div>
            </button>

            <button
              type="button"
              role="menuitem"
              onClick={() => handleSelect('csv')}
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                gap: '10px',
                width: '100%',
                padding: '10px 11px',
                borderRadius: '8px',
                border: '1px solid transparent',
                background: 'transparent',
                color: '#F0F4F8',
                textAlign: 'left',
                cursor: 'pointer',
                transition: 'background 0.15s ease, border-color 0.15s ease',
              }}
              onMouseEnter={(e) => {
                e.currentTarget.style.background = 'rgba(255, 255, 255, 0.06)';
                e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.1)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.background = 'transparent';
                e.currentTarget.style.borderColor = 'transparent';
              }}
            >
              <FileText
                size={17}
                style={{ color: '#8FA3B8', flexShrink: 0, marginTop: '2px' }}
              />
              <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', minWidth: 0 }}>
                <span style={{ fontSize: '0.84rem', fontWeight: 600, color: '#F0F4F8' }}>
                  CSV (.csv)
                </span>
                <span style={{ fontSize: '0.73rem', color: '#8FA3B8', lineHeight: 1.3 }}>
                  Compatible Excel FR (point-virgule, accents UTF-8)
                </span>
              </div>
            </button>
          </div>,
          document.body
        )}
    </>
  );
}
