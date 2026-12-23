import React from "react";
import { Modal, Button, ListGroup, Container, Row, Col } from "react-bootstrap";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faTimes, faCheck, faTrash, faVolumeUp, faLock } from "@fortawesome/free-solid-svg-icons";
import {
  getEventoCumplidoLabel,
  getEventoCumplidoState,
} from "../utils/cumplido";
import { useApi } from "@app/hooks/useApi";
import { useAppSelector } from "@app/store/store";
import { can } from "@app/utils/security";
import type { LlamadaSeguimiento } from "../domain/types";
import { ProtectedRecordingPlayer } from "@app/components/Asterisk/ProtectedRecordingPlayer";
import {
  formatCallDateTime,
  formatCallDuration,
  getCallDirectionLabel,
  getCallStatusMeta,
} from "@app/services/WebRtc/callDisplayHelpers";

interface Props {
  showModal: boolean;
  handleClose: () => void;
  seguimientoActivo: any;
  parseEventos: (eventosRaw: string | any[]) => any[];
  IconMap: any;
  StringToMoney: (val: number) => string;
}

const ModalSeguimientoDetalle: React.FC<Props> = ({
  showModal,
  handleClose,
  seguimientoActivo,
  parseEventos,
  // iconosEventos,
  IconMap,
  StringToMoney,
}) => {
  interface GestionAdjunto {
    id: number;
    idGestion: number;
    fileName: string;
    contentType: string;
    sizeBytes: number;
    s3Folder: string;
    s3Key: string;
    publicUrl: string;
    createdAt: string;
    createdBy: number;
    deleted: boolean;
    deletedAt?: string | null;
    deletedBy?: number | null;
    deleteReason?: string | null;
  }

  const permissions = useAppSelector((state) => state.security.permissions);
  const canDeleteAdjuntos = can(permissions, "seguimiento_adjuntos.delete");
  const canListenRecordings = can(permissions, "historial_llamadas.listen");
  const [adjuntos, setAdjuntos] = React.useState<GestionAdjunto[]>([]);
  const [activeRecordingCallId, setActiveRecordingCallId] = React.useState<number | null>(null);
  const { loading: loadingAdjuntos, request: requestAdjuntos } = useApi<GestionAdjunto[]>(
    "/api/v1",
    {
      timeout: 15000,
      retries: 0,
    }
  );
  const { request: requestDeleteAdjunto } = useApi<object>("/api/v1", {
    timeout: 15000,
    retries: 0,
  });

  const idGestion = Number(seguimientoActivo?.id ?? 0);

  const loadAdjuntos = React.useCallback(async () => {
    if (!idGestion || !showModal) {
      return;
    }

    const res = await requestAdjuntos({
      method: "GET",
      url: "/ObtenerAdjuntosGestion",
      params: { idGestion, includeDeleted: false },
    });

    if (res?.success && Array.isArray(res.data)) {
      setAdjuntos(res.data);
    } else {
      setAdjuntos([]);
    }
  }, [idGestion, requestAdjuntos, showModal]);

  React.useEffect(() => {
    void loadAdjuntos();
  }, [loadAdjuntos]);

  React.useEffect(() => {
    if (!showModal) {
      setActiveRecordingCallId(null);
    }
  }, [showModal, idGestion]);

  const llamadas: LlamadaSeguimiento[] = Array.isArray(seguimientoActivo?.llamadas)
    ? seguimientoActivo.llamadas
    : [];

  const handleDeleteAdjunto = async (adjuntoId: number) => {
    if (!adjuntoId || !canDeleteAdjuntos) {
      return;
    }

    const res = await requestDeleteAdjunto({
      method: "DELETE",
      url: "/EliminarAdjuntoGestion",
      params: { id: adjuntoId },
    });

    if (res?.success) {
      await loadAdjuntos();
    }
  };

  return (
    <Modal show={showModal} onHide={handleClose} size="lg" centered>
      <Modal.Header closeButton={true} {...({} as any)}>
        <Modal.Title>Detalle del Seguimiento</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {seguimientoActivo && (
          <Container>
            <Row className="mb-3">
              <Col>
                <strong>Usuario:</strong> {seguimientoActivo.usuario}
              </Col>
            </Row>
            <Row className="mb-3">
              <Col>
                <strong>Fecha y hora:</strong> {seguimientoActivo.fecha}{" "}
                {seguimientoActivo.hora}
              </Col>
            </Row>
            <Row className="mb-3">
              <Col>
                <strong>Detalle:</strong>
                <p className="mt-2" style={{ lineHeight: 1.5 }}>
                  {seguimientoActivo.detalle}
                </p>
              </Col>
            </Row>

            <Row className="mb-3">
              <Col>
                <strong>Llamadas:</strong>

                <div
                  style={{
                    marginTop: 8,
                    maxHeight: 240,
                    overflowY: "auto",
                    border: "1px solid #dee2e6",
                    borderRadius: 4,
                  }}
                >
                  <ListGroup variant="flush">
                    {llamadas.length === 0 ? (
                      <ListGroup.Item style={{ color: "#6c757d" }}>
                        Sin llamadas asociadas
                      </ListGroup.Item>
                    ) : (
                      llamadas.map((llamada) => {
                        const statusMeta = getCallStatusMeta(llamada.status);
                        const isPlayingThis = activeRecordingCallId === llamada.id;
                        const showAsesor =
                          llamada.asesorNombre &&
                          String(llamada.asesorNombre).trim().toLowerCase() !==
                            String(seguimientoActivo.usuario ?? "").trim().toLowerCase();

                        return (
                          <ListGroup.Item key={llamada.id || llamada.callSid} className="py-2">
                            <div
                              className="d-flex align-items-center justify-content-between flex-wrap"
                              style={{ gap: 8 }}
                            >
                              <div>
                                <div style={{ fontSize: 14 }}>
                                  <strong>
                                    {getCallDirectionLabel(llamada.direction)}
                                    {llamada.toNumber ? ` · ${llamada.toNumber}` : ""}
                                  </strong>
                                  <span
                                    className="ml-2"
                                    style={{
                                      color: statusMeta.color,
                                      fontSize: 13,
                                      fontWeight: 500,
                                    }}
                                  >
                                    ({statusMeta.label})
                                  </span>
                                </div>
                                <div className="text-muted" style={{ fontSize: 12 }}>
                                  {formatCallDateTime(llamada.startedAt)} · Duración{" "}
                                  {formatCallDuration(llamada.durationSec)}
                                  {showAsesor ? ` · ${llamada.asesorNombre}` : ""}
                                </div>
                              </div>

                              <div>
                                {llamada.hasRecording && llamada.recordingSid ? (
                                  canListenRecordings ? (
                                    <Button
                                      size="sm"
                                      variant={isPlayingThis ? "secondary" : "outline-secondary"}
                                      onClick={() =>
                                        setActiveRecordingCallId(isPlayingThis ? null : llamada.id)
                                      }
                                    >
                                      <FontAwesomeIcon icon={faVolumeUp} className="mr-1" />
                                      {isPlayingThis ? "Ocultar" : "Escuchar"}
                                    </Button>
                                  ) : (
                                    <span className="text-muted" style={{ fontSize: 12 }}>
                                      <FontAwesomeIcon icon={faLock} className="mr-1" />
                                      Sin permiso
                                    </span>
                                  )
                                ) : (
                                  <span className="text-muted" style={{ fontSize: 12 }}>
                                    Sin grabación
                                  </span>
                                )}
                              </div>
                            </div>

                            {isPlayingThis && llamada.recordingSid && canListenRecordings && (
                              <div className="mt-2 pt-2 border-top">
                                <ProtectedRecordingPlayer
                                  recordingSid={llamada.recordingSid}
                                  autoPlay
                                />
                              </div>
                            )}
                          </ListGroup.Item>
                        );
                      })
                    )}
                  </ListGroup>
                </div>
              </Col>
            </Row>

            <Row className="mb-3">
              <Col>
                <div className="d-flex align-items-center justify-content-between" style={{ gap: 8 }}>
                  <strong>Adjuntos:</strong>
                </div>

                <div
                  style={{
                    marginTop: 12,
                    maxHeight: 220,
                    overflowY: "auto",
                    paddingRight: 8,
                    border: "1px solid #dee2e6",
                    borderRadius: 4,
                    opacity: loadingAdjuntos ? 0.7 : 1,
                  }}
                >
                  <ListGroup variant="flush">
                    {adjuntos.length === 0 ? (
                      <ListGroup.Item style={{ color: "#6c757d" }}>
                        {loadingAdjuntos ? "Cargando adjuntos..." : "Sin adjuntos"}
                      </ListGroup.Item>
                    ) : (
                      adjuntos.map((adjunto) => (
                        <ListGroup.Item key={adjunto.id}>
                          <div className="d-flex align-items-center justify-content-between flex-wrap" style={{ gap: 8 }}>
                            <a
                              href={adjunto.publicUrl}
                              target="_blank"
                              rel="noreferrer"
                              style={{ textDecoration: "none" }}
                            >
                              {adjunto.fileName}
                            </a>
                            {canDeleteAdjuntos && (
                              <Button
                                size="sm"
                                variant="outline-danger"
                                onClick={() => void handleDeleteAdjunto(adjunto.id)}
                              >
                                <FontAwesomeIcon icon={faTrash} />
                              </Button>
                            )}
                          </div>
                        </ListGroup.Item>
                      ))
                    )}
                  </ListGroup>
                </div>
              </Col>
            </Row>

            <Row>
              <Col>
                <strong>Eventos programados:</strong>
                <div
                  style={{
                    marginTop: 12,
                    maxHeight: 250,
                    overflowY: "auto",
                    paddingRight: 8,
                    border: "1px solid #dee2e6",
                    borderRadius: 4,
                  }}
                >
                  <ListGroup variant="flush">
                    {seguimientoActivo.eventos &&
                      parseEventos(seguimientoActivo.eventos).map(
                        (evento, idx) => {
                          const cumplidoLabel = getEventoCumplidoLabel(
                            evento.cumplido
                          );
                          const cumplidoState = getEventoCumplidoState(
                            evento.cumplido
                          );
                          const esCompromisoPago =
                            typeof evento.valor === "number" &&
                            evento.valor > 0;

                          return (
                            <ListGroup.Item key={idx}>
                              <div className="d-flex align-items-center flex-wrap" style={{ fontWeight: "bold", gap: 8 }}>
                                <FontAwesomeIcon
                                  icon={IconMap[evento.icono || "home"]}
                                  color={evento.color}
                                  size="lg"
                                />
                                <span style={{ fontWeight: "bold", marginLeft: 10, marginRight: 10 } }>
                                  {' ('+evento.tipo+ ') ' || 'asdasd'}
                                </span>

                                {cumplidoLabel && (
                                  <span
                                    className="d-flex align-items-center ml-3"
                                    style={{
                                      gap: 4,
                                      color:
                                        cumplidoState === "done"
                                          ? "#388e3c"
                                          : cumplidoState === "pending"
                                            ? "#d32f2f"
                                            : "#495057",
                                    }}
                                  >
                                    {cumplidoState === "done" && (
                                      <FontAwesomeIcon icon={faCheck} />
                                    )}
                                    {cumplidoState === "pending" && (
                                      <FontAwesomeIcon icon={faTimes} />
                                    )}
                                    <span>
                                      {cumplidoLabel}
                                    </span>
                                  </span>
                                )}
                              </div>

                              <div className="ml-4 mt-1">
                                {evento.fecha && <div>Fecha: {evento.fecha}</div>}
                                {evento.hora && (
                                  <div>
                                    Hora:{" "}
                                    {evento.hora !== "00:00"
                                      ? evento.hora
                                      : "Sin hora"}
                                  </div>
                                )}
                                {typeof evento.valor === "number" && (
                                  <div>
                                    Valor: ${StringToMoney(evento.valor)}
                                  </div>
                                )}
                              </div>
                            </ListGroup.Item>
                          );
                        }
                      )}
                  </ListGroup>
                </div>
              </Col>
            </Row>
          </Container>
        )}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="secondary" onClick={handleClose}>
          Cerrar
        </Button>
      </Modal.Footer>
    </Modal>
  );
};

export default ModalSeguimientoDetalle;
