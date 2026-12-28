'use client';

import React, { useEffect, useState, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  getAgents,
  pauseAgent,
  resumeAgent,
  deleteAgent,
  runAgentNow,
  getProspectAgentStats,
  qualifyManualProspects,
  triggerAIQualificationAllPending,
  invalidateAgentsCache, runExploitationAgent, startExploitationAutopilot, stopExploitationAutopilot, deleteExploitationAgent, getExploitationLogs,
} from '@/shared/api/n8n-api';
import { useProspectSocket } from '../prospect-workspace/hooks/useProspectSocket';
import { useRouter } from 'next/navigation';
import { getBrowserTimezone } from '@/shared/utils/timezone';
import { VMindGuide, VMindGuideArrow, GuideMood } from '@/shared/management/components/VMindGuide';
import { CyberIcon } from '@/shared/management/components/CyberIcon';
import { motion, AnimatePresence } from 'framer-motion';
import { Play, Brain, CheckSquare, ListChecks, SkipForward, Users, Info, ExternalLink, UploadCloud, RefreshCw, LayoutDashboard, FileText, FileSpreadsheet, Sparkles, X, History } from 'lucide-react';
import { UpdateDatasetModal } from '@/shared/management/components/UpdateDatasetModal';
import { ProspectAgentExecutionModal } from './components/ProspectAgentExecutionModal';
import { SourcingAgentExecutionModal } from './components/SourcingAgentExecutionModal';
import { ProspectAgentScheduleModal } from './components/ProspectAgentScheduleModal';
import { SourcingAgentScheduleModal } from './components/SourcingAgentScheduleModal';
import { SupervisorScheduleModal } from './components/SupervisorScheduleModal';
import { ExploitationAgentScheduleModal } from './components/ExploitationAgentScheduleModal';
import { DeleteAgentConfirmModal } from './components/DeleteAgentConfirmModal';
import { AgentHistoriqueModal } from './components/AgentHistoriqueModal';
import { AGENT_TEMPLATES } from '@/shared/management/constants/data';
import { useToast } from '@/shared/contexts/ToastContext';

interface AgentsViewProps {
  onNavigate: (view: string) => void;
  onConfigure: (templateId: string, agent?: any, initialStep?: number) => void;
}

type AgentStatus = 'running' | 'paused' | 'stopped';

export interface LiveAgent {
  agent_name: string;
  nom?: string;
  run_mode: string;
  /** Report agents (e.g. "finance"): template of the wizard, and their saved settings for edit mode. */
  templateId?: string;
  parameters?: Record<string, any>;
  workflow_timezone: string;
  recovery_config: any;
  trigger_rules: any[];
  session_id: string;
  lastExecuted: number;
  deployed_at?: number;
  status?: AgentStatus;
  schedule_id?: string;
  agent_id?: number | string;
  uuid?: string;
  /** Identifiant aléatoire de la base (agents.uuid), jamais le numéro de ligne : historique des rapports. */
  agent_uuid?: string | null;
  config?: any;
  target_agent_ids?: (number | string)[];
  supervised_agent_ids?: (number | string)[];
  is_executing?: boolean;
}

function deriveStatus(agent: LiveAgent): AgentStatus {
  if (agent.status === 'paused') return 'paused';
  if (agent.schedule_id || agent.status === 'running') return 'running';
  return 'stopped';
}

function formatDate(ts?: number | string) {
  if (!ts) return '—';
  let num: number;
  if (typeof ts === 'number') {
    num = ts;
  } else if (!isNaN(Number(ts))) {
    num = Number(ts);
  } else {
    num = new Date(ts).getTime();
  }
  if (isNaN(num) || num <= 0) return '—';
  const diffSec = Math.floor((Date.now() - num) / 1000);
  const formatted = new Date(num).toLocaleString('fr-FR', {
    day: '2-digit', month: '2-digit', year: 'numeric',
    hour: '2-digit', minute: '2-digit',
  });
  if (diffSec >= 0 && diffSec < 60) {
    return `${formatted} (À l'instant)`;
  }
  return formatted;
}

function parseHourString(rawHour: any): string {
  if (rawHour === undefined || rawHour === null || rawHour === '') return '08';
  const str = String(rawHour).trim().toLowerCase();
  if (str === 'noon') return '12';
  if (str === 'midnight') return '00';
  if (str.endsWith('am')) {
    const val = parseInt(str.replace('am', ''), 10);
    return String(isNaN(val) ? 8 : (val === 12 ? 0 : val)).padStart(2, '0');
  }
  if (str.endsWith('pm')) {
    const val = parseInt(str.replace('pm', ''), 10);
    return String(isNaN(val) ? 20 : (val === 12 ? 12 : val + 12)).padStart(2, '0');
  }
  const val = parseInt(str, 10);
  return String(isNaN(val) ? 8 : val).padStart(2, '0');
}

function triggerRuleSummary(rules: any[]): string {
  if (!rules || rules.length === 0) return 'Aucune règle';
  const r = rules[0];
  const interval = r.interval;
  const minPad = String(r.triggerAtMinute ?? 0).padStart(2, '0');
  const hourPad = parseHourString(r.triggerAtHour);
  const timeStr = `${hourPad}h${minPad}`;

  const dayNamesFr: Record<string, string> = {
    'Monday': 'Lun', 'Tuesday': 'Mar', 'Wednesday': 'Mer',
    'Thursday': 'Jeu', 'Friday': 'Ven', 'Saturday': 'Sam', 'Sunday': 'Dim',
    'Lundi': 'Lun', 'Mardi': 'Mar', 'Mercredi': 'Mer',
    'Jeudi': 'Jeu', 'Vendredi': 'Ven', 'Samedi': 'Sam', 'Dimanche': 'Dim'
  };

  if (interval === 'Seconds') {
    const step = Number(r.secondsBetween) || 30;
    return step <= 1 ? 'Toutes les secondes' : `Toutes les ${step} s`;
  }
  if (interval === 'Minutes') {
    const step = Number(r.minutesBetween) || 5;
    return step <= 1 ? 'Toutes les minutes' : `Toutes les ${step} min`;
  }
  if (interval === 'Hours') {
    const step = Number(r.hoursBetween) || 1;
    const minInfo = r.triggerAtMinute !== undefined && r.triggerAtMinute !== null ? ` (à min ${minPad})` : '';
    return step <= 1 ? `Chaque heure${minInfo}` : `Toutes les ${step} h${minInfo}`;
  }
  if (interval === 'Days') {
    const step = Number(r.daysBetween) || 1;
    return step <= 1 ? `Chaque jour à ${timeStr}` : `Tous les ${step} jours à ${timeStr}`;
  }
  if (interval === 'Weeks') {
    const step = Number(r.weeksBetween) || 1;
    const rawDays = Array.isArray(r.triggerOnWeekdays) && r.triggerOnWeekdays.length > 0 ? r.triggerOnWeekdays : ['Monday'];
    const days = rawDays.map((d: string) => dayNamesFr[d] || d).join(', ');
    return step <= 1 ? `Hebdo (${days}) à ${timeStr}` : `Toutes les ${step} sem. (${days}) à ${timeStr}`;
  }
  if (interval === 'Months') {
    const step = Number(r.monthsBetween) || 1;
    const dom = r.triggerAtDayOfMonth || 1;
    return step <= 1 ? `Mensuel (le ${dom}) à ${timeStr}` : `Tous les ${step} mois (le ${dom}) à ${timeStr}`;
  }
  return interval || 'Aucune règle';
}

function getPlanificationSummary(agent: LiveAgent): string {
  if (!agent.schedule_id) {
    return 'Aucune règle';
  }

  const rules = (agent.trigger_rules && agent.trigger_rules.length > 0)
    ? agent.trigger_rules
    : (agent.config?.trigger_rules || []);

  if (!rules || rules.length === 0) {
    return 'Aucune règle';
  }

  return triggerRuleSummary(rules);
}

function TargetAgentsBadge({ targets }: { targets: string[] }) {
  const [isOpen, setIsOpen] = useState(false);
  const [coords, setCoords] = useState<{ top?: number; bottom?: number; left: number } | null>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  if (!targets || targets.length === 0) {
    return (
      <span
        style={{
          fontSize: '11px',
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          letterSpacing: '0.02em',
          padding: '2px 8px',
          borderRadius: '4px',
          background: 'rgba(56, 189, 248, 0.08)',
          color: '#38BDF8',
          border: '1px solid rgba(56, 189, 248, 0.25)',
          fontWeight: 600,
          display: 'inline-flex',
          alignItems: 'center',
          gap: '4px',
          lineHeight: '14px'
        }}
        title="Agent opérant en mode autonome (aucun agent de prospection cible assigné)."
      >
        <CyberIcon name="zap" size={9} color="#38BDF8" />
        <span>Autonome</span>
      </span>
    );
  }

  const firstTarget = targets[0];
  const remainingTargets = targets.slice(1);

  const updatePosition = () => {
    if (btnRef.current) {
      const rect = btnRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      if (spaceBelow < 220 && rect.top > 220) {
        setCoords({
          bottom: window.innerHeight - rect.top + 6,
          left: Math.max(12, Math.min(rect.left, window.innerWidth - 300))
        });
      } else {
        setCoords({
          top: rect.bottom + 6,
          left: Math.max(12, Math.min(rect.left, window.innerWidth - 300))
        });
      }
    }
  };

  const handleToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!isOpen) {
      updatePosition();
      setIsOpen(true);
    } else {
      setIsOpen(false);
    }
  };

  useEffect(() => {
    if (!isOpen) return;
    const handleScrollOrResize = () => {
      if (btnRef.current) updatePosition();
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (btnRef.current && !btnRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  return (
    <div
      style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', verticalAlign: 'middle' }}
      onClick={(e) => e.stopPropagation()}
    >
      <span
        style={{
          fontSize: '11px',
          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          padding: '2px 8px',
          borderRadius: '4px',
          background: 'rgba(0, 229, 200, 0.08)',
          color: '#00E5C8',
          border: '1px solid rgba(0, 229, 200, 0.22)',
          fontWeight: 600,
          display: 'inline-flex',
          alignItems: 'center',
          gap: '5px',
          whiteSpace: 'nowrap',
          lineHeight: '14px',
          letterSpacing: '0.01em'
        }}
        title={`Agent Prospect Cible: ${firstTarget}`}
      >
        <span style={{ fontSize: '10px', opacity: 0.9 }}>🎯</span>
        <span>{firstTarget}</span>
      </span>

      {remainingTargets.length > 0 && (
        <>
          <button
            ref={btnRef}
            type="button"
            onClick={handleToggle}
            onMouseEnter={() => {
              updatePosition();
              setIsOpen(true);
            }}
            style={{
              fontSize: '10px',
              padding: '2px 6px',
              borderRadius: '4px',
              background: isOpen ? 'rgba(0, 229, 200, 0.22)' : 'rgba(0, 229, 200, 0.08)',
              color: '#00E5C8',
              border: '1px solid rgba(0, 229, 200, 0.3)',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '3px',
              lineHeight: '14px',
              transition: 'all 0.15s ease'
            }}
            title="Voir tous les agents prospect cibles"
          >
            <span>+{remainingTargets.length}</span>
            <span style={{ fontSize: '8px', opacity: 0.8 }}>▼</span>
          </button>

          {isOpen && coords && typeof document !== 'undefined' && createPortal(
            <div
              style={{
                position: 'fixed',
                ...(coords.top !== undefined ? { top: coords.top } : {}),
                ...(coords.bottom !== undefined ? { bottom: coords.bottom } : {}),
                left: coords.left,
                zIndex: 999999,
                minWidth: 230,
                width: 'max-content',
                maxWidth: '90vw',
                background: 'rgba(6, 17, 31, 0.98)',
                backdropFilter: 'blur(20px)',
                border: '1px solid rgba(0, 229, 200, 0.3)',
                boxShadow: '0 12px 30px rgba(0, 0, 0, 0.7), 0 0 15px rgba(0, 229, 200, 0.15)',
                borderRadius: 10,
                padding: '10px 12px',
                pointerEvents: 'auto'
              }}
              onClick={(e) => e.stopPropagation()}
            >
              <div style={{
                fontSize: 11,
                fontWeight: 700,
                color: '#00E5C8',
                marginBottom: 8,
                paddingBottom: 6,
                borderBottom: '1px solid rgba(255, 255, 255, 0.08)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12
              }}>
                <span>🎯 Prospects Cibles</span>
                <span style={{ fontSize: 10, opacity: 0.8, color: '#F0F4F8' }}>{targets.length} agents</span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 200, overflowY: 'auto' }}>
                {targets.map((name, i) => (
                  <div
                    key={i}
                    style={{
                      fontSize: 11,
                      color: '#F0F4F8',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: '6px 8px',
                      borderRadius: 6,
                      background: 'rgba(255, 255, 255, 0.03)',
                      border: '1px solid rgba(255, 255, 255, 0.05)',
                      transition: 'all 0.15s ease'
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.background = 'rgba(0, 229, 200, 0.08)';
                      e.currentTarget.style.borderColor = 'rgba(0, 229, 200, 0.2)';
                      e.currentTarget.style.color = '#00E5C8';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.background = 'rgba(255, 255, 255, 0.03)';
                      e.currentTarget.style.borderColor = 'rgba(255, 255, 255, 0.05)';
                      e.currentTarget.style.color = '#F0F4F8';
                    }}
                  >
                    <span style={{ fontSize: 11, flexShrink: 0 }}>🎯</span>
                    <span style={{ whiteSpace: 'nowrap', fontWeight: 500 }}>
                      {name}
                    </span>
                  </div>
                ))}
              </div>
            </div>,
            document.body
          )}
        </>
      )}
    </div>
  );
}

export const resolveAgentType = (agent: LiveAgent): string => {
  const rm = (agent.run_mode || '').toLowerCase().trim();
  if (rm === 'prospection') return 'prospection';
  if (rm === 'sourcing') return 'sourcing';
  if (rm === 'recouvrement') return 'recouvrement';
  const name = (agent.agent_name || (agent as any).nom || '').toLowerCase();
  if (name.includes('source') || name.includes('sourcing')) return 'sourcing';
  if (name.includes('prospect')) return 'prospection';
  return 'recouvrement';
};

export function AgentsView({ onNavigate, onConfigure }: AgentsViewProps) {
  const router = useRouter();
  const { showToast: globalShowToast } = useToast();
  const [agents, setAgents] = useState<LiveAgent[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null); // agent_name being actioned
  const [navigatingTo, setNavigatingTo] = useState<string | null>(null);
  const [datasetModalAgent, setDatasetModalAgent] = useState<LiveAgent | null>(null);

  const showToast = useCallback((msg: string, type: 'ok' | 'err' | 'success' | 'error' = 'ok') => {
    const normalizedType = type === 'ok' ? 'success' : type === 'err' ? 'error' : type;
    globalShowToast(msg, normalizedType);
  }, [globalShowToast]);

  // Auto Mode Modal State
  const [runModalAgent, setRunModalAgent] = useState<LiveAgent | null>(null);
  const [scheduleModalAgent, setScheduleModalAgent] = useState<LiveAgent | null>(null);
  const [deleteModalAgent, setDeleteModalAgent] = useState<LiveAgent | null>(null);
  const [logsModalAgent, setLogsModalAgent] = useState<LiveAgent | null>(null);
  const [historiqueAgent, setHistoriqueAgent] = useState<LiveAgent | null>(null);
  const [logsData, setLogsData] = useState<any[]>([]);
  const [logsLoading, setLogsLoading] = useState(false);

  const openExploitationLogs = async (agent: LiveAgent) => {
    setLogsModalAgent(agent);
    setLogsLoading(true);
    setLogsData([]);
    try {
      const publicId = agent.uuid || (agent as any).agent_id;
      const res = await getExploitationLogs(publicId);
      setLogsData(Array.isArray(res?.logs) ? res.logs : []);
    } catch (e: any) {
      showToast(e?.message || 'Impossible de charger le journal.', 'err');
    } finally {
      setLogsLoading(false);
    }
  };
  const [isDeleting, setIsDeleting] = useState<boolean>(false);

  // Tutorial state
  const [tutorialStep, setTutorialStep] = useState<number>(0);
  const [tutorialAgent, setTutorialAgent] = useState<LiveAgent | null>(null);

  const getTutorialStorageKey = (agent: LiveAgent | null): string => {
    const mode = agent?.run_mode || 'general';
    return `vmind_tutorial_done_${mode}`;
  };

  const dismissTutorial = useCallback(() => {
    if (tutorialAgent) {
      try {
        localStorage.setItem(getTutorialStorageKey(tutorialAgent), 'true');
      } catch {}
    }
    setTutorialStep(0);
    setTutorialAgent(null);
  }, [tutorialAgent]);

  const startTutorial = (agent: LiveAgent) => {
    try {
      const modeKey = getTutorialStorageKey(agent);
      // First-visit only per agent type: check if this specific agent type has already been visited
      if (localStorage.getItem(modeKey) === 'true') {
        return;
      }

      // Immediately flag this specific agent type as completed so future visits & logins never re-trigger it
      localStorage.setItem(modeKey, 'true');
    } catch {}

    setTutorialAgent(agent);
    setTutorialStep(1);
  };

  const restartTutorial = () => {
    try {
      // Clear all tutorial keys for manual replay across all agent types
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && (key.startsWith('vmind_tutorial_done_') || key.includes('tutorial'))) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach(k => localStorage.removeItem(k));
      localStorage.removeItem('vmind_agents_view_tutorial_done');
      localStorage.removeItem('vmind_agent_tutorial_done');
    } catch {}

    showToast('Tutoriels réinitialisés pour tous les types d\'agents. Survolez un agent pour commencer.', 'ok');
  };

  const nextTutorialStep = useCallback(() => {
    setTutorialStep(s => {
      if (s >= 5) {
        if (tutorialAgent) {
          try {
            localStorage.setItem(getTutorialStorageKey(tutorialAgent), 'true');
          } catch {}
        }
        setTutorialAgent(null);
        return 0;
      }
      return s + 1;
    });
  }, [tutorialAgent]);

  // Keyboard navigation for VMindGuide Tutorial: Space / ArrowRight = Next, Escape = Dismiss
  useEffect(() => {
    if (tutorialStep <= 0) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      // Guard: Never intercept when user is typing in form controls
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)) {
        return;
      }

      if (e.code === 'Space' || e.key === ' ' || e.key === 'Spacebar') {
        e.preventDefault();
        e.stopPropagation();
        nextTutorialStep();
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        e.stopPropagation();
        nextTutorialStep();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        dismissTutorial();
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [tutorialStep, nextTutorialStep, dismissTutorial]);

  const agentHasTargetProspects = (agent: LiveAgent | null): boolean => {
    if (!agent) return false;
    const raw = agent.config?.target_agent_ids || 
                (agent as any)?.target_agent_ids || 
                (agent as any)?.parameters?.target_agent_ids ||
                (agent as any)?.parameters?.sourcing_config?.target_agent_ids;
    return Array.isArray(raw) && raw.length > 0;
  };

  const getTutorialContent = () => {
    if (!tutorialAgent) return null;
    const isProspection = tutorialAgent.run_mode === 'prospection';
    const isSourcing = tutorialAgent.run_mode === 'sourcing';
    const currentStatus = deriveStatus(tutorialAgent);
    const isExecuting = !!tutorialAgent.is_executing;

    switch (tutorialStep) {
      case 1: {
        let statusPhrase = "déployé et prêt à l'emploi";
        let statusAdvice = "Son autopilot est actuellement arrêté. Vous pouvez lancer une exécution ponctuelle (▶ Run) ou programmer son automatisation continue (▶ Start).";
        let guideMood: GuideMood = 'curious';

        if (isExecuting) {
          statusPhrase = "actuellement en cours d'exécution ⚡";
          statusAdvice = "Il traite activement vos données en tâche de fond.";
          guideMood = 'focused';
        } else if (currentStatus === 'running') {
          statusPhrase = "actif et programmé 🟢";
          statusAdvice = "Ses tâches automatisées sont enclenchées et s'exécutent selon les plages programmées.";
          guideMood = 'focused';
        } else if (currentStatus === 'paused') {
          statusPhrase = "en pause 🟡";
          statusAdvice = "Ses déclenchements automatiques sont temporairement suspendus. Vous pouvez le relancer à tout moment.";
          guideMood = 'curious';
        } else {
          // stopped (Arrêté)
          statusPhrase = "prêt mais actuellement arrêté 🔴";
          statusAdvice = "Son autopilot est inactif. Vous pouvez cliquer sur '▶ Run' pour un lancement immédiat ou '▶ Start' pour programmer son exécution automatique.";
          guideMood = 'curious';
        }

        return {
          title: "1. Votre Agent dans le Dashboard",
          message: `Votre agent "${tutorialAgent.agent_name}" est ${statusPhrase}. ${statusAdvice} Vous pouvez retrouver toutes ses métriques et actions ici en temps réel.`,
          mood: guideMood
        };
      }
      case 2:
        return {
          title: "2. Espace de Travail & Données",
          message: isProspection
            ? "Cliquez sur 'Espace' pour ouvrir son interface dédiée. C'est ici que vous déposez vos contacts (fichiers CSV, Excel, XML... ou URL web), vérifiez les qualifications de l'IA et supervisez l'envoi de vos campagnes d'emails."
            : isSourcing
              ? "Cliquez sur 'Espace' pour ouvrir son interface dédiée. C'est ici que vous retrouvez tous les leads sourcés depuis le web, suivez les statistiques d'extraction et supervisez le journal d'activité."
              : "Ouvrez l'Espace de Travail pour suivre vos données et superviser l'agent.",
          mood: 'focused' as GuideMood
        };
      case 3:
        return {
          title: "3. Lancement Immédiat & Planification",
          message: isProspection
            ? "Le bouton 'Run' lance une qualification immédiate de vos contacts. Le bouton 'Start' (ou 'Pause') active ou suspend la planification automatique selon les plages configurées."
            : isSourcing
              ? "Le bouton 'Run' lance une recherche immédiate de leads selon vos critères. Le bouton 'Start' (ou 'Pause') active la recherche continue pour alimenter votre pipeline en continu."
              : "Le bouton 'Run' lance une tâche immédiate et 'Start' / 'Pause' gère la planification.",
          mood: 'focused' as GuideMood
        };
      case 4: {
        const hasTargets = agentHasTargetProspects(tutorialAgent);
        const shouldGuideProspectDuo = isSourcing && !hasTargets;

        return {
          title: isProspection
            ? "4. Associer un Sourcing Agent (Duo Autopilot)"
            : shouldGuideProspectDuo
              ? "4. Associer un Agent de Prospection (Duo Autopilot)"
              : "4. Configuration de l'Agent",
          message: isProspection
            ? "Pourquoi ce 2ème agent est important ? Cet Agent de Prospection est votre closer : il qualifie et contacte vos leads, mais NE cherche PAS de prospects tout seul. Le Sourcing Agent est le chasseur qui explore le web et lui injecte des décideurs B2B en continu. Sans lui, vous devez importer vos fichiers manuellement. Avec lui, votre prospection tourne en 100% pilote automatique !"
            : shouldGuideProspectDuo
              ? "Pourquoi ce 2ème agent est recommandé ? Votre Agent de Sourcing est le chasseur : il découvre et extrait des profils B2B ciblés sur le web. L'Agent de Prospection (Closer) prend automatiquement le relais pour les qualifier et leur envoyer des campagnes d'emails personnalisées. Sans lui, vous devrez exporter et contacter vos leads manuellement. Avec lui, votre prospection tourne en 100% pilote automatique !"
              : "Votre Agent de Sourcing est déjà configuré pour alimenter votre Agent de Prospection cible. Vous pouvez ajuster vos critères de recherche et paramètres d'extraction à tout moment.",
          mood: shouldGuideProspectDuo || isProspection ? ('convinced' as GuideMood) : ('focused' as GuideMood)
        };
      }
      case 5:
        return {
          title: "5. Configuration & Gestion",
          message: "Modifiez la configuration de cet agent (⚙️) ou supprimez-le définitivement (🗑️) selon vos besoins.",
          mood: 'settled' as GuideMood
        };
      default:
        return null;
    }
  };

  const getBtnStyle = (agent: LiveAgent, step: number) => {
    if (tutorialStep === step && tutorialAgent?.agent_name === agent.agent_name) {
      return {
        position: 'relative' as any,
        zIndex: 10003,
        background: '#00E5C8',
        color: '#04101E',
        fontWeight: 700,
        boxShadow: '0 0 0 3px #00E5C8, 0 0 20px rgba(0, 229, 200, 0.75)',
        pointerEvents: 'none' as any
      };
    }
    return tutorialStep > 0 ? { pointerEvents: 'none' as any } : {};
  };

  const renderTutorialArrow = (agent: LiveAgent, step: number) => {
    if (tutorialStep === step && tutorialAgent?.agent_name === agent.agent_name) {
      return (
        <VMindGuideArrow
          direction="down"
          color="#00E5C8"
          style={{
            position: 'absolute',
            top: '-45px',
            left: '50%',
            transform: 'translateX(-50%)'
          }}
        />
      );
    }
    return null;
  };

  const refresh = useCallback(async (forceFresh: boolean = false) => {
    try {
      setLoading(true);
      setError(null);
      const data = await getAgents(forceFresh);
      const sortedData = data.sort((a: LiveAgent, b: LiveAgent) => {
        const timeA = a.deployed_at || 0;
        const timeB = b.deployed_at || 0;
        if (timeA !== timeB) return timeB - timeA;
        return a.agent_name.localeCompare(b.agent_name);
      });
      setAgents(sortedData);
      if (typeof window !== 'undefined') {
        const postDeployName = sessionStorage.getItem('vmind_post_deploy_tutorial_agent');
        if (postDeployName) {
          sessionStorage.removeItem('vmind_post_deploy_tutorial_agent');
          const target = sortedData.find(a => a.agent_name.toLowerCase() === postDeployName.toLowerCase()) || sortedData[0];
          if (target) {
            setTutorialAgent(target);
            setTutorialStep(1);
          }
        }
      }
    } catch (e: any) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Only fetch on initial mount. NO periodic polling interval to strictly prevent Redis Upstash cost accumulation.
    refresh();
  }, [refresh]);

  useProspectSocket((payload) => {
    // Pure in-memory reactive update via WebSockets: updates status and timestamps locally with 0 Redis calls and 0 network requests.
    // 1. Direct execution status broadcast from backend WebSocket
    if (typeof payload.is_executing === 'boolean' && (payload.agent_id || payload.uuid)) {
      const targetId = String(payload.uuid || payload.agent_id || '').toLowerCase();
      const execTime = payload.last_executed || payload.timestamp || Date.now();

      setAgents((prev) => prev.map(a => {
        const aUuid = String(a.uuid || '').toLowerCase();
        const aAgentId = String(a.agent_id || '').toLowerCase();
        const aName = String(a.agent_name || a.nom || '').toLowerCase();

        if (
          targetId === aUuid ||
          targetId === aAgentId ||
          targetId === aName
        ) {
          return {
            ...a,
            is_executing: payload.is_executing,
            lastExecuted: !payload.is_executing ? execTime : a.lastExecuted
          };
        }
        return a;
      }));
    }

    // 2. Direct PostgreSQL trigger notification from prospect_agent_logs_execution
    if (payload.table === 'prospect_agent_logs_execution' && payload.new) {
      const targetId = String(payload.new.agent_id || '').toLowerCase();
      const statusVal = (payload.new.status || payload.new.statut || '').toUpperCase();
      const isFinished = statusVal === 'COMPLETED' || statusVal === 'SUCCESS' || statusVal === 'FAIL' || statusVal === 'ERROR' || statusVal === 'EXHAUSTED';
      const isStarting = statusVal === 'IN_PROGRESS' || statusVal === 'EXECUTING';

      if (isStarting || isFinished) {
        const logTimestamp = payload.new.timestamp ? new Date(payload.new.timestamp).getTime() : Date.now();

        setAgents((prev) => prev.map(a => {
          const aUuid = String(a.uuid || '').toLowerCase();
          const aAgentId = String(a.agent_id || '').toLowerCase();
          const aName = String(a.agent_name || a.nom || '').toLowerCase();

          if (
            targetId === aUuid ||
            targetId === aAgentId ||
            targetId === aName
          ) {
            return {
              ...a,
              is_executing: isStarting,
              lastExecuted: isFinished ? logTimestamp : a.lastExecuted
            };
          }
          return a;
        }));
      }
    }
  });

  const handlePause = async (agent: LiveAgent) => {
    setActionLoading(agent.agent_name);
    try {
      if (agent.run_mode === 'supervisor') {
        const publicId = agent.uuid || (agent as any).agent_id;
        const baseUrl = process.env.NEXT_PUBLIC_API_URL || "https://localhost:3001";
        const res = await fetch(`${baseUrl}/api/supervisor-agent/stop/${encodeURIComponent(publicId)}`, {
          method: 'POST',
          credentials: 'include'
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          const fallbackByStatus: Record<number, string> = {
            401: 'Authentification de session requise.',
            403: 'Accès non autorisé à cet agent.',
            404: 'Agent superviseur introuvable.',
            502: "Impossible de suspendre la planification automatique. L'agent reste actif."
          };
          throw new Error(err.error || fallbackByStatus[res.status] || "Échec de la mise en pause");
        }
        showToast(`Superviseur "${agent.agent_name}" mis en pause.`);
      } else {
        if (agent.run_mode === 'exploitation') {
          const publicId = agent.uuid || (agent as any).agent_id;
          await stopExploitationAutopilot(publicId);
        } else {
          await pauseAgent(agent.agent_name);
        }
        showToast(`Agent "${agent.agent_name}" mis en pause.`);
      }
      invalidateAgentsCache();
      await refresh(true);
    } catch (e: any) {
      showToast(e.message, 'err');
    } finally {
      setActionLoading(null);
    }
  };

  const handleResume = async (agent: LiveAgent, params?: any) => {
    setActionLoading(agent.agent_name);
    try {
      if (agent.run_mode === 'supervisor') {
        const publicId = agent.uuid || (agent as any).agent_id;
        const baseUrl = process.env.NEXT_PUBLIC_API_URL || "https://localhost:3001";
        const res = await fetch(`${baseUrl}/api/supervisor-agent/start/${encodeURIComponent(publicId)}`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          credentials: 'include',
          body: JSON.stringify({
            ...(params || {}),
            workflow_timezone: getBrowserTimezone()
          })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const fallbackByStatus: Record<number, string> = {
            400: 'Une seule règle de planification est supportée pour le moment.',
            401: 'Authentification de session requise.',
            403: 'Accès non autorisé à cet agent.',
            404: 'Agent superviseur introuvable.',
            502: "Impossible d'activer la planification automatique pour le moment.",
            503: 'La planification automatique est momentanément indisponible.'
          };
          throw new Error(data.error || fallbackByStatus[res.status] || "Échec de l'activation de l'autopilot");
        }
        if (data.warning) {
          showToast(`Autopilot activé avec avertissement : ${data.warning}`, 'ok');
        } else {
          showToast(`Autopilot activé pour "${agent.agent_name}" !`);
        }
      } else {
        if (agent.run_mode === 'exploitation') {
          const publicId = agent.uuid || (agent as any).agent_id;
          await startExploitationAutopilot(publicId, { workflow_timezone: getBrowserTimezone() });
          showToast(`Autopilot activé pour "${agent.agent_name}" !`);
          invalidateAgentsCache();
          await refresh(true);
          return;
        }
        await resumeAgent(agent.agent_name, {
          ...(params || {}),
          workflow_timezone: getBrowserTimezone()
        });
        showToast(`Agent "${agent.agent_name}" relancé.`);
      }
      invalidateAgentsCache();
      await refresh(true);
    } catch (e: any) {
      showToast(e.message, 'err');
    } finally {
      setActionLoading(null);
    }
  };

  const handleDelete = (agent: LiveAgent) => {
    setDeleteModalAgent(agent);
  };

  const handleConfirmDelete = async () => {
    if (!deleteModalAgent) return;
    setIsDeleting(true);
    setActionLoading(deleteModalAgent.agent_name);
    try {
      await deleteAgent(deleteModalAgent.agent_name);
      showToast(`Agent "${deleteModalAgent.agent_name}" supprimé avec succès.`);
      setDeleteModalAgent(null);
      invalidateAgentsCache();
      await refresh(true);
    } catch (e: any) {
      showToast(e.message, 'err');
    } finally {
      setIsDeleting(false);
      setActionLoading(null);
    }
  };

  const handleRunNow = async (agent: LiveAgent) => {
    if (agent.is_executing) {
      showToast("Cet agent est déjà en cours d'exécution.", 'err');
      return;
    }

    if (agent.run_mode === 'prospection' || agent.run_mode === 'sourcing') {
      const publicId = (agent as any).agent_id;
      if (!publicId) {
        showToast("Impossible de trouver l'ID public de cet agent", 'err');
        return;
      }
      setRunModalAgent(agent);
      return;
    }

    if (agent.run_mode === 'exploitation') {
      const publicId = agent.uuid || (agent as any).agent_id;
      if (!publicId) {
        showToast("Impossible de trouver l'identifiant de cet agent", 'err');
        return;
      }
      setActionLoading(agent.agent_name);
      try {
        await runExploitationAgent(publicId);
        showToast(`Analyse lancée pour "${agent.agent_name}".`, 'ok');
        await refresh(true);
      } catch (err: any) {
        showToast(err?.message || "Impossible de lancer l'analyse.", 'err');
      } finally {
        setActionLoading(null);
      }
      return;
    }

    if (agent.run_mode === 'supervisor') {
      const publicId = agent.uuid || (agent as any).agent_id;
      if (!publicId) {
        showToast("Impossible de trouver l'identifiant du superviseur", 'err');
        return;
      }
      setActionLoading(agent.agent_name);
      try {
        const baseUrl = process.env.NEXT_PUBLIC_API_URL || "https://localhost:3001";
        const res = await fetch(`${baseUrl}/api/supervisor-agent/run-now/${encodeURIComponent(publicId)}`, {
          method: 'POST',
          credentials: 'include'
        });
        if (res.status === 409) {
          showToast('Un audit est déjà en cours pour ce superviseur.', 'err');
          return;
        }
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          const fallbackByStatus: Record<number, string> = {
            401: 'Authentification de session requise.',
            403: 'Accès non autorisé à ce superviseur.',
            404: 'Superviseur commercial introuvable.',
            409: 'Un audit est déjà en cours pour ce superviseur.',
            502: "Le service de diagnostic est momentanément indisponible."
          };
          throw new Error(data.error || fallbackByStatus[res.status] || "Échec de l'audit de supervision");
        }
        showToast(data.message || `Audit terminé avec succès (Conformité: ${data.overallScore}%).`, 'ok');
        await refresh();
      } catch (err: any) {
        showToast(err.message || "Erreur lors de l'exécution de l'audit", 'err');
      } finally {
        setActionLoading(null);
      }
      return;
    }

    // Default behavior for recouvrement
    setActionLoading(agent.agent_name);
    try {
      await runAgentNow(agent.agent_name);
      showToast(`Exécution immédiate lancée pour "${agent.agent_name}" !`);
    } catch (e: any) {
      showToast(e.message, 'err');
    } finally {
      setActionLoading(null);
    }
  };

  const getTargetAgentNames = (agent: LiveAgent) => {
    const rawIds = Array.isArray(agent?.config?.target_agent_ids)
      ? agent.config.target_agent_ids
      : (Array.isArray((agent as any)?.target_agent_ids) ? (agent as any).target_agent_ids : []);

    const targetIds = Array.isArray(rawIds) ? rawIds : [];
    if (!targetIds || targetIds.length === 0) return [];

    return targetIds.map(id => {
      const found = agents.find(a => (a.uuid === String(id) || a.agent_id === String(id) || a.agent_name.toLowerCase() === String(id).toLowerCase()));
      return found ? found.agent_name : null;
    }).filter(Boolean) as string[];
  };

  const statusMeta: Record<AgentStatus, { label: string; dot: string; pill: string }> = {
    running: { label: 'Programmé', dot: '#00E5A0', pill: 'sp-running' },
    paused: { label: 'En pause', dot: '#FFB800', pill: 'sp-pending' },
    stopped: { label: 'Arrêté', dot: '#FF4757', pill: 'sp-stopped' },
  };

  return (
    <div id="view-agents" className="anim" style={{ position: 'relative' }}>

      {/* ── Fullscreen Tutorial Blocker Overlay ── */}
      {tutorialStep > 0 && (
        <div
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          onMouseDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
          }}
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(2, 6, 14, 0.78)',
            backdropFilter: 'blur(3px)',
            WebkitBackdropFilter: 'blur(3px)',
            zIndex: 10000,
            cursor: 'default',
            pointerEvents: 'all'
          }}
        />
      )}

      {/* ── VMind Guide for Tutorial ── */}
      {tutorialStep > 0 && tutorialAgent && (
        <VMindGuide
          isOpen={tutorialStep > 0}
          title={getTutorialContent()?.title}
          message={getTutorialContent()?.message || null}
          mood={getTutorialContent()?.mood}
          showBackdrop={false}
          onClose={dismissTutorial}
        >
          <div className="vmind-guide-actions">
            {tutorialStep < 4 && (
              <button
                type="button"
                className="vmind-guide-btn-primary"
                onClick={nextTutorialStep}
              >
                <span>Suivant</span>
                <CyberIcon name="arrow-right" size={13} color="currentColor" />
              </button>
            )}

            {tutorialStep === 4 && tutorialAgent.run_mode === 'prospection' && (
              <>
                <button
                  type="button"
                  className="vmind-guide-btn-primary"
                  onClick={() => {
                    dismissTutorial();
                    if (typeof window !== 'undefined') {
                      sessionStorage.setItem('vmind_guide_target_marketplace', 'sourcing');
                      const linkId = tutorialAgent.uuid || (tutorialAgent as any).agent_id;
                      if (linkId) {
                        sessionStorage.setItem('vmind_guide_link_prospect_uuid', String(linkId));
                      }
                      const linkName = tutorialAgent.agent_name || (tutorialAgent as any).nom;
                      if (linkName) {
                        sessionStorage.setItem('vmind_guide_link_prospect_name', String(linkName));
                      }
                    }
                    onNavigate('market');
                  }}
                >
                  <CyberIcon name="zap" size={13} color="currentColor" />
                  <span>Trouver dans le Marketplace</span>
                  <CyberIcon name="arrow-right" size={13} color="currentColor" />
                </button>
                <button
                  type="button"
                  className="vmind-guide-btn-secondary"
                  onClick={nextTutorialStep}
                >
                  <span>Passer cette étape</span>
                </button>
              </>
            )}

            {tutorialStep === 4 && tutorialAgent.run_mode === 'sourcing' && !agentHasTargetProspects(tutorialAgent) && (
              <>
                <button
                  type="button"
                  className="vmind-guide-btn-primary"
                  onClick={() => {
                    dismissTutorial();
                    if (typeof window !== 'undefined') {
                      sessionStorage.setItem('vmind_guide_target_marketplace', 'prospection');
                      const linkId = tutorialAgent.uuid || (tutorialAgent as any).agent_id;
                      if (linkId) {
                        sessionStorage.setItem('vmind_guide_origin_sourcing_uuid', String(linkId));
                      }
                      const linkName = tutorialAgent.agent_name || (tutorialAgent as any).nom;
                      if (linkName) {
                        sessionStorage.setItem('vmind_guide_origin_sourcing_name', String(linkName));
                      }
                    }
                    onNavigate('market');
                  }}
                >
                  <CyberIcon name="zap" size={13} color="currentColor" />
                  <span>Trouver dans le Marketplace</span>
                  <CyberIcon name="arrow-right" size={13} color="currentColor" />
                </button>
                <button
                  type="button"
                  className="vmind-guide-btn-secondary"
                  onClick={nextTutorialStep}
                >
                  <span>Passer cette étape</span>
                </button>
              </>
            )}

            {tutorialStep === 4 && (
              (tutorialAgent.run_mode === 'sourcing' && agentHasTargetProspects(tutorialAgent)) ||
              (tutorialAgent.run_mode !== 'prospection' && tutorialAgent.run_mode !== 'sourcing')
            ) && (
              <button
                type="button"
                className="vmind-guide-btn-primary"
                onClick={nextTutorialStep}
              >
                <span>Suivant</span>
                <CyberIcon name="arrow-right" size={13} color="currentColor" />
              </button>
            )}

            {tutorialStep >= 5 && (
              <button
                type="button"
                className="vmind-guide-btn-primary"
                onClick={dismissTutorial}
              >
                <span>Terminer la Visite</span>
                <CyberIcon name="check" size={14} color="currentColor" />
              </button>
            )}

            <button
              type="button"
              className="vmind-guide-btn-ghost"
              onClick={dismissTutorial}
            >
              <span>Fermer</span>
            </button>
          </div>
        </VMindGuide>
      )}

      {/* ── Header ── */}
      <div className="page-head">
        <div>
          <div className="page-title">Mes Agents Actifs</div>
          <div className="page-sub">Gérez et surveillez vos employés virtuels en temps réel</div>
        </div>
        <div className="page-actions" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button className="btn" onClick={restartTutorial} style={{ background: 'rgba(0, 229, 200, 0.1)', color: '#00E5C8', border: '1px solid rgba(0, 229, 200, 0.3)', display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '11px', padding: '4px 10px', height: '28px', whiteSpace: 'nowrap' }}>
            <Info size={12} />
            Relancer le tutoriel
          </button>
          <button className="btn" onClick={() => refresh(true)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '11px', padding: '4px 10px', height: '28px', whiteSpace: 'nowrap' }}>
            <RefreshCw size={12} />
            Rafraîchir
          </button>
        </div>
      </div>

      <div className="scroll" style={{ display: 'flex', gap: 20, alignItems: 'flex-start' }}>

        {/* ── Table ── */}
        <div className="agents-table-wrap" style={{ flex: 1, minWidth: 0, width: '100%', overflow: tutorialStep > 0 ? 'visible' : undefined, overflowX: tutorialStep > 0 ? 'visible' : 'auto', WebkitOverflowScrolling: 'touch' }}>
          {loading && (
            <div style={{ textAlign: 'center', padding: '40px', color: 'var(--muted)' }}>
              <div style={{ fontSize: 28, marginBottom: 8 }}>⏳</div>
              Chargement des agents…
            </div>
          )}

          {error && (
            <div style={{
              padding: '16px 20px', borderRadius: 10, marginBottom: 16,
              background: 'rgba(255,71,87,0.1)', border: '1px solid rgba(255,71,87,0.3)',
              color: '#FF4757',
            }}>
              ❌ Erreur : {error}
            </div>
          )}

          {!loading && !error && agents.length === 0 && (
            <div style={{
              textAlign: 'center', padding: '60px 20px',
              color: 'var(--muted)', fontSize: 14,
            }}>
              <div style={{ fontSize: 40, marginBottom: 12 }}>🤖</div>
              <div style={{ fontWeight: 600, marginBottom: 6, color: 'var(--text)' }}>Aucun agent déployé</div>
              <div>Déployez un agent depuis la <button className="row-btn" onClick={() => onNavigate('market')}>page de déploiement</button></div>
            </div>
          )}

          {!loading && agents.length > 0 && (
            <table className="agents-table" style={{ width: '100%', borderCollapse: 'separate', borderSpacing: 0, textAlign: 'left', fontSize: '13px' }}>
              <thead>
                <tr style={{
                  borderBottom: '1px solid rgba(0, 229, 200, 0.2)',
                  background: 'rgba(9, 27, 51, 0.85)',
                  color: '#00E5C8',
                  fontWeight: 700,
                  fontSize: '11px',
                  fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Inter", sans-serif',
                  textTransform: 'uppercase',
                  letterSpacing: '0.07em',
                  whiteSpace: 'nowrap'
                }}>
                  <th style={{ padding: '12px 18px', minWidth: '320px', color: '#00E5C8', fontWeight: 700, fontSize: '11px', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Inter", sans-serif' }}>Agent</th>
                  <th style={{ padding: '12px 18px', width: '140px', color: '#00E5C8', fontWeight: 700, fontSize: '11px', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Inter", sans-serif' }}>Statut</th>
                  <th style={{ padding: '12px 18px', width: '200px', color: '#00E5C8', fontWeight: 700, fontSize: '11px', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Inter", sans-serif' }}>Planification</th>
                  <th style={{ padding: '12px 18px', width: '160px', color: '#00E5C8', fontWeight: 700, fontSize: '11px', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Inter", sans-serif' }}>Dernière exéc.</th>
                  <th style={{ padding: '12px 18px', textAlign: 'right', color: '#00E5C8', fontWeight: 700, fontSize: '11px', fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Inter", sans-serif' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {agents.map((agent) => {
                  const status = deriveStatus(agent);
                  const meta = statusMeta[status];
                  const busy = actionLoading === agent.agent_name;
                  const isTutorialActive = tutorialStep > 0 && tutorialAgent?.agent_name === agent.agent_name;

                  const getTutorialRowCellStyle = (colIndex: number) => {
                    if (!isTutorialActive || tutorialStep !== 1) return {};
                    const isFirst = colIndex === 0;
                    const isLast = colIndex === 4;

                    return {
                      borderTop: '2px solid #00E5C8',
                      borderBottom: '2px solid #00E5C8',
                      borderLeft: isFirst ? '2px solid #00E5C8' : 'none',
                      borderRight: isLast ? '2px solid #00E5C8' : 'none',
                      borderTopLeftRadius: isFirst ? '10px' : 0,
                      borderBottomLeftRadius: isFirst ? '10px' : 0,
                      borderTopRightRadius: isLast ? '10px' : 0,
                      borderBottomRightRadius: isLast ? '10px' : 0,
                    };
                  };

                  return (
                    <tr
                      key={agent.agent_name}
                      onMouseEnter={() => {
                        if (tutorialStep > 0) return;
                        startTutorial(agent);
                      }}
                      style={{
                        pointerEvents: tutorialStep > 0 ? 'none' : undefined,
                        background: isTutorialActive && tutorialStep === 1 ? 'rgba(0, 229, 200, 0.12)' : 'rgba(5, 16, 30, 0.5)',
                        borderBottom: isTutorialActive && tutorialStep === 1 ? 'none' : '1px solid rgba(255,255,255,0.04)',
                        transition: 'background 0.2s, border-color 0.2s',
                        position: isTutorialActive ? 'relative' : undefined,
                        zIndex: isTutorialActive ? 10001 : undefined,
                        filter: isTutorialActive && tutorialStep === 1 ? 'drop-shadow(0 0 8px rgba(0, 229, 200, 0.35))' : undefined,
                      }}
                    >
                      <td style={{ padding: '14px 18px', ...getTutorialRowCellStyle(0) }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 12, position: 'relative' }}>
                          {isTutorialActive && tutorialStep === 1 && (
                            <VMindGuideArrow
                              direction="down"
                              color="#00E5C8"
                              style={{
                                position: 'absolute',
                                top: '-48px',
                                left: '20px',
                                zIndex: 10002
                              }}
                            />
                          )}
                          <div style={{
                            width: 32, height: 32, borderRadius: 8, display: 'flex',
                            alignItems: 'center', justifyContent: 'center', fontSize: 16,
                            background: AGENT_TEMPLATES.find(t => t.id === agent.run_mode)?.iconBg || 'rgba(255,255,255,0.05)',
                            flexShrink: 0
                          }}>
                            {AGENT_TEMPLATES.find(t => t.id === agent.run_mode)?.icon || '🤖'}
                          </div>
                          <div>
                            <div className="agent-row-name" style={{
                              fontWeight: 600,
                              color: '#F0F4F8',
                              fontSize: '13.5px',
                              fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Inter", sans-serif',
                              letterSpacing: '-0.01em'
                            }}>
                              {agent.agent_name}
                            </div>
                            <div style={{ fontSize: '11px', marginTop: '3px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'nowrap' }}>
                              <span style={{
                                textTransform: 'capitalize',
                                color: '#7E8B9B',
                                fontWeight: 500,
                                fontSize: '11px',
                                fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
                              }}>
                                {agent.run_mode === 'supervisor' ? 'Superviseur IA' : agent.run_mode === 'exploitation' ? 'Exploitation & Transport' : (agent.run_mode || resolveAgentType(agent))}
                              </span>
                              {agent.run_mode === 'sourcing' && (
                                <TargetAgentsBadge targets={getTargetAgentNames(agent)} />
                              )}
                              {agent.run_mode === 'supervisor' && (
                                <span style={{
                                  fontSize: '11px',
                                  padding: '2px 8px',
                                  borderRadius: '4px',
                                  background: 'rgba(157, 78, 221, 0.12)',
                                  color: '#C77DFF',
                                  border: '1px solid rgba(157, 78, 221, 0.3)',
                                  fontWeight: 600,
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px'
                                }}>
                                  <span>👁️</span>
                                  <span>
                                    {(() => {
                                      const raw = agent.supervised_agent_ids || agent.config?.supervised_agent_ids;
                                      return Array.isArray(raw) ? `${raw.length} supervisé(s)` : 'Superviseur';
                                    })()}
                                  </span>
                                </span>
                              )}
                              {(() => {
                                const ds = agent.config?.data_source || (agent as any).parameters?.data_source;
                                if (!ds || (ds.mode !== 'file' && ds.mode !== 'demo')) return null;
                                const isDemo = ds.mode === 'demo';
                                return (
                                  <span
                                    title={isDemo ? 'Alimenté par les données de démonstration' : `Fichier actif : ${ds.file_name || 'Excel / CSV'}`}
                                    style={{
                                      fontSize: '11px',
                                      padding: '2px 8px',
                                      borderRadius: '4px',
                                      background: isDemo ? 'rgba(167, 139, 250, 0.14)' : 'rgba(56, 189, 248, 0.12)',
                                      color: isDemo ? '#C4B5FD' : '#38BDF8',
                                      border: isDemo
                                        ? '1px solid rgba(167, 139, 250, 0.32)'
                                        : '1px solid rgba(56, 189, 248, 0.3)',
                                      fontWeight: 600,
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '4px',
                                      maxWidth: 190,
                                      overflow: 'hidden',
                                      textOverflow: 'ellipsis',
                                      whiteSpace: 'nowrap',
                                    }}
                                  >
                                    {isDemo ? <Sparkles size={11} style={{ flexShrink: 0 }} /> : <FileSpreadsheet size={11} style={{ flexShrink: 0 }} />}
                                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                      {isDemo ? 'Mode démo' : (ds.file_name || 'Fichier Excel / CSV')}
                                    </span>
                                  </span>
                                );
                              })()}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td style={{ padding: '13px 18px', ...getTutorialRowCellStyle(1) }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          {agent.is_executing ? (
                            <span style={{
                              display: 'inline-flex', alignItems: 'center', gap: 6,
                              fontSize: 11, padding: '4px 10px', borderRadius: 20,
                              background: 'rgba(0, 229, 200, 0.15)', color: '#00E5C8',
                              border: '1px solid rgba(0, 229, 200, 0.4)',
                              fontWeight: 600, animation: 'pulse 1.5s infinite',
                              boxShadow: '0 0 10px rgba(0, 229, 200, 0.2)',
                              width: 'fit-content', whiteSpace: 'nowrap',
                              fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Inter", sans-serif'
                            }}>
                              <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#00E5C8', boxShadow: '0 0 6px #00E5C8' }} />
                              ⚡ En cours...
                            </span>
                          ) : (
                            <span className={`status-pill ${meta.pill}`} style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                              width: 'fit-content',
                              fontSize: '11px',
                              fontWeight: 600,
                              fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Inter", sans-serif'
                            }}>
                              <span style={{
                                width: 7, height: 7, borderRadius: '50%',
                                background: meta.dot,
                                boxShadow: status === 'running' ? `0 0 6px ${meta.dot}` : 'none',
                                animation: status === 'running' ? 'pulse 1.8s infinite' : 'none',
                              }} />
                              {meta.label}
                            </span>
                          )}
                        </div>
                      </td>

                      <td style={{ padding: '13px 18px', ...getTutorialRowCellStyle(2) }}>
                        <div style={{
                          fontSize: '12px',
                          color: '#8FA3B8',
                          fontWeight: 500,
                          fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
                        }}>
                          {getPlanificationSummary(agent)}
                        </div>
                      </td>

                      <td style={{
                        padding: '13px 18px',
                        fontSize: '12px',
                        color: (agent.lastExecuted && (Date.now() - Number(agent.lastExecuted)) < 60000) ? '#00E5C8' : '#6F8195',
                        fontWeight: (agent.lastExecuted && (Date.now() - Number(agent.lastExecuted)) < 60000) ? 600 : 500,
                        fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
                        transition: 'color 0.4s ease',
                        ...getTutorialRowCellStyle(3)
                      }}>
                        {formatDate(agent.lastExecuted)}
                      </td>

                      <td style={{ padding: '14px 18px', textAlign: 'right', ...getTutorialRowCellStyle(4) }} onClick={e => e.stopPropagation()}>
                        <div className="row-actions" style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 6 }}>
                          {/* Run Now - Tutorial Step 3 */}
                          <button
                            className="row-btn"
                            disabled={busy || agent.is_executing}
                            onClick={() => handleRunNow(agent)}
                            title="Exécuter maintenant"
                            style={{
                              ...getBtnStyle(agent, 3),
                              opacity: agent.is_executing ? 0.5 : 1,
                              cursor: agent.is_executing ? 'not-allowed' : 'pointer'
                            }}
                          >
                            {renderTutorialArrow(agent, 3)}
                            {busy ? '…' : '▶ Run'}
                          </button>

                          {/* Update Dataset (Any file/demo agent, with or without Workspace) */}
                          {(() => {
                            const ds = agent.config?.data_source || (agent as any).parameters?.data_source;
                            if (!ds || (ds.mode !== 'file' && ds.mode !== 'demo')) return null;
                            return (
                              <button
                                className="row-btn"
                                disabled={busy || agent.is_executing}
                                onClick={() => setDatasetModalAgent(agent)}
                                title="Importer ou remplacer le fichier Excel / CSV"
                                style={{
                                  color: '#38BDF8',
                                  borderColor: 'rgba(56, 189, 248, 0.35)',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: 5,
                                  opacity: agent.is_executing ? 0.5 : 1,
                                  cursor: agent.is_executing ? 'not-allowed' : 'pointer',
                                }}
                              >
                                <FileSpreadsheet size={13} style={{ flexShrink: 0 }} />
                                <span>Fichier</span>
                              </button>
                            );
                          })()}

                          {/* Stop / Start - Tutorial Step 3 */}
                          {status === 'running' ? (
                            <button
                              className="row-btn danger"
                              disabled={busy || agent.is_executing}
                              onClick={() => handlePause(agent)}
                              title="Mettre en pause"
                              style={{
                                ...getBtnStyle(agent, 3),
                                opacity: agent.is_executing ? 0.5 : 1,
                                cursor: agent.is_executing ? 'not-allowed' : 'pointer'
                              }}
                            >
                              {busy ? '…' : '⏸ Stop'}
                            </button>
                          ) : (() => {
                            const ds = agent.config?.data_source || (agent as any).parameters?.data_source;
                            const isStaticFileMode = ds && (ds.mode === 'file' || ds.mode === 'demo');
                            return (
                              <button
                                className="row-btn"
                                disabled={busy || agent.is_executing || isStaticFileMode}
                                onClick={() => {
                                  if (isStaticFileMode) return;
                                  if (agent.run_mode === 'prospection' || agent.run_mode === 'sourcing' || agent.run_mode === 'supervisor' || agent.run_mode === 'exploitation') {
                                    setScheduleModalAgent(agent);
                                  } else {
                                    handleResume(agent);
                                  }
                                }}
                                title={
                                  isStaticFileMode
                                    ? 'Planification automatique disponible avec un ERP connecté — utilisez « Fichier » ou « ▶ Run »'
                                    : 'Reprendre'
                                }
                                style={{
                                  color: '#00E5A0', borderColor: 'rgba(0,229,160,0.3)', ...getBtnStyle(agent, 3),
                                  opacity: agent.is_executing || isStaticFileMode ? 0.4 : 1,
                                  cursor: agent.is_executing || isStaticFileMode ? 'not-allowed' : 'pointer'
                                }}
                              >
                                {busy ? '…' : '▶ Start'}
                              </button>
                            );
                          })()}

                          {/* Config - Tutorial Step 5 */}
                          <button
                            className="row-btn"
                            onClick={() => onConfigure(agent.templateId || agent.run_mode || 'recouvrement', agent)}
                            title="Modifier la configuration"
                            style={{ ...getBtnStyle(agent, 5) }}
                          >
                            {renderTutorialArrow(agent, 5)}
                            ⚙️
                          </button>

                          {/* Open Workspace (Prospect, Sourcing, Supervisor) - Tutorial Step 2 */}
                          {(agent.run_mode === 'prospection' || agent.run_mode === 'sourcing' || agent.run_mode === 'supervisor' || agent.run_mode === 'exploitation') && (
                            <button
                              className="row-btn"
                              onClick={() => {
                                setNavigatingTo(agent.agent_name);
                                let route = `/prospect-agent-workspace/${agent.uuid || (agent as any).agent_id || 1}`;
                                if (agent.run_mode === 'sourcing') {
                                  route = `/sourcing-agent-workspace/${agent.uuid || (agent as any).agent_id}`;
                                } else if (agent.run_mode === 'supervisor') {
                                  route = `/supervisor-agent-workspace/${agent.uuid || (agent as any).agent_id}`;
                                } else if (agent.run_mode === 'exploitation') {
                                  route = `/exploitation-agent-workspace/${agent.uuid || (agent as any).agent_id}`;
                                }
                                router.push(route);
                              }}
                              title="Ouvrir l'espace de travail"
                              style={{
                                color: '#00E5C8',
                                borderColor: 'rgba(0,229,200,0.3)',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: 6,
                                ...getBtnStyle(agent, 2)
                              }}
                            >
                              {renderTutorialArrow(agent, 2)}
                              {navigatingTo === agent.agent_name ? (
                                <span>⏳ Ouverture...</span>
                              ) : (
                                <>
                                  <LayoutDashboard size={13} style={{ flexShrink: 0 }} />
                                  <span>Espace</span>
                                </>
                              )}
                            </button>
                          )}

                          {/* History of the emailed reports (Direction Générale) */}
                          {(agent.templateId === 'direction_generale' || agent.run_mode === 'direction_report') && agent.agent_uuid && (
                            <button
                              className="row-btn"
                              onClick={() => setHistoriqueAgent(agent)}
                              title="Historique des rapports envoyés"
                              style={{ color: '#00E5C8', borderColor: 'rgba(0,229,200,0.3)', display: 'inline-flex', alignItems: 'center', gap: 6 }}
                            >
                              <History size={13} style={{ flexShrink: 0 }} />
                              <span>Historique</span>
                            </button>
                          )}

                          {/* Delete - Tutorial Step 5 */}
                          <button
                            className="row-btn danger"
                            disabled={busy}
                            onClick={() => handleDelete(agent)}
                            title="Supprimer l'agent"
                            style={{ ...getBtnStyle(agent, 5) }}
                          >
                            🗑️
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* ── EXÉCUTION (AUTO MODE) MODAL ── */}
      {runModalAgent && runModalAgent.run_mode === 'prospection' && (
        <ProspectAgentExecutionModal
          agent={runModalAgent}
          onClose={() => {
            setRunModalAgent(null);
            refresh();
          }}
          onToast={showToast}
        />
      )}
      {runModalAgent && runModalAgent.run_mode === 'sourcing' && (
        <SourcingAgentExecutionModal
          agent={runModalAgent}
          onClose={() => {
            setRunModalAgent(null);
            refresh();
          }}
          onSuccess={() => refresh()}
          onToast={showToast}
        />
      )}
      {/* ── SCHEDULE MODAL ── */}
      {scheduleModalAgent && scheduleModalAgent.run_mode === 'prospection' && (
        <ProspectAgentScheduleModal
          agent={scheduleModalAgent}
          onClose={() => setScheduleModalAgent(null)}
          onToast={showToast}
          onConfirm={async () => {
            await handleResume(scheduleModalAgent);
            setScheduleModalAgent(null);
          }}
          onEditSchedule={() => {
            setScheduleModalAgent(null);
            onConfigure(scheduleModalAgent.run_mode || 'recouvrement', scheduleModalAgent, 5);
          }}
        />
      )}
      {scheduleModalAgent && scheduleModalAgent.run_mode === 'sourcing' && (
        <SourcingAgentScheduleModal
          agent={scheduleModalAgent}
          onClose={() => setScheduleModalAgent(null)}
          onToast={showToast}
          onConfirm={async (params?: any) => {
            if (params?.trigger_rules) {
              try {
                const baseUrl = process.env.NEXT_PUBLIC_API_URL || "https://localhost:3001";
                const publicId = scheduleModalAgent.uuid || scheduleModalAgent.agent_id;
                const updateBody: any = {
                  agent_name: scheduleModalAgent.agent_name,
                  workflow_timezone: getBrowserTimezone(),
                  trigger_rules: params.trigger_rules,
                  agent_mission: params.sourcingSummary,
                  sourcing_config: {
                    agent_mission: params.sourcingSummary,
                    sourcingSummary: params.sourcingSummary,
                    totalLeads: params.totalLeads,
                    leadsPerCompany: params.leadsPerCompany,
                    ignoreDuplicates: params.ignoreDuplicates
                  }
                };

                if (params.update_defaults) {
                  updateBody.target_agent_ids = params.target_agent_ids;
                }

                const updateRes = await fetch(`${baseUrl}/api/sourcing-agent/update/${publicId}`, {
                  method: "PUT",
                  headers: {
                    "Content-Type": "application/json"
                  },
                  credentials: "include",
                  body: JSON.stringify(updateBody)
                });

                if (!updateRes.ok) {
                  const updateErr = await updateRes.json().catch(() => ({}));
                  throw new Error(updateErr.error || "Échec de la mise à jour de la planification.");
                }

                const startRes = await fetch(`${baseUrl}/api/sourcing-agent/start/${publicId}`, {
                  method: "POST",
                  headers: {
                    "Content-Type": "application/json"
                  },
                  credentials: "include",
                  body: JSON.stringify({
                    target_agent_ids: params.target_agent_ids || scheduleModalAgent.target_agent_ids,
                    update_defaults: params.update_defaults,
                    totalLeads: params.totalLeads,
                    leadsPerCompany: params.leadsPerCompany,
                    workflow_timezone: getBrowserTimezone()
                  })
                });

                if (!startRes.ok) {
                  const errData = await startRes.json().catch(() => ({}));
                  throw new Error(errData.error || "Échec du démarrage de l'agent.");
                }

                showToast(`Sourcing continu activé pour "${scheduleModalAgent.agent_name}" !`);
                await refresh();
              } catch (err: any) {
                showToast(err.message || "Erreur lors de l'activation du schedule", 'err');
              }
            } else {
              await handleResume(scheduleModalAgent, params);
            }
            setScheduleModalAgent(null);
          }}
          onEditSchedule={() => {
            setScheduleModalAgent(null);
          }}
        />
      )}
      {scheduleModalAgent && scheduleModalAgent.run_mode === 'supervisor' && (
        <SupervisorScheduleModal
          agent={scheduleModalAgent}
          onClose={() => setScheduleModalAgent(null)}
          onToast={showToast}
          onConfirm={async () => {
            await handleResume(scheduleModalAgent);
            setScheduleModalAgent(null);
          }}
          onEditSchedule={() => {
            setScheduleModalAgent(null);
            onConfigure('supervisor', scheduleModalAgent, 3);
          }}
        />
      )}

      {scheduleModalAgent && scheduleModalAgent.run_mode === 'exploitation' && (
        <ExploitationAgentScheduleModal
          agent={scheduleModalAgent}
          onClose={() => setScheduleModalAgent(null)}
          onToast={showToast}
          onConfirm={async () => {
            await handleResume(scheduleModalAgent);
            setScheduleModalAgent(null);
          }}
          onEditSchedule={() => {
            setScheduleModalAgent(null);
            onConfigure('exploitation', scheduleModalAgent, 3);
          }}
        />
      )}

      {/* ── UNIVERSAL UPDATE DATASET MODAL (Any file/demo agent, with or without Workspace) ── */}
      {datasetModalAgent && (
        <UpdateDatasetModal
          isOpen={Boolean(datasetModalAgent)}
          onClose={() => setDatasetModalAgent(null)}
          agentUuid={String(datasetModalAgent.uuid || (datasetModalAgent as any).agent_id || '')}
          agentName={datasetModalAgent.agent_name}
          domain={String(datasetModalAgent.run_mode || 'exploitation')}
          currentFileName={
            (datasetModalAgent.config?.data_source || (datasetModalAgent as any).parameters?.data_source)?.file_name
          }
          onUpdated={async (updated) => {
            showToast(`Fichier « ${updated.file_name} » enregistré pour "${datasetModalAgent.agent_name}".`, 'ok');
            invalidateAgentsCache();
            await refresh(true);
          }}
          onUpdatedAndRun={async () => {
            const target = datasetModalAgent;
            await handleRunNow(target);
          }}
        />
      )}

      {/* ── HISTORY OF EMAILED REPORTS (Direction Générale) ── */}
      {historiqueAgent?.agent_uuid && (
        <AgentHistoriqueModal
          agentUuid={historiqueAgent.agent_uuid}
          agentName={historiqueAgent.agent_name}
          onClose={() => setHistoriqueAgent(null)}
        />
      )}

      {/* ── EXPLOITATION LOGS MODAL ── */}
      {logsModalAgent && typeof document !== 'undefined' && createPortal(
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 999998,
            background: 'rgba(2, 8, 20, 0.78)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
          onClick={() => setLogsModalAgent(null)}
        >
          <div
            style={{
              width: '100%',
              maxWidth: 680,
              maxHeight: '80vh',
              background: 'rgba(6, 17, 31, 0.96)',
              border: '1px solid rgba(0, 229, 200, 0.25)',
              borderRadius: 16,
              padding: 24,
              color: '#F0F4F8',
              display: 'flex',
              flexDirection: 'column',
              gap: 16,
              overflow: 'hidden',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>
                  Journal — {logsModalAgent.agent_name}
                </h3>
                <div style={{ fontSize: 12, color: '#94A3B8', marginTop: 2 }}>
                  Historique des analyses et envois de rapports
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLogsModalAgent(null)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#94A3B8',
                  cursor: 'pointer',
                  padding: 4,
                }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10 }}>
              {logsLoading ? (
                <div style={{ color: '#94A3B8', fontSize: 13, padding: '20px 0', textAlign: 'center' }}>
                  Chargement du journal...
                </div>
              ) : logsData.length === 0 ? (
                <div style={{ color: '#94A3B8', fontSize: 13, padding: '20px 0', textAlign: 'center' }}>
                  Aucune exécution enregistrée pour le moment.
                </div>
              ) : (
                logsData.map((log: any, idx: number) => {
                  const st = String(log.statut || log.status || '').toUpperCase();
                  const isErr = st === 'FAIL' || st === 'ERROR';
                  const isOk = st === 'COMPLETED' || st === 'SUCCESS';
                  const badgeColor = isErr ? '#FF4757' : isOk ? '#00E5C8' : '#F59E0B';
                  return (
                    <div
                      key={log.id || idx}
                      style={{
                        padding: '12px 14px',
                        borderRadius: 10,
                        background: 'rgba(15, 23, 42, 0.75)',
                        border: '1px solid rgba(255, 255, 255, 0.08)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 4,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: 12 }}>
                        <span style={{ color: badgeColor, fontWeight: 700 }}>{st || 'INFO'}</span>
                        <span style={{ color: '#64748B' }}>
                          {log.timestamp ? new Date(log.timestamp).toLocaleString('fr-FR') : ''}
                        </span>
                      </div>
                      <div style={{ fontSize: 13, color: '#E2E8F0' }}>{log.message || log.details || '—'}</div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* ── DELETE CONFIRMATION MODAL ── */}
      <DeleteAgentConfirmModal
        isOpen={!!deleteModalAgent}
        agent={deleteModalAgent}
        onClose={() => setDeleteModalAgent(null)}
        onConfirm={handleConfirmDelete}
        isDeleting={isDeleting}
      />

    </div>
  );
};
