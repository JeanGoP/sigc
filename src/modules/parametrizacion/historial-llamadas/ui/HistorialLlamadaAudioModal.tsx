import React from "react";
import { Button, Col, Container, Modal, Row } from "react-bootstrap";
import type { HistorialLlamadaItem } from "@app/services/Parametrizacion/historialLlamadasTypes";
import { ProtectedRecordingPlayer } from "@app/components/Asterisk/ProtectedRecordingPlayer";
import {
  formatCallDateTime,
  formatCallDuration,
  getCallDirectionLabel,
  getCallStatusMeta,
} from "@app/services/WebRtc/callDisplayHelpers";

interface HistorialLlamadaAudioModalProps {
  call: HistorialLlamadaItem | null;
  puedeIrAGestion: boolean;
  onIrAGestion: (item: HistorialLlamadaItem) => void;
  onHide: () => void;
}

export const HistorialLlamadaAudioModal: React.FC<HistorialLlamadaAudioModalProps> = ({
  call,
  puedeIrAGestion,
  onIrAGestion,
  onHide,
}) => {
  const statusMeta = getCallStatusMeta(call?.status);

  return (
    <Modal show={Boolean(call)} onHide={onHide} centered>
      <Modal.Header closeButton {...({} as any)}>
        <Modal.Title>Grabación de llamada</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {call && (
          <Container fluid className="px-0">
            <Row className="mb-2">
              <Col>
                <strong>Fecha:</strong> {formatCallDateTime(call.startedAt)}
              </Col>
            </Row>
            <Row className="mb-2">
              <Col>
                <strong>Asesor:</strong> {call.asesorNombre || call.asesorUsername || "-"}
              </Col>
            </Row>
            <Row className="mb-2">
              <Col>
                <strong>Detalle:</strong> {getCallDirectionLabel(call.direction)} ·{" "}
                <span style={{ color: statusMeta.color, fontWeight: 500 }}>
                  {statusMeta.label}
                </span>{" "}
                · {formatCallDuration(call.durationSec)}
              </Col>
            </Row>
            <Row className="mb-2">
              <Col>
                <strong>Números:</strong> {call.fromNumber || "-"} → {call.toNumber || "-"}
              </Col>
            </Row>
            <Row className="mb-3">
              <Col>
                <strong>Seguimiento:</strong>{" "}
                {call.isLinkedToGestion
                  ? `#${call.idGestion}${call.cliente ? ` · Cliente ${call.cliente}` : ""}${call.numefac ? ` · Factura ${call.numefac}` : ""}`
                  : "Sin gestión asociada"}
              </Col>
            </Row>

            {call.recordingSid ? (
              <ProtectedRecordingPlayer recordingSid={call.recordingSid} autoPlay />
            ) : (
              <div className="text-muted small">Esta llamada no tiene grabación asociada.</div>
            )}
          </Container>
        )}
      </Modal.Body>
      <Modal.Footer>
        {call && puedeIrAGestion && call.isLinkedToGestion && call.cliente && call.numefac && (
          <Button variant="outline-primary" onClick={() => onIrAGestion(call)}>
            Ir a gestión
          </Button>
        )}
        <Button variant="secondary" onClick={onHide}>
          Cerrar
        </Button>
      </Modal.Footer>
    </Modal>
  );
};

export default HistorialLlamadaAudioModal;
