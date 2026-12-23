import { Button, Card, Col, Row } from "react-bootstrap";
import type { HistorialLlamadaStats } from "@app/services/Parametrizacion/historialLlamadasTypes";
import { formatCallDuration } from "@app/services/WebRtc/callDisplayHelpers";

interface HistorialLlamadasOverviewCardProps {
  stats: HistorialLlamadaStats;
  loading: boolean;
  onRefrescar: () => void;
}

export default function HistorialLlamadasOverviewCard({
  stats,
  loading,
  onRefrescar,
}: HistorialLlamadasOverviewCardProps) {
  return (
    <Card className="shadow-sm border-0">
      <Card.Body>
        <div
          className="d-flex justify-content-between align-items-center flex-wrap"
          style={{ gap: 12 }}
        >
          <div>
            <h5 className="mb-1" style={{ fontWeight: 700 }}>
              Historial de llamadas
            </h5>
            <small className="text-muted">
              Registro de llamadas realizadas y recibidas, asociadas a seguimiento o sin gestión.
            </small>
          </div>
          <div>
            <Button
              variant="outline-secondary"
              onClick={onRefrescar}
              disabled={loading}
              style={{ minWidth: 120 }}
            >
              {loading ? "Actualizando..." : "Actualizar"}
            </Button>
          </div>
        </div>

        <Row className="mt-3">
          <Col md={4}>
            <div className="border rounded bg-light px-3 py-2">
              <div className="text-muted small">Total llamadas</div>
              <div style={{ fontSize: 22, fontWeight: 700 }}>
                {stats.total.toLocaleString()}
              </div>
            </div>
          </Col>
          <Col md={4} className="mt-2 mt-md-0">
            <div className="border rounded bg-light px-3 py-2">
              <div className="text-muted small">Contestadas</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: "#1f8b4c" }}>
                {stats.completed.toLocaleString()}
              </div>
            </div>
          </Col>
          <Col md={4} className="mt-2 mt-md-0">
            <div className="border rounded bg-light px-3 py-2">
              <div className="text-muted small">Con grabación / Duración total</div>
              <div style={{ fontSize: 22, fontWeight: 700, color: "#495057" }}>
                {stats.withRecording.toLocaleString()}{" "}
                <span className="text-muted" style={{ fontSize: 14, fontWeight: 500 }}>
                  ({formatCallDuration(stats.totalDurationSec)})
                </span>
              </div>
            </div>
          </Col>
        </Row>
      </Card.Body>
    </Card>
  );
}
