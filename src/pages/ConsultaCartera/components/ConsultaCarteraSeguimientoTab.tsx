import React, { useCallback, useEffect, useState } from "react";
import { toast } from "react-toastify";
import {
  TimelineSeguimientos,
  type Seguimiento,
  type NuevoSeguimientoResult,
} from "@app/modules/maestros/tipos-eventos/TimelineSeguimientos";
import {
  useGestionLlamadaService,
  type PendingOrphanCall,
} from "@app/services/GestionLlamadaService";

interface ConsultaCarteraSeguimientoTabProps {
  seguimientos: Seguimiento[];
  onNuevoSeguimiento: (
    seguimiento: Omit<Seguimiento, "id" | "usuario" | "fecha" | "hora">
  ) => Promise<NuevoSeguimientoResult>;
  onBuscar?: () => Promise<unknown> | void;
  isSeguimientoDraftOpen: boolean;
  onSeguimientoDraftOpenChange: (open: boolean) => void;
  seguimientoDraftStorageKey?: string;
  canSaveSeguimiento: boolean;
  saveSeguimientoBlockedReason: string;
  currentUserId: number;
  selectedCliente: string;
  selectedFactura: string;
  selectedCuenta: string;
  montoEventoSugerido?: number;
  activeGestionSession?: {
    idGestionSession: number;
    sessionRef: string;
  } | null;
  gestionOperativaActiva?: boolean;
}

const formatDurationShort = (sec?: number | null) => {
  const total = Math.max(0, Math.round(sec ?? 0));
  const mins = Math.floor(total / 60);
  const rem = total % 60;
  return `${mins}:${rem.toString().padStart(2, "0")}`;
};

const formatPendingDateTime = (iso?: string | null) => {
  if (!iso) return "";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleTimeString("es-CO", {
    hour: "2-digit",
    minute: "2-digit",
  });
};

export function ConsultaCarteraSeguimientoTab({
  seguimientos,
  onNuevoSeguimiento,
  onBuscar,
  isSeguimientoDraftOpen,
  onSeguimientoDraftOpenChange,
  seguimientoDraftStorageKey,
  canSaveSeguimiento,
  saveSeguimientoBlockedReason,
  currentUserId,
  selectedCliente,
  selectedFactura,
  selectedCuenta,
  montoEventoSugerido,
  activeGestionSession,
  gestionOperativaActiva,
}: ConsultaCarteraSeguimientoTabProps) {
  const { listarLlamadasPendientes, adjuntarLlamadaASesion, loadingPendientes } =
    useGestionLlamadaService();
  const [pendingCalls, setPendingCalls] = useState<PendingOrphanCall[]>([]);
  const [attachingId, setAttachingId] = useState<number | null>(null);

  const canAttachPending = Boolean(
    (gestionOperativaActiva || isSeguimientoDraftOpen) &&
    activeGestionSession?.idGestionSession
  );

  const loadPendingCalls = useCallback(async () => {
    if (!canAttachPending) {
      setPendingCalls([]);
      return;
    }
    const resp = await listarLlamadasPendientes(selectedCliente || undefined);
    if (resp?.success && Array.isArray(resp.data)) {
      setPendingCalls(resp.data);
    }
  }, [canAttachPending, listarLlamadasPendientes, selectedCliente]);

  useEffect(() => {
    void loadPendingCalls();
  }, [loadPendingCalls]);

  const handleAttachCall = async (call: PendingOrphanCall) => {
    if (!activeGestionSession?.idGestionSession) return;
    setAttachingId(call.id);
    try {
      const resp = await adjuntarLlamadaASesion(call.id, {
        idGestionSession: activeGestionSession.idGestionSession,
        sessionRef: activeGestionSession.sessionRef,
      });
      if (resp?.success && resp.data?.attached) {
        setPendingCalls((prev) => prev.filter((item) => item.id !== call.id));
        toast.success("Llamada adjuntada a la sesión actual.");
      } else {
        toast.error(resp?.message || "No se pudo adjuntar la llamada.");
      }
    } finally {
      setAttachingId(null);
    }
  };

  return (
    <>
      {canAttachPending && pendingCalls.length > 0 && (
        <div className="border rounded bg-light px-3 py-2 mb-3">
          <div className="d-flex align-items-center justify-content-between mb-2">
            <div className="small font-weight-bold text-dark">
              <i className="fas fa-phone-alt text-primary mr-2" />
              Llamadas recientes sin seguimiento ({pendingCalls.length})
            </div>
            <button
              type="button"
              className="btn btn-xs btn-outline-secondary"
              onClick={() => void loadPendingCalls()}
              disabled={loadingPendientes}
              title="Actualizar llamadas pendientes"
            >
              <i
                className={`fas fa-sync-alt ${loadingPendientes ? "fa-spin" : ""}`}
              />
            </button>
          </div>
          <div style={{ maxHeight: 150, overflowY: "auto" }}>
            {pendingCalls.map((call) => {
              const isInbound =
                (call.direction || "").toLowerCase().includes("inbound") ||
                (call.direction || "").toLowerCase().includes("incoming");
              const phone = isInbound
                ? call.fromNumber || call.toNumber || "Sin número"
                : call.toNumber || call.fromNumber || "Sin número";
              return (
                <div
                  key={call.id}
                  className="d-flex align-items-center justify-content-between py-1 border-top small"
                >
                  <div className="d-flex align-items-center flex-wrap" style={{ gap: 8 }}>
                    <span className="text-muted">
                      {formatPendingDateTime(call.startedAt)}
                    </span>
                    <span className="font-weight-bold">
                      {isInbound ? "Entrante" : "Saliente"}
                    </span>
                    <span>{phone}</span>
                    <span className="text-muted">
                      ({formatDurationShort(call.durationSec)})
                    </span>
                    {call.cliente && (
                      <span className="text-muted">· Cliente {call.cliente}</span>
                    )}
                  </div>
                  <button
                    type="button"
                    className="btn btn-xs btn-outline-primary"
                    disabled={attachingId === call.id}
                    onClick={() => void handleAttachCall(call)}
                    title="Adjuntar llamada a esta gestión"
                  >
                    <i className="fas fa-link mr-1" />
                    {attachingId === call.id ? "Adjuntando..." : "Adjuntar"}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      <TimelineSeguimientos
        seguimientos={seguimientos}
        onNuevoSeguimiento={onNuevoSeguimiento}
        onBuscar={onBuscar}
        nuevoAbiertoControlado={isSeguimientoDraftOpen}
        onNuevoAbiertoChange={onSeguimientoDraftOpenChange}
        draftStorageKey={seguimientoDraftStorageKey}
        ocultarBotonNuevo
        disableGuardarSeguimiento={!canSaveSeguimiento}
        disableGuardarSeguimientoReason={saveSeguimientoBlockedReason}
        contextoEvento={{
          idUsuario: currentUserId,
          cliente: selectedCliente,
          factura: selectedFactura,
          cuenta: selectedCuenta,
        }}
        montoSugeridoEvento={montoEventoSugerido}
      />
    </>
  );
}
