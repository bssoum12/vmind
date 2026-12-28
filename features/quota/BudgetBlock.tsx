'use client';

import React, { useEffect, useState } from 'react';

/** Réponse de GET /api/quota/me. Aucun montant : seulement un pourcentage. */
interface MyBudget {
  visible: boolean;
  state: 'ok' | 'warning' | 'reached' | 'suspended';
  percent_used: number;
  message: string | null;
  resets_label: string;
}

const REFRESH_MS = 60_000;

const COLORS: Record<MyBudget['state'], string> = {
  ok: 'var(--cyan)',
  warning: 'var(--amber)',
  reached: 'var(--red)',
  suspended: 'var(--red)',
};

// La police du menu dessine les chiffres en bas de casse (0 ressemble à o) : police à chiffres droits.
const FONT = "var(--font-kpi, 'Inter'), -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";

/**
 * Budget du mois de l'utilisateur, dans le menu de gauche. N'affiche rien pour un administrateur,
 * si les quotas sont désactivés, ou tant que le budget n'a pas pu être lu.
 * `pinned` : reste visible en bas d'un menu qui défile.
 */
export const BudgetBlock: React.FC<{ pinned?: boolean }> = ({ pinned = false }) => {
  const [budget, setBudget] = useState<MyBudget | null>(null);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      if (document.hidden) return;
      try {
        const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/quota/me`, { credentials: 'include' });
        if (!active) return;
        if (res.status === 401) return setBudget(null);
        if (!res.ok) return; // coupure passagère : la dernière valeur reste affichée
        const data = await res.json();
        if (active) setBudget(data?.visible ? data : null);
      } catch {
        // backend injoignable : la dernière valeur reste affichée
      }
    };
    refresh();
    const timer = setInterval(refresh, REFRESH_MS);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);

  if (!budget) return null;

  const color = COLORS[budget.state];
  const suspended = budget.state === 'suspended';
  // Les messages « atteint » et « suspendu » contiennent déjà la date de remise à zéro.
  const showReset = budget.state === 'ok' || budget.state === 'warning';

  return (
    <div
      style={
        pinned
          ? {
              fontFamily: FONT,
              marginTop: 'auto', position: 'sticky', bottom: 0, flexShrink: 0, zIndex: 1,
              padding: '12px 16px', background: 'var(--navy2)', borderTop: '1px solid var(--border)',
            }
          : { fontFamily: FONT, paddingBottom: '10px', marginBottom: '4px', borderBottom: '1px solid rgba(0, 229, 200, 0.08)' }
      }
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px', fontSize: '12px' }}>
        <span style={{ color: 'var(--muted)', fontWeight: 500 }}>Budget du mois</span>
        {!suspended && <span style={{ color, fontWeight: 700 }}>{budget.percent_used} % utilisé</span>}
      </div>
      {!suspended && (
        <div
          role="progressbar"
          aria-label="Budget du mois utilisé"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={budget.percent_used}
          style={{ height: '5px', margin: '7px 0 6px', borderRadius: '3px', background: 'rgba(255, 255, 255, 0.08)', overflow: 'hidden' }}
        >
          <div style={{ width: `${budget.percent_used}%`, height: '100%', background: color, transition: 'width 0.3s' }} />
        </div>
      )}
      {budget.message && (
        <div role="status" style={{ color, fontSize: '11px', lineHeight: 1.4, marginTop: suspended ? '4px' : 0 }}>{budget.message}</div>
      )}
      {showReset && (
        <div style={{ color: 'var(--muted)', fontSize: '11px', lineHeight: 1.4 }}>Remise à zéro le {budget.resets_label}</div>
      )}
    </div>
  );
};
