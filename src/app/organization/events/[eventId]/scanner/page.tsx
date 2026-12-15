"use client";

import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { Html5Qrcode } from "html5-qrcode";
import { apiFetch } from "@/lib/client/api";
import { useAppData } from "@/lib/client/app-data";
import { patchEntityInSlice } from "@/lib/client/app-data-patchers";
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CameraOff,
  CheckCircle2,
  QrCode,
  Search,
  UserCheck,
} from "lucide-react";

type ScannerTab = "camera" | "manual";

interface CheckInScanResult {
  ok: boolean;
  ticketToken: string;
  message: string;
  participantName?: string;
  participantNim?: string;
}

interface LookupTicketRow {
  id: string;
  ticket_token: string;
  participant_name: string;
  participant_nim: string;
  participant_email: string;
  is_checked_in: boolean;
  checked_in_at: string | null;
  status: string;
  event_ticket_types?: { id?: string; name?: string } | null;
}

export default function FullscreenEventScannerPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = use(params);
  const { store, patchPayload } = useAppData();
  const event = store.events.find((e) => e.id === eventId);
  const eventTickets = store.tickets.filter((t) => t.event_id === eventId);
  const checkedInCount = eventTickets.filter((t) => t.is_checked_in).length;

  const [activeTab, setActiveTab] = useState<ScannerTab>("camera");
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [isChecking, setIsChecking] = useState(false);
  const [lastResult, setLastResult] = useState<CheckInScanResult | null>(null);

  // Manual NIM Search state
  const [nimQuery, setNimQuery] = useState("");
  const [isSearchingNim, setIsSearchingNim] = useState(false);
  const [nimResults, setNimResults] = useState<LookupTicketRow[] | null>(null);
  const [nimSearchError, setNimSearchError] = useState<string | null>(null);
  const [manualToken, setManualToken] = useState("");

  const scannerRef = useRef<Html5Qrcode | null>(null);
  const lastScanRef = useRef<{ token: string; ts: number }>({
    token: "",
    ts: 0,
  });
  const readerId = "hipmi-fullscreen-qr-reader";

  const performCheckIn = async (
    rawInput: string,
    method: "qr_scan" | "manual",
  ) => {
    const clean = rawInput.trim();
    if (!clean) return;
    if (method === "qr_scan") {
      const now = Date.now();
      if (
        lastScanRef.current.token === clean &&
        now - lastScanRef.current.ts < 3000
      ) {
        return;
      }
      lastScanRef.current = { token: clean, ts: now };
    }

    setIsChecking(true);
    try {
      const res = await apiFetch<{
        ticket: {
          id: string;
          ticket_token: string;
          participant_name: string;
          participant_nim: string;
          checked_in_at: string;
        };
      }>(`/api/v1/events/${encodeURIComponent(eventId)}/check-in`, {
        method: "POST",
        skipGlobalMutationEvent: true,
        body: { ticket_token: clean, method },
      });

      patchPayload((prev) => ({
        ...prev,
        issuedTickets: patchEntityInSlice(prev.issuedTickets, res.ticket.id, {
          is_checked_in: true,
          checked_in_at: res.ticket.checked_in_at,
        }),
      }));

      setNimResults((prev) =>
        prev
          ? prev.map((row) =>
              row.id === res.ticket.id
                ? {
                    ...row,
                    is_checked_in: true,
                    checked_in_at: res.ticket.checked_in_at,
                  }
                : row,
            )
          : prev,
      );

      setLastResult({
        ok: true,
        ticketToken: res.ticket.ticket_token,
        message: "Check-In Berhasil! Peserta Dinyatakan Hadir.",
        participantName: res.ticket.participant_name,
        participantNim: res.ticket.participant_nim,
      });
    } catch (err) {
      setLastResult({
        ok: false,
        ticketToken: clean,
        message:
          err instanceof Error
            ? err.message
            : "Tiket tidak valid atau sudah check-in.",
      });
    } finally {
      setIsChecking(false);
    }
  };

  const handleNimSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = nimQuery.trim();
    if (!clean) return;
    setIsSearchingNim(true);
    setNimSearchError(null);
    setLastResult(null);
    try {
      const res = await apiFetch<{ tickets: LookupTicketRow[] }>(
        `/api/v1/events/${encodeURIComponent(eventId)}/check-in?nim=${encodeURIComponent(clean)}`,
      );
      setNimResults(res.tickets || []);
      if (!res.tickets || res.tickets.length === 0) {
        setNimSearchError(
          `Tidak ditemukan peserta aktif dengan NIM "${clean}" pada event ini.`,
        );
      }
    } catch (err) {
      setNimResults(null);
      setNimSearchError(
        err instanceof Error ? err.message : "Gagal mencari peserta.",
      );
    } finally {
      setIsSearchingNim(false);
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
            const side = Math.max(
              200,
              Math.min(
                320,
                Math.floor(Math.min(viewfinderWidth, viewfinderHeight) * 0.72),
              ),
            );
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
          : "Kamera perangkat tidak tersedia. Pastikan izin kamera diizinkan.",
      );
    }
  };

  useEffect(() => {
    if (activeTab !== "camera") {
      void stopCamera();
    }
  }, [activeTab]);

  useEffect(() => {
    return () => {
      void stopCamera();
    };
  }, []);

  return (
    <div className="fixed inset-0 z-[100] bg-[#1D060A] text-white flex flex-col overflow-y-auto">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 px-4 sm:px-8 py-3.5 bg-[#2B0A10]/95 backdrop-blur-md border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href={`/organization/events/${eventId}`}
            className="min-h-[38px] px-3.5 py-1.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Database Tiket</span>
          </Link>
          <div className="min-w-0">
            <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#E8B577] block">
              Scanner Kehadiran Event
            </span>
            <h1 className="font-serif text-base sm:text-lg font-bold text-white truncate">
              {event?.title || "Memuat Event..."}
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="px-3.5 py-1.5 rounded-full bg-emerald-950/80 border border-emerald-400/30 text-emerald-200 font-mono text-xs font-bold">
            Hadir: {checkedInCount} / {eventTickets.length}
          </span>
        </div>
      </header>

      {/* Main Content Centered Console */}
      <main className="flex-1 w-full max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        {/* 2 Top Mode Tabs: Scan Kamera / Manual */}
        <div className="p-1.5 rounded-2xl bg-black/35 border border-white/15 grid grid-cols-2 gap-1.5 max-w-md mx-auto">
          <button
            type="button"
            onClick={() => setActiveTab("camera")}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
              activeTab === "camera"
                ? "bg-[#D8AA65] text-[#26090E] shadow-md"
                : "text-white/75 hover:text-white"
            }`}
          >
            <QrCode className="w-4 h-4" />
            <span>Scan Kamera</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("manual")}
            className={`min-h-[44px] px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
              activeTab === "manual"
                ? "bg-[#D8AA65] text-[#26090E] shadow-md"
                : "text-white/75 hover:text-white"
            }`}
          >
            <Search className="w-4 h-4" />
            <span>Manual (Cari NIM)</span>
          </button>
        </div>

        {/* Live Feedback Banner */}
        {lastResult && (
          <div
            className={`p-4 sm:p-5 rounded-2xl border flex items-start gap-3.5 text-xs shadow-lg ${
              lastResult.ok
                ? "bg-emerald-950/90 border-emerald-400/50 text-emerald-50"
                : "bg-rose-950/90 border-rose-400/50 text-rose-50"
            }`}
          >
            {lastResult.ok ? (
              <CheckCircle2 className="w-6 h-6 text-emerald-400 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="w-6 h-6 text-rose-400 shrink-0 mt-0.5" />
            )}
            <div className="space-y-1 flex-1">
              <strong className="font-serif text-lg block">
                {lastResult.message}
              </strong>
              {lastResult.participantName && (
                <p className="text-sm">
                  <strong>{lastResult.participantName}</strong> • NIM:{" "}
                  <span className="font-mono">{lastResult.participantNim}</span>
                </p>
              )}
              <p className="font-mono text-[11px] opacity-80">
                Token: {lastResult.ticketToken}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setLastResult(null)}
              className="text-xs opacity-75 hover:opacity-100 underline shrink-0 cursor-pointer"
            >
              Tutup
            </button>
          </div>
        )}

        {/* TAB 1: CAMERA SCANNER */}
        {activeTab === "camera" && (
          <section className="p-4 sm:p-5 rounded-xl bg-white/5 border border-white/15 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-serif text-lg font-bold text-white">
                  Pemindai QR &amp; Barcode E-Tiket
                </h2>
                <p className="text-xs text-white/65">
                  Sistem otomatis menolak tiket dari event lain dan mencegah check-in ganda.
                </p>
              </div>
              {cameraActive ? (
                <button
                  type="button"
                  onClick={() => void stopCamera()}
                  className="min-h-[42px] px-5 py-2 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <CameraOff className="w-4 h-4" />
                  <span>Matikan Kamera</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void startCamera()}
                  className="min-h-[42px] px-5 py-2 rounded-full bg-[#D8AA65] hover:bg-[#c89852] text-[#26090E] text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
                >
                  <Camera className="w-4 h-4" />
                  <span>Aktifkan Kamera</span>
                </button>
              )}
            </div>

            <div
              id={readerId}
              className="w-full min-h-[340px] sm:min-h-[420px] rounded-2xl bg-black/50 border-2 border-dashed border-[#E8B577]/40 overflow-hidden flex items-center justify-center"
            >
              {!cameraActive && (
                <div className="text-center space-y-3 px-6">
                  <QrCode className="w-14 h-14 text-[#E8B577] mx-auto opacity-85" />
                  <p className="text-sm text-white/80">
                    Tekan <strong>Aktifkan Kamera</strong> lalu arahkan ke QR Code E-Ticket peserta.
                  </p>
                </div>
              )}
            </div>

            {cameraError && (
              <div className="p-3.5 rounded-2xl bg-amber-950/80 border border-amber-400/40 text-xs text-amber-100">
                {cameraError}
              </div>
            )}
          </section>
        )}

        {/* TAB 2: MANUAL CHECK-IN BY NIM (PLUS TOKEN FALLBACK) */}
        {activeTab === "manual" && (
          <div className="space-y-4">
            <section className="p-4 sm:p-5 rounded-xl bg-white/5 border border-white/15 space-y-3.5">
              <div>
                <h2 className="font-serif text-lg font-bold text-white">
                  Cari Peserta Berdasarkan NIM
                </h2>
                <p className="text-xs text-white/65">
                  Masukkan NIM peserta untuk menampilkan detail tiketnya pada event ini lalu klik Tandai Hadir.
                </p>
              </div>

              <form onSubmit={handleNimSearch} className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <Search className="w-4 h-4 text-white/50 absolute left-4 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={nimQuery}
                    onChange={(e) => setNimQuery(e.target.value)}
                    placeholder="Ketik NIM peserta (contoh: 1301220001)..."
                    className="w-full pl-11 pr-4 py-3 rounded-xl bg-white/10 border border-white/20 text-sm font-mono text-white placeholder:text-white/45 focus:outline-none focus:ring-2 focus:ring-[#E8B577]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={isSearchingNim || !nimQuery.trim()}
                  className="min-h-[46px] px-6 py-3 rounded-xl bg-[#D8AA65] hover:bg-[#c89852] disabled:opacity-50 text-[#26090E] text-xs font-bold cursor-pointer"
                >
                  {isSearchingNim ? "Mencari..." : "Cari Data Peserta"}
                </button>
              </form>

              {nimSearchError && (
                <div className="p-3.5 rounded-2xl bg-amber-950/70 border border-amber-400/40 text-xs text-amber-100">
                  {nimSearchError}
                </div>
              )}

              {nimResults && nimResults.length > 0 && (
                <div className="space-y-3 pt-2">
                  {nimResults.map((row) => (
                    <div
                      key={row.id}
                      className="p-4 rounded-2xl bg-black/30 border border-[#E8B577]/35 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <strong className="font-serif text-lg text-white">
                            {row.participant_name}
                          </strong>
                          {row.event_ticket_types?.name && (
                            <span className="px-2.5 py-0.5 rounded-full bg-[#E8B577]/20 border border-[#E8B577]/45 text-[#E8B577] text-[10px] font-bold">
                              {row.event_ticket_types.name}
                            </span>
                          )}
                        </div>
                        <p className="font-mono text-xs text-white/80">
                          NIM: {row.participant_nim} • Token: {row.ticket_token}
                        </p>
                        <p className="text-[11px] text-white/60">
                          {row.participant_email}
                        </p>
                      </div>

                      {row.is_checked_in ? (
                        <span className="px-4 py-2 rounded-xl bg-emerald-950/80 border border-emerald-400/40 text-emerald-200 text-xs font-bold inline-flex items-center gap-1.5 shrink-0">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Sudah Hadir</span>
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={isChecking}
                          onClick={() =>
                            void performCheckIn(row.ticket_token, "manual")
                          }
                          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-2 shrink-0 cursor-pointer shadow-md"
                        >
                          <UserCheck className="w-4 h-4" />
                          <span>{isChecking ? "Menyimpan..." : "Tandai Hadir"}</span>
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Quick Fallback Manual Token Check-In */}
            <section className="p-5 sm:p-6 rounded-3xl bg-white/5 border border-white/10 space-y-3">
              <strong className="font-serif text-base text-white block">
                Atau Input Token Tiket Langsung
              </strong>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void performCheckIn(manualToken, "manual");
                  setManualToken("");
                }}
                className="flex flex-col sm:flex-row gap-2.5"
              >
                <input
                  type="text"
                  value={manualToken}
                  onChange={(e) => setManualToken(e.target.value)}
                  placeholder="Contoh: EVT-A1B2C3-9F8E7D6C5B4A"
                  className="flex-1 px-4 py-2.5 rounded-xl bg-white/10 border border-white/20 font-mono text-xs uppercase text-white placeholder:text-white/45"
                />
                <button
                  type="submit"
                  disabled={isChecking || !manualToken.trim()}
                  className="min-h-[42px] px-5 py-2.5 rounded-xl bg-white text-[#26090E] hover:bg-[#FCF8F6] disabled:opacity-40 text-xs font-bold cursor-pointer"
                >
                  Check-In Token
                </button>
              </form>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
