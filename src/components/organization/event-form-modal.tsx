"use client";

import { useEffect, useState } from "react";
import { EditorialModal } from "@/components/ui/editorial-modal";
import { Time24Input } from "@/components/ui/time-24-input";
import { FileUploadField } from "@/components/shared/file-upload-field";
import { apiFetch } from "@/lib/client/api";
import { useAppData } from "@/lib/client/app-data";
import {
  normalizeEventFromApi,
  normalizeTicketTypeFromApi,
  removeEntityFromSlice,
  upsertEntityInSlice,
} from "@/lib/client/app-data-patchers";
import {
  parseWibSalesEndIso,
  parseWibSalesStartIso,
  toWibDateInputValue,
} from "@/lib/event-sales-window";
import type {
  AppEvent,
  EventTicketType,
  Project,
  TicketCategory,
  TicketVisibility,
} from "@/types/domain";
import {
  CheckCircle2,
  Copy,
  Globe,
  Info,
  Lock,
  Plus,
  Trash2,
} from "lucide-react";

interface EventFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  existingEvent?: AppEvent | null;
  existingTicketType?: EventTicketType | null;
  lockedProject?: Project | null;
  isUnitScoped?: boolean;
  unitName?: string;
  onSuccess?: (message: string, savedEvent: AppEvent) => void;
}

interface DraftTicketTier {
  id?: string;
  name: string;
  price: string;
  quota_total: string;
  sales_start_date: string;
  sales_end_date: string;
  committedCount: number;
}

function toWibDateInput(iso?: string | null, fallback = "2026-12-20"): string {
  return toWibDateInputValue(iso, fallback);
}

function toWibTimeInput(iso?: string | null, fallback = "09:00"): string {
  if (!iso) return fallback;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return fallback;
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(d);
}

export function EventFormModal({
  isOpen,
  onClose,
  existingEvent = null,
  existingTicketType = null,
  lockedProject = null,
  isUnitScoped = false,
  unitName,
  onSuccess,
}: EventFormModalProps) {
  const { store, patchPayload } = useAppData();
  const isEditing = Boolean(existingEvent);

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<TicketCategory>("gratis");
  const [ticketTiers, setTicketTiers] = useState<DraftTicketTier[]>(() => {
    const today = toWibDateInputValue(new Date().toISOString(), "2026-12-20");
    return [
      {
        name: "Tiket Reguler",
        price: "25000",
        quota_total: "100",
        sales_start_date: today,
        sales_end_date: today,
        committedCount: 0,
      },
    ];
  });
  const [deletedTierIds, setDeletedTierIds] = useState<string[]>([]);
  const [ticketVisibility, setTicketVisibility] =
    useState<TicketVisibility>("public");
  const [benefits, setBenefits] = useState<string[]>([
    "E-Sertifikat Resmi Peserta",
    "Relasi & Pengalaman Seminar",
  ]);
  const [benefitInput, setBenefitInput] = useState("");
  const [projectId, setProjectId] = useState("");
  const [dateStr, setDateStr] = useState("2026-12-20");
  const [startTime, setStartTime] = useState("09:00");
  const [endTime, setEndTime] = useState("12:00");
  const [location, setLocation] = useState(
    "Auditorium Universitas Telkom, Bandung",
  );
  const [description, setDescription] = useState("");
  const [whatsappGroupUrl, setWhatsappGroupUrl] = useState("");
  const [posterKey, setPosterKey] = useState("");
  const [posterUrl, setPosterUrl] = useState("");
  const [qrisKey, setQrisKey] = useState("");
  const [qrisUrl, setQrisUrl] = useState("");
  const [publishNow, setPublishNow] = useState(true);

  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setErrorMsg(null);
    setCopiedInvite(false);
    setDeletedTierIds([]);
    const fallbackToday = toWibDateInputValue(
      new Date().toISOString(),
      "2026-12-20",
    );
    if (existingEvent) {
      setTitle(existingEvent.title);
      setCategory(
        existingEvent.category === "berbayar" ? "berbayar" : "gratis",
      );
      const eventDate = toWibDateInput(existingEvent.schedule_start, fallbackToday);
      const existingList = store.ticket_types.filter(
        (tt) => tt.event_id === existingEvent.id,
      );
      const sourceTiers =
        existingList.length > 0
          ? existingList
          : existingTicketType
            ? [existingTicketType]
            : [];
      setTicketTiers(
        sourceTiers.length > 0
          ? sourceTiers.map((tt) => ({
              id: tt.id,
              name: tt.name || "Tiket Reguler",
              price: String(tt.price ?? 25000),
              quota_total: String(tt.quota_total ?? 100),
              sales_start_date: toWibDateInput(tt.sales_start, fallbackToday),
              sales_end_date: toWibDateInput(
                tt.sales_end,
                toWibDateInput(existingEvent.schedule_end || existingEvent.schedule_start, eventDate),
              ),
              committedCount: (tt.quota_reserved ?? 0) + (tt.quota_sold ?? 0),
            }))
          : [
              {
                name: "Tiket Reguler",
                price: "25000",
                quota_total: "100",
                sales_start_date: fallbackToday,
                sales_end_date: eventDate,
                committedCount: 0,
              },
            ],
      );
      setTicketVisibility(
        existingEvent.ticket_visibility === "private" ? "private" : "public",
      );
      setBenefits(
        Array.isArray(existingEvent.benefits) && existingEvent.benefits.length > 0
          ? existingEvent.benefits
          : [],
      );
      setProjectId(existingEvent.project_id || "");
      setDateStr(eventDate);
      setStartTime(toWibTimeInput(existingEvent.schedule_start, "09:00"));
      setEndTime(
        toWibTimeInput(
          existingEvent.schedule_end || existingEvent.schedule_start,
          "12:00",
        ),
      );
      setLocation(existingEvent.location || "Universitas Telkom");
      setDescription(existingEvent.description || "");
      setWhatsappGroupUrl(existingEvent.whatsapp_group_url || "");
      setPosterKey("");
      setPosterUrl(existingEvent.poster_url || "");
      setQrisKey("");
      setQrisUrl(
        existingEvent.qris_image_url || existingEvent.qris_demo_image || "",
      );
      setPublishNow(existingEvent.status === "published");
    } else {
      setTitle("");
      setCategory("gratis");
      setTicketTiers([
        {
          name: "Tiket Reguler",
          price: "25000",
          quota_total: "100",
          sales_start_date: fallbackToday,
          sales_end_date: fallbackToday,
          committedCount: 0,
        },
      ]);
      setTicketVisibility("public");
      setBenefits([
        "E-Sertifikat Resmi Peserta",
        "Networking & Knowledge Session",
      ]);
      setBenefitInput("");
      setProjectId(lockedProject?.id || "");
      setDateStr(fallbackToday);
      setStartTime("09:00");
      setEndTime("12:00");
      setLocation("Auditorium Universitas Telkom, Bandung");
      setDescription("");
      setWhatsappGroupUrl("");
      setPosterKey("");
      setPosterUrl("");
      setQrisKey("");
      setQrisUrl("");
      setPublishNow(true);
    }
  }, [isOpen, existingEvent, existingTicketType, lockedProject, store.ticket_types]);

  const handleAddBenefit = () => {
    const clean = benefitInput.trim();
    if (!clean) return;
    if (!benefits.includes(clean)) {
      setBenefits((prev) => [...prev, clean]);
    }
    setBenefitInput("");
  };

  const handleRemoveBenefit = (idx: number) => {
    setBenefits((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleAddTier = () => {
    const lastTier = ticketTiers[ticketTiers.length - 1];
    const fallbackToday = toWibDateInputValue(new Date().toISOString(), "2026-12-20");
    setTicketTiers((prev) => [
      ...prev,
      {
        name: `Kategori ${prev.length + 1}`,
        price: lastTier?.price || "35000",
        quota_total: "50",
        sales_start_date: lastTier?.sales_end_date || dateStr || fallbackToday,
        sales_end_date: dateStr || lastTier?.sales_end_date || fallbackToday,
        committedCount: 0,
      },
    ]);
  };

  const handleUpdateTier = (
    idx: number,
    patch: Partial<DraftTicketTier>,
  ) => {
    setTicketTiers((prev) =>
      prev.map((item, i) => (i === idx ? { ...item, ...patch } : item)),
    );
  };

  const handleRemoveTier = (idx: number) => {
    if (ticketTiers.length <= 1) return;
    const target = ticketTiers[idx];
    if (target?.committedCount > 0) {
      setErrorMsg(
        `Kategori "${target.name}" sudah memiliki peserta/pesanan dan tidak dapat dihapus.`,
      );
      return;
    }
    if (target?.id) {
      setDeletedTierIds((prev) => [...prev, target.id!]);
    }
    setTicketTiers((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!title.trim()) {
      setErrorMsg("Nama event wajib diisi.");
      return;
    }
    if (ticketTiers.length === 0) {
      setErrorMsg("Minimal 1 kategori tiket wajib diisi.");
      return;
    }
    for (let i = 0; i < ticketTiers.length; i += 1) {
      const t = ticketTiers[i];
      if (!t.name.trim()) {
        setErrorMsg(`Nama kategori tiket #${i + 1} wajib diisi.`);
        return;
      }
      const quotaNum = Number(t.quota_total);
      if (!Number.isFinite(quotaNum) || quotaNum < Math.max(1, t.committedCount)) {
        setErrorMsg(
          `Kuota kategori "${t.name}" minimal ${Math.max(1, t.committedCount)}.`,
        );
        return;
      }
      if (!t.sales_start_date || !t.sales_end_date) {
        setErrorMsg(`Tanggal mulai & tutup penjualan untuk "${t.name}" wajib diisi.`);
        return;
      }
      if (t.sales_end_date < t.sales_start_date) {
        setErrorMsg(
          `Tanggal tutup penjualan "${t.name}" tidak boleh lebih awal dari tanggal mulai penjualan.`,
        );
        return;
      }
    }
    if (
      category === "berbayar" &&
      !ticketTiers.some((t) => Number(t.price) > 0)
    ) {
      setErrorMsg("Event berbayar wajib memiliki minimal satu kategori dengan harga lebih dari Rp 0.");
      return;
    }
    if (category === "berbayar" && !qrisKey && !qrisUrl) {
      setErrorMsg("Tiket berbayar wajib melampirkan gambar QRIS pembayaran.");
      return;
    }

    const startIso = `${dateStr}T${startTime}:00+07:00`;
    const safeEnd =
      endTime && endTime > startTime ? endTime : startTime;
    const endIso = `${dateStr}T${safeEnd}:00+07:00`;
    const serializedTiers = ticketTiers.map((t) => ({
      ...(t.id ? { id: t.id } : {}),
      name: t.name.trim(),
      price: category === "gratis" ? 0 : Math.max(0, Number(t.price) || 0),
      quota_total: Math.max(1, Number(t.quota_total) || 100),
      sales_start: parseWibSalesStartIso(t.sales_start_date),
      sales_end: parseWibSalesEndIso(t.sales_end_date),
    }));
    const firstTier = serializedTiers[0];

    const activeCab =
      store.cabinets.find((c) => c.status === "active") || store.cabinets[0];
    const effectiveProject =
      lockedProject ||
      (!isUnitScoped ? store.projects.find((p) => p.id === projectId) : undefined);

    setIsSaving(true);
    try {
      const commonPayload: Record<string, unknown> = {
        title: title.trim(),
        description:
          description.trim() ||
          `Agenda resmi ${effectiveProject?.name || unitName || "HIPMI PT Telkom"}.`,
        category,
        ticket_name: firstTier.name,
        price: firstTier.price,
        quota_total: firstTier.quota_total,
        sales_start: firstTier.sales_start,
        sales_end: firstTier.sales_end,
        ticket_tiers: serializedTiers,
        ticket_visibility: ticketVisibility,
        benefits,
        schedule_start: startIso,
        schedule_end: endIso,
        location: location.trim() || "Universitas Telkom",
        whatsapp_group_url: whatsappGroupUrl.trim() || null,
        visibility: "public",
        status: publishNow ? "published" : "draft",
        ...(posterKey ? { poster_key: posterKey } : {}),
        ...(category === "berbayar" && qrisKey ? { qris_image_key: qrisKey } : {}),
      };

      if (isEditing && existingEvent) {
        const res = await apiFetch<{
          event: Record<string, unknown>;
          ticket_type?: Record<string, unknown> | null;
          ticket_types?: Array<Record<string, unknown>>;
          deleted_ticket_type_ids?: string[];
        }>(`/api/v1/events/${encodeURIComponent(existingEvent.id)}`, {
          method: "PATCH",
          skipGlobalMutationEvent: true,
          body: {
            ...commonPayload,
            ...(deletedTierIds.length > 0
              ? { deleted_ticket_type_ids: deletedTierIds }
              : {}),
            ...(existingTicketType?.id
              ? { ticket_type_id: existingTicketType.id }
              : {}),
          },
        });
        const normalizedEvent = normalizeEventFromApi(res.event);
        patchPayload(
          (prev) => {
            let nextTypes = prev.ticketTypes;
            for (const delId of res.deleted_ticket_type_ids ?? []) {
              nextTypes = removeEntityFromSlice(nextTypes, delId);
            }
            const returnedTiers =
              Array.isArray(res.ticket_types) && res.ticket_types.length > 0
                ? res.ticket_types
                : res.ticket_type
                  ? [res.ticket_type]
                  : [];
            for (const ttRow of returnedTiers) {
              nextTypes = upsertEntityInSlice(
                nextTypes,
                normalizeTicketTypeFromApi(ttRow),
              );
            }
            return {
              ...prev,
              events: upsertEntityInSlice(
                prev.events,
                normalizeEventFromApi(
                  res.event,
                  prev.events.find((item) => item.id === existingEvent.id),
                ),
              ),
              ticketTypes: nextTypes,
            };
          },
          { touchesPublicSlice: true },
        );
        onSuccess?.(
          `Event "${normalizedEvent.title}" berhasil diperbarui.`,
          normalizedEvent as unknown as AppEvent,
        );
        onClose();
      } else {
        const res = await apiFetch<{
          event: Record<string, unknown>;
          ticket_type?: Record<string, unknown> | null;
          ticket_types?: Array<Record<string, unknown>>;
        }>("/api/v1/events", {
          method: "POST",
          skipGlobalMutationEvent: true,
          body: {
            ...commonPayload,
            cabinet_id: activeCab?.id,
            project_id: effectiveProject?.id ?? null,
            organizer_unit: effectiveProject
              ? effectiveProject.name
              : unitName || "HIPMI PT Universitas Telkom",
            public_terms:
              "Terbuka untuk mahasiswa Universitas Telkom dan peserta umum (1 NIM = 1 tiket aktif).",
          },
        });
        const normalizedEvent = normalizeEventFromApi(res.event);
        patchPayload(
          (prev) => {
            let nextTypes = prev.ticketTypes;
            const returnedTiers =
              Array.isArray(res.ticket_types) && res.ticket_types.length > 0
                ? res.ticket_types
                : res.ticket_type
                  ? [res.ticket_type]
                  : [];
            for (const ttRow of returnedTiers) {
              nextTypes = upsertEntityInSlice(
                nextTypes,
                normalizeTicketTypeFromApi(ttRow),
              );
            }
            return {
              ...prev,
              events: upsertEntityInSlice(prev.events, normalizedEvent, "prepend"),
              ticketTypes: nextTypes,
            };
          },
          { touchesPublicSlice: true },
        );
        onSuccess?.(
          publishNow
            ? `Event "${normalizedEvent.title}" berhasil dibuat & tayang.`
            : `Event "${normalizedEvent.title}" disimpan sebagai draf (Non-Aktif Tayang).`,
          normalizedEvent,
        );
        onClose();
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Gagal menyimpan data event.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  const privateInviteUrl =
    existingEvent?.invite_token && typeof window !== "undefined"
      ? `${window.location.origin}/invite/${existingEvent.invite_token}`
      : existingEvent?.invite_token
        ? `/invite/${existingEvent.invite_token}`
        : "";

  const uploadEntityId = existingEvent?.id ?? "event-new";

  return (
    <EditorialModal
      isOpen={isOpen}
      onClose={onClose}
      badge={isEditing ? "Edit Event & Tiket" : "Buat Event Baru"}
      title={
        isEditing
          ? `Edit: ${existingEvent?.title}`
          : lockedProject
            ? `Buat Event Proker — ${lockedProject.name}`
            : "Tambah Event & Pengaturan Tiket"
      }
      subtitle="1 Event bisa menampung 1 tiket reguler maupun lebih dari 1 kategori harga & jadwal jual sekaligus."
      maxWidth="lg"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-4 py-2 rounded-full border border-[#E9E1DC] bg-white text-xs font-semibold text-wine-950"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={isSaving}
            form="unified-event-form"
            className="min-h-[40px] px-6 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine disabled:opacity-50 text-white text-xs font-semibold shadow-sm cursor-pointer"
          >
            {isSaving
              ? "Menyimpan..."
              : isEditing
                ? "Simpan Perubahan"
                : publishNow
                  ? "Simpan & Tayangkan Event"
                  : "Simpan Sebagai Non-Aktif"}
          </button>
        </>
      }
    >
      <form
        id="unified-event-form"
        onSubmit={handleSubmit}
        className="space-y-5 text-xs"
      >
        {errorMsg && (
          <div className="p-3 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 font-medium flex items-start gap-2">
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Section 1: Nama Event & Unit */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className={isEditing || lockedProject || isUnitScoped ? "space-y-1 sm:col-span-2" : "space-y-1"}>
            <label className="font-semibold text-wine-950">Nama Event *</label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: OPEN MIND HIPMI 2026"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm text-wine-950 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/25"
            />
          </div>

          {!lockedProject && !isUnitScoped && !isEditing && (
            <div className="space-y-1">
              <label className="font-semibold text-wine-950">
                Program Kerja Terkait
              </label>
              <select
                value={projectId}
                onChange={(e) => setProjectId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm text-wine-950"
              >
                <option value="">Event Umum / Kompartemen</option>
                {store.projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {(lockedProject || isUnitScoped) && (
            <div className="sm:col-span-2 space-y-1">
              <label className="font-semibold text-wine-950">
                Unit Penyelenggara
              </label>
              <div className="px-3.5 py-2.5 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] text-xs font-semibold text-wine-950">
                {lockedProject?.name || unitName || "Unit HIPMI PT"}
              </div>
            </div>
          )}
        </div>

        {/* Section 2: Tipe Tiket & Upload QRIS */}
        <div className="space-y-2.5">
          <span className="font-semibold text-wine-950 block">
            Tipe Pembayaran Event *
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setCategory("gratis")}
              className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                category === "gratis"
                  ? "border-[#D8AA65] bg-[#FCF8F6] ring-2 ring-[#D8AA65]/30"
                  : "border-[#E9E1DC] bg-white hover:bg-[#FCF8F6]/60"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <strong className="text-xs font-bold uppercase tracking-wide text-wine-950">
                  FREE TICKET
                </strong>
                <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-bold">
                  Rp 0
                </span>
              </div>
              <p className="text-[11px] text-neutral-dark mt-1">
                Gratis. Pendaftar langsung mendapat E-Ticket tanpa upload bukti transfer.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setCategory("berbayar")}
              className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                category === "berbayar"
                  ? "border-[#D8AA65] bg-[#FCF8F6] ring-2 ring-[#D8AA65]/30"
                  : "border-[#E9E1DC] bg-white hover:bg-[#FCF8F6]/60"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <strong className="text-xs font-bold uppercase tracking-wide text-wine-950">
                  PAID TICKET
                </strong>
                <span className="px-2 py-0.5 rounded-full bg-brand-burgundy/10 text-brand-burgundy text-[10px] font-bold">
                  Berbayar (QRIS)
                </span>
              </div>
              <p className="text-[11px] text-neutral-dark mt-1">
                Pembayaran scan QRIS dengan verifikasi bukti bayar panitia. Tiap kategori bisa punya harga berbeda.
              </p>
            </button>
          </div>

          {category === "berbayar" && (
            <div className="pt-1">
              <FileUploadField
                category="event_qris"
                entityId={uploadEntityId}
                label="Upload Gambar QRIS Event (Upload 1x • Maks 5 MB → Auto Kompres ≤ 1 MB) *"
                accept="image/jpeg,image/png,image/webp"
                preserveSharpness
                previewUrl={qrisUrl || null}
                onUploaded={(res) => {
                  setQrisKey(res.objectKey);
                  setQrisUrl(res.publicUrl || qrisUrl);
                }}
              />
            </div>
          )}
        </div>

        {/* Section 3: Unified Ticket Tiers & Internal Sales Window */}
        <div className="p-3.5 sm:p-4 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="space-y-0.5">
              <strong className="text-xs font-bold text-wine-950 flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-brand-burgundy shrink-0" />
                <span>
                  {ticketTiers.length === 1
                    ? "Tiket & Jadwal Penjualan (Khusus Internal • Tidak Tampil di Publik)"
                    : `Kategori Tiket & Jadwal Penjualan (${ticketTiers.length} Kategori • Internal)`}
                </span>
              </strong>
              <p className="text-[11px] text-neutral-dark leading-relaxed">
                Tanggal mulai &amp; tutup mengatur status <strong className="text-wine-950">Coming Soon</strong> / <strong className="text-wine-950">Event Tutup</strong> otomatis dan dirahasiakan dari publik, E-Tiket, maupun email.
              </p>
            </div>
            <button
              type="button"
              onClick={handleAddTier}
              className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-brand-burgundy hover:bg-brand-darkWine text-white font-semibold text-xs inline-flex items-center gap-1.5 shrink-0 cursor-pointer self-start sm:self-auto"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Tambah Kategori Tiket</span>
            </button>
          </div>

          <div className="space-y-2.5">
            {ticketTiers.map((tier, idx) => (
              <div
                key={tier.id ?? `draft-tier-${idx}`}
                className="p-3 sm:p-3.5 rounded-xl bg-white border border-[#E9E1DC] space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-neutral-muted">
                    {ticketTiers.length === 1 ? "TIKET UTAMA" : `KATEGORI #${idx + 1}`}
                    {tier.committedCount > 0 ? ` • ${tier.committedCount} terjual/hold` : ""}
                  </span>
                  {ticketTiers.length > 1 && (
                    <button
                      type="button"
                      disabled={tier.committedCount > 0}
                      onClick={() => handleRemoveTier(idx)}
                      title={
                        tier.committedCount > 0
                          ? "Kategori yang sudah ada pesanan tidak dapat dihapus"
                          : `Hapus kategori ${tier.name}`
                      }
                      className="px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 disabled:opacity-45 text-rose-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:cursor-not-allowed"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Hapus</span>
                    </button>
                  )}
                </div>

                <div
                  className={`grid grid-cols-1 gap-2.5 ${
                    category === "berbayar" ? "sm:grid-cols-3" : "sm:grid-cols-2"
                  }`}
                >
                  <div className="space-y-1">
                    <label className="font-semibold text-wine-950 text-[11px]">
                      {ticketTiers.length === 1
                        ? "Jenis Tiket (Tampil sebagai Badge) *"
                        : "Nama Kategori Tiket *"}
                    </label>
                    <input
                      type="text"
                      required
                      value={tier.name}
                      onChange={(e) => handleUpdateTier(idx, { name: e.target.value })}
                      placeholder="Contoh: Tiket Reguler, Presale 1, VIP"
                      className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E1DC] text-xs text-wine-950"
                    />
                  </div>

                  {category === "berbayar" && (
                    <div className="space-y-1">
                      <label className="font-semibold text-wine-950 text-[11px]">
                        Harga Tiket (Rp) *
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={500}
                        required
                        value={tier.price}
                        onChange={(e) => handleUpdateTier(idx, { price: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E1DC] text-xs font-mono font-bold text-wine-950"
                      />
                    </div>
                  )}

                  <div className="space-y-1">
                    <label className="font-semibold text-wine-950 text-[11px]">
                      Kuota Tiket *
                    </label>
                    <input
                      type="number"
                      min={Math.max(1, tier.committedCount)}
                      required
                      value={tier.quota_total}
                      onChange={(e) =>
                        handleUpdateTier(idx, { quota_total: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E1DC] text-xs font-mono font-bold text-wine-950"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1 border-t border-[#F0EAE6]">
                  <div className="space-y-1">
                    <label className="font-semibold text-wine-950 text-[11px]">
                      Tanggal Mulai Penjualan (00.00 WIB) *
                    </label>
                    <input
                      type="date"
                      required
                      value={tier.sales_start_date}
                      onChange={(e) =>
                        handleUpdateTier(idx, { sales_start_date: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E1DC] text-xs text-wine-950"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="font-semibold text-wine-950 text-[11px]">
                      Tanggal Tutup Penjualan (23.59 WIB) *
                    </label>
                    <input
                      type="date"
                      required
                      min={tier.sales_start_date}
                      value={tier.sales_end_date}
                      onChange={(e) =>
                        handleUpdateTier(idx, { sales_end_date: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-xl bg-white border border-[#E9E1DC] text-xs text-wine-950"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>

          <p className="text-[11px] text-neutral-dark px-2.5 py-2 rounded-xl bg-white border border-[#E9E1DC]">
            {ticketTiers.length === 1
              ? "Mode 1 Tiket: di publik langsung menampilkan harga tunggal dan tombol Daftar menuju formulir data diri tanpa halaman pilih kategori."
              : `Mode Multi-Kategori (${ticketTiers.length} Tiket): di publik tetap tampil 1 kartu & 1 poster; pembeli memilih kategori yang sedang buka sebelum mengisi data diri.`}
          </p>
        </div>

        {/* Section 3: Visibilitas Akses Tiket */}
        <div className="space-y-2.5">
          <span className="font-semibold text-wine-950 block">
            Visibilitas Akses Tiket
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setTicketVisibility("public")}
              className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                ticketVisibility === "public"
                  ? "border-[#D8AA65] bg-[#FCF8F6] ring-2 ring-[#D8AA65]/30"
                  : "border-[#E9E1DC] bg-white hover:bg-[#FCF8F6]/60"
              }`}
            >
              <div className="flex items-center gap-1.5 font-bold text-wine-950">
                <Globe className="w-3.5 h-3.5 text-brand-burgundy" />
                <span>PUBLIC TICKET</span>
              </div>
              <p className="text-[11px] text-neutral-dark mt-1">
                Tampil bebas di halaman utama &amp; katalog Agenda Publik.
              </p>
            </button>

            <button
              type="button"
              onClick={() => setTicketVisibility("private")}
              className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                ticketVisibility === "private"
                  ? "border-[#D8AA65] bg-[#FCF8F6] ring-2 ring-[#D8AA65]/30"
                  : "border-[#E9E1DC] bg-white hover:bg-[#FCF8F6]/60"
              }`}
            >
              <div className="flex items-center gap-1.5 font-bold text-wine-950">
                <Lock className="w-3.5 h-3.5 text-amber-700" />
                <span>PRIVATE TICKET</span>
              </div>
              <p className="text-[11px] text-neutral-dark mt-1">
                Tersembunyi dari katalog; hanya diakses via link khusus /invite/[token].
              </p>
            </button>
          </div>

          {ticketVisibility === "private" && privateInviteUrl && (
            <div className="p-3 rounded-2xl bg-amber-50/80 border border-amber-200 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <span className="text-[10px] font-mono uppercase font-bold text-amber-900 block">
                  Link Undangan Private Aktif
                </span>
                <span className="font-mono text-[11px] text-wine-950 truncate block">
                  {privateInviteUrl}
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  void navigator.clipboard.writeText(privateInviteUrl);
                  setCopiedInvite(true);
                  setTimeout(() => setCopiedInvite(false), 2000);
                }}
                className="px-3 py-1.5 rounded-full bg-white border border-amber-300 text-amber-900 font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <Copy className="w-3 h-3" />
                <span>{copiedInvite ? "Tersalin!" : "Salin Link"}</span>
              </button>
            </div>
          )}
        </div>

        {/* Section 4: Jadwal & Venue */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="font-semibold text-wine-950">
              Tanggal Pelaksanaan *
            </label>
            <input
              type="date"
              required
              value={dateStr}
              onChange={(e) => setDateStr(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs text-wine-950"
            />
          </div>
          <div className="space-y-1">
            <label className="font-semibold text-wine-950">Jam Mulai *</label>
            <Time24Input
              required
              value={startTime}
              onChange={setStartTime}
            />
          </div>
          <div className="space-y-1">
            <label className="font-semibold text-wine-950">Jam Selesai</label>
            <Time24Input
              value={endTime}
              onChange={setEndTime}
            />
          </div>

          <div className="sm:col-span-3 space-y-1">
            <label className="font-semibold text-wine-950">
              Tempat / Venue Pelaksanaan *
            </label>
            <input
              type="text"
              required
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Contoh: Gedung FEB Telkom University"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm text-wine-950"
            />
          </div>
        </div>

        {/* Section 5: Dynamic Benefit List */}
        <div className="space-y-2">
          <label className="font-semibold text-wine-950 block">
            Daftar Benefit Tiket ({benefits.length})
          </label>
          <div className="flex gap-2">
            <input
              type="text"
              value={benefitInput}
              onChange={(e) => setBenefitInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  handleAddBenefit();
                }
              }}
              placeholder="Tambah benefit peserta (misal: Snack & Lunch, E-Sertifikat)..."
              className="flex-1 px-3.5 py-2 rounded-xl bg-white border border-[#E9E1DC] text-xs text-wine-950"
            />
            <button
              type="button"
              onClick={handleAddBenefit}
              className="px-3.5 py-2 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] hover:border-brand-burgundy/40 font-semibold text-wine-950 inline-flex items-center gap-1 cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5 text-brand-burgundy" />
              <span>Tambah</span>
            </button>
          </div>
          {benefits.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {benefits.map((b, idx) => (
                <span
                  key={`${b}-${idx}`}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FCF8F6] border border-[#E9E1DC] text-[11px] font-medium text-wine-950"
                >
                  <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                  <span>{b}</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveBenefit(idx)}
                    className="p-0.5 rounded-full hover:bg-rose-100 text-rose-600 cursor-pointer"
                    aria-label={`Hapus benefit ${b}`}
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        {/* Section 6: Poster, Grup WA, Deskripsi & Status */}
        <div className="space-y-3.5">
          <FileUploadField
            category="event_poster"
            entityId={uploadEntityId}
            label="Upload Poster Event (Maks 5 MB → Auto Kompres ≤ 1 MB)"
            accept="image/jpeg,image/png,image/webp"
            previewUrl={posterUrl || null}
            onUploaded={(res) => {
              setPosterKey(res.objectKey);
              setPosterUrl(res.publicUrl || posterUrl);
            }}
          />

          <div className="space-y-1">
            <label className="font-semibold text-wine-950">
              Link Grup WhatsApp Peserta (Opsional)
            </label>
            <input
              type="url"
              value={whatsappGroupUrl}
              onChange={(e) => setWhatsappGroupUrl(e.target.value)}
              placeholder="https://chat.whatsapp.com/..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs font-mono text-wine-950"
            />
          </div>

          <div className="space-y-1">
            <label className="font-semibold text-wine-950">
              Deskripsi Singkat Event
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Jelaskan agenda, pembicara, atau informasi penting bagi peserta..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs text-wine-950 resize-none"
            />
          </div>

          <label className="flex items-center gap-2.5 p-3 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] cursor-pointer">
            <input
              type="checkbox"
              checked={publishNow}
              onChange={(e) => setPublishNow(e.target.checked)}
              className="w-4 h-4 accent-brand-burgundy rounded"
            />
            <div>
              <strong className="text-wine-950 block">
                Tayangkan Event di Portal (Status: Tayang)
              </strong>
              <span className="text-[11px] text-neutral-dark">
                Nonaktifkan centang untuk menyimpan sementara sebagai Non-Aktif Tayang (Draf).
              </span>
            </div>
          </label>
        </div>
      </form>
    </EditorialModal>
  );
}
