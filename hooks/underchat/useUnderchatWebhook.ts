"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api/client";
import { showApiError } from "@/components/feedback/ApiErrorToast";

export interface UnderchatEndpointRow {
  id: string;
  path_token: string;
  is_active: boolean;
  last_received_at: string | null;
  has_secret: boolean;
  created_at: string;
}

export interface UnderchatEventRow {
  id: string;
  event_id: string;
  event_type: string;
  delivery_id: string | null;
  attempt: number | null;
  occurred_at: string | null;
  received_at: string;
  payload: unknown;
}

const ENDPOINT_KEY = ["underchat-webhook-endpoint"];
const EVENTS_KEY = ["underchat-webhook-events"];

export function useUnderchatEndpoint() {
  return useQuery({
    queryKey: ENDPOINT_KEY,
    queryFn: async () => apiClient.get<{ data: UnderchatEndpointRow | null }>("/api/v1/underchat/webhook-endpoint"),
  });
}

export function useUnderchatEvents() {
  return useQuery({
    queryKey: EVENTS_KEY,
    queryFn: async () => apiClient.get<{ data: UnderchatEventRow[] }>("/api/v1/underchat/webhook-events"),
    refetchInterval: 15_000,
  });
}

export function useCreateUnderchatEndpoint() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async () => apiClient.post<{ data: UnderchatEndpointRow }>("/api/v1/underchat/webhook-endpoint", {}),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ENDPOINT_KEY });
    },
    onError: showApiError,
  });
}

export function usePatchUnderchatEndpoint() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (body: { secret?: string; is_active?: boolean }) =>
      apiClient.patch<{ data: UnderchatEndpointRow }>("/api/v1/underchat/webhook-endpoint", body),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ENDPOINT_KEY });
    },
    onError: showApiError,
  });
}
