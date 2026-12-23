import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import { useAppSelector } from "@app/store/store";
import { can } from "@app/utils/security";
import { buildConsultaCarteraUrl } from "@app/utils/consultaCarteraNavigation";
import { useHistorialLlamadasService } from "@app/services/Parametrizacion/historialLlamadasService";
import type {
  HistorialLlamadaAsesor,
  HistorialLlamadaItem,
  HistorialLlamadaStats,
} from "@app/services/Parametrizacion/historialLlamadasTypes";

const EMPTY_STATS: HistorialLlamadaStats = {
  total: 0,
  completed: 0,
  missedOrFailed: 0,
  withRecording: 0,
  linkedCount: 0,
  unlinkedCount: 0,
  totalDurationSec: 0,
};

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function useHistorialLlamadasPage() {
  const navigate = useNavigate();
  const permissions = useAppSelector((state) => state.security.permissions);
  const puedeEscuchar = can(permissions, "historial_llamadas.listen");
  const puedeAsociar = can(permissions, "historial_llamadas.link_gestion");
  const puedeIrAGestion = can(permissions, "consulta_carteras.view");

  const { loading, listarHistorial, listarAsesores } = useHistorialLlamadasService();

  const [items, setItems] = useState<HistorialLlamadaItem[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [stats, setStats] = useState<HistorialLlamadaStats>(EMPTY_STATS);
  const [asesores, setAsesores] = useState<HistorialLlamadaAsesor[]>([]);

  const [fromDate, setFromDate] = useState<string>("");
  const [toDate, setToDate] = useState<string>(getTodayDateString());
  const [userId, setUserId] = useState<number | "">("");
  const [direction, setDirection] = useState<string>("");
  const [status, setStatus] = useState<string>("");
  const [linkState, setLinkState] = useState<"" | "linked" | "unlinked">("");
  const [onlyWithRecording, setOnlyWithRecording] = useState<boolean>(false);
  const [search, setSearch] = useState<string>("");
  const [debouncedSearch, setDebouncedSearch] = useState<string>("");

  const [pagina, setPagina] = useState<number>(0);
  const [filasPorPagina, setFilasPorPagina] = useState<number>(20);
  const [selectedCallForAudio, setSelectedCallForAudio] = useState<HistorialLlamadaItem | null>(null);
  const [selectedCallForLink, setSelectedCallForLink] = useState<HistorialLlamadaItem | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(search);
      setPagina(0);
    }, 350);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    const loadAsesores = async () => {
      const res = await listarAsesores();
      if (res?.success && Array.isArray(res.data)) {
        setAsesores(res.data);
      }
    };
    void loadAsesores();
  }, [listarAsesores]);

  const cargarHistorial = useCallback(async () => {
    const res = await listarHistorial({
      fromDate: fromDate || undefined,
      toDate: toDate || undefined,
      userId,
      direction: direction || undefined,
      status: status || undefined,
      linkState,
      onlyWithRecording,
      search: debouncedSearch || undefined,
      page: pagina + 1,
      pageSize: filasPorPagina,
    });

    if (res?.success && res.data) {
      setItems(Array.isArray(res.data.items) ? res.data.items : []);
      setTotalCount(Number(res.data.totalCount ?? 0));
      setStats(res.data.stats ?? EMPTY_STATS);
    } else if (res && !res.success) {
      toast.error(res.message || "Error al consultar el historial de llamadas.");
    }
  }, [
    debouncedSearch,
    direction,
    filasPorPagina,
    fromDate,
    linkState,
    listarHistorial,
    onlyWithRecording,
    pagina,
    status,
    toDate,
    userId,
  ]);

  useEffect(() => {
    void cargarHistorial();
  }, [cargarHistorial]);

  const limpiarFiltros = () => {
    setFromDate("");
    setToDate(getTodayDateString());
    setUserId("");
    setDirection("");
    setStatus("");
    setLinkState("");
    setOnlyWithRecording(false);
    setSearch("");
    setDebouncedSearch("");
    setPagina(0);
  };

  const irAGestion = useCallback(
    (item: HistorialLlamadaItem) => {
      if (!item.isLinkedToGestion || !item.cliente || !item.numefac) {
        return;
      }

      setSelectedCallForAudio(null);
      navigate(
        buildConsultaCarteraUrl({
          cuenta: item.cuenta,
          factura: item.numefac,
          identificacionCliente: item.cliente,
        })
      );
    },
    [navigate]
  );

  return {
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
    setFromDate: (val: string) => {
      setFromDate(val);
      setPagina(0);
    },
    setToDate: (val: string) => {
      setToDate(val);
      setPagina(0);
    },
    setUserId: (val: number | "") => {
      setUserId(val);
      setPagina(0);
    },
    setDirection: (val: string) => {
      setDirection(val);
      setPagina(0);
    },
    setStatus: (val: string) => {
      setStatus(val);
      setPagina(0);
    },
    setLinkState: (val: "" | "linked" | "unlinked") => {
      setLinkState(val);
      setPagina(0);
    },
    setOnlyWithRecording: (val: boolean) => {
      setOnlyWithRecording(val);
      setPagina(0);
    },
    setSearch,
    setPagina,
    setFilasPorPagina,
    setSelectedCallForAudio,
    setSelectedCallForLink,
    limpiarFiltros,
    refrescar: cargarHistorial,
    irAGestion,
  };
}
