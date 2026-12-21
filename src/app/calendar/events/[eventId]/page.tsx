"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { OrganizationShell } from "@/components/layout/organization-shell";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import {
  normalizeEventFromApi,
  upsertEntityInSlice,
} from "@/lib/client/app-data-patchers";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  Clock,
  MapPin,
  Users,
  Edit3,
  XCircle,
  CheckCircle2,
  Tag,
  Share2,
  ExternalLink,
  Ticket,
  AlertCircle
} from "lucide-react";

export default function EventDetailPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = use(params);
  const router = useRouter();
  const { store, patchPayload } = useAppData();

  const event = store.events.find((e) => e.id === eventId);
  const calEvent = !event ? (store.calendar_events ?? []).find((c) => c.id === eventId) : null;
  const ticketTypes = store.ticket_types.filter((t) => t.event_id === eventId);
  const leadUser = store.users.find((u) => u.id === event?.lead_organizer_user_id);

  const [notification, setNotification] = useState<string | null>(null);

  if (!event && calEvent) {
    const calStart = new Date(calEvent.start_time);
    const calEnd = new Date(calEvent.end_time);
    return (
      <OrganizationShell>
        <div className="max-w-4xl mx-auto space-y-6">
          <div className="flex items-center justify-between">
            <Link
              href="/organization/calendar"
              className="text-xs font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1"
            >
              <ChevronLeft className="w-4 h-4" />
              Kalender Organisasi
            </Link>
            <Link
              href={`/calendar/events/form?mode=edit&recordId=${calEvent.id}`}
              className="px-3.5 py-1.5 rounded-xl border border-wine-200 hover:bg-wine-50 text-wine-800 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Edit3 className="w-3.5 h-3.5" />
              Edit Jadwal
            </Link>
          </div>
          <div className="p-6 sm:p-8 rounded-2xl bg-white border border-wine-100 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono font-bold bg-gold-50 text-brand-burgundy border border-gold-300">
                {calEvent.category}
              </span>
              <span className="px-2.5 py-0.5 rounded-full text-[11px] font-mono uppercase bg-surface-ivory text-wine-900 border border-wine-200">
                {calEvent.visibility === "public" ? "Publik" : "Internal"}
              </span>
            </div>
            <h1 className="font-serif text-2xl sm:text-3xl font-bold text-wine-950">{calEvent.title}</h1>
            <p className="text-xs sm:text-sm text-neutral-dark leading-relaxed">
              {calEvent.description || "Tidak ada deskripsi tambahan."}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-wine-100 text-xs">
              <div className="flex items-center gap-2 text-wine-900">
                <Clock className="w-4 h-4 text-brand-burgundy" />
                <span>
                  {calStart.toLocaleString("id-ID", { timeZone: "Asia/Jakarta", hour12: false })} —{" "}
                  {calEnd.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Jakarta", hour12: false })} WIB
                </span>
              </div>
              <div className="flex items-center gap-2 text-wine-900">
                <MapPin className="w-4 h-4 text-brand-burgundy" />
                <span>{calEvent.location || "Lokasi belum ditentukan"}</span>
              </div>
            </div>
          </div>
        </div>
      </OrganizationShell>
    );
  }

  if (!event) {
    return (
      <OrganizationShell>
        <div className="p-12 text-center rounded-2xl bg-white border border-wine-100 space-y-4">
          <AlertCircle className="w-10 h-10 text-brand-burgundy mx-auto" />
          <h2 className="text-xl font-bold font-display text-wine-950">Jadwal / Agenda Tidak Ditemukan</h2>
          <p className="text-sm text-wine-600">ID "{eventId}" tidak terdaftar dalam sistem.</p>
          <Link
            href="/organization/calendar"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-burgundy text-white text-xs font-semibold"
          >
            <ChevronLeft className="w-4 h-4" /> Kembali ke Kalender
          </Link>
        </div>
      </OrganizationShell>
    );
  }

  const startDate = new Date(event.schedule_start);
  const endDate = new Date(event.schedule_end);

  const handleToggleStatus = async (newStatus: "draft" | "published" | "cancelled" | "completed") => {
    try {
      const res = await apiFetch<{ event: Record<string, unknown> }>(
        `/api/v1/events/${encodeURIComponent(event.id)}`,
        {
          method: "PATCH",
          skipGlobalMutationEvent: true,
          body: { status: newStatus },
        },
      );
      patchPayload(
        (prev) => ({
          ...prev,
          events: upsertEntityInSlice(
            prev.events,
            normalizeEventFromApi(
              res.event,
              prev.events.find((item) => item.id === event.id),
            ),
          ),
        }),
        { touchesPublicSlice: true },
      );
      setNotification(`Status agenda berhasil diubah menjadi: ${newStatus}`);
      setTimeout(() => setNotification(null), 3000);
    } catch (err) {
      setNotification(err instanceof Error ? err.message : "Gagal mengubah status agenda.");
    }
  };

  return (
    <OrganizationShell>
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Breadcrumbs */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Link
              href="/organization/calendar"
              className="text-xs font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1"
            >
              <ChevronLeft className="w-4 h-4" />
              Kalender Organisasi
            </Link>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href={`/calendar/events/form?mode=edit&recordId=${event.id}`}
              className="px-3.5 py-1.5 rounded-xl border border-wine-200 hover:bg-wine-50 text-wine-800 text-xs font-semibold inline-flex items-center gap-1.5 transition-all"
            >
              <Edit3 className="w-3.5 h-3.5" />
              Edit Jadwal
            </Link>
          </div>
        </div>

        {notification && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-medium flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{notification}</span>
          </div>
        )}

        {/* Hero Card */}
        <div className="p-6 sm:p-8 rounded-2xl bg-white border border-wine-100 shadow-sm space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-wine-100 pb-5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wider ${
                  event.visibility === "public"
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-slate-100 text-slate-700 border border-slate-200"
                }`}
              >
                {event.visibility === "public" ? "🌐 Publik" : "🔒 Internal"}
              </span>

              <span className="px-3 py-1 rounded-full text-xs font-semibold bg-brand-burgundy/10 text-brand-burgundy border border-brand-burgundy/20">
                {event.category.toUpperCase()}
              </span>

              <span className="px-3 py-1 rounded-full text-xs font-semibold bg-wine-50 text-wine-800 border border-wine-200">
                Unit: {event.organizer_unit}
              </span>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-xs text-wine-500 font-medium">Status Agenda:</span>
              <span
                className={`px-2.5 py-0.5 rounded text-xs font-bold uppercase ${
                  event.status === "published"
                    ? "bg-emerald-100 text-emerald-800"
                    : event.status === "cancelled"
                    ? "bg-rose-100 text-rose-800"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                {event.status}
              </span>
            </div>
          </div>

          <div>
            <h1 className="text-2xl sm:text-3xl font-display font-bold text-wine-950">
              {event.title}
            </h1>
            <p className="text-sm text-wine-700 mt-2 leading-relaxed whitespace-pre-line">
              {event.description}
            </p>
          </div>

          {/* Key Schedule Information */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 rounded-xl bg-surface-base border border-wine-100 text-xs sm:text-sm">
            <div className="space-y-1">
              <span className="text-wine-500 text-xs font-medium flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-brand-burgundy" /> Waktu Pelaksanaan (WIB)
              </span>
              <p className="font-semibold text-wine-900 font-mono">
                {startDate.toLocaleDateString("id-ID", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric"
                })}
              </p>
              <p className="text-wine-600 text-xs font-mono">
                {startDate.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", hour12: false })} -{" "}
                {endDate.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit", hour12: false })} WIB
              </p>
            </div>

            <div className="space-y-1">
              <span className="text-wine-500 text-xs font-medium flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-brand-burgundy" /> Lokasi / Ruangan
              </span>
              <p className="font-semibold text-wine-900">{event.location}</p>
              <p className="text-wine-500 text-xs">Penanggung Jawab: {leadUser?.full_name || event.organizer_unit}</p>
            </div>
          </div>

          {/* If Event has Tickets / Public Link */}
          {ticketTypes.length > 0 && (
            <div className="p-4 rounded-xl bg-wine-50/50 border border-wine-100 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Ticket className="w-4 h-4 text-brand-burgundy" />
                  <h4 className="font-bold text-xs uppercase tracking-wider text-wine-900">
                    Tiket & Pendaftaran Peserta
                  </h4>
                </div>
                <Link
                  href={`/aktivitas/agenda/${event.id}`}
                  className="text-xs font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1"
                >
                  Lihat Halaman Publik <ExternalLink className="w-3.5 h-3.5" />
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {ticketTypes.map((t) => (
                  <div key={t.id} className="p-3 rounded-lg bg-white border border-wine-100 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-wine-900">{t.name}</span>
                      <span className="font-semibold text-brand-burgundy">
                        {t.price === 0 ? "GRATIS" : `Rp ${t.price.toLocaleString("id-ID")}`}
                      </span>
                    </div>
                    <p className="text-[11px] text-wine-500">{t.description}</p>
                    <div className="text-[11px] text-wine-600 flex justify-between pt-1 border-t border-wine-50">
                      <span>Terjual: {t.quota_sold}</span>
                      <span>Total Kuota: {t.quota_total}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Admin / Action Controls */}
          <div className="pt-4 border-t border-wine-100 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs text-wine-500 font-medium">Ubah Status Cepat:</span>
              <button
                onClick={() => handleToggleStatus("published")}
                className="px-2.5 py-1 rounded text-xs font-semibold bg-emerald-100 text-emerald-800 hover:bg-emerald-200 transition-all"
              >
                Set Published
              </button>
              <button
                onClick={() => handleToggleStatus("cancelled")}
                className="px-2.5 py-1 rounded text-xs font-semibold bg-rose-100 text-rose-800 hover:bg-rose-200 transition-all"
              >
                Batalkan
              </button>
            </div>

            <div className="flex items-center gap-2">
              {event.project_id && (
                <Link
                  href={`/workspace/projects/${event.project_id}`}
                  className="text-xs font-medium text-wine-700 hover:text-brand-burgundy underline"
                >
                  Buka Proker Terkait
                </Link>
              )}
            </div>
          </div>
        </div>
      </div>
    </OrganizationShell>
  );
}
