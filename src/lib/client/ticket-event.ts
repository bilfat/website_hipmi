"use client";

import { useEffect, useState } from "react";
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
  sales_start: string;
  sales_end: string;
  status: string;
}

export interface TicketEventDetail {
  id: string;
  title: string;
  organizer_unit: string;
  schedule_start: string;
  location: string;
  status: string;
  event_ticket_types: TicketEventType[];
}

export function useTicketEventDetail(eventId: string) {
  const [event, setEvent] = useState<TicketEventDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    void apiFetch<{ event: TicketEventDetail }>(
      `/api/v1/events/${encodeURIComponent(eventId)}`,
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
  }, [eventId]);

  return { event, loading, error };
}
