import { useCallback } from "react";
import { ApiResponse } from "@app/models/apiResponse";
import { useApi } from "@app/hooks/useApi";

const WEBRTC_API_URL = (import.meta.env.VITE_WEBRTC_API_URL as string | undefined)?.trim() ?? "";

function resolveWebRtcBaseUrl(): string {
  if (!WEBRTC_API_URL) {
    return "/api/v1";
  }

  const normalized = WEBRTC_API_URL.replace(/\/+$/, "");
  if (/\/api\/v1$/i.test(normalized)) {
    return normalized;
  }

  return `${normalized}/api/v1`;
}

export interface WebRtcVoiceTokenDto {
  token: string;
  expiresAtUtc: string;
  agentId: string;
  callSystemTenantId?: number | string;
  provider?: string;
  sipExtension?: string;
  sipPassword?: string;
  wssUrl?: string;
  audioBridgeUrl?: string;
  useWebSocketAudioBridge?: boolean;
  realm?: string;
}

export interface CreateWebRtcCallPayload {
  to: string;
  from?: string | null;
  direction?: string;
  idempotencyKey?: string;
  sessionRef?: string;
}

export interface ListWebRtcCallsParams {
  fromUtc?: string;
  toUtc?: string;
  status?: string;
  direction?: string;
  limit?: number;
}

export interface WebRtcCallDto {
  id: number;
  callSid: string;
  direction: string;
  from?: string | null;
  to?: string | null;
  status: string;
  startedAt?: string | null;
  endedAt?: string | null;
  durationSec?: number | null;
  recordingSid?: string | null;
  costEstimated?: number | null;
  costFinal?: number | null;
  currency?: string | null;
  provider?: string | null;
}

export interface AsteriskUserExtensionDto {
  userId: number;
  username: string;
  fullName: string;
  extension: string;
  password?: string;
  isActive: boolean;
  isAssigned?: boolean;
  updatedAtUtc?: string | null;
}

export interface AssignUserExtensionPayload {
  userId: number;
  username: string;
  extension: string;
  password?: string;
}

export interface WebRtcPresenceSessionDto {
  agentId: string;
  systemKey: string;
  sessionRef?: string | null;
  isAvailable: boolean;
  availability: "available" | "busy" | "offline" | string;
  skills: string[];
  lastHeartbeatAt: string;
  expiresAtUtc?: string | null;
  currentCallSid?: string | null;
}

export interface ConnectWebRtcPresencePayload {
  sessionRef?: string;
  skills?: string[];
  ttlSeconds?: number;
  isAvailable?: boolean;
  currentCallSid?: string;
}

export interface HeartbeatWebRtcPresencePayload {
  sessionRef?: string;
  isAvailable?: boolean;
  ttlSeconds?: number;
}

export interface SetWebRtcPresenceAvailabilityPayload {
  availability: "available" | "busy" | "offline";
  currentCallSid?: string;
  ttlSeconds?: number;
}

export type AdvisorInternalState =
  | "disponible"
  | "ocupado_llamada"
  | "break"
  | "almuerzo"
  | "bio"
  | "offline";

export interface SetAdvisorInternalStatePayload {
  internalState: AdvisorInternalState;
  reason?: string;
  source?: string;
  sessionRef?: string;
  tabId?: string;
  currentCallSid?: string;
  ttlSeconds?: number;
}

export interface WebRtcInternalStateDto {
  outcomeCode: string;
  previousState?: string | null;
  internalState: AdvisorInternalState | string;
  presenceAvailability: "available" | "busy" | string;
  reason?: string | null;
  source?: string | null;
  sessionRef?: string | null;
  tabId?: string | null;
  changedAtUtc: string;
  presence?: WebRtcPresenceSessionDto | null;
}

type ApiResult<T> = Promise<ApiResponse<T> | null>;

export function useWebRtcService() {
  const baseUrl = resolveWebRtcBaseUrl();

  const tokenApi = useApi<WebRtcVoiceTokenDto>(baseUrl, {
    timeout: 200000,
    retries: 0,
    retryDelay: 1000,
  });

  const createCallApi = useApi<WebRtcCallDto>(baseUrl, {
    timeout: 20000,
    retries: 0,
    retryDelay: 1000,
  });

  const listCallsApi = useApi<WebRtcCallDto[]>(baseUrl, {
    timeout: 20000,
    retries: 0,
    retryDelay: 1000,
  });

  const getCallByIdApi = useApi<WebRtcCallDto>(baseUrl, {
    timeout: 20000,
    retries: 0,
    retryDelay: 1000,
  });

  const hangupCallApi = useApi<WebRtcCallDto>(baseUrl, {
    timeout: 20000,
    retries: 0,
    retryDelay: 1000,
  });

  const presenceConnectApi = useApi<WebRtcPresenceSessionDto>(baseUrl, {
    timeout: 20000,
    retries: 0,
    retryDelay: 1000,
  });

  const presenceHeartbeatApi = useApi<WebRtcPresenceSessionDto>(baseUrl, {
    timeout: 20000,
    retries: 0,
    retryDelay: 1000,
  });

  const presenceAvailabilityApi = useApi<WebRtcPresenceSessionDto>(baseUrl, {
    timeout: 20000,
    retries: 0,
    retryDelay: 1000,
  });

  const presenceDisconnectApi = useApi<WebRtcPresenceSessionDto>(baseUrl, {
    timeout: 20000,
    retries: 0,
    retryDelay: 1000,
  });

  const internalStateGetApi = useApi<WebRtcInternalStateDto>(baseUrl, {
    timeout: 20000,
    retries: 0,
    retryDelay: 1000,
  });

  const internalStateSetApi = useApi<WebRtcInternalStateDto>(baseUrl, {
    timeout: 20000,
    retries: 0,
    retryDelay: 1000,
  });

  const extensionsListApi = useApi<AsteriskUserExtensionDto[]>(baseUrl, {
    timeout: 15000,
    retries: 0,
  });

  const extensionAssignApi = useApi<any>(baseUrl, {
    timeout: 15000,
    retries: 0,
  });

  const getVoiceToken = useCallback((): ApiResult<WebRtcVoiceTokenDto> => {
    return tokenApi.request({
      method: "GET",
      url: "/webrtc/token",
    });
  }, [tokenApi.request]);

  const createCall = useCallback(
    (payload: CreateWebRtcCallPayload): ApiResult<WebRtcCallDto> => {
      return createCallApi.request({
        method: "POST",
        url: "/webrtc/calls",
        data: payload,
      });
    },
    [createCallApi.request]
  );

  const listCalls = useCallback(
    (params: ListWebRtcCallsParams = {}): ApiResult<WebRtcCallDto[]> => {
      return listCallsApi.request({
        method: "GET",
        url: "/webrtc/calls",
        params,
      });
    },
    [listCallsApi.request]
  );

  const getCallById = useCallback(
    (id: number): ApiResult<WebRtcCallDto> => {
      return getCallByIdApi.request({
        method: "GET",
        url: `/webrtc/calls/${id}`,
      });
    },
    [getCallByIdApi.request]
  );

  const getCallStatus = useCallback(
    (id: number | string): ApiResult<WebRtcCallDto> => {
      const isChannelSid = typeof id === "string" && (id.includes(".") || isNaN(Number(id)));
      const url = isChannelSid
        ? `/webrtc/calls/${encodeURIComponent(id)}/status`
        : `/webrtc/calls/${id}`;

      return getCallByIdApi.request({
        method: "GET",
        url,
      });
    },
    [getCallByIdApi.request]
  );

  const hangupCall = useCallback(
    (id: number | string): ApiResult<WebRtcCallDto> => {
      const isChannelSid = typeof id === "string" && (id.includes(".") || isNaN(Number(id)));
      const url = isChannelSid
        ? `/webrtc/calls/${encodeURIComponent(id)}/hangup-channel`
        : `/webrtc/calls/${id}/hangup`;

      return hangupCallApi.request({
        method: "POST",
        url,
      });
    },
    [hangupCallApi.request]
  );

  const connectPresence = useCallback(
    (payload: ConnectWebRtcPresencePayload = {}): ApiResult<WebRtcPresenceSessionDto> => {
      return presenceConnectApi.request({
        method: "POST",
        url: "/webrtc/presence/connect",
        data: payload,
      });
    },
    [presenceConnectApi.request]
  );

  const heartbeatPresence = useCallback(
    (payload: HeartbeatWebRtcPresencePayload = {}): ApiResult<WebRtcPresenceSessionDto> => {
      return presenceHeartbeatApi.request({
        method: "POST",
        url: "/webrtc/presence/heartbeat",
        data: payload,
      });
    },
    [presenceHeartbeatApi.request]
  );

  const setPresenceAvailability = useCallback(
    (payload: SetWebRtcPresenceAvailabilityPayload): ApiResult<WebRtcPresenceSessionDto> => {
      return presenceAvailabilityApi.request({
        method: "POST",
        url: "/webrtc/presence/availability",
        data: payload,
      });
    },
    [presenceAvailabilityApi.request]
  );

  const disconnectPresence = useCallback(
    (): ApiResult<WebRtcPresenceSessionDto> => {
      return presenceDisconnectApi.request({
        method: "POST",
        url: "/webrtc/presence/disconnect",
      });
    },
    [presenceDisconnectApi.request]
  );

  const getAdvisorInternalState = useCallback(
    (): ApiResult<WebRtcInternalStateDto> => {
      return internalStateGetApi.request({
        method: "GET",
        url: "/webrtc/presence/internal-state",
      });
    },
    [internalStateGetApi.request]
  );

  const setAdvisorInternalState = useCallback(
    (payload: SetAdvisorInternalStatePayload): ApiResult<WebRtcInternalStateDto> => {
      return internalStateSetApi.request({
        method: "POST",
        url: "/webrtc/presence/internal-state",
        data: payload,
      });
    },
    [internalStateSetApi.request]
  );

  const listUserExtensions = useCallback((): ApiResult<AsteriskUserExtensionDto[]> => {
    return extensionsListApi.request({
      method: "GET",
      url: "/webrtc/extensions",
    });
  }, [extensionsListApi.request]);

  const assignUserExtension = useCallback(
    (payload: AssignUserExtensionPayload): ApiResult<any> => {
      return extensionAssignApi.request({
        method: "POST",
        url: "/webrtc/extensions/assign",
        data: payload,
      });
    },
    [extensionAssignApi.request]
  );

  const unassignUserExtension = useCallback(
    (payload: { userId: number; username: string }): ApiResult<any> => {
      return extensionAssignApi.request({
        method: "POST",
        url: "/webrtc/extensions/unassign",
        data: payload,
      });
    },
    [extensionAssignApi.request]
  );

  const getRecordingStreamUrl = useCallback(
    (recordingName: string): string => {
      const normalizedBase = baseUrl.replace(/\/+$/, "");
      return `${normalizedBase}/webrtc/recordings/${encodeURIComponent(recordingName)}/stream`;
    },
    [baseUrl]
  );

  return {
    loading:
      tokenApi.loading ||
      createCallApi.loading ||
      listCallsApi.loading ||
      getCallByIdApi.loading ||
      hangupCallApi.loading ||
      presenceConnectApi.loading ||
      presenceHeartbeatApi.loading ||
      presenceAvailabilityApi.loading ||
      presenceDisconnectApi.loading ||
      internalStateGetApi.loading ||
      internalStateSetApi.loading ||
      extensionsListApi.loading ||
      extensionAssignApi.loading,
    error:
      tokenApi.error ||
      createCallApi.error ||
      listCallsApi.error ||
      getCallByIdApi.error ||
      hangupCallApi.error ||
      presenceConnectApi.error ||
      presenceHeartbeatApi.error ||
      presenceAvailabilityApi.error ||
      presenceDisconnectApi.error ||
      internalStateGetApi.error ||
      internalStateSetApi.error ||
      extensionsListApi.error ||
      extensionAssignApi.error,
    getVoiceToken,
    createCall,
    listCalls,
    getCallById,
    getCallStatus,
    hangupCall,
    connectPresence,
    heartbeatPresence,
    setPresenceAvailability,
    disconnectPresence,
    getAdvisorInternalState,
    setAdvisorInternalState,
    listUserExtensions,
    assignUserExtension,
    unassignUserExtension,
    getRecordingStreamUrl,
  };
}
