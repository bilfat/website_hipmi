"use client";

import { use, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import {
  normalizeEventFromApi,
  normalizeFinanceTxFromApi,
  patchEntityInSlice,
  removeEntityFromSlice,
  upsertEntityInSlice,
} from "@/lib/client/app-data-patchers";
import { EditorialModal } from "@/components/ui/editorial-modal";
import {
  getEventPublicAvailability,
  isReservationUnpaidExpired,
} from "@/lib/event-sales-window";
import { formatCheckInDateTimeWib } from "@/lib/ticket-checkin-time";
import { EventFormModal } from "@/components/organization/event-form-modal";
import { EventPreviewModal } from "@/components/organization/event-preview-modal";
import type { TicketReservation } from "@/types/domain";
import {
  Banknote,
  CheckCircle2,
  ChevronLeft,
  Clock,
  Copy,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  Info,
  Mail,
  QrCode,
  Search,
  Send,
  ShoppingBag,
  Ticket,
  Users,
  Wallet,
  XCircle,
} from "lucide-react";

type OrderTab = "verifikasi" | "approve" | "pending_payment";

function csvCell(val: unknown): string {
  const s = String(val ?? "").replace(/"/g, '""');
  return `"${s}"`;
}

export default function EventDatabaseDetailPage({
  params,
}: {
  params: Promise<{ eventId: string }>;
}) {
  const { eventId } = use(params);
  const { store, currentUser, permissions, patchPayload } = useAppData();

  const event = store.events.find((e) => e.id === eventId);
  const linkedProj = event?.project_id
    ? store.projects.find((p) => p.id === event.project_id)
    : null;
  const canManageThisEvent = Boolean(
    event &&
      (permissions?.isSystemAdmin ||
        (currentUser?.id && event.lead_organizer_user_id === currentUser.id) ||
        (event.project_id && permissions?.managedProjectIds.includes(event.project_id)) ||
        (permissions?.isKabid &&
          !event.project_id &&
          !event.compartment_id &&
          Boolean(
            event.field_id && permissions.managedFieldIds.includes(event.field_id),
          )) ||
        (permissions?.isKakom &&
          ((event.compartment_id &&
            permissions.managedCompartmentIds.includes(event.compartment_id)) ||
            (linkedProj?.compartment_id &&
              permissions.managedCompartmentIds.includes(linkedProj.compartment_id)))) ||
        (permissions?.isStaff &&
          !event.project_id &&
          Boolean(
            event.compartment_id &&
              permissions.managedCompartmentIds.includes(event.compartment_id),
          ))),
  );
  const canScanThisEvent = Boolean(
    canManageThisEvent ||
      (event &&
        permissions?.isStaff &&
        ((event.compartment_id &&
          permissions.managedCompartmentIds.includes(event.compartment_id)) ||
          (linkedProj?.compartment_id &&
            permissions.managedCompartmentIds.includes(linkedProj.compartment_id)))),
  );
  const ticketTypes = store.ticket_types.filter((tt) => tt.event_id === eventId);
  const ticketTypeById = useMemo(() => {
    const map = new Map<string, (typeof ticketTypes)[number]>();
    for (const tt of ticketTypes) {
      map.set(tt.id, tt);
    }
    return map;
  }, [ticketTypes]);
  const primaryTicketType = ticketTypes[0] ?? null;
  const reservations = store.reservations.filter((r) => r.event_id === eventId);
  const tickets = store.tickets.filter((t) => t.event_id === eventId);

  const [activeTab, setActiveTab] = useState<OrderTab>("verifikasi");
  const [tierFilter, setTierFilter] = useState<string>("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [isTogglingStatus, setIsTogglingStatus] = useState(false);

  // Modals
  const [editEventOpen, setEditEventOpen] = useState(false);
  const [previewEventOpen, setPreviewEventOpen] = useState(false);
  const [tierInfoOpen, setTierInfoOpen] = useState(false);
  const [walkinOpen, setWalkinOpen] = useState(false);
  const [selectedProof, setSelectedProof] = useState<string | null>(null);
  const [rejectRes, setRejectRes] = useState<TicketReservation | null>(null);
  const [rejectReason, setRejectReason] = useState("");
  const [isRejecting, setIsRejecting] = useState(false);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [resendingTicketId, setResendingTicketId] = useState<string | null>(null);

  // Edit buyer modal state
  const [editingRes, setEditingRes] = useState<TicketReservation | null>(null);
  const [editName, setEditName] = useState("");
  const [editNim, setEditNim] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editFaculty, setEditFaculty] = useState("");
  const [editProdi, setEditProdi] = useState("");
  const [isSavingBuyer, setIsSavingBuyer] = useState(false);

  // Walk-in Kasir state
  const defaultFaculty = store.faculties[0]?.name || "Fakultas Ilmu Terapan";
  const [wiName, setWiName] = useState("");
  const [wiNim, setWiNim] = useState("");
  const [wiEmail, setWiEmail] = useState("");
  const [wiPhone, setWiPhone] = useState("");
  const [wiFaculty, setWiFaculty] = useState(defaultFaculty);
  const [wiProdi, setWiProdi] = useState("");

  useEffect(() => {
    if (store.faculties.length === 0) return;
    if (wiFaculty === "Umum / Eksternal") return;
    const matchedFac = store.faculties.find((f) => f.name === wiFaculty);
    if (!matchedFac) {
      setWiFaculty(store.faculties[0].name);
    }
  }, [store.faculties, wiFaculty]);
  const [wiMethod, setWiMethod] = useState<"qris" | "cash" | "free">(
    event?.category === "gratis" ? "free" : "qris",
  );
  const [wiTicketTypeId, setWiTicketTypeId] = useState<string>(
    () => ticketTypes[0]?.id || "",
  );
  const [wiCheckInNow, setWiCheckInNow] = useState(true);
  const [wiSubmitting, setWiSubmitting] = useState(false);
  const [wiError, setWiError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const hasActiveUnpaidReservation = useMemo(
    () =>
      reservations.some(
        (r) =>
          r.payment_status === "unpaid" &&
          r.registration_status === "reserved" &&
          new Date(r.reservation_expires_at).getTime() > nowMs,
      ),
    [reservations, nowMs],
  );

  useEffect(() => {
    if (!hasActiveUnpaidReservation) return;
    const timer = setInterval(() => setNowMs(Date.now()), 10_000);
    return () => clearInterval(timer);
  }, [hasActiveUnpaidReservation]);

  const ticketsByReservationId = useMemo(() => {
    const map = new Map<string, (typeof tickets)[number]>();
    for (const t of tickets) {
      if (t.reservation_id) map.set(t.reservation_id, t);
    }
    return map;
  }, [tickets]);

  const verificationRows = useMemo(
    () => reservations.filter((r) => r.payment_status === "pending_verification"),
    [reservations],
  );
  const approvedRows = useMemo(
    () =>
      reservations.filter(
        (r) =>
          (r.payment_status === "paid" || r.payment_status === "not_required") &&
          r.registration_status !== "cancelled" &&
          r.registration_status !== "expired",
      ),
    [reservations],
  );
  const pendingPaymentRows = useMemo(
    () =>
      reservations.filter(
        (r) =>
          (r.payment_status === "unpaid" || r.registration_status === "reserved") &&
          !isReservationUnpaidExpired(r, nowMs),
      ),
    [reservations, nowMs],
  );

  const filterSearch = (list: TicketReservation[]) => {
    const tierScoped =
      tierFilter === "all"
        ? list
        : list.filter((r) => r.ticket_type_id === tierFilter);
    const q = searchTerm.trim().toLowerCase();
    if (!q) return tierScoped;
    return tierScoped.filter((r) => {
      const t = ticketsByReservationId.get(r.id);
      const tierName = ticketTypeById.get(r.ticket_type_id)?.name || "";
      return (
        (r.order_code || "").toLowerCase().includes(q) ||
        r.participant_name.toLowerCase().includes(q) ||
        r.participant_nim.toLowerCase().includes(q) ||
        r.participant_email.toLowerCase().includes(q) ||
        r.participant_phone.toLowerCase().includes(q) ||
        tierName.toLowerCase().includes(q) ||
        (t?.ticket_token || "").toLowerCase().includes(q)
      );
    });
  };

  if (!event) {
    return (
      <div className="p-8 rounded-3xl bg-white border border-[#E9E1DC] text-center space-y-3 text-xs text-neutral-dark">
        <strong className="font-serif text-lg text-wine-950 block">
          Event Tidak Ditemukan
        </strong>
        <Link
          href="/organization/events"
          className="text-brand-burgundy font-semibold hover:underline"
        >
          ← Kembali ke Daftar Event
        </Link>
      </div>
    );
  }

  const totalRevenue = approvedRows.reduce((sum, r) => sum + (r.amount || 0), 0);
  const checkedInCount = tickets.filter((t) => t.is_checked_in).length;
  const totalSold =
    ticketTypes.length > 0
      ? ticketTypes.reduce((sum, tt) => sum + (tt.quota_sold ?? 0), 0)
      : approvedRows.length;
  const totalReserved = ticketTypes.reduce(
    (sum, tt) => sum + (tt.quota_reserved ?? 0),
    0,
  );
  const totalQuota = ticketTypes.reduce(
    (sum, tt) => sum + (tt.quota_total ?? 0),
    0,
  );

  const wiSelectedTier =
    ticketTypeById.get(wiTicketTypeId) ||
    ticketTypes.find(
      (tt) => tt.quota_total - tt.quota_reserved - tt.quota_sold > 0,
    ) ||
    primaryTicketType;

  const isPaidEvent =
    event.category === "berbayar" &&
    ((wiSelectedTier?.price ?? 0) > 0 ||
      ticketTypes.some((tt) => (tt.price ?? 0) > 0));
  const isWiTierPaid =
    event.category === "berbayar" && (wiSelectedTier?.price ?? 0) > 0;
  const qrisImg = event.qris_image_url || event.qris_demo_image || "";

  const handleTogglePublish = async () => {
    const nextStatus = event.status === "published" ? "draft" : "published";
    setIsTogglingStatus(true);
    try {
      const res = await apiFetch<{ event: Record<string, unknown> }>(
        `/api/v1/events/${encodeURIComponent(event.id)}`,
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
              prev.events.find((item) => item.id === event.id),
            ),
          ),
        }),
        { touchesPublicSlice: true },
      );
      setNotice(
        nextStatus === "published"
          ? "Event kini berstatus Tayang di portal publik."
          : "Event diubah menjadi Non-Aktif Tayang (Draf).",
      );
    } catch (err) {
      setNotice(err instanceof Error ? err.message : "Gagal mengubah status.");
    } finally {
      setIsTogglingStatus(false);
    }
  };

  const handleExportCsv = () => {
    const headers = [
      "ID Order",
      "Kode Tiket",
      "Channel",
      "Metode Bayar",
      "Nama Peserta",
      "NIM",
      "Email",
      "No Telepon",
      "Fakultas",
      "Prodi",
      "Jenis Tiket",
      "Nominal (Rp)",
      "Status Pembayaran",
      "Status Registrasi",
      "Status Kehadiran",
      "Waktu Check-In",
      "Tanggal Order",
    ];

    const lines = reservations.map((r) => {
      const t = ticketsByReservationId.get(r.id);
      return [
        r.order_code || r.id.slice(0, 8),
        t?.ticket_token || "-",
        r.sale_channel || "online",
        r.payment_method || (r.amount > 0 ? "qris" : "free"),
        r.participant_name,
        r.participant_nim,
        r.participant_email,
        r.participant_phone,
        r.participant_faculty,
        r.participant_study_program,
        ticketTypeById.get(r.ticket_type_id)?.name ||
          primaryTicketType?.name ||
          "Reguler",
        r.amount,
        r.payment_status,
        r.registration_status,
        t ? (t.is_checked_in ? "Hadir" : "Belum Hadir") : "-",
        formatCheckInDateTimeWib(t?.checked_in_at) || "-",
        r.created_at,
      ]
        .map(csvCell)
        .join(",");
    });

    const csv = `\uFEFF${[headers.map(csvCell).join(","), ...lines].join("\r\n")}`;
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Database-Tiket-${event.title.replace(/[^a-zA-Z0-9_-]+/g, "_")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleApprove = async (resRow: TicketReservation) => {
    setApprovingId(resRow.id);
    try {
      const res = await apiFetch<{
        ticket: { id?: string; ticket_token: string };
        email_delivery?: { status?: string; error?: string | null } | null;
        synced_transaction?: Record<string, unknown> | null;
      }>(
        `/api/v1/events/${encodeURIComponent(eventId)}/payments/${encodeURIComponent(resRow.id)}/verify`,
        {
          method: "POST",
          skipGlobalMutationEvent: true,
          body: { decision: "approve" },
        },
      );

      patchPayload(
        (prev) => ({
          ...prev,
          transactions: res.synced_transaction
            ? upsertEntityInSlice(
                prev.transactions,
                normalizeFinanceTxFromApi(res.synced_transaction),
                "prepend",
              )
            : prev.transactions,
          reservations: patchEntityInSlice(prev.reservations, resRow.id, {
            payment_status: "paid",
            registration_status: "issued",
          }),
          issuedTickets:
            res.ticket?.id
              ? upsertEntityInSlice(prev.issuedTickets, {
                  id: res.ticket.id,
                  reservation_id: resRow.id,
                  event_id: eventId,
                  ticket_type_id: resRow.ticket_type_id,
                  ticket_token: res.ticket.ticket_token,
                  participant_name: resRow.participant_name,
                  participant_nim: resRow.participant_nim,
                  participant_email: resRow.participant_email,
                  issued_at: new Date().toISOString(),
                  is_checked_in: false,
                })
              : prev.issuedTickets,
          ticketTypes: patchEntityInSlice(
            prev.ticketTypes,
            resRow.ticket_type_id,
            (tt) => ({
              ...tt,
              quota_reserved: Math.max(0, tt.quota_reserved - 1),
              quota_sold: tt.quota_sold + 1,
            }),
          ),
        }),
        { touchesPublicSlice: true },
      );
      setNotice(
        `Pembayaran ${resRow.order_code || resRow.participant_name} disetujui! E-Tiket ${res.ticket.ticket_token} diterbitkan & dikirim ke email ${resRow.participant_email}.`,
      );
      setActiveTab("approve");
    } catch (err) {
      setNotice(
        err instanceof Error ? err.message : "Gagal menyetujui pembayaran.",
      );
    } finally {
      setApprovingId(null);
    }
  };

  const handleRejectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectRes || !rejectReason.trim()) return;
    setIsRejecting(true);
    try {
      await apiFetch(
        `/api/v1/events/${encodeURIComponent(eventId)}/payments/${encodeURIComponent(rejectRes.id)}/verify`,
        {
          method: "POST",
          skipGlobalMutationEvent: true,
          body: {
            decision: "reject",
            rejection_reason: rejectReason.trim(),
          },
        },
      );
      patchPayload(
        (prev) => ({
          ...prev,
          reservations: removeEntityFromSlice(prev.reservations, rejectRes.id),
          ticketTypes: patchEntityInSlice(
            prev.ticketTypes,
            rejectRes.ticket_type_id,
            (tt) => ({
              ...tt,
              quota_reserved: Math.max(0, tt.quota_reserved - 1),
            }),
          ),
        }),
        { touchesPublicSlice: true },
      );
      setNotice(
        `Pesanan ${rejectRes.order_code || rejectRes.participant_name} ditolak, foto bukti & reservasi dihapus otomatis, serta kuota dikembalikan.`,
      );
      setRejectRes(null);
      setRejectReason("");
    } catch (err) {
      setNotice(
        err instanceof Error ? err.message : "Gagal menolak pembayaran.",
      );
    } finally {
      setIsRejecting(false);
    }
  };

  const handleOpenProof = async (resRow: TicketReservation) => {
    if (!resRow.proof_file_name) {
      setSelectedProof("UNAVAILABLE");
      return;
    }
    if (resRow.proof_file_name.startsWith("http")) {
      setSelectedProof(resRow.proof_file_name);
      return;
    }
    try {
      const signed = await apiFetch<{ downloadUrl: string }>(
        `/api/v1/events/${encodeURIComponent(eventId)}/payments/${encodeURIComponent(resRow.id)}/proof`,
      );
      setSelectedProof(signed.downloadUrl);
    } catch {
      setSelectedProof("UNAVAILABLE");
    }
  };

  const openEditBuyer = (resRow: TicketReservation) => {
    setEditingRes(resRow);
    setEditName(resRow.participant_name);
    setEditNim(resRow.participant_nim);
    setEditEmail(resRow.participant_email);
    setEditPhone(resRow.participant_phone);
    setEditFaculty(resRow.participant_faculty);
    setEditProdi(resRow.participant_study_program);
  };

  const handleSaveBuyer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRes) return;
    setIsSavingBuyer(true);
    try {
      const updated = await apiFetch<{
        reservation: TicketReservation;
        ticket?: { id: string; participant_name: string; participant_nim: string; participant_email: string } | null;
      }>(
        `/api/v1/events/${encodeURIComponent(eventId)}/reservations/${encodeURIComponent(editingRes.id)}`,
        {
          method: "PATCH",
          skipGlobalMutationEvent: true,
          body: {
            participant_name: editName.trim(),
            participant_nim: editNim.trim(),
            participant_email: editEmail.trim(),
            participant_phone: editPhone.trim(),
            participant_faculty: editFaculty.trim(),
            participant_study_program: editProdi.trim(),
          },
        },
      );

      patchPayload((prev) => ({
        ...prev,
        reservations: upsertEntityInSlice(prev.reservations, updated.reservation),
        issuedTickets: updated.ticket?.id
          ? patchEntityInSlice(prev.issuedTickets, updated.ticket.id, {
              participant_name: updated.ticket.participant_name,
              participant_nim: updated.ticket.participant_nim,
              participant_email: updated.ticket.participant_email,
            })
          : prev.issuedTickets,
      }));
      setNotice(
        `Data peserta ${updated.reservation.participant_name} berhasil diperbarui.`,
      );
      setEditingRes(null);
    } catch (err) {
      setNotice(
        err instanceof Error ? err.message : "Gagal memperbarui data peserta.",
      );
    } finally {
      setIsSavingBuyer(false);
    }
  };

  const handleResendTicket = async (
    ticketId: string,
    ticketToken: string,
    email: string,
  ) => {
    setResendingTicketId(ticketId);
    try {
      await apiFetch(
        `/api/v1/events/${encodeURIComponent(eventId)}/tickets/${encodeURIComponent(ticketId)}/resend`,
        { method: "POST" },
      );
      setNotice(
        `E-Tiket ${ticketToken} berhasil dikirim ulang ke email ${email}.`,
      );
    } catch (err) {
      setNotice(
        err instanceof Error ? err.message : "Gagal mengirim ulang e-tiket.",
      );
    } finally {
      setResendingTicketId(null);
    }
  };

  const handleWalkinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setWiError(null);
    if (!wiName.trim() || !wiNim.trim() || !wiEmail.trim() || !wiPhone.trim()) {
      setWiError("Nama, NIM, Email, dan No WhatsApp wajib diisi lengkap.");
      return;
    }

    setWiSubmitting(true);
    try {
      const res = await apiFetch<{
        reservation: TicketReservation;
        ticket: {
          id: string;
          reservation_id: string;
          event_id: string;
          ticket_type_id: string;
          ticket_token: string;
          participant_name: string;
          participant_nim: string;
          participant_email: string;
          issued_at: string;
          is_checked_in: boolean;
          checked_in_at?: string | null;
        };
        email_delivery?: { status?: string } | null;
        synced_transaction?: Record<string, unknown> | null;
      }>(`/api/v1/events/${encodeURIComponent(eventId)}/walk-in`, {
        method: "POST",
        skipGlobalMutationEvent: true,
        body: {
          ticket_type_id: wiSelectedTier?.id,
          participant_name: wiName.trim(),
          participant_nim: wiNim.trim(),
          participant_email: wiEmail.trim(),
          participant_phone: wiPhone.trim(),
          participant_faculty: wiFaculty,
          participant_study_program: wiProdi.trim(),
          payment_method: isWiTierPaid
            ? wiMethod === "free"
              ? "cash"
              : wiMethod
            : "free",
          mark_checked_in: wiCheckInNow,
        },
      });

      patchPayload(
        (prev) => ({
          ...prev,
          transactions: res.synced_transaction
            ? upsertEntityInSlice(
                prev.transactions,
                normalizeFinanceTxFromApi(res.synced_transaction),
                "prepend",
              )
            : prev.transactions,
          reservations: upsertEntityInSlice(
            prev.reservations,
            res.reservation,
            "prepend",
          ),
          issuedTickets: upsertEntityInSlice(
            prev.issuedTickets,
            res.ticket,
            "prepend",
          ),
          ticketTypes: wiSelectedTier
            ? patchEntityInSlice(
                prev.ticketTypes,
                wiSelectedTier.id,
                (tt) => ({
                  ...tt,
                  quota_sold: tt.quota_sold + 1,
                }),
              )
            : prev.ticketTypes,
        }),
        { touchesPublicSlice: true },
      );

      setNotice(
        `Walk-In ${res.reservation.order_code || ""} diterbitkan! E-Tiket ${res.ticket.ticket_token} langsung aktif & dikirim ke ${res.ticket.participant_email}.`,
      );
      setWiName("");
      setWiNim("");
      setWiEmail("");
      setWiPhone("");
      setWiProdi("");
      setWalkinOpen(false);
      setActiveTab("approve");
    } catch (err) {
      setWiError(
        err instanceof Error ? err.message : "Gagal memproses walk-in order.",
      );
    } finally {
      setWiSubmitting(false);
    }
  };

  const inviteFullUrl =
    event.invite_token && typeof window !== "undefined"
      ? `${window.location.origin}/invite/${event.invite_token}`
      : event.invite_token
        ? `/invite/${event.invite_token}`
        : null;

  const tabs: { id: OrderTab; label: string; count: number }[] = [
    { id: "verifikasi", label: "Verifikasi", count: verificationRows.length },
    { id: "approve", label: "Approve", count: approvedRows.length },
    {
      id: "pending_payment",
      label: "Pending Payment",
      count: pendingPaymentRows.length,
    },
  ];

  const currentRows = filterSearch(
    activeTab === "verifikasi"
      ? verificationRows
      : activeTab === "approve"
        ? approvedRows
        : pendingPaymentRows,
  );

  return (
    <div className="space-y-6 pb-12">
      {/* Header & Top Action Controls */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <Link
            href="/organization/events"
            className="text-xs font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Kembali ke Daftar Event</span>
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-serif text-2xl sm:text-3xl font-bold text-wine-950 tracking-tight">
              {event.title}
            </h1>
            <span className="px-3 py-1 rounded-full bg-brand-burgundy/10 border border-brand-burgundy/25 text-brand-burgundy text-[11px] font-bold">
              {ticketTypes.length > 1
                ? `${ticketTypes.length} Kategori Tiket`
                : primaryTicketType?.name || "Tiket Reguler"}
            </span>
            {!canManageThisEvent && (
              <span className="px-2.5 py-0.5 rounded-full bg-[#FCF8F6] border border-[#E9E1DC] text-[#8C563E] text-[10px] font-mono font-bold uppercase">
                Mode Pantau (Read-Only)
              </span>
            )}
          </div>
          <p className="text-xs text-neutral-dark">
            Database Tiket • Penyelenggara:{" "}
            <strong className="text-wine-950">{event.organizer_unit}</strong> •
            Kuota: <strong className="font-mono">{totalQuota}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setPreviewEventOpen(true)}
            className="min-h-[38px] px-3.5 py-2 rounded-full bg-white border border-[#E9E1DC] hover:border-brand-burgundy/40 text-wine-950 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5 text-brand-burgundy" />
            <span>Lihat</span>
          </button>

          {canManageThisEvent && (
            <button
              type="button"
              onClick={() => setEditEventOpen(true)}
              className="min-h-[38px] px-3.5 py-2 rounded-full bg-white border border-[#E9E1DC] hover:border-brand-burgundy/40 text-wine-950 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5 text-neutral-dark" />
              <span>Edit Event</span>
            </button>
          )}

          {canManageThisEvent ? (
            <button
              type="button"
              disabled={isTogglingStatus}
              onClick={() => void handleTogglePublish()}
              className={`min-h-[38px] px-3.5 py-2 rounded-full text-xs font-semibold border cursor-pointer ${
                event.status === "published"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : "bg-neutral-100 border-neutral-200 text-neutral-700"
              }`}
            >
              {event.status === "published" ? "Tayang" : "Non-Aktif Tayang"}
            </button>
          ) : (
            <span
              className={`min-h-[38px] px-3.5 py-2 rounded-full text-xs font-semibold border inline-flex items-center ${
                event.status === "published"
                  ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                  : "bg-neutral-100 border-neutral-200 text-neutral-700"
              }`}
            >
              {event.status === "published" ? "Tayang" : "Non-Aktif Tayang"}
            </span>
          )}

          <button
            type="button"
            onClick={handleExportCsv}
            className="min-h-[38px] px-4 py-2 rounded-full bg-[#FCF8F6] border border-[#E9E1DC] hover:border-brand-burgundy/40 text-wine-950 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-brand-burgundy" />
            <span>Export CSV</span>
          </button>

          {canScanThisEvent && (
            <Link
              href={`/organization/events/${event.id}/scanner`}
              className="min-h-[38px] px-4 py-2 rounded-full bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm"
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>Scan Kehadiran</span>
            </Link>
          )}

          {canManageThisEvent && (
            <button
              type="button"
              onClick={() => {
                const defaultTier =
                  ticketTypes.find(
                    (tt) => tt.quota_total - tt.quota_reserved - tt.quota_sold > 0,
                  ) || primaryTicketType;
                setWiTicketTypeId(defaultTier?.id || "");
                setWiMethod(
                  event.category === "berbayar" && (defaultTier?.price ?? 0) > 0
                    ? "qris"
                    : "free",
                );
                setWiError(null);
                setWalkinOpen(true);
              }}
              className="min-h-[38px] px-4 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
            >
              <ShoppingBag className="w-3.5 h-3.5" />
              <span>Walk-in Sale</span>
            </button>
          )}
        </div>
      </div>

      {/* Private Invite Banner */}
      {event.ticket_visibility === "private" && inviteFullUrl && (
        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <strong className="text-amber-950 block">
              Event Private Invite — Tidak Tampil di Katalog Publik
            </strong>
            <span className="font-mono text-[11px] text-amber-900 break-all">
              {inviteFullUrl}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard.writeText(inviteFullUrl);
              setCopiedInvite(true);
              setTimeout(() => setCopiedInvite(false), 2000);
            }}
            className="min-h-[34px] px-3.5 py-1.5 rounded-full bg-white border border-amber-300 text-amber-950 font-semibold inline-flex items-center gap-1.5 shrink-0 self-start sm:self-auto cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>{copiedInvite ? "Tersalin!" : "Salin Link Undangan"}</span>
          </button>
        </div>
      )}

      {notice && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{notice}</span>
          </div>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-[11px] font-semibold text-emerald-700 hover:underline cursor-pointer"
          >
            Tutup
          </button>
        </div>
      )}

      {/* 3 Event Stats Cards: Pendapatan, Tiket Terjual, Kehadiran */}
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 sm:gap-3.5">
        <div className="col-span-2 sm:col-span-1 p-3 sm:p-4 rounded-xl bg-white border border-[#E6DCD6] space-y-0.5">
          <div className="flex items-center justify-between text-[#5E524E]">
            <span className="text-[11px] font-semibold uppercase tracking-wider font-mono">
              Total Pendapatan
            </span>
            <Wallet className="w-4 h-4 text-brand-burgundy" />
          </div>
          <strong className="font-serif text-lg sm:text-2xl font-bold text-wine-950 block tabular-nums">
            Rp {totalRevenue.toLocaleString("id-ID")}
          </strong>
          <span className="text-[11px] text-[#5E524E] block">
            Dari {approvedRows.length} order terbayar (Online + Walk-In)
          </span>
        </div>

        <div className="p-3 sm:p-4 rounded-xl bg-white border border-[#E6DCD6] space-y-0.5">
          <div className="flex items-center justify-between text-[#5E524E]">
            <span className="text-[11px] font-semibold uppercase tracking-wider font-mono">
              Tiket Terjual
            </span>
            <Ticket className="w-4 h-4 text-[#8A5A2B]" />
          </div>
          <strong className="font-serif text-lg sm:text-2xl font-bold text-wine-950 block tabular-nums">
            {totalSold} / {totalQuota}
          </strong>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <span className="text-[11px] text-[#5E524E]">
              Sisa {Math.max(0, totalQuota - totalSold - totalReserved)} kuota • Hold 5m:{" "}
              {totalReserved}
            </span>
            {ticketTypes.length > 0 && (
              <button
                type="button"
                onClick={() => setTierInfoOpen(true)}
                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FCF8F6] hover:bg-brand-burgundy/10 border border-[#E6DCD6] text-[11px] font-semibold text-brand-burgundy cursor-pointer transition-colors shrink-0"
              >
                <Info className="w-3 h-3" />
                <span>Info Lengkap</span>
              </button>
            )}
          </div>
        </div>

        <div className="p-3 sm:p-4 rounded-xl bg-white border border-[#E6DCD6] space-y-0.5">
          <div className="flex items-center justify-between text-[#5E524E]">
            <span className="text-[11px] font-semibold uppercase tracking-wider font-mono">
              Kehadiran
            </span>
            <Users className="w-4 h-4 text-emerald-700" />
          </div>
          <strong className="font-serif text-lg sm:text-2xl font-bold text-emerald-700 block tabular-nums">
            {checkedInCount} / {tickets.length}
          </strong>
          <span className="text-[11px] text-[#5E524E] block">
            {tickets.length > 0
              ? `${Math.round((checkedInCount / tickets.length) * 100)}% sudah scan check-in`
              : "Belum ada peserta terbit"}
          </span>
        </div>
      </div>

      {/* 3 Status Tabs + Search Bar */}
      <div className="space-y-3.5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="p-1 rounded-xl bg-white border border-[#E6DCD6] inline-flex items-center gap-1 overflow-x-auto max-w-full">
            {tabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 cursor-pointer transition-all ${
                    isActive
                      ? "bg-brand-burgundy text-white shadow-sm"
                      : "text-neutral-dark hover:text-wine-950 hover:bg-[#FCF8F6]"
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-mono ${
                      isActive
                        ? "bg-white/20 text-white"
                        : "bg-[#FCF8F6] border border-[#E9E1DC] text-wine-950"
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2 sm:justify-end">
            {ticketTypes.length > 1 && (
              <select
                value={tierFilter}
                onChange={(e) => setTierFilter(e.target.value)}
                aria-label="Filter kategori tiket"
                className="px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs font-semibold text-wine-950"
              >
                <option value="all">
                  Semua Kategori ({ticketTypes.length})
                </option>
                {ticketTypes.map((tt) => (
                  <option key={tt.id} value={tt.id}>
                    {tt.name} (
                    {tt.price === 0
                      ? "Gratis"
                      : `Rp ${tt.price.toLocaleString("id-ID")}`}
                    )
                  </option>
                ))}
              </select>
            )}

            <div className="relative sm:w-80">
              <Search className="w-3.5 h-3.5 text-neutral-light absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Cari ID Order, nama, NIM, token..."
                className="w-full pl-9 pr-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs text-wine-950"
              />
            </div>
          </div>
        </div>

        {/* Orders Table */}
        <div className="rounded-xl bg-white border border-[#E6DCD6] overflow-hidden">
          {currentRows.length === 0 ? (
            <div className="p-8 text-center text-xs text-[#5E524E]">
              {activeTab === "verifikasi" &&
                "Tidak ada bukti pembayaran yang menunggu verifikasi."}
              {activeTab === "approve" &&
                "Belum ada peserta yang disetujui atau diterbitkan E-Ticket."}
              {activeTab === "pending_payment" &&
                "Tidak ada pesanan yang sedang menunggu pembayaran dalam sesi 5 menit saat ini."}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[920px]">
                <thead className="bg-[#FAF6F3] border-b border-[#EDE4DF]">
                  <tr className="text-[11px] font-mono uppercase tracking-wider text-[#5E524E]">
                    <th className="py-2.5 px-3 font-semibold">ID Order Unik</th>
                    <th className="py-2.5 px-3 font-semibold">Pembeli</th>
                    <th className="py-2.5 px-3 font-semibold">NIM &amp; Akademik</th>
                    <th className="py-2.5 px-3 font-semibold">Kategori &amp; Nominal</th>
                    <th className="py-2.5 px-3 font-semibold">
                      {activeTab === "approve" ? "E-Tiket & Kehadiran" : "Status"}
                    </th>
                    <th className="py-2.5 px-3 text-right font-semibold">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E9E1DC]/70 text-xs">
                  {currentRows.map((resRow) => {
                    const ticket = ticketsByReservationId.get(resRow.id);
                    const isWalkin = resRow.sale_channel === "walk_in";
                    const remainingSec = Math.max(
                      0,
                      Math.ceil(
                        (new Date(resRow.reservation_expires_at).getTime() - nowMs) / 1000,
                      ),
                    );
                    const remMin = Math.floor(remainingSec / 60);
                    const remSec = remainingSec % 60;

                    return (
                      <tr
                        key={resRow.id}
                        className="hover:bg-[#FCF8F6]/70 transition-colors"
                      >
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <strong className="font-mono text-brand-burgundy block">
                            {resRow.order_code || resRow.id.slice(0, 8)}
                          </strong>
                          <span
                            className={`mt-1 inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold border ${
                              isWalkin
                                ? "bg-[#E8B577]/20 border-[#E8B577]/50 text-[#7A4B18]"
                                : "bg-white border-[#E9E1DC] text-neutral-dark"
                            }`}
                          >
                            {isWalkin
                              ? `Walk-In (${(resRow.payment_method || "OTS").toUpperCase()})`
                              : "Online"}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 max-w-[220px]">
                          <strong className="font-serif text-sm text-wine-950 block truncate">
                            {resRow.participant_name}
                          </strong>
                          <span className="text-[11px] text-neutral-dark block truncate">
                            {resRow.participant_email}
                          </span>
                          <span className="text-[11px] font-mono text-neutral-light block">
                            {resRow.participant_phone}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 max-w-[220px]">
                          <strong className="font-mono text-wine-950 block">
                            {resRow.participant_nim}
                          </strong>
                          <span className="text-[11px] text-neutral-dark block truncate">
                            {resRow.participant_faculty}
                          </span>
                          <span className="text-[11px] text-neutral-light block truncate">
                            {resRow.participant_study_program}
                          </span>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap space-y-1">
                          <span className="inline-block px-2 py-0.5 rounded-full bg-brand-burgundy/10 border border-brand-burgundy/25 text-brand-burgundy text-[10px] font-bold">
                            {ticketTypeById.get(resRow.ticket_type_id)?.name ||
                              primaryTicketType?.name ||
                              "Tiket Reguler"}
                          </span>
                          <strong className="font-mono font-bold text-wine-950 block">
                            {resRow.amount > 0
                              ? `Rp ${resRow.amount.toLocaleString("id-ID")}`
                              : "Gratis"}
                          </strong>
                        </td>

                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {activeTab === "verifikasi" && (
                            <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-900 font-semibold text-[10px]">
                              Menunggu Verifikasi
                            </span>
                          )}
                          {activeTab === "approve" && ticket && (
                            <div className="space-y-1">
                              <span className="font-mono text-[11px] font-bold text-wine-950 block">
                                {ticket.ticket_token}
                              </span>
                              <span
                                className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${
                                  ticket.is_checked_in
                                    ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                                    : "bg-amber-50 border-amber-200 text-amber-800"
                                }`}
                              >
                                {ticket.is_checked_in
                                  ? "Sudah Hadir"
                                  : "Belum Check-In"}
                              </span>
                              {ticket.is_checked_in &&
                                formatCheckInDateTimeWib(ticket.checked_in_at) && (
                                  <span className="flex items-center gap-1 text-[11px] font-mono text-emerald-800">
                                    <Clock className="w-3 h-3 text-emerald-700 shrink-0" />
                                    <span>
                                      {formatCheckInDateTimeWib(ticket.checked_in_at)}
                                    </span>
                                  </span>
                                )}
                            </div>
                          )}
                          {activeTab === "pending_payment" && (
                            <div className="space-y-1 max-w-[200px] whitespace-normal">
                              <span className="inline-block px-2.5 py-0.5 rounded-full text-[10px] font-semibold border bg-amber-50 border-amber-200 text-amber-800">
                                Menunggu Transfer ({remMin}:{String(remSec).padStart(2, "0")})
                              </span>
                            </div>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          {activeTab === "verifikasi" && (
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleOpenProof(resRow)}
                                className="min-h-[36px] px-3 py-1.5 rounded-full bg-white border border-[#E9E1DC] hover:border-brand-burgundy/40 text-wine-950 font-semibold inline-flex items-center gap-1 cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Bukti</span>
                              </button>
                              {canManageThisEvent && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setRejectRes(resRow);
                                      setRejectReason("");
                                    }}
                                    className="min-h-[36px] px-3 py-1.5 rounded-full bg-rose-50 border border-rose-200 text-rose-700 hover:bg-rose-100 font-semibold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <XCircle className="w-3.5 h-3.5" />
                                    <span>Tolak</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={approvingId === resRow.id}
                                    onClick={() => void handleApprove(resRow)}
                                    className="min-h-[36px] px-3.5 py-1.5 rounded-full bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                                  >
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    <span>
                                      {approvingId === resRow.id
                                        ? "Memproses..."
                                        : "Approve"}
                                    </span>
                                  </button>
                                </>
                              )}
                            </div>
                          )}

                          {activeTab === "approve" && (
                            <div className="inline-flex items-center justify-end gap-1.5">
                              {canManageThisEvent && (
                                <button
                                  type="button"
                                  onClick={() => openEditBuyer(resRow)}
                                  className="min-h-[36px] px-3 py-1.5 rounded-full bg-white border border-[#E9E1DC] hover:border-brand-burgundy/40 text-wine-950 font-semibold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Edit3 className="w-3.5 h-3.5" />
                                  <span>Edit Data</span>
                                </button>
                              )}
                              {ticket && (
                                <>
                                  {canManageThisEvent && (
                                    <button
                                      type="button"
                                      disabled={resendingTicketId === ticket.id}
                                      onClick={() =>
                                        void handleResendTicket(
                                          ticket.id,
                                          ticket.ticket_token,
                                          resRow.participant_email,
                                        )
                                      }
                                      className="min-h-[36px] px-3 py-1.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine disabled:opacity-50 text-white font-semibold inline-flex items-center gap-1 cursor-pointer"
                                    >
                                      <Send className="w-3.5 h-3.5" />
                                      <span>
                                        {resendingTicketId === ticket.id
                                          ? "Mengirim..."
                                          : "Kirim Ulang E-Tiket"}
                                      </span>
                                    </button>
                                  )}
                                  <Link
                                    href={`/tiket/${encodeURIComponent(ticket.ticket_token)}`}
                                    target="_blank"
                                    className="min-h-[36px] px-2.5 py-1.5 rounded-full bg-[#FCF8F6] border border-[#E9E1DC] text-wine-950 font-semibold inline-flex items-center gap-1"
                                    title="Lihat E-Tiket Web"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                  </Link>
                                </>
                              )}
                            </div>
                          )}

                          {activeTab === "pending_payment" && (
                            <span className="text-[11px] font-mono text-neutral-light inline-flex items-center gap-1">
                              <Clock className="w-3.5 h-3.5" />
                              {new Date(resRow.created_at).toLocaleString("id-ID", {
                                day: "numeric",
                                month: "short",
                                hour: "2-digit",
                                minute: "2-digit",
                                hour12: false,
                              })}
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* MODAL 1: Walk-In Sale Kasir (2-column matching screenshot #4 in HIPMI Palette) */}
      <EditorialModal
        isOpen={walkinOpen}
        onClose={() => setWalkinOpen(false)}
        badge="Kasir Onsite & Walk-In"
        title="Pendaftaran Tiket OTS / Walk-In"
        subtitle="Transaksi kasir langsung disetujui otomatis, E-Ticket terbit instan & terkirim ke email peserta."
        maxWidth="xl"
      >
        <form onSubmit={handleWalkinSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-5 text-xs">
          {/* Left Form Column */}
          <div className="lg:col-span-7 p-4 sm:p-5 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] space-y-3.5">
            <div className="pb-2 border-b border-[#E9E1DC]">
              <strong className="font-serif text-base text-wine-950 block">
                1. Data Pembeli Walk-In
              </strong>
              <span className="text-[11px] text-neutral-dark">
                Isi identitas peserta yang mendaftar langsung di lokasi acara.
              </span>
            </div>

            {wiError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 font-medium">
                {wiError}
              </div>
            )}

            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Nama Lengkap *</label>
              <input
                type="text"
                required
                value={wiName}
                onChange={(e) => setWiName(e.target.value)}
                placeholder="Masukkan nama lengkap peserta"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm text-wine-950"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-wine-950">NIM *</label>
                <input
                  type="text"
                  required
                  value={wiNim}
                  onChange={(e) => setWiNim(e.target.value)}
                  placeholder="Contoh: 1301220001"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] font-mono text-sm text-wine-950"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-wine-950">Email *</label>
                <input
                  type="email"
                  required
                  value={wiEmail}
                  onChange={(e) => setWiEmail(e.target.value)}
                  placeholder="email@domain.com"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm text-wine-950"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="font-semibold text-wine-950">No WhatsApp *</label>
                <input
                  type="tel"
                  required
                  value={wiPhone}
                  onChange={(e) => setWiPhone(e.target.value)}
                  placeholder="08123456789"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] font-mono text-sm text-wine-950"
                />
              </div>
              <div className="space-y-1">
                <label className="font-semibold text-wine-950">Fakultas *</label>
                <select
                  value={wiFaculty}
                  onChange={(e) => setWiFaculty(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs text-wine-950"
                >
                  {store.faculties.map((f) => (
                    <option key={f.id} value={f.name}>
                      {f.name}
                    </option>
                  ))}
                  <option value="Umum / Eksternal">Umum / Eksternal</option>
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="font-semibold text-wine-950">
                Program Studi / Instansi *
              </label>
              <input
                type="text"
                required
                value={wiProdi}
                onChange={(e) => setWiProdi(e.target.value)}
                placeholder="Contoh: S1 Sistem Informasi / Asal Instansi"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm text-wine-950"
              />
            </div>

            {ticketTypes.length > 1 && (
              <div className="space-y-1">
                <label className="font-semibold text-wine-950">
                  Pilih Kategori Tiket *
                </label>
                <select
                  value={wiSelectedTier?.id || ""}
                  onChange={(e) => setWiTicketTypeId(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs font-semibold text-wine-950"
                >
                  {ticketTypes.map((tt) => {
                    const rem = Math.max(
                      0,
                      tt.quota_total - tt.quota_reserved - tt.quota_sold,
                    );
                    return (
                      <option key={tt.id} value={tt.id} disabled={rem === 0}>
                        {tt.name} —{" "}
                        {tt.price === 0
                          ? "GRATIS"
                          : `Rp ${tt.price.toLocaleString("id-ID")}`}{" "}
                        (Sisa {rem})
                      </option>
                    );
                  })}
                </select>
              </div>
            )}

            {isWiTierPaid && (
              <div className="space-y-1.5 pt-1">
                <label className="font-semibold text-wine-950 block">
                  Metode Pembayaran OTS
                </label>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setWiMethod("qris")}
                    className={`min-h-[40px] px-3 py-2 rounded-xl border font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                      wiMethod === "qris"
                        ? "bg-brand-burgundy text-white border-brand-burgundy"
                        : "bg-white text-wine-950 border-[#E9E1DC]"
                    }`}
                  >
                    <QrCode className="w-3.5 h-3.5" />
                    <span>Scan QRIS</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setWiMethod("cash")}
                    className={`min-h-[40px] px-3 py-2 rounded-xl border font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                      wiMethod === "cash"
                        ? "bg-brand-burgundy text-white border-brand-burgundy"
                        : "bg-white text-wine-950 border-[#E9E1DC]"
                    }`}
                  >
                    <Banknote className="w-3.5 h-3.5" />
                    <span>Tunai (Cash)</span>
                  </button>
                </div>
              </div>
            )}

            <label className="flex items-center gap-2 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={wiCheckInNow}
                onChange={(e) => setWiCheckInNow(e.target.checked)}
                className="w-4 h-4 accent-brand-burgundy rounded"
              />
              <span className="font-medium text-wine-950">
                Tandai peserta langsung Check-In (Hadir di Venue)
              </span>
            </label>
          </div>

          {/* Right Cashier Dark Wine Summary + QRIS Panel */}
          <div className="lg:col-span-5 p-5 sm:p-6 rounded-2xl bg-[#26090E] text-white border border-[#E8B577]/40 flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <div className="pb-3 border-b border-white/15">
                <span className="text-[10px] font-mono uppercase tracking-[0.2em] text-[#E8B577] block">
                  2. Ringkasan Kasir &amp; QRIS
                </span>
                <strong className="font-serif text-lg text-white block mt-1">
                  {event.title}
                </strong>
                <span className="inline-block mt-1.5 px-2.5 py-0.5 rounded-full bg-[#E8B577]/20 border border-[#E8B577]/45 text-[#E8B577] text-[10px] font-bold">
                  {wiSelectedTier?.name || "Tiket Reguler"}
                </span>
              </div>

              <div className="p-4 rounded-xl bg-black/25 border border-white/10">
                <span className="text-[10px] font-mono uppercase text-white/60 block">
                  Total Pembayaran
                </span>
                <strong className="font-serif text-3xl font-bold text-[#E8B577] block mt-1">
                  {isWiTierPaid
                    ? `Rp ${(wiSelectedTier?.price ?? 0).toLocaleString("id-ID")}`
                    : "GRATIS"}
                </strong>
              </div>

              {isWiTierPaid && wiMethod === "qris" && (
                <div className="p-4 rounded-xl bg-white text-center space-y-2">
                  {qrisImg ? (
                    <img
                      src={qrisImg}
                      alt={`QRIS ${event.title}`}
                      className="w-44 h-44 mx-auto object-contain"
                    />
                  ) : (
                    <div className="py-10 text-wine-950 text-xs">
                      QRIS belum diunggah pada event ini. Gunakan Tunai atau unggah QRIS di menu Edit Event.
                    </div>
                  )}
                  <span className="text-[11px] font-semibold text-wine-950 block">
                    Tunjukkan QRIS ini ke pembeli untuk discan
                  </span>
                </div>
              )}

              {isWiTierPaid && wiMethod === "cash" && (
                <div className="p-4 rounded-xl bg-white/10 border border-white/15 text-xs text-white/85">
                  Pastikan kasir telah menerima uang tunai sejumlah{" "}
                  <strong className="text-[#E8B577]">
                    Rp {(wiSelectedTier?.price ?? 0).toLocaleString("id-ID")}
                  </strong>{" "}
                  sebelum menekan tombol terbitkan tiket.
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={wiSubmitting}
              className="w-full min-h-[46px] px-5 py-3 rounded-xl bg-[#D8AA65] hover:bg-[#c89852] disabled:opacity-50 text-[#26090E] text-xs font-bold shadow-lg transition-colors cursor-pointer"
            >
              {wiSubmitting
                ? "Menerbitkan E-Tiket..."
                : "Buat & Terbitkan Tiket Instan"}
            </button>
          </div>
        </form>
      </EditorialModal>

      {/* MODAL 2: Rejection Reason */}
      <EditorialModal
        isOpen={Boolean(rejectRes)}
        onClose={() => setRejectRes(null)}
        badge="Tolak Pembayaran"
        title={`Tolak Bukti Bayar ${rejectRes?.order_code || ""}`}
        subtitle="Kuota tiket akan otomatis dikembalikan ke stok penjualan setelah ditolak."
        maxWidth="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setRejectRes(null)}
              className="px-4 py-2 rounded-full border border-[#E9E1DC] bg-white text-xs font-semibold text-wine-950"
            >
              Batal
            </button>
            <button
              type="submit"
              form="reject-payment-form"
              disabled={isRejecting || !rejectReason.trim()}
              className="px-5 py-2 rounded-full bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-semibold"
            >
              {isRejecting ? "Menolak..." : "Konfirmasi Tolak"}
            </button>
          </>
        }
      >
        <form id="reject-payment-form" onSubmit={handleRejectSubmit} className="space-y-3 text-xs">
          <div className="space-y-1">
            <label className="font-semibold text-wine-950">
              Alasan Penolakan *
            </label>
            <textarea
              rows={3}
              required
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Contoh: Nominal transfer tidak sesuai atau gambar bukti buram."
              className="w-full p-3 rounded-xl bg-white border border-[#E9E1DC] text-xs text-wine-950 resize-none"
            />
          </div>
        </form>
      </EditorialModal>

      {/* MODAL 3: Edit Data Pembeli */}
      <EditorialModal
        isOpen={Boolean(editingRes)}
        onClose={() => setEditingRes(null)}
        badge={editingRes?.order_code || "Edit Pembeli"}
        title="Edit Data Peserta"
        subtitle="Perubahan langsung menyinkronkan data reservasi dan E-Ticket resmi."
        maxWidth="md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setEditingRes(null)}
              className="px-4 py-2 rounded-full border border-[#E9E1DC] bg-white text-xs font-semibold text-wine-950"
            >
              Batal
            </button>
            <button
              type="submit"
              form="edit-buyer-form"
              disabled={isSavingBuyer}
              className="px-5 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine disabled:opacity-50 text-white text-xs font-semibold"
            >
              {isSavingBuyer ? "Menyimpan..." : "Simpan Perubahan"}
            </button>
          </>
        }
      >
        <form id="edit-buyer-form" onSubmit={handleSaveBuyer} className="space-y-3 text-xs">
          <div className="space-y-1">
            <label className="font-semibold text-wine-950">Nama Lengkap *</label>
            <input
              type="text"
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm text-wine-950"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-wine-950">NIM *</label>
              <input
                type="text"
                required
                value={editNim}
                onChange={(e) => setEditNim(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] font-mono text-sm text-wine-950"
              />
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-wine-950">No WhatsApp *</label>
              <input
                type="tel"
                required
                value={editPhone}
                onChange={(e) => setEditPhone(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] font-mono text-sm text-wine-950"
              />
            </div>
          </div>
          <div className="space-y-1">
            <label className="font-semibold text-wine-950">Email *</label>
            <input
              type="email"
              required
              value={editEmail}
              onChange={(e) => setEditEmail(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm text-wine-950"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Fakultas</label>
              <select
                value={editFaculty}
                onChange={(e) => setEditFaculty(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs text-wine-950"
              >
                {store.faculties.map((f) => (
                  <option key={f.id} value={f.name}>
                    {f.name}
                  </option>
                ))}
                <option value="Umum / Eksternal">Umum / Eksternal</option>
                {editFaculty &&
                  editFaculty !== "Umum / Eksternal" &&
                  !store.faculties.some((f) => f.name === editFaculty) && (
                    <option value={editFaculty}>{editFaculty}</option>
                  )}
              </select>
            </div>
            <div className="space-y-1">
              <label className="font-semibold text-wine-950">Program Studi</label>
              <input
                type="text"
                value={editProdi}
                onChange={(e) => setEditProdi(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs text-wine-950"
              />
            </div>
          </div>
        </form>
      </EditorialModal>

      {/* MODAL 4: Proof Preview */}
      <EditorialModal
        isOpen={Boolean(selectedProof)}
        onClose={() => setSelectedProof(null)}
        badge="Verifikasi Transfer"
        title="Pratinjau Bukti Pembayaran"
        maxWidth="md"
        footer={
          <div className="flex items-center justify-between w-full">
            {selectedProof &&
            (selectedProof.startsWith("http") || selectedProof.startsWith("/")) ? (
              <a
                href={selectedProof}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-semibold text-brand-burgundy underline inline-flex items-center gap-1"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Buka File di Tab Baru</span>
              </a>
            ) : (
              <span />
            )}
            <button
              type="button"
              onClick={() => setSelectedProof(null)}
              className="px-4 py-2 rounded-full bg-brand-burgundy text-white text-xs font-semibold"
            >
              Tutup
            </button>
          </div>
        }
      >
        <div className="w-full h-80 rounded-2xl bg-neutral-950 overflow-hidden flex items-center justify-center">
          {selectedProof &&
          (selectedProof.startsWith("http") || selectedProof.startsWith("/")) ? (
            selectedProof.split("?")[0].toLowerCase().endsWith(".pdf") ? (
              <iframe
                src={selectedProof}
                title="Bukti Transfer PDF"
                className="w-full h-full bg-white"
              />
            ) : (
              <img
                src={selectedProof}
                alt="Bukti Pembayaran"
                className="w-full h-full object-contain"
              />
            )
          ) : (
            <span className="text-xs text-white/75 px-6 text-center">
              Bukti pembayaran belum tersedia atau tidak dapat dimuat.
            </span>
          )}
        </div>
      </EditorialModal>

      {/* Edit & Preview Modals for this Event */}
      <EventFormModal
        isOpen={editEventOpen}
        onClose={() => setEditEventOpen(false)}
        existingEvent={event}
        existingTicketType={primaryTicketType}
        onSuccess={(msg) => setNotice(msg)}
      />

      <EventPreviewModal
        event={previewEventOpen ? event : null}
        ticketType={primaryTicketType}
        onClose={() => setPreviewEventOpen(false)}
        onEdit={() => setEditEventOpen(true)}
      />

      {/* MODAL: Info Lengkap Rincian Kategori Tiket */}
      <EditorialModal
        isOpen={tierInfoOpen}
        onClose={() => setTierInfoOpen(false)}
        badge={
          ticketTypes.length > 1
            ? `${ticketTypes.length} Kategori Tiket`
            : "Rincian Tiket Event"
        }
        title="Info Lengkap Kuota & Pendapatan"
        subtitle={`Ringkasan penjualan, sisa kuota, jadwal internal, dan kehadiran per kategori untuk ${event.title}.`}
        maxWidth="lg"
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <button
              type="button"
              onClick={() => setTierInfoOpen(false)}
              className="min-h-[38px] px-5 py-1.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold cursor-pointer"
            >
              Tutup
            </button>
          </div>
        }
      >
        <div className="space-y-4 text-xs">
          {/* Summary Gabungan */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="p-3 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC]">
              <span className="text-[10px] font-mono uppercase text-[#5E524E] block">
                Total Terjual Gabungan
              </span>
              <strong className="font-serif text-lg text-wine-950 tabular-nums">
                {totalSold} / {totalQuota}
              </strong>
            </div>
            <div className="p-3 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC]">
              <span className="text-[10px] font-mono uppercase text-[#5E524E] block">
                Total Sisa &amp; Hold 5m
              </span>
              <strong className="font-serif text-lg text-wine-950 tabular-nums">
                {Math.max(0, totalQuota - totalSold - totalReserved)} sisa
              </strong>
              <span className="text-[11px] text-[#5E524E] ml-1.5">
                ({totalReserved} hold)
              </span>
            </div>
            <div className="p-3 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC]">
              <span className="text-[10px] font-mono uppercase text-[#5E524E] block">
                Total Pendapatan
              </span>
              <strong className="font-serif text-lg text-brand-burgundy tabular-nums">
                Rp {totalRevenue.toLocaleString("id-ID")}
              </strong>
            </div>
          </div>

          {/* Per Kategori */}
          <div className="space-y-2.5">
            {ticketTypes.map((tt) => {
              const ttSold = tt.quota_sold ?? 0;
              const ttReserved = tt.quota_reserved ?? 0;
              const ttTotal = tt.quota_total ?? 0;
              const ttRem = Math.max(0, ttTotal - ttSold - ttReserved);
              const pct = ttTotal > 0 ? Math.min(100, Math.round((ttSold / ttTotal) * 100)) : 0;
              const tierAvail = getEventPublicAvailability(event, tt, nowMs);
              const tierRevenue = approvedRows
                .filter((r) => r.ticket_type_id === tt.id)
                .reduce((sum, r) => sum + (r.amount || 0), 0);
              const tierTickets = tickets.filter((t) => t.ticket_type_id === tt.id);
              const tierCheckedIn = tierTickets.filter((t) => t.is_checked_in).length;

              const fmtSalesDate = (iso?: string | null) => {
                if (!iso) return "-";
                const d = new Date(iso);
                if (Number.isNaN(d.getTime())) return "-";
                return d.toLocaleDateString("id-ID", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                  timeZone: "Asia/Jakarta",
                });
              };

              return (
                <div
                  key={tt.id}
                  className="p-3.5 sm:p-4 rounded-2xl bg-white border border-[#E9E1DC] space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <strong className="font-serif text-sm sm:text-base text-wine-950">
                        {tt.name}
                      </strong>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                          tierAvail.isComingSoon
                            ? "bg-amber-50 border-amber-200 text-amber-800"
                            : tierAvail.isClosed
                              ? "bg-neutral-100 border-neutral-200 text-neutral-700"
                              : tierAvail.isSoldOut
                                ? "bg-rose-50 border-rose-200 text-rose-700"
                                : "bg-emerald-50 border-emerald-200 text-emerald-800"
                        }`}
                      >
                        {tierAvail.statusPillLabel}
                      </span>
                    </div>
                    <strong className="font-mono text-sm font-bold text-brand-burgundy tabular-nums">
                      {event.category === "gratis" || tt.price === 0
                        ? "GRATIS"
                        : `Rp ${tt.price.toLocaleString("id-ID")}`}
                    </strong>
                  </div>

                  {/* Progress Bar */}
                  <div className="w-full h-2 rounded-full bg-[#F3ECE8] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-brand-burgundy transition-all"
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px] pt-0.5">
                    <div>
                      <span className="text-[#5E524E] block">Terjual</span>
                      <strong className="font-mono text-wine-950 tabular-nums">
                        {ttSold} / {ttTotal} ({pct}%)
                      </strong>
                    </div>
                    <div>
                      <span className="text-[#5E524E] block">Sisa &amp; Hold</span>
                      <strong className="font-mono text-wine-950 tabular-nums">
                        {ttRem} sisa • {ttReserved} hold
                      </strong>
                    </div>
                    <div>
                      <span className="text-[#5E524E] block">Pendapatan</span>
                      <strong className="font-mono text-wine-950 tabular-nums">
                        Rp {tierRevenue.toLocaleString("id-ID")}
                      </strong>
                    </div>
                    <div>
                      <span className="text-[#5E524E] block">Check-In</span>
                      <strong className="font-mono text-emerald-700 tabular-nums">
                        {tierCheckedIn} / {tierTickets.length} hadir
                      </strong>
                    </div>
                  </div>

                  {(tt.sales_start || tt.sales_end) && (
                    <div className="pt-2 border-t border-[#F0EAE6] text-[11px] text-[#5E524E] flex items-center justify-between gap-2">
                      <span>Periode Penjualan (Internal):</span>
                      <strong className="font-mono text-wine-950">
                        {fmtSalesDate(tt.sales_start)} &ndash; {fmtSalesDate(tt.sales_end)}
                      </strong>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </EditorialModal>
    </div>
  );
}
