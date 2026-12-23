import type { ReactElement } from "react";
import { Button, Tooltip } from "react-bootstrap";
import OverlayTrigger from "react-bootstrap/OverlayTrigger";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faPhone } from "@fortawesome/free-solid-svg-icons";
import { IconMap } from "@app/services/IconMap";
import {
  formatCallDuration,
  getCallDirectionLabel,
  getCallStatusMeta,
} from "@app/services/WebRtc/callDisplayHelpers";
import type { Evento, Seguimiento } from "../domain/types";
import { getEventoCumplidoState } from "../utils/cumplido";

interface SeguimientoCardProps {
  seguimiento: Seguimiento;
  parseEventos: (eventos: string | Evento[]) => Evento[];
  renderTooltip: (evento: Evento, idx?: number) => ReactElement;
  onAudio?: (seguimiento: Seguimiento) => void;
  onVerMas: (seguimiento: Seguimiento) => void;
}

export function SeguimientoCard({
  seguimiento,
  parseEventos,
  renderTooltip,
  onVerMas,
}: SeguimientoCardProps) {
  const llamadas = Array.isArray(seguimiento.llamadas) ? seguimiento.llamadas : [];
  return (
    <div
      style={{
        background: "#fff",
        borderRadius: 12,
        padding: 20,
        boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
        minWidth: 250,
        position: "relative",
        marginLeft: 24,
        border: "1px solid #e0e0e0",
      }}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 8,
          marginBottom: 8,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div
            style={{
              fontWeight: "bold",
              color: "#1565c0",
              fontSize: 16,
            }}
          >
            {seguimiento.usuario}
          </div>
          <span style={{ fontSize: 13, color: "#adb5bd", fontWeight: 400 }}>
            #{seguimiento.id}
          </span>
        </div>

        <div
          style={{
            display: "flex",
            gap: 12,
            marginLeft: 16,
          }}
        >
          {seguimiento.eventos &&
            parseEventos(seguimiento.eventos).map((evento, idx) => {
              const cumplidoState = getEventoCumplidoState(evento.cumplido);

              return (
                <OverlayTrigger
                  key={idx}
                  placement="top"
                  overlay={renderTooltip(evento, idx)}
                >
                  <span
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                    }}
                  >
                    <span
                      style={{
                        color: evento.color,
                        fontSize: 20,
                        cursor: "pointer",
                        opacity: cumplidoState === "done" ? 0.5 : 1,
                        marginLeft: 4,
                      }}
                    >
                      <FontAwesomeIcon
                        icon={IconMap[evento.icono || "home"]}
                        color={evento.color}
                      />
                    </span>
                  </span>
                </OverlayTrigger>
              );
            })}
        </div>
      </div>

      <div
        style={{
          fontSize: 13,
          color: "#666",
          marginBottom: 8,
        }}
      >
        {seguimiento.fecha} {seguimiento.hora}
      </div>

      <div
        style={{
          margin: "12px 0",
          color: "#333",
          lineHeight: 1.5,
        }}
      >
        {seguimiento.texto.length > 80
          ? seguimiento.texto.slice(0, 80) + "..."
          : seguimiento.texto}
      </div>

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
        <Button
          size="sm"
          variant="primary"
          onClick={() => onVerMas(seguimiento)}
          style={{ borderRadius: 6 }}
        >
          Ver más
        </Button>

        {llamadas.length > 0 && (
          <div
            style={{
              display: "flex",
              alignItems: "center",
              flexWrap: "wrap",
              gap: 6,
            }}
            title="Llamadas relacionadas (ver detalle en Ver más)"
          >
            {llamadas.map((llamada, idx) => {
              const statusMeta = getCallStatusMeta(llamada.status);
              const iconColor = llamada.hasRecording ? "#2e7d32" : statusMeta.color;
              const tooltipId = `llamada-tooltip-${seguimiento.id}-${llamada.id || idx}`;

              return (
                <OverlayTrigger
                  key={llamada.id || llamada.callSid || idx}
                  placement="top"
                  overlay={
                    <Tooltip id={tooltipId}>
                      <div>
                        <strong>
                          Llamada {idx + 1} ({getCallDirectionLabel(llamada.direction)})
                        </strong>
                      </div>
                      <div>Estado: {statusMeta.label}</div>
                      <div>Duración: {formatCallDuration(llamada.durationSec)}</div>
                      {llamada.toNumber && <div>Destino: {llamada.toNumber}</div>}
                      <div style={{ opacity: 0.9 }}>
                        {llamada.hasRecording
                          ? "Con grabación · clic para ver en detalle"
                          : "Sin grabación · clic para ver detalle"}
                      </div>
                    </Tooltip>
                  }
                >
                  <button
                    type="button"
                    onClick={() => onVerMas(seguimiento)}
                    aria-label={`Ver llamada ${idx + 1}`}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      justifyContent: "center",
                      width: 28,
                      height: 28,
                      borderRadius: "50%",
                      border: `1px solid ${iconColor}`,
                      background: llamada.hasRecording ? "rgba(46, 125, 50, 0.08)" : "#f8f9fa",
                      color: iconColor,
                      cursor: "pointer",
                      padding: 0,
                    }}
                  >
                    <FontAwesomeIcon icon={faPhone} size="xs" />
                  </button>
                </OverlayTrigger>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
