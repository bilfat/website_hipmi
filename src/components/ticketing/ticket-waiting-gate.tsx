"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Clock3, ShieldCheck } from "lucide-react";
import { PublicShell } from "@/components/layout/public-shell";
import { apiFetch } from "@/lib/client/api";

type QueueState = {
  status: "waiting" | "admitted" | "processing" | "used" | "expired" | "closed" | "sold_out";
  queue_number: number;
  reservation_id?: string | null;
  poll_after_ms?: number;
  lease_until?: string | null;
};

export function TicketWaitingGate({
  eventId,
  children,
}: {
  eventId: string;
  children: ReactNode;
}) {
  const router = useRouter();
  const [state, setState] = useState<QueueState | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    async function poll(queue: QueueState) {
      if (stopped || !["waiting", "processing"].includes(queue.status)) return;
      const baseDelay = Math.max(8_000, queue.poll_after_ms ?? 10_000);
      const delay = (typeof document !== "undefined" && document.hidden ? 30_000 : baseDelay)
        + Math.floor(Math.random() * 3_000);
      timer = setTimeout(async () => {
        try {
          const latest = await apiFetch<QueueState>(
            `/api/v1/ticketing/queue?event_id=${encodeURIComponent(eventId)}`,
          );
          if (stopped) return;
          setState(latest);
          await poll(latest);
        } catch (cause) {
          if (stopped) return;
          setError(cause instanceof Error ? cause.message : "Gagal membaca antrean tiket.");
        }
      }, delay);
    }

    async function join() {
      try {
        const joined = await apiFetch<QueueState>("/api/v1/ticketing/queue", {
          method: "POST",
          body: { event_id: eventId },
        });
        if (stopped) return;
        setState(joined);
        setError("");
        await poll(joined);
      } catch (cause) {
        if (stopped) return;
        setError(cause instanceof Error ? cause.message : "Gagal masuk antrean tiket.");
      }
    }

    void join();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [eventId, attempt]);

  useEffect(() => {
    if (state?.status === "used" && state.reservation_id) {
      router.replace(`/pendaftaran/${state.reservation_id}/status`);
    }
  }, [router, state?.status, state?.reservation_id]);

  if (state?.status === "admitted") return <>{children}</>;

  return (
    <PublicShell>
      <div className="mx-auto max-w-xl px-4 sm:px-6 py-16 sm:py-20 text-center" aria-live="polite">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-brand-burgundy/10 text-brand-burgundy">
          {state?.status === "waiting" ? <Clock3 className="h-7 w-7" /> : <ShieldCheck className="h-7 w-7" />}
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold text-wine-950">
          {state?.status === "waiting" ? "Menunggu Giliran Tiket" : "Antrean Pembelian Tiket"}
        </h1>
        <p className="mt-3 text-sm text-neutral-dark">
          {state?.status === "waiting"
            ? "Kami menerima pembeli secara bertahap agar proses pemesanan tetap lancar. Halaman ini akan memperbarui giliran Anda otomatis."
            : state?.status === "expired"
              ? "Giliran sebelumnya berakhir. Masuk kembali untuk mendapat nomor antrean baru."
              : state?.status === "sold_out"
                ? "Kuota tiket telah habis. Antrean untuk acara ini dihentikan."
                : state?.status === "closed"
                  ? "Penjualan tiket untuk acara ini sudah ditutup."
              : state?.status === "processing"
                ? "Pemesanan sedang diproses. Tunggu sebentar sebelum mencoba lagi."
                : "Menghubungkan ke antrean tiket..."}
        </p>
        {state?.status === "waiting" && (
          <p className="mt-6 rounded-xl border border-brand-burgundy/20 bg-surface-card px-5 py-4 text-sm font-semibold text-wine-950 tabular-nums">
            Nomor referensi antrean: {state.queue_number}
          </p>
        )}
        {error && <p role="alert" className="mt-5 text-sm text-status-error">{error}</p>}
        {(error || state?.status === "expired") && (
          <button
            type="button"
            onClick={() => {
              setError("");
              setState(null);
              setAttempt((value) => value + 1);
            }}
            className="mt-6 min-h-[44px] rounded-full bg-brand-burgundy hover:bg-brand-dark-wine px-6 py-3 text-sm font-semibold text-white transition-colors"
          >
            Coba Masuk Antrean Lagi
          </button>
        )}
        {(state?.status === "closed" || state?.status === "sold_out") && (
          <Link href="/aktivitas/agenda" className="mt-6 min-h-[44px] inline-flex items-center justify-center rounded-full border border-neutral-border px-6 py-3 text-sm font-semibold text-wine-950 hover:bg-surface-warm-white transition-colors">
            Kembali ke Agenda
          </Link>
        )}
      </div>
    </PublicShell>
  );
}
