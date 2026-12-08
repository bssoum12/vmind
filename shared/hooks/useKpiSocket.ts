import { useEffect, useRef } from 'react';
import { io, Socket } from 'socket.io-client';

export interface KpiUpdateEvent {
  agentId: string;
  targetTool?: string;
  startDate: string;
  endDate: string;
  horizon?: string;
  erpType: string;
  status: 'completed' | 'degraded' | 'error' | 'recovered';
  updatedAt?: string;
  degradedReason?: string;
  error?: string;
  errorCode?: string;
  retryable?: boolean;
  needsReauth?: boolean;
  jobId?: string;
  timestamp?: number;
}

const SOCKET_URL = process.env.NEXT_PUBLIC_API_URL || '';

let sharedKpiSocket: Socket | null = null;
let kpiSubscribersCount = 0;
const updateListeners = new Set<(payload: KpiUpdateEvent) => void>();
const reconnectListeners = new Set<() => void>();
let hasConnectedOnce = false;

/**
 * Connects to the VMIND backend Socket.io server (authenticated via HttpOnly session cookie)
 * and listens for `kpi_update` events emitted to the user's own `user_${username}` room.
 */
export function useKpiSocket(
  enabled: boolean,
  onKpiUpdate?: (payload: KpiUpdateEvent) => void,
  onReconnect?: () => void
) {
  const updateCbRef = useRef(onKpiUpdate);
  const reconnectCbRef = useRef(onReconnect);

  useEffect(() => {
    updateCbRef.current = onKpiUpdate;
  }, [onKpiUpdate]);

  useEffect(() => {
    reconnectCbRef.current = onReconnect;
  }, [onReconnect]);

  useEffect(() => {
    if (!enabled) return;

    const uHandler = (payload: KpiUpdateEvent) => updateCbRef.current?.(payload);
    const rHandler = () => reconnectCbRef.current?.();
    updateListeners.add(uHandler);
    reconnectListeners.add(rHandler);

    kpiSubscribersCount++;
    if (!sharedKpiSocket) {
      sharedKpiSocket = io(SOCKET_URL, {
        withCredentials: true,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 5000,
      });

      sharedKpiSocket.on('connect', () => {
        if (hasConnectedOnce) {
          reconnectListeners.forEach((fn) => fn());
        }
        hasConnectedOnce = true;
      });

      sharedKpiSocket.on('kpi_update', (payload: KpiUpdateEvent) => {
        updateListeners.forEach((fn) => fn(payload));
      });
    }

    return () => {
      updateListeners.delete(uHandler);
      reconnectListeners.delete(rHandler);
      kpiSubscribersCount--;
      if (kpiSubscribersCount <= 0 && sharedKpiSocket) {
        sharedKpiSocket.disconnect();
        sharedKpiSocket = null;
        hasConnectedOnce = false;
        kpiSubscribersCount = 0;
      }
    };
  }, [enabled]);
}
