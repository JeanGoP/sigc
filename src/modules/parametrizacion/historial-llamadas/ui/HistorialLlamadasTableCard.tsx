import React from "react";
import { Badge, Button, Card, OverlayTrigger, Spinner, Tooltip } from "react-bootstrap";
import {
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
} from "@mui/material";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faExternalLinkAlt, faLink, faLock, faVolumeUp } from "@fortawesome/free-solid-svg-icons";
import { useAppSelector } from "@app/store/store";
import type { HistorialLlamadaItem } from "@app/services/Parametrizacion/historialLlamadasTypes";
import {
  formatCallDateTime,
  formatCallDuration,
  getCallDirectionLabel,
  getCallStatusMeta,
} from "@app/services/WebRtc/callDisplayHelpers";

interface HistorialLlamadasTableCardProps {
  loading: boolean;
  items: HistorialLlamadaItem[];
  totalCount: number;
  pagina: number;
  filasPorPagina: number;
  puedeEscuchar: boolean;
  puedeAsociar: boolean;
  puedeIrAGestion: boolean;
  onPaginaChange: (nuevaPagina: number) => void;
  onFilasPorPaginaChange: (nuevasFilas: number) => void;
  onEscuchar: (item: HistorialLlamadaItem) => void;
  onAsociar: (item: HistorialLlamadaItem) => void;
  onIrAGestion: (item: HistorialLlamadaItem) => void;
}

export default function HistorialLlamadasTableCard({
  loading,
  items,
  totalCount,
  pagina,
  filasPorPagina,
  puedeEscuchar,
  puedeAsociar,
  puedeIrAGestion,
  onPaginaChange,
  onFilasPorPaginaChange,
  onEscuchar,
  onAsociar,
  onIrAGestion,
}: HistorialLlamadasTableCardProps) {
  const screenSize = useAppSelector((state) => state.ui.screenSize);
  const isMobile = screenSize === "xs";

  const handleChangePage = (_event: unknown, newPage: number) => {
    onPaginaChange(newPage);
  };

  const handleChangeRowsPerPage = (event: React.ChangeEvent<HTMLInputElement>) => {
    onFilasPorPaginaChange(parseInt(event.target.value, 10));
    onPaginaChange(0);
  };

  const renderRowActions = (item: HistorialLlamadaItem) => {
    const canGoGestion = Boolean(
      puedeIrAGestion && item.isLinkedToGestion && item.cliente && item.numefac
    );
    const canLinkGestion = Boolean(puedeAsociar && !item.isLinkedToGestion);
    const hasAudio = Boolean(item.hasRecording && item.recordingSid);

    const iconBtnStyle: React.CSSProperties = {
      width: 30,
      height: 30,
      padding: 0,
      display: "inline-flex",
      alignItems: "center",
      justifyContent: "center",
    };

    const emptySlot = (
      <span style={{ width: 30, height: 30, display: "inline-block" }} />
    );

    return (
      <div
        className="d-inline-flex align-items-center justify-content-center"
        style={{ gap: 6, minWidth: 102 }}
      >
        {canGoGestion ? (
          <OverlayTrigger
            placement="top"
            overlay={<Tooltip id={`gestion-tip-${item.id}`}>Ir a la gestión</Tooltip>}
          >
            <Button
              size="sm"
              variant="outline-primary"
              aria-label="Ir a la gestión"
              style={iconBtnStyle}
              onClick={() => onIrAGestion(item)}
            >
              <FontAwesomeIcon icon={faExternalLinkAlt} size="xs" />
            </Button>
          </OverlayTrigger>
        ) : canLinkGestion ? (
          <OverlayTrigger
            placement="top"
            overlay={<Tooltip id={`link-tip-${item.id}`}>Asociar a gestión</Tooltip>}
          >
            <Button
              size="sm"
              variant="outline-info"
              aria-label="Asociar a gestión"
              style={iconBtnStyle}
              onClick={() => onAsociar(item)}
            >
              <FontAwesomeIcon icon={faLink} size="xs" />
            </Button>
          </OverlayTrigger>
        ) : (
          emptySlot
        )}

        {hasAudio ? (
          puedeEscuchar ? (
            <OverlayTrigger
              placement="top"
              overlay={<Tooltip id={`audio-tip-${item.id}`}>Escuchar grabación</Tooltip>}
            >
              <Button
                size="sm"
                variant="outline-secondary"
                aria-label="Escuchar grabación"
                style={iconBtnStyle}
                onClick={() => onEscuchar(item)}
              >
                <FontAwesomeIcon icon={faVolumeUp} size="xs" />
              </Button>
            </OverlayTrigger>
          ) : (
            <OverlayTrigger
              placement="top"
              overlay={<Tooltip id={`lock-tip-${item.id}`}>Sin permiso para escuchar</Tooltip>}
            >
              <span
                className="text-muted"
                style={iconBtnStyle}
                aria-label="Sin permiso para escuchar"
              >
                <FontAwesomeIcon icon={faLock} size="xs" />
              </span>
            </OverlayTrigger>
          )
        ) : (
          emptySlot
        )}
      </div>
    );
  };

  return (
    <Card.Body className="pt-1">
      {loading && items.length === 0 ? (
        <div className="text-center py-5 text-muted">
          <Spinner animation="border" size="sm" /> Cargando historial de llamadas...
        </div>
      ) : items.length === 0 ? (
        <div className="text-center py-5 text-muted">
          No se encontraron llamadas con los criterios seleccionados.
        </div>
      ) : isMobile ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {items.map((item) => {
            const statusMeta = getCallStatusMeta(item.status);
            return (
              <div
                key={item.id}
                style={{
                  border: "1px solid #e6e8ec",
                  borderRadius: 6,
                  padding: "12px 14px",
                  background: "#fff",
                }}
              >
                <div className="d-flex justify-content-between align-items-center mb-1">
                  <strong className="small">{formatCallDateTime(item.startedAt)}</strong>
                  <Badge pill variant={statusMeta.badgeVariant}>
                    {statusMeta.label}
                  </Badge>
                </div>
                <div className="small text-muted mb-1">
                  Asesor: {item.asesorNombre || item.asesorUsername || "-"} ·{" "}
                  {getCallDirectionLabel(item.direction)} · {formatCallDuration(item.durationSec)}
                </div>
                <div className="small mb-1">
                  {item.fromNumber || "-"} → {item.toNumber || "-"}
                </div>
                <div className="small text-muted mb-2">
                  {item.isLinkedToGestion
                    ? `Seguimiento #${item.idGestion}${item.cliente ? ` · Cliente ${item.cliente}` : ""}${item.numefac ? ` · Factura ${item.numefac}` : ""}`
                    : "Sin gestión"}
                </div>
                <div>{renderRowActions(item)}</div>
              </div>
            );
          })}
        </div>
      ) : (
        <TableContainer component={Paper} elevation={0}>
          <Table size="small">
            <TableHead>
              <TableRow style={{ backgroundColor: "#f8f9fa" }}>
                <TableCell>Fecha</TableCell>
                <TableCell>Asesor</TableCell>
                <TableCell>Origen / Destino</TableCell>
                <TableCell>Dirección</TableCell>
                <TableCell>Estado</TableCell>
                <TableCell>Duración</TableCell>
                <TableCell>Seguimiento</TableCell>
                <TableCell align="center" style={{ width: 96 }}>Acciones</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {items.map((item) => {
                const statusMeta = getCallStatusMeta(item.status);
                return (
                  <TableRow key={item.id} hover>
                    <TableCell style={{ whiteSpace: "nowrap" }}>
                      {formatCallDateTime(item.startedAt)}
                    </TableCell>
                    <TableCell>
                      {item.asesorNombre || item.asesorUsername || "-"}
                    </TableCell>
                    <TableCell style={{ whiteSpace: "nowrap" }}>
                      {item.fromNumber || "-"} → {item.toNumber || "-"}
                    </TableCell>
                    <TableCell>{getCallDirectionLabel(item.direction)}</TableCell>
                    <TableCell>
                      <Badge pill variant={statusMeta.badgeVariant}>
                        {statusMeta.label}
                      </Badge>
                    </TableCell>
                    <TableCell style={{ whiteSpace: "nowrap" }}>
                      {formatCallDuration(item.durationSec)}
                    </TableCell>
                    <TableCell>
                      {item.isLinkedToGestion ? (
                        <span>
                          #{item.idGestion}
                          {item.cliente ? ` · ${item.cliente}` : ""}
                          {item.numefac ? ` (${item.numefac})` : ""}
                        </span>
                      ) : item.isGestionDeleted ? (
                        <span className="text-warning">
                          Seguimiento eliminado
                          {item.cliente ? ` · ${item.cliente}` : ""}
                        </span>
                      ) : item.cliente || item.numefac ? (
                        <span className="text-muted">
                          Sin seguimiento · {item.cliente || "-"}
                          {item.numefac ? ` (${item.numefac})` : ""}
                        </span>
                      ) : (
                        <span className="text-muted">Sin gestión</span>
                      )}
                    </TableCell>
                    <TableCell align="center" style={{ whiteSpace: "nowrap", width: 96 }}>
                      {renderRowActions(item)}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </TableContainer>
      )}

      <TablePagination
        component="div"
        count={totalCount}
        page={pagina}
        onPageChange={handleChangePage}
        rowsPerPage={filasPorPagina}
        onRowsPerPageChange={handleChangeRowsPerPage}
        rowsPerPageOptions={[10, 20, 50, 100]}
        labelRowsPerPage="Filas por página:"
        labelDisplayedRows={({ from, to, count }) =>
          `${from}-${to} de ${count !== -1 ? count : `más de ${to}`}`
        }
      />
    </Card.Body>
  );
}
