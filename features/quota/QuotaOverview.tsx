'use client';

import React, { useCallback, useEffect, useState } from 'react';

/** Réponse de GET /api/quota/users (administrateurs seulement), quotas activés. */
export interface QuotaOverviewData {
  total_spent_usd: number;
  global_limit_usd: number;
  warn_percent: number;
  /** Dépense sans utilisateur connu, ou d'un compte supprimé. */
  unattributed_usd: number;
  resets_label: string;
  /** limit_usd null : administrateur, sans plafond. */
  users: Array<{ user_id: number; spent_usd: number; limit_usd: number | null }>;
}

const REFRESH_MS = 60_000;

// La police de VMIND dessine les chiffres en bas de casse (0 ressemble à o) : police à chiffres droits.
const FONT = "var(--font-kpi, 'Inter'), -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif";

const twoDecimals = new Intl.NumberFormat('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const formatUsd = (n: number) => (n > 0 && n < 0.01 ? 'moins de 0,01 $' : `${twoDecimals.format(n)} $`);

function levelOf(spent: number, limit: number, warnPercent: number) {
  const reached = spent >= limit;
  const percent = reached ? 100 : (spent / limit) * 100;
  return { reached, percent, color: reached ? '#FF4757' : percent >= warnPercent ? '#FFB800' : '#00E5C8' };
}

/** data null : quotas désactivés ou pas encore lus. failed : première lecture impossible. */
export function useQuotaOverview() {
  const [data, setData] = useState<QuotaOverviewData | null>(null);
  const [failed, setFailed] = useState(false);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/quota/users`, { credentials: 'include', cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = await res.json();
      setData(body?.enabled ? body : null);
      setFailed(false);
    } catch (err) {
      console.error('[USERS VIEW] Erreur chargement consommation:', err);
      setFailed(true); // la dernière valeur lue reste affichée
    }
  }, []);

  useEffect(() => {
    const tick = () => { if (!document.hidden) refresh(); };
    tick();
    const timer = setInterval(tick, REFRESH_MS);
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [refresh]);

  return { data, failed, refresh };
}

const Bar: React.FC<{ percent: number; color: string; label: string }> = ({ percent, color, label }) => (
  <div
    role="progressbar"
    aria-label={label}
    aria-valuemin={0}
    aria-valuemax={100}
    aria-valuenow={Math.floor(percent)}
    style={{ height: '5px', borderRadius: '3px', background: 'rgba(255, 255, 255, 0.08)', overflow: 'hidden' }}
  >
    <div style={{ width: `${percent}%`, height: '100%', background: color, transition: 'width 0.3s' }} />
  </div>
);

/** Consommation du mois de toute la plateforme, face au plafond global. */
export const QuotaTotal: React.FC<{ data: QuotaOverviewData | null; failed: boolean }> = ({ data, failed }) => {
  if (!data) {
    return failed ? (
      <div role="status" style={{ marginBottom: '24px', fontSize: '12px', color: '#94A3B8' }}>
        La consommation du mois est momentanément indisponible.
      </div>
    ) : null;
  }
  const { reached, percent, color } = levelOf(data.total_spent_usd, data.global_limit_usd, data.warn_percent);
  return (
    <div
      style={{
        fontFamily: FONT,
        background: 'linear-gradient(135deg, rgba(15, 32, 53, 0.7) 0%, rgba(6, 17, 31, 0.8) 100%)',
        border: '1px solid rgba(255, 255, 255, 0.08)',
        borderRadius: '12px',
        padding: '16px',
        marginBottom: '24px'
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
        <span style={{ fontSize: '11px', color: '#94A3B8', fontWeight: 600, textTransform: 'uppercase' }}>Consommation du mois</span>
        <span style={{ fontSize: '13px', color: '#94A3B8' }}>
          <strong style={{ fontSize: '18px', color }}>{formatUsd(data.total_spent_usd)}</strong> sur {formatUsd(data.global_limit_usd)}
        </span>
      </div>
      <Bar percent={percent} color={color} label="Consommation du mois sur le plafond global" />
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px', marginTop: '8px', fontSize: '11px', color: '#94A3B8' }}>
        <span>
          Remise à zéro le {data.resets_label}
          {reached && <span style={{ color }}> · Plafond atteint : les exécutions des utilisateurs sont refusées</span>}
        </span>
        {data.unattributed_usd > 0 && (
          <span title="Dépense dont l'utilisateur est inconnu, ou d'un compte supprimé">Non attribué : {formatUsd(data.unattributed_usd)}</span>
        )}
      </div>
    </div>
  );
};

/** Contenu de la colonne « Budget du mois » pour un utilisateur. */
export const QuotaCell: React.FC<{ data: QuotaOverviewData; userId: number }> = ({ data, userId }) => {
  const user = data.users.find((u) => u.user_id === userId);
  if (!user) return <span style={{ color: '#64748B' }}>-</span>;
  if (user.limit_usd === null) {
    return (
      <span style={{ fontFamily: FONT, fontSize: '11px', color: '#94A3B8' }}>
        <strong style={{ color: '#F0F4F8' }}>{formatUsd(user.spent_usd)}</strong>, sans plafond
      </span>
    );
  }
  const { percent, color } = levelOf(user.spent_usd, user.limit_usd, data.warn_percent);
  return (
    <div style={{ fontFamily: FONT, minWidth: '150px', maxWidth: '200px' }}>
      <div style={{ fontSize: '11px', color: '#94A3B8', marginBottom: '6px' }}>
        <strong style={{ color }}>{formatUsd(user.spent_usd)}</strong> sur {formatUsd(user.limit_usd)}
      </div>
      <Bar percent={percent} color={color} label="Budget du mois utilisé" />
    </div>
  );
};
