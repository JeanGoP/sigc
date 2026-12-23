import { useCallback } from "react";
import { useApi } from "@app/hooks/useApi";
import { ApiResponse } from "@app/models/apiResponse";

export type GestionLlamadaEventType = "start" | "status" | "end";

export interface GestionLlamadaEventRequest {
  idGestionSession?: number;
  sessionRef?: string;
  callSid: string;
  eventType: GestionLlamadaEventType;
  direction?: string | null;
  status?: string | null;
  finalStatus?: string | null;
  startedAt?: string | null;
  endedAt?: string | null;
  durationSec?: number | null;
  costFinal?: number | null;
  currency?: string | null;
  recordingSid?: string | null;
  fromNumber?: string | null;
  toNumber?: string | null;
  cliente?: string | null;
  numefac?: string | null;
  cuenta?: string | null;
  source?: string;
}

export interface PendingOrphanCall {
  id: number;
  callSid: string;
  direction: string;
  finalStatus: string;
  durationSec?: number | null;
  startedAt?: string | null;
  fromNumber?: string | null;
  toNumber?: string | null;
  cliente?: string | null;
  numefac?: string | null;
  hasRecording: boolean;
}

export interface GestionLlamadaEventOperation {
  outcomeCode?: string;
  id?: number;
  idGestionSession?: number | null;
  sessionRef?: string | null;
  idGestion?: number | null;
  callSid?: string;
  direction?: string | null;
  status?: string | null;
  startedAt?: string | null;
  endedAt?: string | null;
  durationSec?: number | null;
  syncStatus?: string | null;
}

export function useGestionLlamadaService() {
  const eventApi = useApi<GestionLlamadaEventOperation>("/api/v1/gestion-llamada/event", {
    retries: 2,
    retryDelay: 500,
    timeout: 10000,
  });
  const baseApi = useApi<any>("/api/v1/gestion-llamada", {
    retries: 0,
    timeout: 10000,
  });
  const eventRequest = eventApi.request;
  const baseRequest = baseApi.request;

  const registrarEventoLlamada = useCallback(
    async (
      request: GestionLlamadaEventRequest
    ): Promise<ApiResponse<GestionLlamadaEventOperation> | null> => {
      return await eventRequest({
        method: "POST",
        data: request,
      });
    },
    [eventRequest]
  );

  const listarLlamadasPendientes = useCallback(
    async (cliente?: string): Promise<ApiResponse<PendingOrphanCall[]> | null> => {
      return await baseRequest({
        method: "GET",
        url: "/pendientes",
        params: cliente ? { cliente } : undefined,
      });
    },
    [baseRequest]
  );

  const adjuntarLlamadaASesion = useCallback(
    async (
      callId: number,
      payload: { idGestionSession?: number; sessionRef?: string }
    ): Promise<ApiResponse<{ callId: number; attached: boolean }> | null> => {
      return await baseRequest({
        method: "POST",
        url: `/${callId}/adjuntar-sesion`,
        data: payload,
      });
    },
    [baseRequest]
  );

  return {
    registrarEventoLlamada,
    listarLlamadasPendientes,
    adjuntarLlamadaASesion,
    loadingRegistrarEventoLlamada: eventApi.loading,
    loadingPendientes: baseApi.loading,
    errorRegistrarEventoLlamada: eventApi.error,
  };
}
