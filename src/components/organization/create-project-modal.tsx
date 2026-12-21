"use client";

import { useState, useEffect } from "react";
import { MockStoreData, RosterMember, User } from "@/types/domain";
import { BootstrapProjectManager } from "@/types/bootstrap";
import { useAppData } from "@/lib/client/app-data";
import { apiFetch } from "@/lib/client/api";
import { normalizeProjectFromApi, upsertEntityInSlice } from "@/lib/client/app-data-patchers";
import { EditorialModal } from "@/components/ui/editorial-modal";
import { CadreNimLookup } from "@/components/organization/cadre-nim-lookup";
import { buildProjectManagerBlockedMap } from "@/lib/assignment-eligibility";
import { FileUploadField } from "@/components/shared/file-upload-field";
import { Save, AlertCircle, Info } from "lucide-react";

interface CreateProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  store: MockStoreData;
  currentUser: User;
  defaultCompartmentId?: string | null;
  onCreated?: (projectName: string) => void;
  onRefresh?: () => Promise<void> | void;
}

export function CreateProjectModal({
  isOpen,
  onClose,
  store,
  currentUser,
  defaultCompartmentId,
  onCreated,
  onRefresh,
}: CreateProjectModalProps) {
  const { patchPayload, refreshMeOnly } = useAppData();
  const compId = defaultCompartmentId || store.compartments[0]?.id || "";
  const comp = store.compartments.find((c) => c.id === compId) || store.compartments[0];
  const field = store.fields.find((f) => f.id === comp?.field_id);

  const verifiedCadres = store.users.filter(
    (u) => u.account_status === "active" && u.cadre_status === "verified",
  );

  const [name, setName] = useState("");
  const [purpose, setPurpose] = useState("");
  const [description, setDescription] = useState("");
  const [startDate, setStartDate] = useState("");
  const [mainEventDate, setMainEventDate] = useState("");
  const [location, setLocation] = useState("Universitas Telkom, Bandung");
  const [logoKey, setLogoKey] = useState("");
  const [logoPreview, setLogoPreview] = useState("");
  const [coverKey, setCoverKey] = useState("");
  const [coverPreview, setCoverPreview] = useState("");
  const [managerUserId, setManagerUserId] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    setName("");
    setPurpose("");
    setDescription("");
    setStartDate(new Date().toISOString().split("T")[0]);
    setMainEventDate("");
    setLocation("Universitas Telkom, Bandung");
    setLogoKey("");
    setLogoPreview("");
    setCoverKey("");
    setCoverPreview("");
    setManagerUserId("");
    setErrorMsg("");
  }, [isOpen]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");

    if (!name.trim() || !purpose.trim()) {
      setErrorMsg("Mohon lengkapi nama program kerja dan tujuan utamanya.");
      return;
    }
    if (!comp?.id) {
      setErrorMsg("Kompartemen pemilik program kerja tidak ditemukan.");
      return;
    }

    setIsSubmitting(true);
    try {
      const created = await apiFetch<{ project: Record<string, unknown> & { id: string; name: string } }>(
        "/api/v1/projects",
        {
          method: "POST",
          skipGlobalMutationEvent: true,
          body: {
            compartment_id: comp.id,
            name: name.trim(),
            purpose: purpose.trim(),
            description: description.trim() || purpose.trim(),
            start_date: startDate || new Date().toISOString().split("T")[0],
            main_event_date: mainEventDate || null,
            target_date: mainEventDate || startDate || null,
            hide_main_event_date_public: !mainEventDate,
            location: location.trim() || "Universitas Telkom",
            logo_key: logoKey || null,
            cover_key: coverKey || null,
            operational_status: "draft",
            publication_status: "unpublished",
          },
        },
      );

      const managerUser = verifiedCadres.find((u) => u.id === managerUserId);
      let createdManager: BootstrapProjectManager | null = null;
      let createdRoster: RosterMember | null = null;
      if (managerUser) {
        const mgrRes = await apiFetch<{ manager: BootstrapProjectManager }>(
          `/api/v1/projects/${encodeURIComponent(created.project.id)}/managers`,
          {
            method: "POST",
            skipGlobalMutationEvent: true,
            body: { user_id: managerUser.id },
          },
        );
        createdManager = mgrRes.manager;
        const rosterRes = await apiFetch<{ member: RosterMember }>(
          `/api/v1/projects/${encodeURIComponent(created.project.id)}/roster`,
          {
            method: "POST",
            skipGlobalMutationEvent: true,
            body: {
              user_id: managerUser.id,
              name: managerUser.name,
              nim: managerUser.nim || null,
              role_title: "Ketua Pelaksana (Manager)",
              access_level: "Manager",
              is_cadre: true,
            },
          },
        );
        createdRoster = rosterRes.member;
      }

      patchPayload(
        (prev) => ({
          ...prev,
          projects: upsertEntityInSlice(
            prev.projects,
            normalizeProjectFromApi(created.project),
            "prepend",
          ),
          projectManagers: createdManager
            ? upsertEntityInSlice(prev.projectManagers, createdManager, "prepend")
            : prev.projectManagers,
          projectRoster: createdRoster
            ? upsertEntityInSlice(prev.projectRoster, createdRoster, "prepend")
            : prev.projectRoster,
        }),
        { touchesPublicSlice: true },
      );

      if (managerUser?.id === currentUser.id) {
        await refreshMeOnly();
      }
      if (onRefresh) {
        await onRefresh();
      }
      onCreated?.(created.project.name);
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : `Gagal menyimpan draf program kerja (${currentUser.name}).`,
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <EditorialModal
      isOpen={isOpen}
      onClose={onClose}
      badge={`Khusus Kepala Kompartemen • ${comp?.name || "Unit"}`}
      title="Buat Program Kerja Baru"
      subtitle={`Proker baru akan dibuat sebagai Draf di bawah ${comp?.name || "Kompartemen"} (${field?.name || "Bidang"}).`}
      maxWidth="lg"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-full border border-[#E9E1DC] bg-white text-xs font-semibold text-wine-950 hover:bg-[#FCF8F6]"
          >
            Batal
          </button>
          <button
            type="submit"
            form="create-project-modal-form"
            disabled={isSubmitting}
            className="px-6 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine disabled:opacity-50 text-white text-xs font-semibold shadow-sm inline-flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{isSubmitting ? "Menyimpan..." : "Simpan Draf Proker"}</span>
          </button>
        </>
      }
    >
      <form id="create-project-modal-form" onSubmit={handleSubmit} className="space-y-4">
        {errorMsg && (
          <div className="p-3 rounded-2xl bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2 space-y-1.5">
            <label className="text-xs font-semibold text-wine-950">
              Nama Program Kerja <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: HIPMI Startup Pitching Day 2026"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] focus:outline-none focus:ring-2 focus:ring-brand-burgundy/25 text-xs sm:text-sm text-wine-950"
            />
          </div>

          <div className="sm:col-span-2 space-y-1.5">
            <label className="text-xs font-semibold text-wine-950">
              Tujuan Utama Proker <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              required
              value={purpose}
              onChange={(e) => setPurpose(e.target.value)}
              placeholder="Contoh: Mempertemukan startup kader dengan mentor dan investor."
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] focus:outline-none focus:ring-2 focus:ring-brand-burgundy/25 text-xs sm:text-sm text-wine-950"
            />
          </div>

          <div className="sm:col-span-2 space-y-1.5">
            <label className="text-xs font-semibold text-wine-950">Deskripsi Singkat</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Gambaran singkat rangkaian acara dan target peserta..."
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] focus:outline-none focus:ring-2 focus:ring-brand-burgundy/25 text-xs sm:text-sm text-wine-950 resize-none"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-wine-950">Tanggal Mulai Persiapan</label>
            <input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] focus:outline-none focus:ring-2 focus:ring-brand-burgundy/25 text-xs text-wine-950"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-wine-950">
              Tanggal Main Event (Opsional)
            </label>
            <input
              type="date"
              value={mainEventDate}
              onChange={(e) => setMainEventDate(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] focus:outline-none focus:ring-2 focus:ring-brand-burgundy/25 text-xs text-wine-950"
            />
          </div>

          <div className="sm:col-span-2 space-y-1.5">
            <label className="text-xs font-semibold text-wine-950">Lokasi Rencana</label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Gedung / Aula / Online"
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] focus:outline-none focus:ring-2 focus:ring-brand-burgundy/25 text-xs sm:text-sm text-wine-950"
            />
          </div>

          <div className="space-y-1.5">
            <FileUploadField
              category="project_logo"
              entityId={comp?.id || "new-project"}
              label="Logo Proker (opsional, maks. 5 MB → ≤ 1 MB)"
              previewUrl={logoPreview || undefined}
              value={logoKey || undefined}
              disabled={isSubmitting}
              onUploaded={(res) => {
                setLogoKey(res.objectKey);
                setLogoPreview(res.publicUrl || "");
              }}
            />
          </div>

          <div className="space-y-1.5">
            <FileUploadField
              category="project_cover"
              entityId={comp?.id || "new-project"}
              label="Banner / Cover Proker (opsional, maks. 5 MB → ≤ 1 MB)"
              previewUrl={coverPreview || undefined}
              value={coverKey || undefined}
              disabled={isSubmitting}
              onUploaded={(res) => {
                setCoverKey(res.objectKey);
                setCoverPreview(res.publicUrl || "");
              }}
            />
          </div>

          <div className="sm:col-span-2 space-y-2 pt-2 border-t border-[#E9E1DC]">
            <label className="text-xs font-semibold text-wine-950 block">
              Tunjuk Pengelola Proker (Cari berdasarkan NIM / Nama Kader — Opsional)
            </label>
            <CadreNimLookup
              users={store.users}
              blockedReasonsByUserId={buildProjectManagerBlockedMap(
                store.cabinet_assignments,
                comp?.cabinet_id,
              )}
              selectedUserId={managerUserId}
              mode="select"
              onSelect={(u) => setManagerUserId(u.id)}
              onClearSelection={() => setManagerUserId("")}
            />
          </div>
        </div>

        <div className="p-3.5 rounded-2xl bg-amber-50/75 border border-amber-200/80 flex items-start gap-2.5 text-[11px] text-amber-950">
          <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          <span>
            Proker dibuat sebagai <strong>Draf</strong> terlebih dahulu. Pengelola Proker (Manager) dapat melengkapi detail, logo, dan daftar panitia sebelum status dinaikkan menjadi <em>Sedang Berjalan</em>.
          </span>
        </div>
      </form>
    </EditorialModal>
  );
}
