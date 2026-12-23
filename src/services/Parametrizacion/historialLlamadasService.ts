import { useCallback } from "react";
import { useApi } from "@app/hooks/useApi";
import type {
  AsociarLlamadaPayload,
  HistorialLlamadaAsesor,
  HistorialLlamadaGestionSugerida,
  HistorialLlamadaSugerenciasResponse,
  HistorialLlamadasFilter,
  HistorialLlamadasPagedResponse,
} from "./historialLlamadasTypes";

export function useHistorialLlamadasService() {
  const { loading, error, request } = useApi<any>("/api/v1/parametrizacion/historial-llamadas", {
    timeout: 20000,
    retries: 0,
  });

  const listarHistorial = useCallback(
    async (filter: HistorialLlamadasFilter) => {
      const params: Record<string, string | number | boolean> = {
        page: filter.page,
        pageSize: filter.pageSize,
      };

      if (filter.fromDate) params.fromDate = filter.fromDate;
      if (filter.toDate) params.toDate = filter.toDate;
      if (filter.userId !== "" && filter.userId !== undefined) params.userId = filter.userId;
      if (filter.direction) params.direction = filter.direction;
      if (filter.status) params.status = filter.status;
      if (filter.linkState) params.linkState = filter.linkState;
      if (filter.onlyWithRecording) params.onlyWithRecording = true;
      if (filter.search?.trim()) params.search = filter.search.trim();

      return (await request({
        method: "GET",
        url: "",
        params,
      })) as {
        success: boolean;
        message: string;
        data: HistorialLlamadasPagedResponse;
      } | null;
    },
    [request]
  );

  const listarAsesores = useCallback(async () => {
    return (await request({
      method: "GET",
      url: "/asesores",
    })) as {
      success: boolean;
      message: string;
      data: HistorialLlamadaAsesor[];
    } | null;
  }, [request]);

  const obtenerSugerencias = useCallback(
    async (callId: number) => {
      return (await request({
        method: "GET",
        url: `/${callId}/sugerencias`,
      })) as {
        success: boolean;
        message: string;
        data: HistorialLlamadaSugerenciasResponse;
      } | null;
    },
    [request]
  );

  const buscarGestiones = useCallback(
    async (search: string) => {
      return (await request({
        method: "GET",
        url: "/buscar-gestiones",
        params: { search },
      })) as {
        success: boolean;
        message: string;
        data: HistorialLlamadaGestionSugerida[];
      } | null;
    },
    [request]
  );

  const asociarLlamada = useCallback(
    async (callId: number, payload: AsociarLlamadaPayload) => {
      return (await request({
        method: "POST",
        url: `/${callId}/asociar`,
        data: payload,
      })) as {
        success: boolean;
        message: string;
        data: { id: number; associated: boolean };
      } | null;
    },
    [request]
  );

  return {
    loading,
    error,
    listarHistorial,
    listarAsesores,
    obtenerSugerencias,
    buscarGestiones,
    asociarLlamada,
  };
}
