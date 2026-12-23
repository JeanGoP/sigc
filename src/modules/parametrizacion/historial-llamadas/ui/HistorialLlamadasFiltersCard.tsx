import { Button, Card, Col, Form, Row } from "react-bootstrap";
import type { HistorialLlamadaAsesor } from "@app/services/Parametrizacion/historialLlamadasTypes";

interface HistorialLlamadasFiltersCardProps {
  fromDate: string;
  toDate: string;
  userId: number | "";
  direction: string;
  status: string;
  linkState: "" | "linked" | "unlinked";
  onlyWithRecording: boolean;
  search: string;
  asesores: HistorialLlamadaAsesor[];
  onFromDateChange: (val: string) => void;
  onToDateChange: (val: string) => void;
  onUserIdChange: (val: number | "") => void;
  onDirectionChange: (val: string) => void;
  onStatusChange: (val: string) => void;
  onLinkStateChange: (val: "" | "linked" | "unlinked") => void;
  onOnlyWithRecordingChange: (val: boolean) => void;
  onSearchChange: (val: string) => void;
  onLimpiar: () => void;
}

export default function HistorialLlamadasFiltersCard({
  fromDate,
  toDate,
  userId,
  direction,
  status,
  linkState,
  onlyWithRecording,
  search,
  asesores,
  onFromDateChange,
  onToDateChange,
  onUserIdChange,
  onDirectionChange,
  onStatusChange,
  onLinkStateChange,
  onOnlyWithRecordingChange,
  onSearchChange,
  onLimpiar,
}: HistorialLlamadasFiltersCardProps) {
  return (
    <Card.Header className="bg-white border-0 pb-2">
      <Row>
        <Col lg={5} md={6} className="mb-2">
          <Form.Control
            type="text"
            placeholder="Buscar por teléfono, cliente, factura, #seguimiento o asesor..."
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
          />
        </Col>
        <Col lg={3} md={6} className="mb-2">
          <Form.Control
            as="select"
            value={userId}
            onChange={(e) => {
              const raw = e.target.value;
              onUserIdChange(raw ? Number(raw) : "");
            }}
          >
            <option value="">Todos los asesores</option>
            {asesores.map((a) => (
              <option key={a.userId} value={a.userId}>
                {a.fullName || a.username}
                {!a.isActive ? " (Inactivo)" : ""}
              </option>
            ))}
          </Form.Control>
        </Col>
        <Col lg={2} md={6} className="mb-2">
          <Form.Control
            type="date"
            title="Fecha desde"
            value={fromDate}
            onChange={(e) => onFromDateChange(e.target.value)}
          />
        </Col>
        <Col lg={2} md={6} className="mb-2">
          <Form.Control
            type="date"
            title="Fecha hasta"
            value={toDate}
            onChange={(e) => onToDateChange(e.target.value)}
          />
        </Col>
      </Row>

      <Row className="align-items-center">
        <Col lg={2} md={4} className="mb-2 mb-lg-0">
          <Form.Control
            as="select"
            value={direction}
            onChange={(e) => onDirectionChange(e.target.value)}
          >
            <option value="">Todas las direcciones</option>
            <option value="outbound">Saliente</option>
            <option value="inbound">Entrante</option>
          </Form.Control>
        </Col>
        <Col lg={3} md={4} className="mb-2 mb-lg-0">
          <Form.Control
            as="select"
            value={status}
            onChange={(e) => onStatusChange(e.target.value)}
          >
            <option value="">Todos los estados</option>
            <option value="completed">Contestada</option>
            <option value="missed_or_failed">Sin respuesta / Fallida</option>
            <option value="no-answer">Sin respuesta</option>
            <option value="busy">Ocupado</option>
            <option value="failed">Fallida</option>
            <option value="in-progress">En curso</option>
          </Form.Control>
        </Col>
        <Col lg={3} md={4} className="mb-2 mb-lg-0">
          <Form.Control
            as="select"
            value={linkState}
            onChange={(e) => onLinkStateChange(e.target.value as "" | "linked" | "unlinked")}
          >
            <option value="">Todas (con y sin gestión)</option>
            <option value="linked">Con gestión / seguimiento</option>
            <option value="unlinked">Sin gestión (libre)</option>
          </Form.Control>
        </Col>
        <Col lg={2} md={6} className="mb-2 mb-md-0">
          <Form.Check
            id="chk-only-recording"
            type="checkbox"
            label="Solo con grabación"
            checked={onlyWithRecording}
            onChange={(e) => onOnlyWithRecordingChange(e.target.checked)}
          />
        </Col>
        <Col lg={2} md={6} className="d-flex justify-content-end">
          <Button variant="light" onClick={onLimpiar} className="w-100">
            Limpiar
          </Button>
        </Col>
      </Row>
    </Card.Header>
  );
}
