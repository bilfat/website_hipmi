"use client";

import { useState } from "react";
import Link from "next/link";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import {
  normalizeCabinetFromApi,
  upsertEntityInSlice,
} from "@/lib/client/app-data-patchers";
import { EditorialModal } from "@/components/ui/editorial-modal";
import { Cabinet } from "@/types/domain";
import {
  Plus,
  ArrowRight,
  Edit3,
  Users,
  CheckCircle2,
  Search,
  Building,
  FolderKanban,
  Layers,
  Award,
} from "lucide-react";

export default function CabinetCenterPage() {
  const { store, currentUser, patchPayload } = useAppData();

  const [statusTab, setStatusTab] = useState<"all" | "active" | "archived">("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCab, setEditingCab] = useState<Cabinet | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  // Modal Form states
  const [name, setName] = useState("");
  const [periodStart, setPeriodStart] = useState("2026-09-01");
  const [periodEnd, setPeriodEnd] = useState("2027-08-31");
  const [vision, setVision] = useState("");
  const [philosophy, setPhilosophy] = useState("");
  const [missionText, setMissionText] = useState("");
  const [status, setStatus] = useState<"active" | "archived">("active");

  const filteredCabinets = store.cabinets.filter((c) => {
    if (statusTab !== "all" && c.status !== statusTab) return false;
    if (searchTerm.trim()) {
      const q = searchTerm.trim().toLowerCase();
      if (
        !c.name.toLowerCase().includes(q) &&
        !(c.period || "").toLowerCase().includes(q)
      ) {
        return false;
      }
    }
    return true;
  });

  const activeCabId =
    store.cabinets.find((c) => c.status === "active")?.id ||
    store.cabinets[0]?.id ||
    "";

  const openCreateModal = () => {
    setEditingCab(null);
    setName("");
    setPeriodStart("2027-09-01");
    setPeriodEnd("2028-08-31");
    setVision("");
    setPhilosophy("");
    setMissionText("");
    setStatus("active");
    setModalOpen(true);
  };

  const openEditModal = (cab: Cabinet) => {
    setEditingCab(cab);
    setName(cab.name);
    setPeriodStart(cab.period_start);
    setPeriodEnd(cab.period_end);
    setVision(cab.vision);
    setPhilosophy(cab.philosophy);
    setMissionText((cab.mission || []).join("\n"));
    setStatus(cab.status);
    setModalOpen(true);
  };

  const handleSaveCabinet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const periodLabel = `${periodStart.slice(0, 4)}/${periodEnd.slice(0, 4)}`;
    const missions = missionText
      .split("\n")
      .map((m) => m.trim())
      .filter(Boolean);

    try {
      if (editingCab) {
        const res = await apiFetch<{ cabinet: Record<string, unknown> }>(
          `/api/v1/cabinets/${encodeURIComponent(editingCab.id)}`,
          {
            method: "PATCH",
            skipGlobalMutationEvent: true,
            body: {
              name: name.trim(),
              period_label: periodLabel,
              period_start: periodStart,
              period_end: periodEnd,
              vision: vision.trim() || undefined,
              philosophy: philosophy.trim() || undefined,
              mission: missions.length > 0 ? missions : undefined,
            },
          },
        );
        patchPayload(
          (prev) => ({
            ...prev,
            cabinets: upsertEntityInSlice(
              prev.cabinets,
              normalizeCabinetFromApi(
                res.cabinet,
                prev.cabinets.find((c) => c.id === editingCab.id),
              ),
            ),
          }),
          { touchesPublicSlice: true },
        );
        setFeedback(`Identitas Kabinet "${name.trim()}" berhasil diperbarui.`);
      } else {
        const res = await apiFetch<{ cabinet: Record<string, unknown> }>("/api/v1/cabinets", {
          method: "POST",
          skipGlobalMutationEvent: true,
          body: {
            name: name.trim(),
            period_label: periodLabel,
            period_start: periodStart,
            period_end: periodEnd,
            vision: vision.trim() || "Mewujudkan ekosistem wirausaha mahasiswa Telkom University yang unggul.",
            philosophy: philosophy.trim() || "Kolaborasi dan akselerasi wirausaha muda kampus.",
            mission: missions.length > 0 ? missions : ["Membangun kaderisasi wirausaha berkelanjutan"],
            status,
          },
        });
        patchPayload(
          (prev) => ({
            ...prev,
            cabinets: upsertEntityInSlice(
              prev.cabinets,
              normalizeCabinetFromApi(res.cabinet),
              "prepend",
            ),
          }),
          { touchesPublicSlice: true },
        );
        setFeedback(`Kabinet baru "${name.trim()}" (${periodLabel}) berhasil dibuat.`);
      }
      setModalOpen(false);
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : "Gagal menyimpan data kabinet.");
    }
  };

  return (
    <div className="space-y-7 pb-14">
      {/* Header */}
      <div className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E2D7D0] shadow-[0_6px_24px_rgba(61,15,22,0.05)] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#8C563E] font-bold">
            Administrasi Sistem • Pusat Kabinet
          </span>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-wine-950 tracking-tight">
            Pilih Kabinet Kepengurusan
          </h1>
          <p className="text-xs text-neutral-dark max-w-2xl">
            Pilih salah satu kabinet untuk mengatur struktur bidang &amp; kompartemen, penempatan pengurus, distribusi 7 layanan khusus, dan audit sistem.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 w-full lg:w-auto shrink-0">
          <Link
            href={`/admin/cabinets/${activeCabId}/users`}
            className="min-h-[42px] px-4 py-2 rounded-full bg-[#FAF6F3] border border-[#E2D7D0] hover:border-brand-burgundy/40 text-wine-950 text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-xs transition-colors"
          >
            <Users className="w-3.5 h-3.5 text-brand-burgundy" />
            <span>Pengguna ({store.users.length})</span>
          </Link>
          <Link
            href={`/admin/cabinets/${activeCabId}/cadres`}
            className="min-h-[42px] px-4 py-2 rounded-full bg-[#FAF6F3] border border-[#E2D7D0] hover:border-brand-burgundy/40 text-wine-950 text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-xs transition-colors"
          >
            <Award className="w-3.5 h-3.5 text-brand-burgundy" />
            <span>Database Kader (NIM)</span>
          </Link>
          <button
            type="button"
            onClick={openCreateModal}
            className="min-h-[42px] px-5 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold shadow-sm inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <Plus className="w-4 h-4" />
            <span>Buat Kabinet Baru</span>
          </button>
        </div>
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
            className="text-[11px] font-semibold text-emerald-700 hover:underline"
          >
            Tutup
          </button>
        </div>
      )}

      {/* CeLOE-Style Filter Tabs + Search */}
      <div className="p-4 rounded-2xl bg-white border border-[#E2D7D0] shadow-[0_4px_16px_rgba(61,15,22,0.04)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          {[
            { id: "all", label: `Semua Kabinet (${store.cabinets.length})` },
            { id: "active", label: `Aktif (${store.cabinets.filter((c) => c.status === "active").length})` },
            { id: "archived", label: `Arsip (${store.cabinets.filter((c) => c.status === "archived").length})` },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusTab(tab.id as "all" | "active" | "archived")}
              className={`min-h-[40px] px-3.5 py-2 rounded-full text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                statusTab === tab.id
                  ? "bg-brand-burgundy text-white shadow-xs"
                  : "bg-[#FAF6F3] border border-[#E7DDD5] text-neutral-dark hover:text-wine-950"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:max-w-xs">
          <Search className="w-3.5 h-3.5 text-[#6B6260] absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Cari nama kabinet atau periode..."
            className="w-full min-h-[40px] pl-9 pr-3.5 py-2 rounded-xl bg-[#FAF6F3] border border-[#E2D7D0] text-xs text-wine-950 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/20"
          />
        </div>
      </div>

      {/* Cabinet Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
        {filteredCabinets.map((cab) => {
          const isActive = cab.status === "active";
          const fieldsCount = store.fields.filter((f) => f.cabinet_id === cab.id).length;
          const compCount = store.compartments.filter((c) => c.cabinet_id === cab.id).length;
          const prokerCount = store.projects.filter((p) => p.cabinet_id === cab.id).length;

          return (
            <div
              key={cab.id}
              className="rounded-3xl bg-white border border-[#E9E1DC] shadow-[0_6px_24px_rgba(61,15,22,0.05)] hover:border-brand-burgundy/45 transition-all overflow-hidden flex flex-col justify-between"
            >
              <div>
                {/* Editorial Cover Header */}
                <div
                  className="h-28 p-4 flex flex-col justify-between relative"
                  style={{
                    backgroundImage: isActive
                      ? "radial-gradient(circle at 82% 24%, rgba(232,181,119,0.34), transparent 48%), linear-gradient(135deg, #5A1722 0%, #3D0F16 60%, #26080D 100%)"
                      : "radial-gradient(circle at 80% 25%, rgba(232,181,119,0.18), transparent 48%), linear-gradient(135deg, #4B4345 0%, #312B2D 100%)",
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={`text-[10px] font-mono font-bold uppercase px-2.5 py-0.5 rounded-full ${
                        isActive
                          ? "bg-emerald-50 text-emerald-800 border border-emerald-200"
                          : "bg-white/90 text-neutral-700"
                      }`}
                    >
                      {isActive ? "Kabinet Aktif" : "Arsip (Read-Only)"}
                    </span>
                    <button
                      type="button"
                      onClick={() => openEditModal(cab)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white/15 hover:bg-white/25 text-white transition-colors"
                      title="Edit Identitas Kabinet"
                      aria-label={`Edit identitas ${cab.name}`}
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div>
                    <span className="text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-lg bg-white/95 text-brand-burgundy">
                      Periode {cab.period || `${cab.period_start.slice(0, 4)}/${cab.period_end.slice(0, 4)}`}
                    </span>
                  </div>
                </div>

                {/* Body */}
                <div className="p-5 space-y-3 text-xs">
                  <div>
                    <h2 className="font-serif text-lg font-bold text-wine-950">{cab.name}</h2>
                    <p className="text-neutral-dark line-clamp-2 mt-1 leading-relaxed">
                      {cab.vision}
                    </p>
                  </div>

                  <div className="grid grid-cols-3 gap-2 pt-3 border-t border-[#E9E1DC] text-center">
                    <div className="p-2.5 rounded-xl bg-[#FAF6F3] border border-[#E7DDD5]">
                      <Building className="w-3.5 h-3.5 text-brand-burgundy mx-auto mb-0.5" />
                      <strong className="font-mono text-sm text-wine-950 block">{fieldsCount}</strong>
                      <span className="text-[10px] font-medium text-[#5C5350]">Bidang</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-[#FAF6F3] border border-[#E7DDD5]">
                      <Layers className="w-3.5 h-3.5 text-[#8C563E] mx-auto mb-0.5" />
                      <strong className="font-mono text-sm text-wine-950 block">{compCount}</strong>
                      <span className="text-[10px] font-medium text-[#5C5350]">Komp.</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-[#FAF6F3] border border-[#E7DDD5]">
                      <FolderKanban className="w-3.5 h-3.5 text-emerald-700 mx-auto mb-0.5" />
                      <strong className="font-mono text-sm text-wine-950 block">{prokerCount}</strong>
                      <span className="text-[10px] font-medium text-[#5C5350]">Proker</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Action Footer */}
              <div className="px-5 pb-5 pt-2">
                <Link
                  href={`/admin/cabinets/${cab.id}`}
                  className="w-full py-2.5 px-4 rounded-xl bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold flex items-center justify-center gap-1.5 shadow-sm transition-colors"
                >
                  <span>{isActive ? "Kelola Kabinet" : "Buka Arsip Kabinet"}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal Buat / Edit Kabinet */}
      <EditorialModal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        badge="Manajemen Kabinet"
        title={editingCab ? "Edit Identitas Kabinet" : "Buat Kabinet Kepengurusan Baru"}
        subtitle="Atur nama kabinet, periode kepengurusan, filosofi, visi, dan misi yang akan tampil pada sistem."
        maxWidth="lg"
        footer={
          <>
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="px-4 py-2 rounded-full border border-[#E9E1DC] bg-white text-xs font-semibold text-wine-950"
            >
              Batal
            </button>
            <button
              type="submit"
              form="cabinet-crud-form"
              className="px-6 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold shadow-sm"
            >
              {editingCab ? "Simpan Perubahan" : "Buat Kabinet"}
            </button>
          </>
        }
      >
        <form id="cabinet-crud-form" onSubmit={handleSaveCabinet} className="space-y-3.5 text-xs">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2 space-y-1">
              <label className="font-semibold text-wine-950">
                Nama Kabinet <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Kabinet Nawasena"
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-sm text-wine-950"
              />
            </div>

            <div className="space-y-1 min-w-0">
              <label className="font-semibold text-wine-950">Tanggal Mulai Periode</label>
              <input
                type="date"
                required
                value={periodStart}
                onChange={(e) => setPeriodStart(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs text-wine-950"
              />
            </div>

            <div className="space-y-1 min-w-0">
              <label className="font-semibold text-wine-950">Tanggal Selesai Periode</label>
              <input
                type="date"
                required
                value={periodEnd}
                onChange={(e) => setPeriodEnd(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs text-wine-950"
              />
            </div>
          </div>

          <div className="space-y-1 min-w-0">
            <label className="font-semibold text-wine-950">Visi Kabinet</label>
            <textarea
              rows={2}
              value={vision}
              onChange={(e) => setVision(e.target.value)}
              placeholder="Tuliskan visi utama kabinet..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs text-wine-950 resize-none"
            />
          </div>

          <div className="space-y-1 min-w-0">
            <label className="font-semibold text-wine-950">Filosofi Kabinet</label>
            <input
              type="text"
              value={philosophy}
              onChange={(e) => setPhilosophy(e.target.value)}
              placeholder="Makna nama & semangat kolaborasi kabinet..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs text-wine-950"
            />
          </div>

          <div className="space-y-1 min-w-0">
            <label className="font-semibold text-wine-950">Misi Kabinet (1 baris per poin)</label>
            <textarea
              rows={3}
              value={missionText}
              onChange={(e) => setMissionText(e.target.value)}
              placeholder={"Mendorong inkubasi bisnis kader\nMemperluas jejaring sponsor & mitra nasional"}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs text-wine-950 resize-none"
            />
          </div>
        </form>
      </EditorialModal>
    </div>
  );
}
