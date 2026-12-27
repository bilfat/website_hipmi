"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import {
  normalizeEventFromApi,
  upsertEntityInSlice,
} from "@/lib/client/app-data-patchers";
import { EventFormModal } from "@/components/organization/event-form-modal";
import { EventPreviewModal } from "@/components/organization/event-preview-modal";
import type { AppEvent, EventTicketType } from "@/types/domain";
import {
  Calendar,
  CalendarCheck,
  CheckCircle2,
  Copy,
  Database,
  Edit3,
  Eye,
  Globe,
  Lock,
  MapPin,
  Plus,
  QrCode,
  Search,
  Ticket,
  Users,
} from "lucide-react";

export default function OrganizationEventsPage() {
  const { store, currentUser, permissions, patchPayload } = useAppData();

  const myCompartment = store.compartments.find(
    (c) => c.id === permissions?.managedCompartmentId,
  );
  const myField = store.fields.find(
    (f) => f.id === permissions?.managedFieldId,
  );

  const isCompScoped = Boolean(
    (permissions?.isKakom || permissions?.isStaff) &&
      !permissions?.isTopManagement &&
      !permissions?.isSystemAdmin,
  );
  const isKabid = Boolean(permissions?.isKabid && !permissions?.isTopManagement && !permissions?.isSystemAdmin);
  const isUnitScoped = isCompScoped || isKabid;
  const myUnitName = myCompartment?.name || myField?.name || "";

  const allEvents = useMemo(() => {
    const fieldCompIds =
      isKabid && permissions?.managedFieldId
        ? new Set(
            store.compartments
              .filter((c) => c.field_id === permissions.managedFieldId)
              .map((c) => c.id),
          )
        : null;
    const fieldCompNames =
      isKabid && permissions?.managedFieldId
        ? new Set(
            store.compartments
              .filter((c) => c.field_id === permissions.managedFieldId)
              .map((c) => c.name),
          )
        : null;

    return store.events.filter((evt) => {
      if (isCompScoped && permissions?.managedCompartmentId) {
        return (
          !evt.project_id &&
          (evt.compartment_id === permissions.managedCompartmentId ||
            (myCompartment?.name ? evt.organizer_unit === myCompartment.name : false))
        );
      }
      if (isKabid && permissions?.managedFieldId) {
        return (
          !evt.project_id &&
          (evt.field_id === permissions.managedFieldId ||
            (evt.compartment_id ? Boolean(fieldCompIds?.has(evt.compartment_id)) : false) ||
            Boolean(fieldCompNames?.has(evt.organizer_unit)) ||
            (myField?.name ? evt.organizer_unit === myField.name : false))
        );
      }
      return true;
    });
  }, [store.events, store.compartments, isCompScoped, isKabid, permissions, myCompartment, myField]);

  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [visibilityFilter, setVisibilityFilter] = useState("all");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingEvent, setEditingEvent] = useState<AppEvent | null>(null);
  const [previewEvent, setPreviewEvent] = useState<AppEvent | null>(null);

  const filteredEvents = useMemo(() => {
    return allEvents.filter((evt) => {
      if (categoryFilter !== "all" && evt.category !== categoryFilter) return false;
      if (
        visibilityFilter !== "all" &&
        (evt.ticket_visibility || "public") !== visibilityFilter
      ) {
        return false;
      }
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const tt = store.ticket_types.find((t) => t.event_id === evt.id);
        const matches =
          evt.title.toLowerCase().includes(q) ||
          evt.organizer_unit.toLowerCase().includes(q) ||
          evt.location.toLowerCase().includes(q) ||
          (tt?.name || "").toLowerCase().includes(q);
        if (!matches) return false;
      }
      return true;
    });
  }, [allEvents, categoryFilter, visibilityFilter, searchTerm, store.ticket_types]);

  const scopedEventIds = useMemo(
    () => new Set(allEvents.map((e) => e.id)),
    [allEvents],
  );
  const scopedTickets = isUnitScoped
    ? store.tickets.filter((t) => scopedEventIds.has(t.event_id))
    : store.tickets;
  const scopedReservations = isUnitScoped
    ? store.reservations.filter((r) => scopedEventIds.has(r.event_id))
    : store.reservations;

  const totalIssuedTickets = scopedTickets.length;
  const totalCheckedIn = scopedTickets.filter((t) => t.is_checked_in).length;
  const pendingPayments = scopedReservations.filter(
    (r) => r.registration_status === "pending_verification",
  ).length;

  const getPrimaryTicketType = (eventId: string): EventTicketType | null =>
    store.ticket_types.find((t) => t.event_id === eventId) ?? null;

  const getEventTicketTypes = (eventId: string): EventTicketType[] =>
    store.ticket_types.filter((t) => t.event_id === eventId);

  const handleTogglePublish = async (evt: AppEvent) => {
    const nextStatus = evt.status === "published" ? "draft" : "published";
    setTogglingId(evt.id);
    try {
      const res = await apiFetch<{ event: Record<string, unknown> }>(
        `/api/v1/events/${encodeURIComponent(evt.id)}`,
        {
          method: "PATCH",
          skipGlobalMutationEvent: true,
          body: { status: nextStatus },
        },
      );
      patchPayload(
        (prev) => ({
          ...prev,
          events: upsertEntityInSlice(
            prev.events,
            normalizeEventFromApi(
              res.event,
              prev.events.find((item) => item.id === evt.id),
            ),
          ),
        }),
        { touchesPublicSlice: true },
      );
      setFeedback(
        nextStatus === "published"
          ? `Event "${evt.title}" kini aktif tayang.`
          : `Event "${evt.title}" dinonaktifkan (Non-Aktif Tayang).`,
      );
    } catch (err) {
      setFeedback(
        err instanceof Error ? err.message : "Gagal mengubah status tayang event.",
      );
    } finally {
      setTogglingId(null);
    }
  };

  const canManageSingleEvent = (evt: AppEvent): boolean => {
    if (permissions?.isSystemAdmin) return true;
    if (permissions?.isTopManagement && !permissions?.isKakom && !permissions?.isKabid && (permissions?.managedProjectIds.length ?? 0) === 0) {
      return false;
    }
    const proj = evt.project_id
      ? store.projects.find((p) => p.id === evt.project_id)
      : null;
    if (currentUser?.id && evt.lead_organizer_user_id === currentUser.id) return true;
    if (evt.project_id && permissions?.managedProjectIds.includes(evt.project_id)) {
      return true;
    }
    if (permissions?.isKabid && !evt.project_id && !evt.compartment_id) {
      const compNames = new Set(
        store.compartments
          .filter((c) => c.field_id === permissions.managedFieldId)
          .map((c) => c.name),
      );
      if (
        !compNames.has(evt.organizer_unit) &&
        (evt.field_id
          ? permissions.managedFieldIds.includes(evt.field_id)
          : myField?.name === evt.organizer_unit)
      ) {
        return true;
      }
    }
    if (permissions?.isKakom) {
      if (evt.compartment_id && permissions.managedCompartmentIds.includes(evt.compartment_id)) {
        return true;
      }
      if (proj?.compartment_id && permissions.managedCompartmentIds.includes(proj.compartment_id)) {
        return true;
      }
    }
    if (
      permissions?.isStaff &&
      !evt.project_id &&
      evt.compartment_id &&
      permissions.managedCompartmentIds.includes(evt.compartment_id)
    ) {
      return true;
    }
    return false;
  };

  const canScanSingleEvent = (evt: AppEvent): boolean => {
    if (canManageSingleEvent(evt)) return true;
    if (!permissions?.isStaff) return false;
    const proj = evt.project_id
      ? store.projects.find((p) => p.id === evt.project_id)
      : null;
    return Boolean(
      (evt.compartment_id && permissions.managedCompartmentIds.includes(evt.compartment_id)) ||
        (proj?.compartment_id && permissions.managedCompartmentIds.includes(proj.compartment_id)),
    );
  };

  const canCreate =
    !permissions?.isTopManagement &&
    (Boolean(permissions?.canManageEvents) ||
      (permissions?.managedProjectIds.length ?? 0) > 0 ||
      Boolean(permissions?.isKakom) ||
      Boolean(isKabid));

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#AF7D66] font-bold">
            {isKabid
              ? `Event & Pemantauan ${myField?.name || "Bidang"}`
              : isUnitScoped
                ? `Event ${myUnitName || "Unit"}`
                : !canCreate
                  ? "Pemantauan Event, Tiket & Kehadiran (Read-Only)"
                  : "Manajemen Event, Ticketing & Presensi QR"}
          </span>
          <h1 className="font-serif text-lg sm:text-2xl font-bold text-wine-950 tracking-tight">
            {isUnitScoped ? `Event ${myUnitName || "Unit"}` : "Event"}
          </h1>
          <p className="text-xs text-[#5E524E] max-w-2xl">
            {isKabid
              ? `Buat dan kelola event tingkat ${myField?.name || "bidang Anda"}, sekaligus pantau event kompartemen bawahan secara view-only (event proker tampil di Pengelolaan Proker).`
              : isUnitScoped
                ? `Kelola acara unit ${myUnitName || ""} beserta jenis tiket, link private, database transaksi, walk-in kasir, dan scan kehadiran.`
                : !canCreate
                  ? "Pantau seluruh event gratis/berbayar lintas Proker dan Unit beserta kuota, status tayang, dan rekap database tiket peserta."
                  : "Kelola event gratis/berbayar (1 event = 1 jenis tiket utama), toggle status tayang, scan kehadiran, dan database tiket."}
          </p>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={() => {
              setEditingEvent(null);
              setFormOpen(true);
            }}
            className="min-h-[38px] px-4 py-1.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold inline-flex items-center gap-1.5 self-start sm:self-auto shrink-0 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Tambah Event</span>
          </button>
        )}
      </div>

      {feedback && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{feedback}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[
          {
            label: "Total Event",
            val: allEvents.length,
            sub: `${allEvents.filter((e) => e.status === "published").length} sedang tayang`,
            icon: CalendarCheck,
            tone: "bg-brand-burgundy/10 text-brand-burgundy",
          },
          {
            label: "Tiket Terbit",
            val: totalIssuedTickets,
            sub: "E-Tiket resmi peserta",
            icon: Ticket,
            tone: "bg-[#E8B577]/25 text-[#8A5A2B]",
          },
          {
            label: "Menunggu Verifikasi",
            val: pendingPayments,
            sub: "Bukti bayar QRIS masuk",
            icon: Users,
            tone: "bg-amber-500/12 text-amber-700",
          },
          {
            label: "Presensi Hadir",
            val: totalCheckedIn,
            sub: "Check-in QR & NIM manual",
            icon: QrCode,
            tone: "bg-emerald-500/12 text-emerald-700",
          },
        ].map((k) => {
          const Icon = k.icon;
          return (
            <div
              key={k.label}
              className="p-3 sm:p-4 rounded-xl bg-white border border-[#E6DCD6] flex flex-col justify-between"
            >
              <div className="flex items-start justify-between gap-2 pb-1.5">
                <span className="text-[11px] font-semibold text-[#5E524E]">
                  {k.label}
                </span>
                <div
                  className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg flex items-center justify-center shrink-0 ${k.tone}`}
                >
                  <Icon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                </div>
              </div>
              <div>
                <strong className="font-serif text-xl sm:text-2xl font-bold text-wine-950 leading-none block tabular-nums">
                  {k.val}
                </strong>
                <span className="text-[11px] text-[#5E524E] mt-1 block">
                  {k.sub}
                </span>
              </div>
            </div>
          );
        })}
      </div>

      {/* Filter Bar */}
      <div className="p-4 rounded-2xl bg-white/95 border border-[#E9E1DC] shadow-sm flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-3.5 h-3.5 text-neutral-light absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Cari nama event, jenis tiket, unit, atau lokasi..."
            className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs text-wine-950 focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand-burgundy/20"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs text-wine-950"
        >
          <option value="all">Semua Tipe (Gratis/Berbayar)</option>
          <option value="gratis">Gratis</option>
          <option value="berbayar">Berbayar</option>
        </select>
        <select
          value={visibilityFilter}
          onChange={(e) => setVisibilityFilter(e.target.value)}
          className="px-3.5 py-2.5 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs text-wine-950"
        >
          <option value="all">Semua Visibilitas</option>
          <option value="public">Public</option>
          <option value="private">Private (/invite)</option>
        </select>
      </div>

      {/* Events Table */}
      <div className="rounded-xl bg-white border border-[#E6DCD6] overflow-hidden">
        {filteredEvents.length === 0 ? (
          <div className="p-8 text-center text-xs text-[#5E524E]">
            Belum ada event yang terdaftar. Klik <strong>Tambah Event</strong> untuk membuat event baru.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[900px]">
              <thead className="bg-[#FAF6F3] border-b border-[#EDE4DF]">
                <tr className="text-[11px] font-mono uppercase tracking-wider text-[#5E524E]">
                  <th className="py-2.5 px-3 font-semibold">Nama Event</th>
                  <th className="py-2.5 px-3 font-semibold">Jenis Tiket</th>
                  <th className="py-2.5 px-3 font-semibold">Kuota</th>
                  <th className="py-2.5 px-3 font-semibold">Sisa Kuota</th>
                  <th className="py-2.5 px-3 font-semibold">Status Tayang</th>
                  <th className="py-2.5 px-3 text-right font-semibold">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E9E1DC]/70 text-xs">
                {filteredEvents.map((evt) => {
                  const eventTiers = getEventTicketTypes(evt.id);
                  const tt = eventTiers[0] ?? null;
                  const totalQuota = eventTiers.reduce(
                    (sum, tier) => sum + (tier.quota_total ?? 0),
                    0,
                  );
                  const soldCount = eventTiers.reduce(
                    (sum, tier) => sum + (tier.quota_sold ?? 0),
                    0,
                  );
                  const reservedCount = eventTiers.reduce(
                    (sum, tier) => sum + (tier.quota_reserved ?? 0),
                    0,
                  );
                  const remaining = Math.max(0, totalQuota - soldCount - reservedCount);
                  const minPrice =
                    eventTiers.length > 0
                      ? Math.min(...eventTiers.map((tier) => tier.price ?? 0))
                      : 0;
                  const isPublished = evt.status === "published";
                  const isPrivate = evt.ticket_visibility === "private";
                  const canManageRow = canManageSingleEvent(evt);
                  const canScanRow = canScanSingleEvent(evt);

                  return (
                    <tr
                      key={evt.id}
                      className="hover:bg-[#FCF8F6]/70 transition-colors"
                    >
                      <td className="py-3.5 px-4 sm:px-5 max-w-[270px]">
                        <div className="space-y-1">
                          <p className="font-serif font-bold text-sm text-wine-950 truncate">
                            {evt.title}
                          </p>
                          <div className="flex flex-wrap items-center gap-2 text-[11px] text-neutral-dark">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="w-3 h-3 text-brand-burgundy" />
                              {new Date(evt.schedule_start).toLocaleDateString("id-ID", {
                                day: "numeric",
                                month: "short",
                                year: "numeric",
                              })}
                            </span>
                            <span>•</span>
                            <span className="inline-flex items-center gap-1 truncate max-w-[140px]">
                              <MapPin className="w-3 h-3 text-[#AF7D66] shrink-0" />
                              <span className="truncate">{evt.location}</span>
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                            <span
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border inline-flex items-center gap-1 ${
                                isPrivate
                                  ? "bg-amber-50 text-amber-800 border-amber-200"
                                  : "bg-emerald-50 text-emerald-800 border-emerald-200"
                              }`}
                            >
                              {isPrivate ? (
                                <Lock className="w-2.5 h-2.5" />
                              ) : (
                                <Globe className="w-2.5 h-2.5" />
                              )}
                              {isPrivate ? "Private" : "Public"}
                            </span>
                            {isKabid && !canManageRow && (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#FAF6F3] text-[#8C563E] border border-[#E6DCD6] inline-flex items-center gap-1">
                                <Eye className="w-2.5 h-2.5" />
                                Pantau Kompartemen (View-Only)
                              </span>
                            )}
                            {isPrivate && evt.invite_token && (
                              <button
                                type="button"
                                onClick={() => {
                                  const link = `${window.location.origin}/invite/${evt.invite_token}`;
                                  void navigator.clipboard.writeText(link);
                                  setCopiedId(evt.id);
                                  setTimeout(() => setCopiedId(null), 2000);
                                }}
                                className="text-[10px] font-mono font-semibold px-2 py-0.5 rounded-full bg-white border border-[#E9E1DC] hover:border-brand-burgundy/40 text-brand-burgundy inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Copy className="w-2.5 h-2.5" />
                                {copiedId === evt.id ? "Link Tersalin!" : "Salin Invite Link"}
                              </button>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="space-y-1">
                          <span className="px-2.5 py-1 rounded-full bg-brand-burgundy/10 border border-brand-burgundy/25 text-brand-burgundy font-bold text-[11px] inline-block">
                            {eventTiers.length > 1
                              ? `${eventTiers.length} Kategori Tiket`
                              : tt?.name || "Tiket Reguler"}
                          </span>
                          <span className="block font-mono text-[11px] font-semibold text-wine-950">
                            {evt.category === "berbayar" && minPrice > 0
                              ? eventTiers.length > 1
                                ? `Mulai Rp ${minPrice.toLocaleString("id-ID")}`
                                : `Rp ${minPrice.toLocaleString("id-ID")}`
                              : "Gratis"}
                          </span>
                          {eventTiers.length > 1 && (
                            <span className="block text-[10px] text-neutral-light max-w-[180px] truncate">
                              {eventTiers.map((t) => t.name).join(" • ")}
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="py-3.5 px-4 font-mono font-bold text-wine-950 whitespace-nowrap">
                        {totalQuota} tiket
                      </td>

                      <td className="py-3.5 px-4 font-mono whitespace-nowrap">
                        <span
                          className={`font-bold ${
                            remaining === 0 ? "text-rose-700" : "text-emerald-700"
                          }`}
                        >
                          {remaining} sisa
                        </span>
                        <span className="block text-[10px] text-neutral-light">
                          {soldCount} terjual • {reservedCount} hold
                        </span>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        {canManageRow ? (
                          <button
                            type="button"
                            disabled={togglingId === evt.id}
                            onClick={() => void handleTogglePublish(evt)}
                            className={`min-h-[34px] px-3 py-1 rounded-full border text-[11px] font-semibold transition-colors cursor-pointer ${
                              isPublished
                                ? "bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100"
                                : "bg-neutral-100 border-neutral-200 text-neutral-700 hover:bg-neutral-200"
                            }`}
                            title="Klik untuk ubah status Tayang / Non-Aktif Tayang"
                          >
                            {togglingId === evt.id
                              ? "Menyimpan..."
                              : isPublished
                                ? "Tayang"
                                : "Non-Aktif Tayang"}
                          </button>
                        ) : (
                          <span
                            className={`inline-block px-3 py-1 rounded-full border text-[11px] font-semibold ${
                              isPublished
                                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                                : "bg-neutral-100 border-neutral-200 text-neutral-700"
                            }`}
                          >
                            {isPublished ? "Tayang" : "Non-Aktif Tayang"}
                          </span>
                        )}
                      </td>

                      <td className="py-3.5 px-4 sm:px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => setPreviewEvent(evt)}
                            className="min-h-[36px] px-2.5 py-1.5 rounded-full bg-[#FCF8F6] border border-[#E9E1DC] hover:border-brand-burgundy/40 text-wine-950 font-semibold inline-flex items-center gap-1 cursor-pointer"
                            title="Lihat Informasi Event"
                          >
                            <Eye className="w-3.5 h-3.5 text-brand-burgundy" />
                            <span>Lihat</span>
                          </button>

                          {canManageRow && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingEvent(evt);
                                setFormOpen(true);
                              }}
                              className="min-h-[36px] px-2.5 py-1.5 rounded-full bg-white border border-[#E9E1DC] hover:border-brand-burgundy/40 text-wine-950 font-semibold inline-flex items-center gap-1 cursor-pointer"
                              title="Edit Event"
                            >
                              <Edit3 className="w-3.5 h-3.5 text-neutral-dark" />
                              <span>Edit</span>
                            </button>
                          )}

                          {canScanRow && (
                            <Link
                              href={`/organization/events/${evt.id}/scanner`}
                              className="min-h-[36px] px-3 py-1.5 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white font-semibold inline-flex items-center gap-1 shadow-xs"
                            >
                              <QrCode className="w-3.5 h-3.5" />
                              <span>Scan Kehadiran</span>
                            </Link>
                          )}

                          <Link
                            href={`/organization/events/${evt.id}`}
                            className="min-h-[36px] px-3 py-1.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white font-semibold inline-flex items-center gap-1 shadow-xs"
                          >
                            <Database className="w-3.5 h-3.5" />
                            <span>Database Tiket</span>
                          </Link>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Unified Create / Edit Event Modal */}
      <EventFormModal
        isOpen={formOpen}
        onClose={() => {
          setFormOpen(false);
          setEditingEvent(null);
        }}
        existingEvent={editingEvent}
        existingTicketType={
          editingEvent ? getPrimaryTicketType(editingEvent.id) : null
        }
        isUnitScoped={isUnitScoped}
        unitName={myUnitName}
        onSuccess={(msg) => setFeedback(msg)}
      />

      {/* Detail Preview Popup (Lihat) */}
      <EventPreviewModal
        event={previewEvent}
        ticketType={previewEvent ? getPrimaryTicketType(previewEvent.id) : null}
        onClose={() => setPreviewEvent(null)}
        onEdit={
          previewEvent && canManageSingleEvent(previewEvent)
            ? () => {
                setEditingEvent(previewEvent);
                setFormOpen(true);
              }
            : undefined
        }
      />
    </div>
  );
}
