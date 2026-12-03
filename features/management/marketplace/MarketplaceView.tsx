'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/shared/management/components/Button';
import { AdminConfigButton } from '@/shared/management/components/AdminConfigButton';
import { AGENT_TEMPLATES } from '@/shared/management/constants/data';
import { VMindGuide, VMindGuideArrow } from '@/shared/management/components/VMindGuide';
import { CyberIcon } from '@/shared/management/components/CyberIcon';
import { getMarketplaceStats } from '@/shared/api/n8n-api';
import { useConnections } from '@/shared/contexts/ConnectionsContext';

interface MarketplaceViewProps {
  onDeploy: (templateId: string, agent?: any, initialStep?: number) => void;
  onNavigate?: (view: string) => void;
  activeCategory: string;
  onSelectCategory: (category: string) => void;
  onOpenPrompts?: (promptKey?: string) => void;
  isAdmin?: boolean;
}

const AGENT_PROMPT_KEYS: Record<string, string> = {
  prospection: 'prospect_onboarding_chat',
  sourcing: 'sourcing_execution_chat',
  supervisor: 'supervisor_audit_config',
  exploitation: 'exploitation_agent_config',
};

// Templates supporting No-ERP file/demo onboarding (extendable by 1 entry for any future agent)
const FILE_DATASET_TEMPLATES = new Set<string>(['exploitation']);



export const MarketplaceView: React.FC<MarketplaceViewProps> = ({ onDeploy, onNavigate, activeCategory, onSelectCategory, onOpenPrompts, isAdmin: isAdminProp }) => {
  const router = useRouter();



  const [isAdmin, setIsAdmin] = React.useState<boolean>(Boolean(isAdminProp));
  const { activeConnection } = useConnections();
  const [showErpRequiredModal, setShowErpRequiredModal] = React.useState(false);
  const [blockedAgentName, setBlockedAgentName] = React.useState("Agent de Recouvrement");
  const [blockedTemplateId, setBlockedTemplateId] = React.useState<string>('');
  const [activeTab, setActiveTab] = React.useState('all');
  const [searchQuery, setSearchQuery] = React.useState('');
  const [highlightedTemplateId, setHighlightedTemplateId] = React.useState<string | null>(null);
  const [linkedProspectUuid, setLinkedProspectUuid] = React.useState<string | null>(null);
  const [templateDeployments, setTemplateDeployments] = React.useState<Record<string, number>>({});
  const parentCategories = Array.from(new Set(AGENT_TEMPLATES.map(a => a.category.split(' · ')[0]))).sort();
  const allCategories = ['all', ...parentCategories];

  React.useEffect(() => {
    if (isAdminProp !== undefined) {
      setIsAdmin(isAdminProp);
    }
  }, [isAdminProp]);

  React.useEffect(() => {
    const handleSessionUpdated = (e: any) => {
      const user = e?.detail?.user || e?.detail;
      if (user) {
        const rawRoles = user.roles || user.role;
        const roles = Array.isArray(rawRoles)
          ? rawRoles
          : typeof rawRoles === 'string'
            ? [rawRoles]
            : [];
        const userIsAdmin = roles.some((r: string) =>
          ['Administrator', 'Administrators', 'admin', 'Admin', 'Superusers', 'SuperAdmin'].includes(r)
        );
        setIsAdmin(userIsAdmin);
      }
    };
    window.addEventListener('mcp-session-updated', handleSessionUpdated);
    return () => window.removeEventListener('mcp-session-updated', handleSessionUpdated);
  }, []);

  React.useEffect(() => {
    getMarketplaceStats()
      .then(res => {
        if (res.ok && res.templateDeployments) {
          setTemplateDeployments(res.templateDeployments);
        }
      })
      .catch(() => { });

    if (typeof window !== 'undefined') {
      const targetTemplate = sessionStorage.getItem('vmind_guide_target_marketplace');
      const prospectUuid = sessionStorage.getItem('vmind_guide_link_prospect_uuid');
      if (targetTemplate) {
        sessionStorage.removeItem('vmind_guide_target_marketplace');
        setHighlightedTemplateId(targetTemplate);
      }
      if (prospectUuid) {
        setLinkedProspectUuid(prospectUuid);
      }
    }
  }, []);

  const getDynamicDeployments = (agentId: string, baseDeployments: number) => {
    return templateDeployments[agentId] || (agentId === 'supervisor' ? (templateDeployments['onboarding'] || baseDeployments) : 0);
  };

  const handleDeployTarget = (templateId: string) => {
    const targetAgent = AGENT_TEMPLATES.find(t => t.id === templateId);
    const requiresErp = targetAgent?.requiresErp ?? (templateId === 'recouvrement' || templateId === 'recovery' ||
      Boolean(targetAgent?.connections && targetAgent.connections.some(c => ['tralis', 'sage', 'odoo', 'erp'].includes(c.toLowerCase()))));

    if (requiresErp && (!activeConnection || activeConnection.status !== 'connected')) {
      setBlockedAgentName(targetAgent?.name || 'Agent de Recouvrement');
      setBlockedTemplateId(templateId);
      setShowErpRequiredModal(true);
      return;
    }

    let agentPayload: any = undefined;
    const effectiveProspectUuid = linkedProspectUuid || (typeof window !== 'undefined' ? sessionStorage.getItem('vmind_guide_link_prospect_uuid') : null);

    if (effectiveProspectUuid && (templateId === 'sourcing' || templateId === 'sourcing_agent')) {
      agentPayload = {
        run_mode: templateId,
        target_agent_ids: [String(effectiveProspectUuid)],
        config: {
          target_agent_ids: [String(effectiveProspectUuid)]
        }
      };
      if (typeof window !== 'undefined') {
        sessionStorage.removeItem('vmind_guide_link_prospect_uuid');
        sessionStorage.removeItem('vmind_guide_link_prospect_name');
        sessionStorage.removeItem('vmind_editing_agent');
      }
    }
    setHighlightedTemplateId(null);
    onDeploy(templateId, agentPayload);
  };

  let filteredAgents = AGENT_TEMPLATES;

  // Category filter: supports "Commercial" (parent) and "Commercial · Ventes" (full subcategory)
  if (activeCategory !== 'all') {
    filteredAgents = filteredAgents.filter(a =>
      a.category === activeCategory ||
      a.category.startsWith(activeCategory + ' ·') ||
      a.category.includes(activeCategory)
    );
  }

  // Tab filter / sort
  if (activeTab === 'new') {
    filteredAgents = filteredAgents.filter(a => a.tag === 'new');
  } else if (activeTab === 'pop') {
    filteredAgents = filteredAgents.filter(a => a.tag === 'pop');
  } else if (activeTab === 'used') {
    filteredAgents = [...filteredAgents].sort((a, b) => b.deployments - a.deployments);
  }

  // Search filter (dynamic)
  if (searchQuery.trim() !== '') {
    const q = searchQuery.toLowerCase();
    filteredAgents = filteredAgents.filter(a =>
      a.name.toLowerCase().includes(q) ||
      a.category.toLowerCase().includes(q) ||
      a.description.toLowerCase().includes(q) ||
      a.connections.some(c => c.toLowerCase().includes(q))
    );
  }

  const popularAgents = filteredAgents.slice(0, 3);
  const otherAgents = filteredAgents.slice(3);

  return (
    <div id="view-market" className="anim" style={{ position: 'relative' }}>
      {/* ── Guided Focus Backdrop Overlay ── */}
      {highlightedTemplateId && (
        <div
          onClick={() => setHighlightedTemplateId(null)}
          style={{
            position: 'fixed',
            top: 0, left: 0, right: 0, bottom: 0,
            background: 'rgba(0, 0, 0, 0.82)',
            backdropFilter: 'blur(3px)',
            zIndex: 10000,
            cursor: 'pointer'
          }}
        />
      )}

      {/* ── Guided Assistant Popup in Marketplace ── */}
      {highlightedTemplateId && (
        <VMindGuide
          isOpen={!!highlightedTemplateId}
          title={
            highlightedTemplateId === 'prospection'
              ? "Modèle Recommandé : Agent de Prospection"
              : highlightedTemplateId === 'sourcing'
                ? "Modèle : Agent de Sourcing"
                : `Modèle : ${AGENT_TEMPLATES.find(t => t.id === highlightedTemplateId)?.name || 'Agent'}`
          }
          message={
            highlightedTemplateId === 'prospection'
              ? "Voici l'Agent de Prospection dans votre Marketplace ! Déployez d'abord ce Closer pour qualifier et contacter vos futurs clients. Vous pourrez ensuite lui associer un Sourcing Agent pour un duo 100% autonome."
              : highlightedTemplateId === 'sourcing'
                ? "Voici l'Agent de Sourcing dans votre Marketplace ! Cliquez directement sur cette carte ou sur 'Déployer' pour le configurer et l'associer à votre agent de prospection pour un autopilot 100% autonome."
                : "Voici le modèle d'agent sélectionné. Cliquez sur sa carte pour lancer sa configuration."
          }
          mood="convinced"
          showBackdrop={true}
          onClose={() => setHighlightedTemplateId(null)}
        >
          <div className="vmind-guide-actions">
            <button
              type="button"
              className="vmind-guide-btn-primary"
              onClick={() => handleDeployTarget(highlightedTemplateId)}
            >
              <CyberIcon name="zap" size={13} color="currentColor" />
              <span>
                {highlightedTemplateId === 'prospection'
                  ? "Déployer l'Agent de Prospection"
                  : "Déployer & Lier Maintenant"}
              </span>
              <CyberIcon name="arrow-right" size={13} color="currentColor" />
            </button>
            <button
              type="button"
              className="vmind-guide-btn-secondary"
              onClick={() => setHighlightedTemplateId(null)}
            >
              Fermer
            </button>
          </div>
        </VMindGuide>
      )}

      <div className="page-head">
        <div>
          <div className="page-title">Marketplace d&apos;Agents {activeCategory !== 'all' && `· ${activeCategory}`}</div>
          <div className="page-sub">Choisissez un modèle, configurez-le et déployez votre employé virtuel en minutes</div>
        </div>
      </div>
      <div className="tabs-bar">
        <div className={`tab ${activeTab === 'all' ? 'active' : ''}`} onClick={() => setActiveTab('all')}>Tous les modèles</div>
        <div className={`tab ${activeTab === 'new' ? 'active' : ''}`} onClick={() => setActiveTab('new')}>Nouveautés</div>
        <div className={`tab ${activeTab === 'used' ? 'active' : ''}`} onClick={() => setActiveTab('used')}>Plus utilisés</div>
        <div className={`tab ${activeTab === 'pop' ? 'active' : ''}`} onClick={() => setActiveTab('pop')}>Recommandés</div>
      </div>
      <div className="scroll">
        <div className="market-search">
          <span style={{ color: 'var(--muted)', display: 'inline-flex', alignItems: 'center' }}>
            <CyberIcon name="search" size={15} color="var(--muted)" />
          </span>
          <input
            type="text"
            placeholder="Rechercher par nom, description, ERP (Sage, Odoo...), canal (WhatsApp, Email)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', borderLeft: '1px solid var(--border)', paddingLeft: '16px' }}>
            <span style={{ fontSize: '11px', color: 'var(--muted)', whiteSpace: 'nowrap' }}>Filtrer par :</span>
            <select
              className="form-input"
              style={{ width: 'auto', padding: '4px 10px', height: '32px', fontSize: '12px' }}
              value={activeCategory}
              onChange={(e) => onSelectCategory(e.target.value)}
            >
              {allCategories.map(cat => (
                <option key={cat} value={cat}>{cat === 'all' ? 'Toutes les catégories' : cat}</option>
              ))}
            </select>
          </div>
        </div>

        {popularAgents.length > 0 && (
          <>
            <div className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <CyberIcon name="flame" size={16} color="#FF6B00" />
              <span>Agents Populaires</span>
            </div>
            <div className="agent-grid">
              {popularAgents.map((agent) => {
                const isHighlighted = highlightedTemplateId === agent.id;
                return (
                  <div
                    key={agent.id}
                    className="atcard"
                    style={{
                      '--card-accent': agent.accent,
                      '--card-iconbg': agent.iconBg,
                      position: isHighlighted ? 'relative' : undefined,
                      zIndex: isHighlighted ? 10001 : undefined,
                      boxShadow: isHighlighted ? '0 0 0 4px rgba(0, 229, 200, 0.95), 0 16px 48px rgba(0, 229, 200, 0.35)' : undefined,
                      background: isHighlighted ? 'linear-gradient(165deg, rgba(8, 24, 44, 0.98) 0%, rgba(4, 14, 28, 0.99) 100%)' : undefined,
                      transform: isHighlighted ? 'scale(1.03)' : undefined,
                      transition: 'all 0.25s ease',
                      cursor: 'pointer',
                    } as React.CSSProperties}
                    onClick={() => handleDeployTarget(agent.id)}
                  >
                    {isHighlighted && (
                      <VMindGuideArrow
                        direction="down"
                        color="#00E5C8"
                        style={{
                          position: 'absolute',
                          top: '-48px',
                          left: '50%',
                          transform: 'translateX(-50%)',
                          zIndex: 10002
                        }}
                      />
                    )}
                    <div className="atcard-head">
                      <div className="atcard-title-group">
                        <div className="atcard-icon">{agent.icon}</div>
                        <div className="atcard-name">{agent.name}</div>
                      </div>
                      <div className="atcard-badges">
                        {isHighlighted && (
                          <span className="atcard-tag new" style={{ background: '#00E5C8', color: '#04101E', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <CyberIcon name="zap" size={10} color="#04101E" />
                            CLIQUEZ ICI
                          </span>
                        )}
                        {agent.tag === 'pop' && (
                          <span className="atcard-tag pop" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <CyberIcon name="star" size={9} color="#FFB800" />
                            POPULAIRE
                          </span>
                        )}
                        {agent.tag === 'new' && !isHighlighted && <span className="atcard-tag new">NOUVEAU</span>}
                        {agent.tag === 'beta' && <span className="atcard-tag beta">BÊTA</span>}
                        {isAdmin && AGENT_PROMPT_KEYS[agent.id] && (
                          <AdminConfigButton
                            title="Configuration des Prompts Système & IA (Admin)"
                            onClick={() => onOpenPrompts?.(AGENT_PROMPT_KEYS[agent.id])}
                          />
                        )}
                      </div>
                    </div>
                    <div className="atcard-desc">{agent.description}</div>
                    {agent.highlights && agent.highlights.length > 0 && (
                      <ul style={{ listStyle: 'none', margin: '-6px 0 16px', padding: 0, display: 'grid', gap: '5px', fontSize: '12.5px', color: '#C5D2DF' }}>
                        {agent.highlights.map((h) => (<li key={h}><span style={{ color: '#00E5C8' }}>✓ </span>{h}</li>))}
                      </ul>
                    )}
                    <div className="atcard-meta">
                      <span className="atcard-cat">{agent.category}</span>
                      <span className="atcard-deployments">
                        <CyberIcon name="zap" size={12} color="#00E5C8" />
                        {getDynamicDeployments(agent.id, agent.deployments)} déploiements
                      </span>
                    </div>
                    <button
                      type="button"
                      className="atcard-deploy"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeployTarget(agent.id);
                      }}
                      style={isHighlighted ? {
                        background: 'linear-gradient(135deg, #00E5C8 0%, #00B4D8 100%)',
                        color: '#04101E',
                        fontWeight: 800,
                        boxShadow: '0 0 14px rgba(0, 229, 200, 0.6)'
                      } : undefined}
                    >
                      {isHighlighted ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
                          <CyberIcon name="zap" size={12} color="#04101E" />
                          {highlightedTemplateId === 'prospection' ? 'Déployer ce Modèle' : 'Déployer & Lier'}
                          <CyberIcon name="arrow-right" size={12} color="#04101E" />
                        </span>
                      ) : (
                        <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                          Déployer
                          <CyberIcon name="arrow-right" size={12} color="currentColor" />
                        </span>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {otherAgents.length > 0 && (
          <>
            <div className="section-title" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <CyberIcon name="sparkles" size={16} color="#00E5C8" />
              <span>Autres Modèles Bientôt Disponibles</span>
            </div>
            <div className="agent-grid">
              {otherAgents.map((agent) => {
                const isHighlighted = highlightedTemplateId === agent.id;
                return (
                  <div
                    key={agent.id}
                    className="atcard"
                    style={{
                      '--card-accent': agent.accent,
                      '--card-iconbg': agent.iconBg,
                      position: isHighlighted ? 'relative' : undefined,
                      zIndex: isHighlighted ? 10001 : undefined,
                      boxShadow: isHighlighted ? '0 0 0 4px rgba(0, 229, 200, 0.95), 0 16px 48px rgba(0, 229, 200, 0.35)' : undefined,
                      background: isHighlighted ? 'linear-gradient(165deg, rgba(8, 24, 44, 0.98) 0%, rgba(4, 14, 28, 0.99) 100%)' : undefined,
                      transform: isHighlighted ? 'scale(1.03)' : undefined,
                      transition: 'all 0.25s ease',
                      cursor: 'pointer',
                    } as React.CSSProperties}
                    onClick={() => handleDeployTarget(agent.id)}
                  >
                    {isHighlighted && (
                      <VMindGuideArrow
                        direction="down"
                        color="#00E5C8"
                        style={{
                          position: 'absolute',
                          top: '-48px',
                          left: '50%',
                          transform: 'translateX(-50%)',
                          zIndex: 10002
                        }}
                      />
                    )}
                    <div className="atcard-head">
                      <div className="atcard-title-group">
                        <div className="atcard-icon">{agent.icon}</div>
                        <div className="atcard-name">{agent.name}</div>
                      </div>
                      <div className="atcard-badges">
                        {isHighlighted && (
                          <span className="atcard-tag new" style={{ background: '#00E5C8', color: '#04101E', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <CyberIcon name="zap" size={10} color="#04101E" />
                            CLIQUEZ ICI
                          </span>
                        )}
                        {agent.tag === 'pop' && (
                          <span className="atcard-tag pop" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <CyberIcon name="star" size={9} color="#FFB800" />
                            POPULAIRE
                          </span>
                        )}
                        {agent.tag === 'new' && !isHighlighted && <span className="atcard-tag new">NOUVEAU</span>}
                        {agent.tag === 'beta' && <span className="atcard-tag beta">BÊTA</span>}
                        {isAdmin && AGENT_PROMPT_KEYS[agent.id] && (
                          <AdminConfigButton
                            title="Configuration des Prompts Système & IA (Admin)"
                            onClick={() => onOpenPrompts?.(AGENT_PROMPT_KEYS[agent.id])}
                          />
                        )}
                      </div>
                    </div>
                    <div className="atcard-desc">{agent.description}</div>
                    {agent.highlights && agent.highlights.length > 0 && (
                      <ul style={{ listStyle: 'none', margin: '-6px 0 16px', padding: 0, display: 'grid', gap: '5px', fontSize: '12.5px', color: '#C5D2DF' }}>
                        {agent.highlights.map((h) => (<li key={h}><span style={{ color: '#00E5C8' }}>✓ </span>{h}</li>))}
                      </ul>
                    )}
                    <div className="atcard-meta">
                      <span className="atcard-cat">{agent.category}</span>
                      <span className="atcard-deployments">
                        <CyberIcon name="zap" size={12} color="#00E5C8" />
                        {getDynamicDeployments(agent.id, agent.deployments)} déploiements
                      </span>
                    </div>
                    <button
                      type="button"
                      className="atcard-deploy"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeployTarget(agent.id);
                      }}
                      style={isHighlighted ? {
                        background: 'linear-gradient(135deg, #00E5C8 0%, #00B4D8 100%)',
                        color: '#04101E',
                        fontWeight: 800,
                        boxShadow: '0 0 14px rgba(0, 229, 200, 0.6)'
                      } : undefined}
                    >
                      {isHighlighted ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
                          <CyberIcon name="zap" size={12} color="#04101E" />
                          {highlightedTemplateId === 'prospection' ? 'Déployer ce Modèle' : 'Déployer & Lier'}
                          <CyberIcon name="arrow-right" size={12} color="#04101E" />
                        </span>
                      ) : (
                        <span style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                          Déployer
                          <CyberIcon name="arrow-right" size={12} color="currentColor" />
                        </span>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {filteredAgents.length === 0 && (
          <div style={{ textAlign: 'center', padding: '40px', color: 'var(--muted)' }}>
            Aucun modèle d&apos;agent trouvé dans cette catégorie.
          </div>
        )}
      </div>

      {/* Modale d'interception Zero-Trust : Connexion ERP obligatoire */}
      {showErpRequiredModal && (
        <div style={{
          position: 'fixed',
          inset: 0,
          background: 'rgba(4, 16, 30, 0.85)',
          backdropFilter: 'blur(8px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 99999,
          padding: '20px'
        }}>
          <div style={{
            background: 'linear-gradient(180deg, #0A192F 0%, #06101E 100%)',
            border: '1px solid rgba(0, 229, 200, 0.4)',
            borderRadius: '16px',
            padding: '32px',
            maxWidth: FILE_DATASET_TEMPLATES.has(blockedTemplateId) ? '540px' : '480px',
            width: '100%',
            boxShadow: '0 20px 50px rgba(0,0,0,0.6)',
            textAlign: 'center'
          }}>
            {FILE_DATASET_TEMPLATES.has(blockedTemplateId) ? (
              <>
                <div style={{ fontSize: '42px', marginBottom: '12px' }}>📊</div>
                <h3 style={{ color: '#FFFFFF', fontSize: '20px', fontWeight: 800, marginBottom: '10px' }}>
                  Comment souhaitez-vous alimenter cet agent ?
                </h3>
                <p style={{ color: '#94A3B8', fontSize: '13.5px', lineHeight: '1.6', marginBottom: '20px' }}>
                  Aucun ERP n&apos;est connecté pour le moment. Vous pouvez utiliser <strong>{blockedAgentName}</strong> dès maintenant{' '}
                  <strong style={{ color: '#E2E8F0' }}>sans ERP grâce à vos fichiers Excel / CSV</strong> (ou nos données d&apos;exemple) et les mettre à jour avant chaque analyse — ou connecter votre ERP pour l&apos;automatisation planifiée en direct.
                </p>
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '14px' }}>
                  <button
                    type="button"
                    onClick={() => {
                      const targetId = blockedTemplateId;
                      setShowErpRequiredModal(false);
                      setHighlightedTemplateId(null);
                      onDeploy(targetId, { initial_data_source_mode: 'file' });
                    }}
                    style={{
                      padding: '12px 20px',
                      borderRadius: '10px',
                      background: 'linear-gradient(135deg, #00E5C8 0%, #00B4D8 100%)',
                      border: 'none',
                      color: '#04101E',
                      fontWeight: 800,
                      cursor: 'pointer',
                      fontSize: '13.5px',
                      boxShadow: '0 0 20px rgba(0, 229, 200, 0.35)'
                    }}
                  >
                    Continuer sans ERP (Fichier Excel / CSV ou Démo)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowErpRequiredModal(false);
                      window.dispatchEvent(new CustomEvent('switch-assistant-view', { detail: 'connectors' }));
                    }}
                    style={{
                      padding: '11px 20px',
                      borderRadius: '10px',
                      background: 'rgba(0, 229, 200, 0.1)',
                      border: '1px solid rgba(0, 229, 200, 0.35)',
                      color: '#00E5C8',
                      fontWeight: 700,
                      cursor: 'pointer',
                      fontSize: '13px'
                    }}
                  >
                    Connecter mon ERP (planification automatique)
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => setShowErpRequiredModal(false)}
                  style={{
                    padding: '8px 16px',
                    borderRadius: '8px',
                    background: 'transparent',
                    border: 'none',
                    color: '#8FA3B8',
                    cursor: 'pointer',
                    fontSize: '12.5px'
                  }}
                >
                  Annuler
                </button>
              </>
            ) : (
              <>
                <div style={{ fontSize: '48px', marginBottom: '16px' }}>🔌</div>
                <h3 style={{ color: '#FFFFFF', fontSize: '20px', fontWeight: 800, marginBottom: '10px' }}>
                  Connexion ERP Requise
                </h3>
                <p style={{ color: '#8FA3B8', fontSize: '14px', lineHeight: '1.6', marginBottom: '24px' }}>
                  L&apos;<strong>{blockedAgentName}</strong> nécessite une liaison active avec votre ERP pour accéder aux factures et à la balance âgée.
                  Veuillez connecter votre ERP avant de configurer et déployer cet agent.
                </p>
                <div style={{ display: 'flex', gap: '12px', justifyContent: 'center' }}>
                  <button
                    type="button"
                    onClick={() => setShowErpRequiredModal(false)}
                    style={{
                      padding: '10px 18px',
                      borderRadius: '8px',
                      background: 'rgba(255, 255, 255, 0.05)',
                      border: '1px solid rgba(255, 255, 255, 0.1)',
                      color: '#8FA3B8',
                      cursor: 'pointer',
                      fontSize: '13px'
                    }}
                  >
                    Annuler
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowErpRequiredModal(false);
                      window.dispatchEvent(new CustomEvent('switch-assistant-view', { detail: 'connectors' }));
                    }}
                    style={{
                      padding: '10px 20px',
                      borderRadius: '8px',
                      background: 'linear-gradient(135deg, #00E5C8 0%, #00B4D8 100%)',
                      border: 'none',
                      color: '#04101E',
                      fontWeight: 800,
                      cursor: 'pointer',
                      fontSize: '13px',
                      boxShadow: '0 0 20px rgba(0, 229, 200, 0.4)'
                    }}
                  >
                    Connecter mon ERP
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
