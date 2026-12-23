import React from "react";
import { Button, Form, ListGroup, Modal, Spinner, Tab, Tabs } from "react-bootstrap";
import { toast } from "react-toastify";
import { useHistorialLlamadasService } from "@app/services/Parametrizacion/historialLlamadasService";
import type {
  HistorialLlamadaGestionSugerida,
  HistorialLlamadaItem,
  HistorialLlamadaSugerenciasResponse,
} from "@app/services/Parametrizacion/historialLlamadasTypes";
import {
  formatCallDateTime,
  formatCallDuration,
  getCallDirectionLabel,
} from "@app/services/WebRtc/callDisplayHelpers";

interface HistorialLlamadaAsociarModalProps {
  call: HistorialLlamadaItem | null;
  onHide: () => void;
  onLinked: () => void;
}

export const HistorialLlamadaAsociarModal: React.FC<HistorialLlamadaAsociarModalProps> = ({
  call,
  onHide,
  onLinked,
}) => {
  const { obtenerSugerencias, buscarGestiones, asociarLlamada } = useHistorialLlamadasService();

  const [loadingSugerencias, setLoadingSugerencias] = React.useState(false);
  const [loadingSearch, setLoadingSearch] = React.useState(false);
  const [savingId, setSavingId] = React.useState<string | null>(null);
  const [sugerencias, setSugerencias] = React.useState<HistorialLlamadaSugerenciasResponse | null>(null);
  const [searchText, setSearchText] = React.useState("");
  const [searchResults, setSearchResults] = React.useState<HistorialLlamadaGestionSugerida[] | null>(null);

  React.useEffect(() => {
    if (!call) {
      setSugerencias(null);
      setSearchText("");
      setSearchResults(null);
      setSavingId(null);
      return;
    }

    let cancelled = false;
    const load = async () => {
      setLoadingSugerencias(true);
      const res = await obtenerSugerencias(call.id);
      if (!cancelled) {
        setLoadingSugerencias(false);
        if (res?.success && res.data) {
          setSugerencias(res.data);
        } else {
          setSugerencias(null);
        }
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [call, obtenerSugerencias]);

  const handleBuscar = async (e?: React.FormEvent, overrideTerm?: string) => {
    e?.preventDefault();
    const term = (overrideTerm ?? searchText).trim();
    if (!term) {
      setSearchResults(null);
      return;
    }

    setLoadingSearch(true);
    const res = await buscarGestiones(term);
    setLoadingSearch(false);
    if (res?.success && Array.isArray(res.data)) {
      setSearchResults(res.data);
    } else {
      setSearchResults([]);
    }
  };

  const handleAsociarGestion = async (idGestion: number) => {
    if (!call || savingId) return;
    setSavingId(`g-${idGestion}`);
    const res = await asociarLlamada(call.id, { idGestion });
    setSavingId(null);
    if (res?.success) {
      toast.success(res.message || `Llamada asociada al seguimiento #${idGestion}.`);
      onLinked();
      onHide();
    } else {
      toast.error(res?.message || "No fue posible asociar la llamada.");
    }
  };

  const handleAsociarSesion = async (idGestionSession: number) => {
    if (!call || savingId) return;
    setSavingId(`s-${idGestionSession}`);
    const res = await asociarLlamada(call.id, { idGestionSession });
    setSavingId(null);
    if (res?.success) {
      toast.success(res.message || `Llamada adjuntada a la gestión temporal.`);
      onLinked();
      onHide();
    } else {
      toast.error(res?.message || "No fue posible adjuntar la llamada.");
    }
  };

  const gestionesAMostrar = searchResults ?? sugerencias?.gestionesSugeridas ?? [];

  return (
    <Modal show={Boolean(call)} onHide={onHide} size="lg" centered>
      <Modal.Header closeButton {...({} as any)}>
        <Modal.Title>Asociar llamada a gestión</Modal.Title>
      </Modal.Header>
      <Modal.Body>
        {call && (
          <div>
            <div className="mb-3 small text-muted">
              <strong>Llamada:</strong> {getCallDirectionLabel(call.direction)} ·{" "}
              {formatCallDateTime(call.startedAt)} · {formatCallDuration(call.durationSec)} ·{" "}
              {call.fromNumber || "-"} → <strong>{call.toNumber || "-"}</strong> · Asesor:{" "}
              {call.asesorNombre || call.asesorUsername || "-"}
            </div>

            {sugerencias && sugerencias.posiblesClientes.length > 0 && (
              <div className="mb-3">
                <div className="small font-weight-bold mb-1">
                  Posibles clientes detectados por teléfono:
                </div>
                <div className="d-flex flex-wrap" style={{ gap: 6 }}>
                  {sugerencias.posiblesClientes.map((pc) => (
                    <Button
                      key={`${pc.cliente}-${pc.fuente}`}
                      size="sm"
                      variant="outline-secondary"
                      onClick={() => {
                        setSearchText(pc.cliente);
                        void handleBuscar(undefined, pc.cliente);
                      }}
                    >
                      {pc.cliente} · {pc.nombre} ({pc.fuente})
                    </Button>
                  ))}
                </div>
              </div>
            )}

            <Tabs defaultActiveKey="seguimiento" id="asociar-llamada-tabs">
              <Tab eventKey="seguimiento" title="A seguimiento guardado">
                <Form onSubmit={(e) => void handleBuscar(e)} className="mt-3 mb-2">
                  <div className="d-flex" style={{ gap: 8 }}>
                    <Form.Control
                      type="text"
                      placeholder="Buscar seguimiento por #ID, cédula cliente, factura o texto..."
                      value={searchText}
                      onChange={(e) => {
                        setSearchText(e.target.value);
                        if (!e.target.value.trim()) setSearchResults(null);
                      }}
                    />
                    <Button type="submit" variant="primary" disabled={loadingSearch}>
                      {loadingSearch ? "Buscando..." : "Buscar"}
                    </Button>
                  </div>
                </Form>

                <div style={{ maxHeight: 280, overflowY: "auto", border: "1px solid #dee2e6", borderRadius: 4 }}>
                  {loadingSugerencias && !searchResults ? (
                    <div className="text-center py-4 text-muted small">
                      <Spinner animation="border" size="sm" /> Buscando coincidencias...
                    </div>
                  ) : gestionesAMostrar.length === 0 ? (
                    <div className="text-center py-4 text-muted small">
                      No hay seguimientos sugeridos. Usa el buscador por cédula, factura o #ID.
                    </div>
                  ) : (
                    <ListGroup variant="flush">
                      {gestionesAMostrar.map((g) => (
                        <ListGroup.Item key={g.idGestion} className="py-2">
                          <div className="d-flex justify-content-between align-items-center" style={{ gap: 8 }}>
                            <div style={{ minWidth: 0 }}>
                              <div className="small">
                                <strong>#{g.idGestion}</strong> · Cli: {g.cliente}
                                {g.clienteNombre ? ` (${g.clienteNombre})` : ""} · Fact: {g.numefac}
                              </div>
                              <div className="text-muted" style={{ fontSize: 12 }}>
                                {formatCallDateTime(g.fechaHora)} · {g.asesorNombre || "-"} · {g.motivoSugerencia}
                              </div>
                              <div className="small text-truncate" style={{ maxWidth: 520 }}>
                                {g.descripcion}
                              </div>
                            </div>
                            <Button
                              size="sm"
                              variant="outline-primary"
                              disabled={savingId !== null}
                              onClick={() => void handleAsociarGestion(g.idGestion)}
                            >
                              {savingId === `g-${g.idGestion}` ? "Guardando..." : "Asociar"}
                            </Button>
                          </div>
                        </ListGroup.Item>
                      ))}
                    </ListGroup>
                  )}
                </div>
              </Tab>

              <Tab
                eventKey="sesion"
                title={`A gestión temporal en curso (${sugerencias?.sesionesDisponibles.length ?? 0})`}
              >
                <div
                  className="mt-3"
                  style={{ maxHeight: 280, overflowY: "auto", border: "1px solid #dee2e6", borderRadius: 4 }}
                >
                  {!sugerencias || sugerencias.sesionesDisponibles.length === 0 ? (
                    <div className="text-center py-4 text-muted small">
                      No hay gestiones temporales activas o pausadas en este momento.
                    </div>
                  ) : (
                    <ListGroup variant="flush">
                      {sugerencias.sesionesDisponibles.map((s) => (
                        <ListGroup.Item key={s.idGestionSession} className="py-2">
                          <div className="d-flex justify-content-between align-items-center" style={{ gap: 8 }}>
                            <div>
                              <div className="small">
                                <strong>Sesión #{s.idGestionSession}</strong> ({s.status}) · Cli:{" "}
                                {s.cliente} · Fact: {s.factura}
                              </div>
                              <div className="text-muted" style={{ fontSize: 12 }}>
                                Asesor: {s.asesorNombre || "-"} · Inicio: {formatCallDateTime(s.startedAt)}
                              </div>
                            </div>
                            <Button
                              size="sm"
                              variant="outline-primary"
                              disabled={savingId !== null}
                              onClick={() => void handleAsociarSesion(s.idGestionSession)}
                            >
                              {savingId === `s-${s.idGestionSession}` ? "Adjuntando..." : "Adjuntar"}
                            </Button>
                          </div>
                        </ListGroup.Item>
                      ))}
                    </ListGroup>
                  )}
                </div>
              </Tab>
            </Tabs>
          </div>
        )}
      </Modal.Body>
      <Modal.Footer>
        <Button variant="secondary" onClick={onHide}>
          Cerrar
        </Button>
      </Modal.Footer>
    </Modal>
  );
};

export default HistorialLlamadaAsociarModal;
