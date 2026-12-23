export interface CallStatusMeta {
  label: string;
  badgeVariant: "success" | "warning" | "danger" | "info" | "secondary";
  color: string;
}

export function formatCallDuration(durationSec?: number | null): string {
  if (durationSec === null || durationSec === undefined || Number.isNaN(durationSec)) {
    return "—";
  }

  const total = Math.max(0, Math.floor(durationSec));
  const hours = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;

  if (hours > 0) {
    return `${String(hours).padStart(2, "0")}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }

  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export function formatCallDateTime(iso?: string | null): string {
  if (!iso) {
    return "—";
  }

  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) {
    return String(iso);
  }

  return parsed.toLocaleString("es-CO", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export function getCallDirectionLabel(direction?: string | null): string {
  const normalized = String(direction ?? "").trim().toLowerCase();
  if (normalized.startsWith("inbound")) {
    return "Entrante";
  }
  return "Saliente";
}

export function getCallStatusMeta(status?: string | null): CallStatusMeta {
  const normalized = String(status ?? "").trim().toLowerCase();

  switch (normalized) {
    case "completed":
      return { label: "Contestada", badgeVariant: "success", color: "#2e7d32" };
    case "no-answer":
      return { label: "Sin respuesta", badgeVariant: "warning", color: "#ed6c02" };
    case "busy":
      return { label: "Ocupado", badgeVariant: "warning", color: "#ed6c02" };
    case "rejected":
      return { label: "Rechazada", badgeVariant: "danger", color: "#c62828" };
    case "failed":
    case "error":
    case "canceled":
    case "cancelled":
      return { label: "Fallida", badgeVariant: "danger", color: "#c62828" };
    case "in-progress":
    case "ringing":
    case "dialing":
    case "initiated":
    case "queued":
      return { label: "En curso", badgeVariant: "info", color: "#0288d1" };
    default:
      return { label: status || "Desconocido", badgeVariant: "secondary", color: "#6c757d" };
  }
}
