"use client";

import { useEffect, useState } from "react";
import type { TicketSalesPhase } from "@/types/domain";
import { apiFetch } from "./api";

export interface TicketEventType {
  id: string;
  event_id: string;
  name: string;
  description: string;
  price: number;
  quota_total: number;
  quota_reserved: number;
  quota_sold: number;
  sales_start?: string;
  sales_end?: string;
  sales_phase?: TicketSalesPhase;
  status: string;
}

export interface TicketEventDetail {
  id: string;
  title: string;
  organizer_unit: string;
  category?: "gratis" | "berbayar";
  schedule_start: string;
  location: string;
  status: string;
  event_ticket_types: TicketEventType[];
}

export function useTicketEventDetail(
  eventId: string,
  inviteToken?: string | null,
) {
  const [event, setEvent] = useState<TicketEventDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    const query = inviteToken?.trim()
      ? `?invite=${encodeURIComponent(inviteToken.trim())}`
      : "";
    void apiFetch<{ event: TicketEventDetail }>(
      `/api/v1/events/${encodeURIComponent(eventId)}${query}`,
      { signal: controller.signal, cache: "no-store" },
    ).then(({ event: detail }) => {
      if (!controller.signal.aborted) setEvent(detail);
    }).catch((cause: unknown) => {
      if (!controller.signal.aborted) {
        setError(cause instanceof Error ? cause.message : "Gagal memuat tiket acara.");
      }
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [eventId, inviteToken]);

  return { event, loading, error };
}
