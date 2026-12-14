"use client";

import { use, useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import { patchEntityInSlice } from "@/lib/client/app-data-patchers";
import {
  ArrowLeft,
  Camera,
  CameraOff,
  CheckCircle2,
  AlertTriangle,
  QrCode,
  Search,
} from "lucide-react";

interface ScanResult {
  ok: boolean;
  message: string;
  ticketToken: string;
  participantName?: string;
  participantNim?: string;
  code?: string;
}

export default function EventCameraScannerPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = use(params);
  const { store, patchPayload } = useAppData();
  const event = store.events.find((e) => e.id === eventId);

  const [cameraActive, setCameraActive] = useState(false);
  const [manualToken, setManualToken] = useState("");
  const [isChecking, setIsChecking] = useState(false);
  const [lastResult, setLastResult] = useState<ScanResult | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const scannerRef = useRef<{ stop: () => Promise<void>; clear: () => void } | null>(null);
  const checkingRef = useRef(false);
  const lastScannedRef = useRef<{ token: string; until: number }>({ token: "", until: 0 });
  const readerId = "hipmi-qr-camera-reader";

  const performCheckIn = async (token: string, method: "qr_scan" | "manual") => {
    const clean = token.trim().toUpperCase();
    if (!clean || checkingRef.current) return;
    if (
      method === "qr_scan" &&
      clean === lastScannedRef.current.token &&
      Date.now() < lastScannedRef.current.until
    ) {
      return;
    }
    checkingRef.current = true;
    lastScannedRef.current = { token: clean, until: Date.now() + 3000 };
    setIsChecking(true);
    try {
      const res = await apiFetch<{
        ticket: {
          id?: string;
          ticket_token: string;
          participant_name: string;
          participant_nim: string;
          checked_in_at?: string | null;
        };
      }>(`/api/v1/events/${encodeURIComponent(eventId)}/check-in`, {
        method: "POST",
        skipGlobalMutationEvent: true,
        body: { ticket_token: clean, method },
      });
      if (res.ticket?.id) {
        const ticketId = res.ticket.id;
        patchPayload((prev) => ({
          ...prev,
          issuedTickets: patchEntityInSlice(prev.issuedTickets, ticketId, {
            is_checked_in: true,
            checked_in_at: res.ticket.checked_in_at ?? new Date().toISOString(),
          }),
        }));
      }
      setLastResult({
        ok: true,
        ticketToken: res.ticket.ticket_token,
        participantName: res.ticket.participant_name,
        participantNim: res.ticket.participant_nim,
        message: "Check-in berhasil! Tiket valid untuk event ini.",
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Tiket tidak valid.";
      setLastResult({
        ok: false,
        ticketToken: clean,
        message: msg,
        code: msg.toLowerCase().includes("event lain") ? "WRONG_EVENT_TICKET" : "CHECK_IN_ERROR",
      });
    } finally {
      checkingRef.current = false;
      setIsChecking(false);
    }
  };

  const stopCamera = async () => {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
        scannerRef.current.clear();
      } catch {
        // ignore stop errors
      }
      scannerRef.current = null;
    }
    setCameraActive(false);
  };

  const startCamera = async () => {
    setCameraError(null);
    try {
      const { Html5Qrcode } = await import("html5-qrcode");
      const scanner = new Html5Qrcode(readerId);
      scannerRef.current = scanner;
      setCameraActive(true);
      await scanner.start(
        { facingMode: "environment" },
        {
          fps: 10,
          qrbox: (viewfinderWidth: number, viewfinderHeight: number) => {
            const side = Math.max(180, Math.min(260, Math.floor(Math.min(viewfinderWidth, viewfinderHeight) * 0.72)));
            return { width: side, height: side };
          },
        },
        (decodedText) => {
          void performCheckIn(decodedText, "qr_scan");
        },
        () => {
          // ignore per-frame scan misses
        },
      );
    } catch (err) {
      setCameraActive(false);
      setCameraError(
        err instanceof Error
          ? err.message
          : "Tidak dapat mengakses kamera perangkat. Pastikan izin kamera aktif.",
      );
    }
  };

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, []);

  return (
    <div className="max-w-3xl mx-auto space-y-6 pb-16">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={`/organization/events/${eventId}/check-in`}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-burgundy hover:underline"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Kembali ke Daftar Presensi</span>
        </Link>
        <span className="text-[10px] px-2.5 py-0.5 rounded-full font-mono font-bold uppercase bg-brand-burgundy/10 text-brand-burgundy">
          Scanner Kamera QR/Barcode
        </span>
      </div>

      <div className="space-y-1">
        <h1 className="font-serif text-2xl sm:text-3xl font-bold text-wine-950">
          Scanner Kehadiran: {event?.title || "Event"}
        </h1>
        <p className="text-xs text-neutral-dark">
          Arahkan kamera HP/laptop ke QR Code atau Barcode Code128 pada E-Tiket peserta. Sistem menolak otomatis tiket dari event lain.
        </p>
      </div>

      <section className="p-6 rounded-3xl bg-white border border-[#E9E1DC] shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-3">
          <strong className="font-serif text-base text-wine-950 inline-flex items-center gap-2">
            <QrCode className="w-4 h-4 text-brand-burgundy" />
            <span>Kamera Pemindai</span>
          </strong>
          {cameraActive ? (
            <button
              type="button"
              onClick={() => void stopCamera()}
              className="px-4 py-2 rounded-full bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <CameraOff className="w-3.5 h-3.5" />
              <span>Hentikan Kamera</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void startCamera()}
              className="px-5 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Aktifkan Kamera HP</span>
            </button>
          )}
        </div>

        <div
          id={readerId}
          className="w-full min-h-[260px] rounded-2xl bg-[#FCF8F6] border border-dashed border-[#E9E1DC] overflow-hidden flex items-center justify-center"
        >
          {!cameraActive && (
            <p className="text-xs text-neutral-dark px-6 text-center">
              Klik <strong>Aktifkan Kamera HP</strong> untuk memindai QR / Barcode E-Tiket secara langsung.
            </p>
          )}
        </div>

        {cameraError && (
          <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
            {cameraError}
          </div>
        )}
      </section>

      <section className="p-6 rounded-3xl bg-white border border-[#E9E1DC] shadow-sm space-y-3 text-xs">
        <strong className="font-serif text-base text-wine-950 block">
          Input Manual Token Tiket
        </strong>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void performCheckIn(manualToken, "manual");
            setManualToken("");
          }}
          className="flex flex-col sm:flex-row gap-2.5"
        >
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-neutral-light absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={manualToken}
              onChange={(e) => setManualToken(e.target.value)}
              placeholder="Contoh: EVT-A1B2C3-9F8E7D6C5B4A"
              className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-[#E9E1DC] font-mono text-xs uppercase"
            />
          </div>
          <button
            type="submit"
            disabled={isChecking || !manualToken.trim()}
            className="px-6 py-2.5 rounded-xl bg-wine-950 hover:bg-brand-burgundy disabled:opacity-40 text-white font-semibold"
          >
            {isChecking ? "Memeriksa..." : "Check-In"}
          </button>
        </form>
      </section>

      {lastResult && (
        <div
          className={`p-5 rounded-3xl border text-xs flex items-start gap-3 ${
            lastResult.ok
              ? "bg-emerald-50 border-emerald-200 text-emerald-950"
              : "bg-rose-50 border-rose-200 text-rose-950"
          }`}
        >
          {lastResult.ok ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
          )}
          <div className="space-y-1">
            <strong className="font-serif text-base block">{lastResult.message}</strong>
            <p className="font-mono text-[11px]">Token: {lastResult.ticketToken}</p>
            {lastResult.participantName && (
              <p>
                Peserta: <strong>{lastResult.participantName}</strong> ({lastResult.participantNim || "-"})
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
