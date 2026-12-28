'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X, ArrowLeft, Download, ChevronLeft, ChevronRight } from 'lucide-react';
import {
  getAgentHistorique, getAgentExecution,
  HistoriqueExecution, HistoriqueFiltres, HistoriqueLigne, HistoriquePage,
} from '@/shared/api/n8n-api';

/**
 * History of a report agent (Direction Générale first): one line per run, filters, paging, and the report as it was
 * emailed, with a PDF download through the browser's print window. Everything is read through the backend.
 * Kept in one component so the future workspace can replace it without touching the rest.
 */

const C = {
  text: '#F0F4F8', muted: '#94A3B8', line: 'rgba(148, 163, 184, 0.16)', teal: '#00E5C8',
  green: '#34D399', amber: '#FBBF24', red: '#FB7185', panel: 'rgba(6, 17, 31, 0.97)', field: 'rgba(15, 30, 50, 0.9)',
};

const STATUTS: Record<string, { libelle: string; couleur: string }> = {
  OK: { libelle: 'Complet', couleur: C.green },
  PARTIEL: { libelle: 'Partiel', couleur: C.amber },
  ERREUR: { libelle: 'Erreur', couleur: C.red },
};
const ENVOIS: Record<string, { libelle: string; couleur: string; aide: string }> = {
  envoye: { libelle: 'Envoyé', couleur: C.green, aide: 'Accepté par le serveur d’envoi des emails.' },
  echec: { libelle: 'Échec de l’envoi', couleur: C.red, aide: 'Le serveur d’envoi a renvoyé une erreur.' },
  non_envoye: { libelle: 'Non envoyé', couleur: C.muted, aide: 'Aucun email envoyé pour cette exécution, ou envoi non enregistré.' },
};
const SOURCES: Record<string, string> = {
  finance: 'Finance & Trésorerie', recouvrement: 'Recouvrement', achats: 'Achats & Fournisseurs', exploitation: 'Exploitation & Transport',
};
const ETATS_SOURCE: Record<string, { libelle: string; couleur: string }> = {
  ok: { libelle: 'Résultat reçu', couleur: C.green },
  partiel: { libelle: 'Partiel', couleur: C.amber },
  erreur: { libelle: 'Erreur', couleur: C.red },
  delai_depasse: { libelle: 'Trop lente', couleur: C.red },
  source_modifiee: { libelle: 'Source modifiée', couleur: C.amber },
  indisponible: { libelle: 'Indisponible', couleur: C.muted },
};

const formatDate = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : new Intl.DateTimeFormat('fr-FR', { dateStyle: 'short', timeStyle: 'short' }).format(d);
};
const formatDuree = (ms: number | null) => (ms === null ? '' : ms < 60000 ? `${Math.round(ms / 1000)} s` : `${Math.floor(ms / 60000)} min ${Math.round((ms % 60000) / 1000)} s`);
const cap = (s: string | null) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : '—');

const Badge: React.FC<{ libelle: string; couleur: string; aide?: string }> = ({ libelle, couleur, aide }) => (
  <span title={aide} style={{
    display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600, color: couleur,
    background: `${couleur}1A`, border: `1px solid ${couleur}40`, borderRadius: 999, padding: '2px 10px', whiteSpace: 'nowrap',
  }}>
    <span style={{ width: 6, height: 6, borderRadius: '50%', background: couleur }} />{libelle}
  </span>
);

const champ: React.CSSProperties = {
  background: C.field, border: `1px solid ${C.line}`, borderRadius: 8, color: C.text, padding: '7px 10px', fontSize: 13, colorScheme: 'dark',
};
const bouton: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', gap: 6, background: 'transparent', border: `1px solid ${C.line}`, borderRadius: 8,
  color: C.text, padding: '7px 12px', fontSize: 13, cursor: 'pointer',
};

interface Props { agentUuid: string; agentName: string; onClose: () => void }

export const AgentHistoriqueModal: React.FC<Props> = ({ agentUuid, agentName, onClose }) => {
  const [filtres, setFiltres] = useState<HistoriqueFiltres>({});
  const [page, setPage] = useState(1);
  const [data, setData] = useState<HistoriquePage | null>(null);
  const [chargement, setChargement] = useState(true);
  const [erreur, setErreur] = useState<string | null>(null);
  const [execution, setExecution] = useState<HistoriqueExecution | null>(null);
  const [chargementExecution, setChargementExecution] = useState(false);
  const [erreurExecution, setErreurExecution] = useState<string | null>(null);
  const demande = useRef(0);
  const cadre = useRef<HTMLIFrameElement>(null);

  const charger = useCallback(async () => {
    const n = ++demande.current;
    setChargement(true);
    setErreur(null);
    try {
      const r = await getAgentHistorique(agentUuid, { ...filtres, page });
      if (n === demande.current) setData(r);
    } catch (e: any) {
      if (n === demande.current) setErreur(e?.message || 'Historique indisponible.');
    } finally {
      if (n === demande.current) setChargement(false);
    }
  }, [agentUuid, filtres, page]);

  useEffect(() => { charger(); }, [charger]);

  const ouvrir = async (l: HistoriqueLigne) => {
    setChargementExecution(true);
    setErreurExecution(null);
    setExecution(null);
    try {
      setExecution(await getAgentExecution(agentUuid, l.id));
    } catch (e: any) {
      setErreurExecution(e?.message || 'Exécution indisponible.');
    } finally {
      setChargementExecution(false);
    }
  };
  const retour = () => { setExecution(null); setErreurExecution(null); setChargementExecution(false); };
  const enDetail = execution !== null || chargementExecution || erreurExecution !== null;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') { if (enDetail) retour(); else onClose(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [enDetail, onClose]);

  const changerFiltre = (k: keyof HistoriqueFiltres, v: string) => {
    setFiltres((f) => ({ ...f, [k]: v || undefined }));
    setPage(1);
  };
  const filtresActifs = Object.values(filtres).some(Boolean);

  // The report alone, through the browser's print window ("Enregistrer au format PDF"). The frame runs no script.
  const telechargerPdf = () => {
    const w = cadre.current?.contentWindow;
    if (!w) return;
    w.focus();
    w.print();
  };

  if (typeof document === 'undefined') return null;
  return createPortal(
    <div
      style={{ position: 'fixed', inset: 0, zIndex: 999998, background: 'rgba(2, 8, 20, 0.78)', backdropFilter: 'blur(8px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-label={`Historique — ${agentName}`}
        style={{
          width: '100%', maxWidth: enDetail ? 1440 : 1040, height: enDetail ? '92vh' : '88vh', background: C.panel,
          border: '1px solid rgba(0, 229, 200, 0.25)', borderRadius: 16, padding: enDetail ? 18 : 24, color: C.text,
          display: 'flex', flexDirection: 'column', gap: 16, overflow: 'hidden',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {enDetail ? (
          <Apercu execution={execution} chargement={chargementExecution} erreur={erreurExecution} cadre={cadre} onRetour={retour} onPdf={telechargerPdf} onClose={onClose} />
        ) : (
          <>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>Historique — {agentName}</h3>
                <div style={{ fontSize: 12, color: C.muted, marginTop: 2 }}>Rapports envoyés par email, conservés dans VMIND</div>
              </div>
              <BoutonFermer onClose={onClose} />
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>
              <label style={{ fontSize: 12, color: C.muted, display: 'flex', alignItems: 'center', gap: 6 }}>
                Du <input type="date" style={champ} value={filtres.du || ''} max={filtres.au || undefined} onChange={(e) => changerFiltre('du', e.target.value)} />
              </label>
              <label style={{ fontSize: 12, color: C.muted, display: 'flex', alignItems: 'center', gap: 6 }}>
                Au <input type="date" style={champ} value={filtres.au || ''} min={filtres.du || undefined} onChange={(e) => changerFiltre('au', e.target.value)} />
              </label>
              <select style={champ} value={filtres.statut || ''} onChange={(e) => changerFiltre('statut', e.target.value)} aria-label="Statut">
                <option value="">Tous les statuts</option>
                {Object.entries(STATUTS).map(([k, s]) => <option key={k} value={k}>{s.libelle}</option>)}
              </select>
              <select style={champ} value={filtres.envoi || ''} onChange={(e) => changerFiltre('envoi', e.target.value)} aria-label="Envoi">
                <option value="">Tous les envois</option>
                {Object.entries(ENVOIS).map(([k, s]) => <option key={k} value={k}>{s.libelle}</option>)}
              </select>
              {filtresActifs && (
                <button type="button" style={{ ...bouton, color: C.muted }} onClick={() => { setFiltres({}); setPage(1); }}>Effacer les filtres</button>
              )}
            </div>

            <div style={{ flex: 1, overflowY: 'auto', border: `1px solid ${C.line}`, borderRadius: 12 }}>
              {erreur ? (
                <div style={{ color: C.red, fontSize: 13, padding: 24, textAlign: 'center' }}>{erreur}</div>
              ) : chargement && !data ? (
                <div style={{ color: C.muted, fontSize: 13, padding: 24, textAlign: 'center' }}>Chargement de l’historique…</div>
              ) : data && data.lignes.length === 0 ? (
                <div style={{ color: C.muted, fontSize: 13, padding: 24, textAlign: 'center' }}>
                  {filtresActifs ? 'Aucune exécution pour ces filtres.' : 'Aucune exécution enregistrée pour cet agent.'}
                </div>
              ) : (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13, opacity: chargement ? 0.6 : 1 }}>
                  <thead>
                    <tr style={{ color: C.muted, fontSize: 12, textAlign: 'left' }}>
                      {['Date', 'Période', 'Statut', 'Objet', 'Destinataires', 'Envoi'].map((t) => (
                        <th key={t} style={{ padding: '10px 14px', borderBottom: `1px solid ${C.line}`, fontWeight: 600, position: 'sticky', top: 0, background: C.panel }}>{t}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data?.lignes.map((l) => {
                      const st = STATUTS[l.statut] || { libelle: l.statut, couleur: C.muted };
                      const en = ENVOIS[l.envoi] || ENVOIS.non_envoye;
                      const nb = l.a.length + l.cc.length;
                      return (
                        <tr
                          key={l.id}
                          onClick={() => ouvrir(l)}
                          onKeyDown={(e) => { if (e.key === 'Enter') ouvrir(l); }}
                          tabIndex={0}
                          title="Voir le rapport"
                          style={{ cursor: 'pointer', borderBottom: `1px solid ${C.line}` }}
                          onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(0, 229, 200, 0.06)'; }}
                          onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
                        >
                          <td style={{ padding: '10px 14px', whiteSpace: 'nowrap' }}>{formatDate(l.date)}</td>
                          <td style={{ padding: '10px 14px', whiteSpace: 'nowrap' }}>{cap(l.periode_libelle)}</td>
                          <td style={{ padding: '10px 14px' }}><Badge libelle={st.libelle} couleur={st.couleur} /></td>
                          <td style={{ padding: '10px 14px', color: l.objet ? C.text : C.muted, maxWidth: 360, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={l.objet || l.raison || ''}>
                            {l.objet || l.raison || 'Rapport non produit'}
                          </td>
                          <td style={{ padding: '10px 14px', color: C.muted }} title={[...l.a, ...l.cc].join(', ')}>{nb ? nb : '—'}</td>
                          <td style={{ padding: '10px 14px' }}><Badge libelle={en.libelle} couleur={en.couleur} aide={en.aide} /></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            {data && data.total > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 13, color: C.muted }}>
                <span>{data.total} exécution{data.total > 1 ? 's' : ''}</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <button type="button" style={{ ...bouton, opacity: page <= 1 ? 0.4 : 1 }} disabled={page <= 1 || chargement} onClick={() => setPage((p) => p - 1)}>
                    <ChevronLeft size={14} /> Précédent
                  </button>
                  <span>Page {data.page} sur {data.pages}</span>
                  <button type="button" style={{ ...bouton, opacity: page >= data.pages ? 0.4 : 1 }} disabled={page >= data.pages || chargement} onClick={() => setPage((p) => p + 1)}>
                    Suivant <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>,
    document.body
  );
};

const BoutonFermer: React.FC<{ onClose: () => void }> = ({ onClose }) => (
  <button type="button" onClick={onClose} aria-label="Fermer" style={{ background: 'transparent', border: 'none', color: C.muted, cursor: 'pointer', padding: 4, display: 'inline-flex' }}>
    <X size={18} />
  </button>
);

const Titre: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.08em', textTransform: 'uppercase', color: C.muted, marginBottom: 10 }}>{children}</div>
);

// Two columns (sending details and sources on the left, the report on the right); one column on a narrow screen.
const STYLE_APERCU = `
.vh-apercu { flex: 1; min-height: 0; display: grid; grid-template-columns: 280px 1fr; gap: 16px; }
.vh-apercu-cote { min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 18px; padding: 16px; border: 1px solid ${C.line}; border-radius: 12px; }
.vh-apercu-rapport { min-height: 0; display: flex; }
@media (max-width: 860px) {
  .vh-apercu { grid-template-columns: 1fr; grid-template-rows: auto 1fr; }
  .vh-apercu-cote { max-height: 34vh; }
}
`;

const Apercu: React.FC<{
  execution: HistoriqueExecution | null; chargement: boolean; erreur: string | null;
  cadre: React.RefObject<HTMLIFrameElement>; onRetour: () => void; onPdf: () => void; onClose: () => void;
}> = ({ execution: x, chargement, erreur, cadre, onRetour, onPdf, onClose }) => {
  const st = x ? STATUTS[x.statut] || { libelle: x.statut, couleur: C.muted } : null;
  const en = x ? ENVOIS[x.envoi] || ENVOIS.non_envoye : null;
  const sources = x ? Object.entries(x.sources) : [];
  const envoi: Array<[string, string]> = x ? [
    ['De', x.de || '—'],
    ['À', x.a.length ? x.a.join(', ') : '—'],
    ['Cc', x.cc.length ? x.cc.join(', ') : '—'],
  ] : [];

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 14, minHeight: 0 }}>
      <style>{STYLE_APERCU}</style>

      {/* Compact header: back, period and date, statuses, PDF, close. */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
        <button type="button" style={bouton} onClick={onRetour}><ArrowLeft size={14} /> Retour</button>
        {x && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', minWidth: 0 }}>
            <span style={{ fontSize: 15, fontWeight: 700 }}>{cap(x.periode_libelle)}</span>
            <span style={{ fontSize: 13, color: C.muted }}>{formatDate(x.date)}</span>
            {st && <Badge libelle={st.libelle} couleur={st.couleur} />}
            {en && <Badge libelle={en.libelle} couleur={en.couleur} aide={en.aide} />}
          </div>
        )}
        <div style={{ flex: 1 }} />
        {x?.html && (
          <button type="button" style={{ ...bouton, borderColor: 'rgba(0, 229, 200, 0.4)', color: C.teal }} onClick={onPdf} title="Ouvre la fenêtre d’impression : choisissez « Enregistrer au format PDF ».">
            <Download size={14} /> Télécharger en PDF
          </button>
        )}
        <BoutonFermer onClose={onClose} />
      </div>

      {chargement && <div style={{ color: C.muted, fontSize: 13, padding: 24, textAlign: 'center' }}>Chargement du rapport…</div>}
      {erreur && <div style={{ color: C.red, fontSize: 13, padding: 24, textAlign: 'center' }}>{erreur}</div>}

      {x && (
        <div className="vh-apercu">
          <aside className="vh-apercu-cote">
            <section>
              <Titre>Envoi</Titre>
              <div style={{ display: 'grid', gridTemplateColumns: '28px 1fr', columnGap: 10, rowGap: 8, fontSize: 13 }}>
                {envoi.map(([k, v]) => (
                  <React.Fragment key={k}>
                    <span style={{ color: C.muted }}>{k}</span>
                    <span style={{ wordBreak: 'break-word' }}>{v}</span>
                  </React.Fragment>
                ))}
              </div>
              {x.objet && (
                <div title={x.objet} style={{
                  marginTop: 12, fontSize: 12, color: C.muted, lineHeight: 1.45,
                  display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
                }}>
                  {x.objet}
                </div>
              )}
            </section>

            {sources.length > 0 && (
              <section>
                <Titre>Sources</Titre>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {sources.map(([cle, s]) => {
                    const e = (s.statut && ETATS_SOURCE[s.statut]) || { libelle: s.statut || 'Inconnu', couleur: C.muted };
                    const aide = [e.libelle, s.raison].filter(Boolean).join(' : ');
                    return (
                      <div key={cle} title={aide} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, fontSize: 13 }}>
                        <span style={{ width: 8, height: 8, borderRadius: '50%', background: e.couleur, marginTop: 6, flexShrink: 0 }} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                            <span style={{ fontWeight: 600 }}>{SOURCES[cle] || cle}</span>
                            {s.duree_ms !== null && <span style={{ color: C.muted, fontSize: 12, whiteSpace: 'nowrap' }}>{formatDuree(s.duree_ms)}</span>}
                          </div>
                          {s.statut !== 'ok' && (
                            <div style={{ fontSize: 12, color: e.couleur, marginTop: 2 }}>{e.libelle}{s.raison ? ` — ${s.raison}` : ''}</div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}
          </aside>

          <div className="vh-apercu-rapport">
            {x.html ? (
              // allow-same-origin lets the print button reach the frame; without allow-scripts, the content runs no script.
              <iframe
                ref={cadre}
                title={x.titre}
                srcDoc={x.html}
                sandbox="allow-same-origin allow-modals"
                style={{ flex: 1, width: '100%', height: '100%', border: 'none', borderRadius: 12, background: '#edf2f2' }}
              />
            ) : (
              <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: C.muted, fontSize: 13, padding: 24, textAlign: 'center', border: `1px dashed ${C.line}`, borderRadius: 12 }}>
                {x.statut === 'ERREUR'
                  ? `Rapport non produit${x.raison ? ` : ${x.raison}` : '.'}`
                  : 'Contenu de l’email non conservé pour cette exécution.'}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default AgentHistoriqueModal;
