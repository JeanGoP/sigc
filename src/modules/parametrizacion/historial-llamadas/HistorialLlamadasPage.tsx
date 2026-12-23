import React from "react";
import { Card, Col, Row } from "react-bootstrap";
import { useHistorialLlamadasPage } from "./hooks/useHistorialLlamadasPage";
import HistorialLlamadasOverviewCard from "./ui/HistorialLlamadasOverviewCard";
import HistorialLlamadasFiltersCard from "./ui/HistorialLlamadasFiltersCard";
import HistorialLlamadasTableCard from "./ui/HistorialLlamadasTableCard";
import HistorialLlamadaAudioModal from "./ui/HistorialLlamadaAudioModal";
import HistorialLlamadaAsociarModal from "./ui/HistorialLlamadaAsociarModal";

export const HistorialLlamadasPage: React.FC = () => {
  const {
    loading,
    puedeEscuchar,
    puedeAsociar,
    puedeIrAGestion,
    items,
    totalCount,
    stats,
    asesores,
    fromDate,
    toDate,
    userId,
    direction,
    status,
    linkState,
    onlyWithRecording,
    search,
    pagina,
    filasPorPagina,
    selectedCallForAudio,
    selectedCallForLink,
    setFromDate,
    setToDate,
    setUserId,
    setDirection,
    setStatus,
    setLinkState,
    setOnlyWithRecording,
    setSearch,
    setPagina,
    setFilasPorPagina,
    setSelectedCallForAudio,
    setSelectedCallForLink,
    limpiarFiltros,
    refrescar,
    irAGestion,
  } = useHistorialLlamadasPage();

  return (
    <Row className="mt-3">
      <Col xs={12}>
        <HistorialLlamadasOverviewCard
          stats={stats}
          loading={loading}
          onRefrescar={() => void refrescar()}
        />

        <Card className="shadow-sm border-0 mt-3">
          <HistorialLlamadasFiltersCard
            fromDate={fromDate}
            toDate={toDate}
            userId={userId}
            direction={direction}
            status={status}
            linkState={linkState}
            onlyWithRecording={onlyWithRecording}
            search={search}
            asesores={asesores}
            onFromDateChange={setFromDate}
            onToDateChange={setToDate}
            onUserIdChange={setUserId}
            onDirectionChange={setDirection}
            onStatusChange={setStatus}
            onLinkStateChange={setLinkState}
            onOnlyWithRecordingChange={setOnlyWithRecording}
            onSearchChange={setSearch}
            onLimpiar={limpiarFiltros}
          />

          <HistorialLlamadasTableCard
            loading={loading}
            items={items}
            totalCount={totalCount}
            pagina={pagina}
            filasPorPagina={filasPorPagina}
            puedeEscuchar={puedeEscuchar}
            puedeAsociar={puedeAsociar}
            puedeIrAGestion={puedeIrAGestion}
            onPaginaChange={setPagina}
            onFilasPorPaginaChange={setFilasPorPagina}
            onEscuchar={(item) => setSelectedCallForAudio(item)}
            onAsociar={(item) => setSelectedCallForLink(item)}
            onIrAGestion={irAGestion}
          />
        </Card>
      </Col>

      <HistorialLlamadaAudioModal
        call={selectedCallForAudio}
        puedeIrAGestion={puedeIrAGestion}
        onIrAGestion={irAGestion}
        onHide={() => setSelectedCallForAudio(null)}
      />

      <HistorialLlamadaAsociarModal
        call={selectedCallForLink}
        onHide={() => setSelectedCallForLink(null)}
        onLinked={() => void refrescar()}
      />
    </Row>
  );
};

export default HistorialLlamadasPage;
