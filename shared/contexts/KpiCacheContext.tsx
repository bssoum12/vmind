"use client";

import React, { createContext, useContext, useState, useRef, useEffect } from 'react';
import { fetchN8nKpis } from '../api/n8n-api';
import { useConnections } from './ConnectionsContext';

interface KpiCacheContextType {
  startDate: string; // Format YYYYMMDD
  endDate: string;   // Format YYYYMMDD
  updateGlobalDates: (start: string, end: string) => void;
  kpisByAgent: Record<string, any>;
  loadingByAgent: Record<string, boolean>;
  lastUpdatedByAgent: Record<string, string | null>;
  cooldowns: Record<string, number>; // Timestamps of last manual refreshes
  fetchKpis: (agentId: string, force?: boolean, targetTool?: string, horizon?: string) => Promise<void>;
  error: string | null;
  clearError: () => void;
  notice: string | null;
  clearNotice: () => void;
  activeAgentId: string;
  setActiveAgentId: (agentId: string) => void;
  clientId: string;
  isConnectorConnected: boolean;
}

const KpiCacheContext = createContext<KpiCacheContextType | undefined>(undefined);

const formatDateToYYYYMMDD = (d: Date) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const r = String(d.getDate()).padStart(2, '0');
  return `${y}${m}${r}`;
};

interface KpiCacheProviderProps {
  children: React.ReactNode;
  initialAgentId?: string;
}

export const KpiCacheProvider: React.FC<KpiCacheProviderProps> = ({ children, initialAgentId = "VDATA" }) => {
  const [activeAgentId, setActiveAgentId] = useState<string>(initialAgentId);
  // Set default dates: Jan 1st of current year to current date
  const now = new Date();
  const defaultStart = `${now.getFullYear()}0101`;
  const defaultEnd = formatDateToYYYYMMDD(now);

  const [startDate, setStartDate] = useState(defaultStart);
  const [endDate, setEndDate] = useState(defaultEnd);
  
  const [kpisByAgent, setKpisByAgent] = useState<Record<string, any>>({});
  const [loadingByAgent, setLoadingByAgent] = useState<Record<string, boolean>>({});
  const [lastUpdatedByAgent, setLastUpdatedByAgent] = useState<Record<string, string | null>>({});
  const [cooldowns, setCooldowns] = useState<Record<string, number>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<any>(null);
  const { activeConnection } = useConnections();
  // M5: single source of truth for connected state (never desynced by secondary-connector events)
  const isConnectorConnected = Boolean(activeConnection && activeConnection.status === 'connected');
  const lastActiveConnKeyRef = useRef<string>('');
  const lastPassiveFetchKeyRef = useRef<string>('');
  // M6: sequence & active-period guards so a slow response from a previous period never overwrites the new one
  const latestPeriodRef = useRef<string>(`${defaultStart}_${defaultEnd}`);
  const latestRequestSeqByAgentRef = useRef<Record<string, number>>({});
  // True once the user manually edits Début/Fin; before that, initial passive load syncs inputs to the snapshot's real period
  const hasUserEditedDatesRef = useRef<boolean>(false);
  // Incrémenté quand les cartes sont vidées : relance la lecture passive même si
  // « déconnecté » puis « connecté » arrivent dans le même rendu
  const [passiveReloadToken, setPassiveReloadToken] = useState<number>(0);

  useEffect(() => {
    if (activeConnection && activeConnection.status === 'connected') {
      const connKey = `${activeConnection.id}_${activeConnection.connector_type || 'tralis'}_${activeConnection.client_id || 'DEMO'}`;
      if (lastActiveConnKeyRef.current !== connKey) {
        lastActiveConnKeyRef.current = connKey;
        // Roles come from the VMIND user only: no admin role is ever assumed
        setCurrentUser((prev: any) => ({
          ...(prev || {}),
          client_id: activeConnection.client_id || 'DEMO',
          roles: prev?.roles || []
        }));
        setKpisByAgent({});
        setLastUpdatedByAgent({});
        hasUserEditedDatesRef.current = false;
        // Cartes vidées : la prochaine lecture passive doit relire la base
        lastPassiveFetchKeyRef.current = '';
        setPassiveReloadToken(t => t + 1);
      }
    } else {
      if (lastActiveConnKeyRef.current !== 'disconnected') {
        lastActiveConnKeyRef.current = 'disconnected';
        setKpisByAgent({});
        setLastUpdatedByAgent({});
        // Cartes vidées : à la reconnexion, la lecture passive relira la base
        lastPassiveFetchKeyRef.current = '';
        setPassiveReloadToken(t => t + 1);
      }
    }
  }, [activeConnection?.id, activeConnection?.status, activeConnection?.client_id, activeConnection?.connector_type]);

  useEffect(() => {
    const loadCurrentUser = async () => {
      if (typeof window !== 'undefined' && (window.location.pathname === '/login' || window.location.pathname.startsWith('/login') || window.location.pathname.startsWith('/reset-password'))) {
        return;
      }
      try {
        const baseUrl = process.env.NEXT_PUBLIC_API_URL || '';
        const meRes = await fetch(`${baseUrl}/api/auth/vmind/me`, { credentials: 'include' }).catch(() => null);
        const me = meRes?.ok ? await meRes.json() : null;
        if (me?.user) {
          const rawRoles = me.user.roles ?? me.user.role;
          setCurrentUser((prev: any) => ({
            ...(prev || {}),
            username: me.user.username || prev?.username || '',
            client_id: prev?.client_id || me.user.client_id || 'LOCAL',
            roles: Array.isArray(rawRoles) ? rawRoles : rawRoles ? [rawRoles] : []
          }));
        }
      } catch {
        // Silent: auth state managed by login flow
      }
    };
    loadCurrentUser();

    // M5: mcp-session-updated only resets cached cards / reloads passive state; never overrides activeConnection status
    const handleMcpUpdate = (event?: any) => {
      const sessionDetail = event?.detail;
      const user = sessionDetail?.user || (sessionDetail && typeof sessionDetail === 'object' && sessionDetail.connected !== false ? sessionDetail : null);
      if (user && typeof user === 'object') {
        setCurrentUser((prev: any) => ({ ...(prev || {}), ...user }));
      }
      setKpisByAgent({});
      setLastUpdatedByAgent({});
      lastPassiveFetchKeyRef.current = '';
      setPassiveReloadToken(t => t + 1);
      setError(null);
      if (!sessionDetail || sessionDetail.connected === false) {
        setLoadingByAgent({});
      }
    };
    window.addEventListener('mcp-session-updated', handleMcpUpdate);
    return () => window.removeEventListener('mcp-session-updated', handleMcpUpdate);
  }, []);

  const updateGlobalDates = (start: string, end: string) => {
    hasUserEditedDatesRef.current = true;
    latestPeriodRef.current = `${start}_${end}`;
    setError(null);
    setStartDate(start);
    setEndDate(end);
  };

  const clearError = () => setError(null);
  const clearNotice = () => setNotice(null);


  const fetchKpis = async (agentId: string, force = false, targetTool?: string, horizon?: string) => {
    if (!currentUser) return;
    if (typeof window !== 'undefined' && (window.location.pathname === '/login' || window.location.pathname.startsWith('/login') || window.location.pathname.startsWith('/reset-password'))) return;

    const agentKey = (agentId || 'vdata').toLowerCase();
    const allowedAgentUpper = agentKey.toUpperCase();

    if (!isConnectorConnected) {
      console.log(`[KPI CONTEXT] Connecteur ERP déconnecté — requête KPI évitée.`);
      setLoadingByAgent(prev => ({ ...prev, [agentKey]: false }));
      return;
    }

    const cooldownKey = targetTool ? `${allowedAgentUpper}_${targetTool}` : `${allowedAgentUpper}_ALL`;
    const reqPeriod = `${startDate}_${endDate}`;
    const reqSeq = (latestRequestSeqByAgentRef.current[agentKey] || 0) + 1;
    latestRequestSeqByAgentRef.current[agentKey] = reqSeq;

    // Compteur d'actualisation : décidé par le backend (KPI_REFRESH_COOLDOWN_MINUTES).
    // Pendant le compteur, le backend renvoie le dernier calcul enregistré avec _cooldown, sans appeler n8n.

    // Set loading state for this agent independently (never aborts other specialists)
    if (force) {
      setError(null);
      setLoadingByAgent(prev => ({ ...prev, [agentKey]: true }));
    }
    const refreshStartedAt = Date.now();
    try {
      const clientId = currentUser?.client_id || 'LOCAL';

      console.log(`[KPI CONTEXT] Fetching KPIs for ${allowedAgentUpper} (tenant: ${clientId}, force: ${force}, tool: ${targetTool || 'ALL'}, horizon: ${horizon || '1m'})`);
      const response = await fetchN8nKpis(
        {
          allowed_agents: allowedAgentUpper,
          client_id: activeConnection?.client_id || clientId,
          connection_id: activeConnection?.id,
          erp_type: activeConnection?.connector_type || 'tralis',
          startDate,
          endDate,
          target_tool: targetTool,
          forceRefresh: force,
          horizon: horizon || '1m'
        }
      );

      // Pendant le compteur du backend, la réponse vient de la base en moins d'une seconde :
      // le chargement « Actualisation... » reste visible au moins 1,5 s, comme une actualisation normale
      if (force && response?._cooldown) {
        const MIN_LOADING_MS = 1500;
        const elapsed = Date.now() - refreshStartedAt;
        if (elapsed < MIN_LOADING_MS) {
          await new Promise(resolve => setTimeout(resolve, MIN_LOADING_MS - elapsed));
        }
      }

      // M6: ignorer une réponse lente si une requête plus récente a été lancée ou si la période globale a changé
      if (latestRequestSeqByAgentRef.current[agentKey] !== reqSeq || latestPeriodRef.current !== reqPeriod) {
        console.log(`[KPI CONTEXT] Réponse obsolète ignorée pour ${allowedAgentUpper} (${reqPeriod} != ${latestPeriodRef.current})`);
        return;
      }

      // Efface toute erreur précédente (ex. dépassement temporaire > 366 j lors de la saisie des deux dates)
      setError(null);

      // Si l'utilisateur n'a pas encore modifié les dates, aligner les sélecteurs sur la période réelle du snapshot chargé
      let effectivePeriodMismatch = Boolean(response?._periodMismatch);
      if (
        !force &&
        !targetTool &&
        !hasUserEditedDatesRef.current &&
        response?._stored &&
        typeof response?._snapshotStartDate === 'string' &&
        typeof response?._snapshotEndDate === 'string' &&
        response._snapshotStartDate.length === 8 &&
        response._snapshotEndDate.length === 8
      ) {
        const snapStart = response._snapshotStartDate;
        const snapEnd = response._snapshotEndDate;
        if (snapStart !== startDate || snapEnd !== endDate) {
          latestPeriodRef.current = `${snapStart}_${snapEnd}`;
          lastPassiveFetchKeyRef.current = `${agentKey}_${snapStart}_${snapEnd}_${activeConnection?.connector_type || 'tralis'}_${activeConnection?.client_id || currentUser?.client_id || 'LOCAL'}`;
          setStartDate(snapStart);
          setEndDate(snapEnd);
        }
        effectivePeriodMismatch = false;
      }

      // Si le backend indique qu'aucune donnée n'est encore stockée en base (État 'En attente')
      if (response && response.stored === false) {
        setKpisByAgent(prev => ({
          ...prev,
          [agentKey]: { _stored: false, _inProgress: Boolean(response.inProgress) }
        }));
        setLoadingByAgent(prev => ({ ...prev, [agentKey]: false }));
        return;
      }

      // Si une date de snapshot est renvoyée depuis PostgreSQL
      if (response && response._updatedAt) {
        setLastUpdatedByAgent(prev => ({
          ...prev,
          [agentKey]: response._updatedAt
        }));
      }

      // Merge new data into cache (canonical lowercase key)
      setKpisByAgent(prev => {
        const existingAgentData = prev[agentKey] || {};
        let updatedAgentData: any;
        
        // If it's a specific tool refresh, nest it under the tool's name key
        if (targetTool) {
          let unwrapped = response;
          if (unwrapped && typeof unwrapped === 'object') {
            if (unwrapped[agentKey] && unwrapped[agentKey][targetTool]) {
              unwrapped = unwrapped[agentKey][targetTool];
            } else if (unwrapped[allowedAgentUpper] && unwrapped[allowedAgentUpper][targetTool]) {
              unwrapped = unwrapped[allowedAgentUpper][targetTool];
            } else if (unwrapped[targetTool]) {
              unwrapped = unwrapped[targetTool];
            }
          }
          updatedAgentData = {
            ...existingAgentData,
            [targetTool]: unwrapped,
            _stored: true
          };
        } else {
          // Full agent load: replace cleanly so stale keys or old mismatch flags never linger across periods
          const extractedData = response && typeof response === 'object' 
            ? (response[agentKey] || response[allowedAgentUpper] || response) 
            : response;

          updatedAgentData = {
            ...(typeof extractedData === 'object' && extractedData !== null ? extractedData : { data: extractedData }),
            _stored: true
          };
        }

        // Mode dégradé & écart de période : suit toujours la dernière réponse
        updatedAgentData._isDegraded = Boolean(response?._isDegraded);
        updatedAgentData._degradedWarning = response?._isDegraded ? response._degradedWarning : undefined;
        updatedAgentData._degradedReason = response?._isDegraded ? response._degradedReason : undefined;
        updatedAgentData._periodMismatch = effectivePeriodMismatch;
        updatedAgentData._snapshotStartDate = response?._snapshotStartDate || undefined;
        updatedAgentData._snapshotEndDate = response?._snapshotEndDate || undefined;

        return {
          ...prev,
          [agentKey]: updatedAgentData
        };
      });

      // Actualisation pendant le compteur du backend : aucune notification affichée.
      // L'utilisateur voit une actualisation normale ; « Dernière actualisation » garde l'heure réelle du calcul (_updatedAt).

      // Mémorise l'heure du dernier calcul réel (information seulement : le compteur est décidé par le backend)
      if (force && !response?._isDegraded && !response?._cooldown) {
        setCooldowns(prev => ({
          ...prev,
          [cooldownKey]: Date.now()
        }));
      }

    } catch (err: any) {
      if (latestRequestSeqByAgentRef.current[agentKey] !== reqSeq || latestPeriodRef.current !== reqPeriod) {
        return;
      }
      const errMsg = err?.message || "";
      // Interception silencieuse si le connecteur est déconnecté ou accès refusé (403)
      if (errMsg.includes("403") || errMsg.includes("401") || errMsg.includes("502") || errMsg.includes("Accès refusé") || errMsg.includes("tenant non autorisé") || errMsg.includes("Impossible de joindre") || errMsg.includes("Cannot POST")) {
        console.warn(`[KPI CONTEXT] Connecteur ERP non connecté ou accès refusé (403) — erreur masquée.`);
        setError(null);
      } else {
        console.error(`[KPI CONTEXT] Error fetching KPIs for ${allowedAgentUpper}:`, err);
        let msg = errMsg || "Impossible de charger les indicateurs.";
        if (msg.toLowerCase().includes("fetch failed") || msg.toLowerCase().includes("failed to fetch") || msg.toLowerCase().includes("econnrefused")) {
          msg = "Erreur de connexion. Le service d'analyse est temporairement inaccessible.";
        }
        setError(msg);
      }
    } finally {
      if (force && latestRequestSeqByAgentRef.current[agentKey] === reqSeq) {
        setLoadingByAgent(prev => ({ ...prev, [agentKey]: false }));
      }
    }
  };

  // Chargement passif depuis PostgreSQL lors du changement d'onglet spécialiste ou de date (NE LANCE JAMAIS n8n)
  useEffect(() => {
    if (!currentUser || !isConnectorConnected) return;
    if (typeof window !== 'undefined' && (window.location.pathname === '/login' || window.location.pathname.startsWith('/login') || window.location.pathname.startsWith('/reset-password'))) return;

    const currentAgent = activeAgentId || 'VDATA';
    const lowerAgent = currentAgent.toLowerCase();
    if (lowerAgent !== 'vdata' && lowerAgent !== 'vfin' && lowerAgent !== 'vsell' && lowerAgent !== 'vbuy' && lowerAgent !== 'vmove') return;

    // Interrogation de la base PostgreSQL en mode passif (force = false)
    const fetchKey = `${lowerAgent}_${startDate}_${endDate}_${activeConnection?.connector_type || 'tralis'}_${activeConnection?.client_id || currentUser?.client_id || 'LOCAL'}`;
    if (lastPassiveFetchKeyRef.current === fetchKey) return;
    lastPassiveFetchKeyRef.current = fetchKey;
    fetchKpis(lowerAgent, false);
  }, [startDate, endDate, activeAgentId, currentUser?.username, currentUser?.client_id, activeConnection?.client_id, activeConnection?.connector_type, isConnectorConnected, passiveReloadToken]);

  // Polling automatique si un calcul est en cours en tâche de fond pour l'agent actif
  const currentAgentForPoll = (activeAgentId || 'VDATA').toLowerCase();
  const isAgentInProgress = Boolean(kpisByAgent[currentAgentForPoll]?._inProgress);
  const isAgentStored = Boolean(kpisByAgent[currentAgentForPoll]?._stored);

  useEffect(() => {
    if (!isConnectorConnected || !isAgentInProgress || isAgentStored) return;

    let pollCount = 0;
    const pollTimer = setInterval(() => {
      pollCount++;
      if (pollCount > 10) {
        console.warn('[KPI CONTEXT] Max background polling reached for ' + currentAgentForPoll + '. Halting poll.');
        clearInterval(pollTimer);
        setKpisByAgent(prev => ({
          ...prev,
          [currentAgentForPoll]: { _stored: false, _inProgress: false }
        }));
        return;
      }
      console.log('[KPI CONTEXT] Polling backend (' + pollCount + '/10) for ' + currentAgentForPoll + '...');
      fetchKpis(currentAgentForPoll, false);
    }, 4000);

    return () => clearInterval(pollTimer);
  }, [currentAgentForPoll, isConnectorConnected, isAgentInProgress, isAgentStored]);

  return (
    <KpiCacheContext.Provider
      value={{
        startDate,
        endDate,
        updateGlobalDates,
        kpisByAgent,
        loadingByAgent,
        lastUpdatedByAgent,
        cooldowns,
        fetchKpis,
        error,
        clearError,
        notice,
        clearNotice,
        activeAgentId,
        setActiveAgentId,
        clientId: activeConnection?.client_id || currentUser?.client_id || 'LOCAL',
        isConnectorConnected
      }}
    >
      {children}
    </KpiCacheContext.Provider>
  );
};

export const useKpis = () => {
  const context = useContext(KpiCacheContext);
  if (!context) {
    throw new Error('useKpis must be used within a KpiCacheProvider');
  }
  return context;
};
