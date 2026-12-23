import React from "react";
import { Alert, Spinner } from "react-bootstrap";
import { resolveStoredAuthSession } from "@app/services/Auth/authStorage";
import { createApiClient } from "@app/services/api/apiClientFactory";
import { getConfiguredApiUrl } from "@app/services/api/apiConfig";

interface ProtectedRecordingPlayerProps {
  recordingSid: string;
  autoPlay?: boolean;
}

export const ProtectedRecordingPlayer: React.FC<ProtectedRecordingPlayerProps> = ({
  recordingSid,
  autoPlay = true,
}) => {
  const [audioUrl, setAudioUrl] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState<boolean>(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    const trimmedSid = String(recordingSid ?? "").trim();
    if (!trimmedSid) {
      setError("Grabación no válida.");
      setAudioUrl(null);
      return;
    }

    const abortController = new AbortController();
    let activeBlobUrl: string | null = null;

    const loadAudio = async () => {
      setLoading(true);
      setError(null);
      setAudioUrl(null);

      try {
        const client = createApiClient({
          baseURL: "/api/v1",
          apiUrl: getConfiguredApiUrl(),
          timeout: 90000,
          authSession: resolveStoredAuthSession(),
        });

        const response = await client.get<Blob>(
          `/webrtc/recordings/${encodeURIComponent(trimmedSid)}/stream`,
          {
            responseType: "blob",
            signal: abortController.signal,
            headers: {
              Accept: "audio/*,*/*",
            },
          }
        );

        const contentType = String(response.headers?.["content-type"] ?? "").toLowerCase();
        if (contentType.includes("application/json")) {
          const text = await response.data.text();
          let message = "No fue posible reproducir la grabación.";
          try {
            const parsed = JSON.parse(text);
            if (parsed?.message) {
              message = String(parsed.message);
            }
          } catch {
            // ignore JSON parse fallback
          }
          setError(message);
          return;
        }

        activeBlobUrl = URL.createObjectURL(response.data);
        setAudioUrl(activeBlobUrl);
      } catch (err: any) {
        if (abortController.signal.aborted || err?.code === "ERR_CANCELED") {
          return;
        }

        const status = err?.response?.status;
        if (status === 403) {
          setError("No tienes permiso para escuchar grabaciones de llamadas.");
        } else if (status === 404) {
          setError("La grabación no fue encontrada en el servidor.");
        } else {
          setError("No fue posible cargar el audio de la llamada.");
        }
      } finally {
        if (!abortController.signal.aborted) {
          setLoading(false);
        }
      }
    };

    void loadAudio();

    return () => {
      abortController.abort();
      if (activeBlobUrl) {
        URL.revokeObjectURL(activeBlobUrl);
      }
    };
  }, [recordingSid]);

  if (loading) {
    return (
      <div className="d-flex align-items-center text-muted small py-1" style={{ gap: 8 }}>
        <Spinner animation="border" size="sm" />
        <span>Cargando audio protegido...</span>
      </div>
    );
  }

  if (error) {
    return (
      <Alert variant="warning" className="py-1 px-2 mb-0 small">
        {error}
      </Alert>
    );
  }

  if (!audioUrl) {
    return null;
  }

  return (
    <div onContextMenu={(e) => e.preventDefault()} style={{ userSelect: "none" }}>
      <audio
        controls
        autoPlay={autoPlay}
        controlsList="nodownload noplaybackrate"
        onContextMenu={(e) => e.preventDefault()}
        src={audioUrl}
        style={{ width: "100%", height: 36 }}
      />
    </div>
  );
};

export default ProtectedRecordingPlayer;
