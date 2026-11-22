"use client";

import { use, useState } from "react";
import { useMockStore, mutateStore, addAuditEvent } from "@/lib/mock/store";
import {
  SPECIAL_SERVICES_CATALOG,
  getCabinetServiceAssignment,
} from "@/lib/admin/service-catalog";
import { SpecialServiceKey } from "@/types/domain";
import {
  CheckCircle2,
  Sliders,
  ShieldCheck,
  Eye,
  FileCheck,
  Info,
} from "lucide-react";

export default function AdminSpecialServicesDistributionPage({
  params,
}: {
  params: Promise<{ cabinetId: string }>;
}) {
  const { cabinetId } = use(params);
  const { store, currentUser } = useMockStore();

  const cabinet = store.cabinets.find((c) => c.id === cabinetId) || store.cabinets[0];
  const compartments = store.compartments.filter((c) => c.cabinet_id === cabinet.id);
  const currentAssignment = getCabinetServiceAssignment(store, cabinet.id);

  const [feedback, setFeedback] = useState<string | null>(null);

  const handleAssignServiceOwner = (serviceKey: SpecialServiceKey, nextCompId: string) => {
    const svc = SPECIAL_SERVICES_CATALOG.find((s) => s.key === serviceKey);
    const comp = compartments.find((c) => c.id === nextCompId);

    mutateStore((draft) => {
      if (!draft.cabinet_service_assignments) {
        draft.cabinet_service_assignments = [];
      }
      const existing = draft.cabinet_service_assignments.find(
        (a) => a.cabinet_id === cabinet.id
      );
      if (existing) {
        existing.service_owners[serviceKey] = nextCompId;
        existing.updated_at = new Date().toISOString();
      } else {
        draft.cabinet_service_assignments.push({
          ...currentAssignment,
          service_owners: {
            ...currentAssignment.service_owners,
            [serviceKey]: nextCompId,
          },
          updated_at: new Date().toISOString(),
        });
      }

      addAuditEvent(
        currentUser.id,
        currentUser.name,
        "ASSIGN_SPECIAL_SERVICE_PACKAGE",
        "SpecialService",
        serviceKey,
        undefined,
        `${svc?.shortLabel || serviceKey} -> ${comp?.name || nextCompId}`
      );
    });

    setFeedback(
      `Paket "${svc?.shortLabel}" kini dikelola penuh (All-in-One) oleh ${comp?.name || "Kompartemen terpilih"} dan langsung muncul di Topbar mereka.`
    );
  };

  const handleChangeLpjReviewer = (scope: "top_management" | "sekum" | "both") => {
    mutateStore((draft) => {
      if (!draft.cabinet_service_assignments) {
        draft.cabinet_service_assignments = [];
      }
      const existing = draft.cabinet_service_assignments.find(
        (a) => a.cabinet_id === cabinet.id
      );
      if (existing) {
        existing.lpj_reviewer_scope = scope;
        existing.updated_at = new Date().toISOString();
      } else {
        draft.cabinet_service_assignments.push({
          ...currentAssignment,
          lpj_reviewer_scope: scope,
          updated_at: new Date().toISOString(),
        });
      }
      addAuditEvent(
        currentUser.id,
        currentUser.name,
        "UPDATE_LPJ_REVIEWER_POLICY",
        "CabinetPolicy",
        cabinet.id,
        undefined,
        scope
      );
    });
    setFeedback("Kebijakan Reviewer LPJ Organisasi berhasil diperbarui.");
  };

  return (
    <div className="space-y-6 pb-14">
      {/* Header */}
      <div className="space-y-1">
        <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#AF7D66] font-bold">
          Bundling Paket All-in-One • {cabinet.name}
        </span>
        <h1 className="font-serif text-2xl sm:text-3xl font-bold text-wine-950 tracking-tight">
          Distribusi 7 Paket Layanan Khusus
        </h1>
        <p className="text-xs text-neutral-dark max-w-3xl">
          Tentukan 1 Kompartemen Pengelola untuk masing-masing dari 7 layanan khusus. Setiap paket bersifat <strong>All-in-One (penuh)</strong> — kompartemen penerima langsung mendapatkan seluruh aksi (Tambah, Edit, Hapus, Verifikasi/Publish) dan menunya otomatis muncul di Topbar mereka.
        </p>
      </div>

      {/* Info Banner */}
      <div className="p-4 rounded-2xl bg-amber-50/80 border border-amber-200 text-xs text-amber-950 flex items-start gap-2.5">
        <Info className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
        <span>
          <strong>Aturan Pemantauan Otomatis:</strong> Perubahan langsung berlaku real-time. <strong>Pimpinan Kabinet</strong> selalu dapat memantau ke-7 layanan melalui dropdown <em>7 Layanan</em> (Read-Only), <strong>Sekum &amp; Bendum</strong> memantau layanan terkait, dan <strong>Kepala Bidang induk</strong> memantau layanan milik kompartemennya.
        </span>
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

      {/* 7 All-in-One Special Service Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {SPECIAL_SERVICES_CATALOG.map((svc, idx) => {
          const assignedCompId = currentAssignment.service_owners[svc.key];
          const assignedComp = compartments.find((c) => c.id === assignedCompId);

          return (
            <div
              key={svc.key}
              className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E9E1DC] shadow-sm flex flex-col justify-between space-y-4 text-xs"
            >
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="space-y-1">
                    <span className="text-[10px] font-mono font-bold uppercase px-2.5 py-0.5 rounded-full bg-brand-burgundy/10 text-brand-burgundy">
                      Paket #{idx + 1} • All-in-One
                    </span>
                    <h2 className="font-serif text-lg font-bold text-wine-950 pt-0.5">
                      {svc.title}
                    </h2>
                  </div>
                  <Sliders className="w-4 h-4 text-[#AF7D66] shrink-0 mt-1" />
                </div>

                <p className="text-neutral-dark leading-relaxed">{svc.description}</p>

                <div className="p-3.5 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] space-y-1.5">
                  <span className="text-[10px] font-mono uppercase font-bold text-neutral-light block">
                    Hak Kelola Penuh dalam 1 Paket (Tidak Dipecah):
                  </span>
                  <ul className="space-y-1">
                    {svc.includedCapabilities.map((cap) => (
                      <li key={cap} className="flex items-start gap-1.5 text-wine-950">
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{cap}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              {/* Compartment Assignment Control */}
              <div className="pt-3 border-t border-[#E9E1DC] space-y-2.5">
                <div className="space-y-1">
                  <label className="font-semibold text-wine-950 flex items-center justify-between">
                    <span>Kompartemen Pengelola</span>
                    <span className="text-[10px] font-mono text-emerald-700 font-bold">
                      Aktif di Topbar Unit
                    </span>
                  </label>
                  <select
                    value={assignedCompId}
                    onChange={(e) => handleAssignServiceOwner(svc.key, e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-[#FCF8F6] border border-[#E9E1DC] hover:border-brand-burgundy/40 focus:bg-white text-xs font-semibold text-wine-950"
                  >
                    {compartments.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <p className="text-[11px] text-neutral-dark flex items-center gap-1.5">
                  <Eye className="w-3.5 h-3.5 text-neutral-light shrink-0" />
                  <span>
                    {svc.monitoringNote} ({assignedComp?.name || "Unit"}).
                  </span>
                </p>
              </div>
            </div>
          );
        })}

        {/* Card #8: Penunjukan Reviewer LPJ Organisasi */}
        <div className="p-5 sm:p-6 rounded-3xl bg-gradient-to-br from-white to-[#FCF8F6] border border-[#E8B577]/60 shadow-sm flex flex-col justify-between space-y-4 text-xs">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="space-y-1">
                <span className="text-[10px] font-mono font-bold uppercase px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900">
                  Kebijakan Pengesahan LPJ
                </span>
                <h2 className="font-serif text-lg font-bold text-wine-950 pt-0.5">
                  Reviewer &amp; Pengesahan LPJ Proker
                </h2>
              </div>
              <FileCheck className="w-4 h-4 text-brand-burgundy shrink-0 mt-1" />
            </div>

            <p className="text-neutral-dark leading-relaxed">
              Sesuai aturan tata kelola, Bendahara Umum hanya memantau rekap keuangan LPJ secara Read-Only. Pengesahan LPJ sebagai prasyarat penutupan Proker dilakukan oleh Reviewer yang ditunjuk di bawah ini.
            </p>
          </div>

          <div className="pt-3 border-t border-[#E9E1DC] space-y-2">
            <label className="font-semibold text-wine-950 block">
              Pihak Berwenang Mengesahkan LPJ
            </label>
            <select
              value={currentAssignment.lpj_reviewer_scope}
              onChange={(e) =>
                handleChangeLpjReviewer(e.target.value as "top_management" | "sekum" | "both")
              }
              className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-[#E9E1DC] text-xs font-semibold text-wine-950"
            >
              <option value="both">Pimpinan Kabinet &amp; Sekretaris Umum (Disarankan)</option>
              <option value="top_management">Khusus Pimpinan Kabinet (Ketum / Waketum / Sekjen)</option>
              <option value="sekum">Khusus Sekretaris Umum (Sekum)</option>
            </select>
            <p className="text-[11px] text-neutral-dark flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-brand-burgundy shrink-0" />
              <span>Bendum tetap berstatus Read-Only pada pengesahan LPJ.</span>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
