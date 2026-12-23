export interface HistorialLlamadaItem {
  id: number;
  callSid: string;
  direction: string;
  status: string;
  startedAt?: string | null;
  endedAt?: string | null;
  durationSec?: number | null;
  fromNumber?: string | null;
  toNumber?: string | null;
  hasRecording: boolean;
  recordingSid?: string | null;
  userId?: number | null;
  asesorUsername?: string | null;
  asesorNombre?: string | null;
  idGestionSession?: number | null;
  sessionStatus?: string | null;
  idGestion?: number | null;
  cliente?: string | null;
  numefac?: string | null;
  cuenta?: string | null;
  isLinkedToGestion: boolean;
  isGestionDeleted?: boolean;
  linkSource?: string | null;
  syncStatus: string;
}

export interface HistorialLlamadaPosibleCliente {
  cliente: string;
  nombre: string;
  fuente: string;
  telefono?: string | null;
}

export interface HistorialLlamadaGestionSugerida {
  idGestion: number;
  numefac: string;
  cliente: string;
  cuenta: string;
  clienteNombre?: string | null;
  asesorNombre?: string | null;
  fechaHora: string;
  descripcion: string;
  motivoSugerencia: string;
}

export interface HistorialLlamadaSesionActiva {
  idGestionSession: number;
  sessionRef: string;
  status: string;
  cliente: string;
  factura: string;
  cuenta: string;
  asesorNombre?: string | null;
  startedAt: string;
}

export interface HistorialLlamadaSugerenciasResponse {
  callId: number;
  phoneNumber?: string | null;
  posiblesClientes: HistorialLlamadaPosibleCliente[];
  gestionesSugeridas: HistorialLlamadaGestionSugerida[];
  sesionesDisponibles: HistorialLlamadaSesionActiva[];
}

export interface AsociarLlamadaPayload {
  idGestion?: number;
  idGestionSession?: number;
}

export interface HistorialLlamadaStats {
  total: number;
  completed: number;
  missedOrFailed: number;
  withRecording: number;
  linkedCount: number;
  unlinkedCount: number;
  totalDurationSec: number;
}

export interface HistorialLlamadasPagedResponse {
  items: HistorialLlamadaItem[];
  totalCount: number;
  page: number;
  pageSize: number;
  stats: HistorialLlamadaStats;
}

export interface HistorialLlamadaAsesor {
  userId: number;
  username: string;
  fullName: string;
  isActive: boolean;
}

export interface HistorialLlamadasFilter {
  fromDate?: string;
  toDate?: string;
  userId?: number | "";
  direction?: string;
  status?: string;
  linkState?: "" | "linked" | "unlinked";
  onlyWithRecording?: boolean;
  search?: string;
  page: number;
  pageSize: number;
}
