"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useMockStore, mutateStore, addActivityHistory, addAuditEvent } from "@/lib/mock/store";
import { EditorialModal } from "@/components/ui/editorial-modal";
import {
  Archive,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  FolderKanban,
  FileText,
  MailCheck,
  Wallet,
  ExternalLink,
  ShieldCheck,
} from "lucide-react";

export default function CabinetArchivePage({
  params,
}: {
  params: Promise<{ cabinetId: string }>;
}) {
  const { cabinetId } = use(params);
  const { store, currentUser } = useMockStore();

  const cab = store.cabinets.find((c) => c.id === cabinetId) || store.cabinets[0];

  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);

  // Scope items to this cabinet
  const projects = store.projects.filter((p) => p.cabinet_id === cab.id);
  const unfinishedProjects = projects.filter(
    (p) => p.operational_status !== "archived" && p.operational_status !== "cancelled"
  );

  const cabinetLpjs = store.lpjs.filter((l) =>
    projects.some((p) => p.id === l.project_id)
  );
  const pendingLpjs = cabinetLpjs.filter(
    (l) => l.status !== "approved" && l.status !== "archived"
  );

  const cabinetLetters = store.correspondence.filter(
    (c) => c.cabinet_id === cab.id
  );
  const pendingLetters = cabinetLetters.filter((c) =>
    ["submitted", "in_review", "revision_needed"].includes(c.status)
  );

  const cabinetFunds = store.fund_requests.filter(
    (f) => f.cabinet_id === cab.id
  );
  const unsettledFunds = cabinetFunds.filter(
    (f) => !["settled", "rejected"].includes(f.status)
  );

  const totalPendingCount =
    unfinishedProjects.length +
    pendingLpjs.length +
    pendingLetters.length +
    unsettledFunds.length;

  const isArchivingAction = cab.status === "active";

  const readinessItems = [
    {
      label: "Program Kerja Aktif / Belum Ditutup",
      pending: unfinishedProjects.length,
      total: projects.length,
      icon: FolderKanban,
      href: "/organization/projects",
      detail:
        unfinishedProjects.length === 0
          ? "Seluruh program kerja telah berstatus Selesai atau Diarsipkan."
          : `${unfinishedProjects.length} dari ${projects.length} proker masih berjalan atau belum ditutup oleh Kakom.`,
    },
    {
      label: "Dokumen LPJ Belum Disahkan",
      pending: pendingLpjs.length,
      total: cabinetLpjs.length,
      icon: FileText,
      href: "/organization/lpj",
      detail:
        pendingLpjs.length === 0
          ? "Seluruh LPJ yang masuk telah disetujui dan sah."
          : `${pendingLpjs.length} dokumen LPJ masih berstatus draf, menunggu review, atau revisi.`,
    },
    {
      label: "Surat Organisasi Menunggu Proses Sekum",
      pending: pendingLetters.length,
      total: cabinetLetters.length,
      icon: MailCheck,
      href: "/organization/correspondence",
      detail:
        pendingLetters.length === 0
          ? "Tidak ada antrean surat terbuka pada kabinet ini."
          : `${pendingLetters.length} pengajuan surat masih menunggu verifikasi atau penomoran.`,
    },
    {
      label: "Pengajuan Dana & Pencairan Belum Tuntas",
      pending: unsettledFunds.length,
      total: cabinetFunds.length,
      icon: Wallet,
      href: "/organization/finance",
      detail:
        unsettledFunds.length === 0
          ? "Seluruh pencairan kas telah diselesaikan dan dibukukan."
          : `${unsettledFunds.length} pengajuan dana belum mencapai status Tuntas / Ditolak.`,
    },
  ];

  const handleConfirmToggle = () => {
    const nextStatus = cab.status === "active" ? "archived" : "active";

    mutateStore((draft) => {
      const target = draft.cabinets.find((item) => item.id === cab.id);
      if (target) {
        target.status = nextStatus;
        // Archive lifecycle: mark active cabinet_assignments as ended (preserving cross-cabinet history)
        if (nextStatus === "archived" && draft.cabinet_assignments) {
          const now = new Date().toISOString();
          draft.cabinet_assignments.forEach((asg) => {
            if (asg.cabinet_id === target.id && asg.status === "active") {
              asg.status = "ended";
              asg.ended_at = now;
            }
          });
        }
        addActivityHistory(
          currentUser.name,
          nextStatus === "archived"
            ? "mengarsipkan periode kabinet"
            : "mengaktifkan kembali kabinet",
          target.name,
          "Arsip Kabinet"
        );
        addAuditEvent(
          currentUser.id,
          currentUser.name,
          nextStatus === "archived" ? "ARCHIVE_CABINET" : "REACTIVATE_CABINET",
          "Cabinet",
          target.id,
          cab.status,
          nextStatus
        );
      }
    });

    setConfirmModalOpen(false);
    setConfirmText("");
    setFeedback(
      nextStatus === "archived"
        ? `Kabinet ${cab.name} resmi diarsipkan. Seluruh catatan operasional kini berstatus arsip historis (read-only).`
        : `Kabinet ${cab.name} berhasil diaktifkan kembali.`
    );
  };

  return (
    <div className="space-y-6 pb-16">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#AF7D66] font-bold">
            Siklus Kepengurusan • {cab.name}
          </span>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-wine-950 tracking-tight">
            Arsip &amp; Penutupan Kabinet
          </h1>
          <p className="text-xs text-neutral-dark max-w-2xl">
            Validasi kesiapan operasional sebelum menutup masa bakti kabinet agar tidak ada proker, LPJ, surat, atau kas yang tertinggal.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setConfirmText("");
            setConfirmModalOpen(true);
          }}
          className={`px-5 py-2.5 rounded-full text-xs font-semibold shadow-sm inline-flex items-center gap-2 self-start sm:self-auto transition-colors ${
            isArchivingAction
              ? "bg-amber-700 hover:bg-amber-800 text-white"
              : "bg-emerald-700 hover:bg-emerald-800 text-white"
          }`}
        >
          {isArchivingAction ? (
            <Archive className="w-3.5 h-3.5" />
          ) : (
            <RefreshCw className="w-3.5 h-3.5" />
          )}
          <span>
            {isArchivingAction ? "Arsipkan Periode Kabinet" : "Aktifkan Kembali Kabinet"}
          </span>
        </button>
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

      {/* Cabinet Identity & Status Banner */}
      <div className="p-5 sm:p-6 rounded-3xl bg-white/95 border border-[#E9E1DC] shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-brand-darkWine text-[#F5D6A8] font-serif text-2xl font-bold flex items-center justify-center shrink-0">
            {cab.name.charAt(0)}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-serif text-xl font-bold text-wine-950">
                Kabinet {cab.name}
              </h2>
              <span
                className={`text-[10px] font-semibold px-2.5 py-0.5 rounded-full border ${
                  cab.status === "active"
                    ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                    : "bg-neutral-100 text-neutral-700 border-neutral-200"
                }`}
              >
                {cab.status === "active" ? "Periode Aktif" : "Diarsipkan (Read-Only)"}
              </span>
            </div>
            <p className="text-xs text-neutral-dark font-mono mt-0.5">
              Masa Bakti: {cab.period_start} — {cab.period_end}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 text-xs">
          <div className="px-4 py-2.5 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] text-center">
            <span className="text-[10px] font-mono uppercase text-neutral-light block">
              Proker
            </span>
            <strong className="font-serif text-lg text-wine-950">{projects.length}</strong>
          </div>
          <div className="px-4 py-2.5 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] text-center">
            <span className="text-[10px] font-mono uppercase text-neutral-light block">
              LPJ
            </span>
            <strong className="font-serif text-lg text-wine-950">{cabinetLpjs.length}</strong>
          </div>
          <div className="px-4 py-2.5 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] text-center">
            <span className="text-[10px] font-mono uppercase text-neutral-light block">
              Tanggungan
            </span>
            <strong
              className={`font-serif text-lg ${
                totalPendingCount > 0 ? "text-amber-700" : "text-emerald-700"
              }`}
            >
              {totalPendingCount}
            </strong>
          </div>
        </div>
      </div>

      {/* Live Readiness Validation Checklist */}
      <section className="p-5 sm:p-6 rounded-3xl bg-white/95 border border-[#E9E1DC] shadow-sm space-y-4">
        <div
          className={`p-4 rounded-2xl border text-xs flex items-start gap-3 ${
            totalPendingCount > 0
              ? "bg-amber-50/85 border-amber-200 text-amber-950"
              : "bg-emerald-50/85 border-emerald-200 text-emerald-950"
          }`}
        >
          {totalPendingCount > 0 ? (
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" />
          ) : (
            <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" />
          )}
          <div className="space-y-0.5 leading-relaxed">
            <strong className="font-semibold block">
              {totalPendingCount > 0
                ? `Ditemukan ${totalPendingCount} tanggungan operasional yang belum selesai`
                : "Seluruh pemeriksaan kesiapan arsip terpenuhi"}
            </strong>
            <p>
              {totalPendingCount > 0
                ? "Disarankan menyelesaikan item berikut sebelum mengarsipkan kabinet. Anda tetap dapat mengarsipkan secara paksa dengan konfirmasi eksplisit apabila masa bakti telah berakhir."
                : "Tidak ada proker terbuka, LPJ tertunda, antrean surat, atau pencairan dana yang masih menggantung. Kabinet aman untuk diarsipkan."}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {readinessItems.map((item) => {
            const Icon = item.icon;
            const isClear = item.pending === 0;
            return (
              <div
                key={item.label}
                className={`p-4 rounded-2xl border flex flex-col justify-between gap-3 text-xs ${
                  isClear
                    ? "bg-[#FCF8F6] border-[#E9E1DC]"
                    : "bg-amber-50/40 border-amber-200/80"
                }`}
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-2 font-semibold text-wine-950">
                      <Icon className="w-4 h-4 text-brand-burgundy" />
                      <span>{item.label}</span>
                    </span>
                    <span
                      className={`text-[10px] font-mono font-bold px-2.5 py-0.5 rounded-full ${
                        isClear
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-amber-100 text-amber-900"
                      }`}
                    >
                      {isClear ? "Siap (0)" : `${item.pending} Belum Selesai`}
                    </span>
                  </div>
                  <p className="text-[11px] text-neutral-dark leading-relaxed">
                    {item.detail}
                  </p>
                </div>

                <Link
                  href={item.href}
                  className="text-[11px] font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1 self-start"
                >
                  <span>Tinjau modul terkait</span>
                  <ExternalLink className="w-3 h-3" />
                </Link>
              </div>
            );
          })}
        </div>
      </section>

      {/* Visi & Misi Snapshot */}
      <section className="p-5 sm:p-6 rounded-3xl bg-white/95 border border-[#E9E1DC] shadow-sm space-y-3 text-xs">
        <h3 className="font-serif text-lg font-bold text-wine-950">
          Arsip Visi &amp; Misi Kabinet
        </h3>
        <div className="space-y-1">
          <strong className="text-wine-950 block">Visi:</strong>
          <p className="text-neutral-dark leading-relaxed">
            {cab.vision ||
              "Mewujudkan HIPMI PT Telkom University sebagai pusat akselerasi pengusaha muda."}
          </p>
        </div>
        {cab.mission && cab.mission.length > 0 && (
          <div className="space-y-1 pt-1">
            <strong className="text-wine-950 block">Misi Kepengurusan:</strong>
            <ul className="space-y-1 text-neutral-dark list-disc pl-5">
              {cab.mission.map((m, idx) => (
                <li key={idx}>{m}</li>
              ))}
            </ul>
          </div>
        )}
      </section>

      {/* Confirmation Modal */}
      <EditorialModal
        isOpen={confirmModalOpen}
        onClose={() => setConfirmModalOpen(false)}
        badge={isArchivingAction ? "Konfirmasi Penutupan Periode" : "Aktivasi Ulang Kabinet"}
        title={
          isArchivingAction
            ? `Arsipkan Kabinet ${cab.name}?`
            : `Aktifkan Kembali Kabinet ${cab.name}?`
        }
        subtitle={
          isArchivingAction
            ? "Kabinet yang diarsipkan akan berpindah ke tab Arsip di Cabinet Center sebagai referensi historis."
            : "Kabinet akan kembali muncul sebagai periode aktif di Cabinet Center."
        }
        maxWidth="sm"
        footer={
          <>
            <button
              type="button"
              onClick={() => setConfirmModalOpen(false)}
              className="px-4 py-2 rounded-full border border-[#E9E1DC] bg-white text-xs font-semibold text-wine-950"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={isArchivingAction && confirmText.trim().toLowerCase() !== "arsipkan"}
              onClick={handleConfirmToggle}
              className={`px-5 py-2 rounded-full text-white text-xs font-semibold shadow-sm disabled:opacity-40 ${
                isArchivingAction
                  ? "bg-amber-700 hover:bg-amber-800"
                  : "bg-emerald-700 hover:bg-emerald-800"
              }`}
            >
              {isArchivingAction ? "Ya, Arsipkan Kabinet" : "Ya, Aktifkan Kembali"}
            </button>
          </>
        }
      >
        <div className="space-y-3 text-xs text-neutral-dark">
          {isArchivingAction ? (
            <>
              {totalPendingCount > 0 && (
                <div className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-950">
                  Masih terdapat <strong>{totalPendingCount} tanggungan terbuka</strong> (
                  {unfinishedProjects.length} proker, {pendingLpjs.length} LPJ,{" "}
                  {pendingLetters.length} surat, {unsettledFunds.length} dana). Seluruh data tetap tersimpan aman dan tidak dihapus.
                </div>
              )}
              <div className="space-y-1.5">
                <label className="font-semibold text-wine-950 block">
                  Ketik <span className="font-mono text-brand-burgundy">ARSIPKAN</span> untuk konfirmasi:
                </label>
                <input
                  type="text"
                  value={confirmText}
                  onChange={(e) => setConfirmText(e.target.value)}
                  placeholder="ARSIPKAN"
                  className="w-full px-3.5 py-2 rounded-xl bg-white border border-[#E9E1DC] text-xs font-mono text-wine-950"
                />
              </div>
            </>
          ) : (
            <p className="leading-relaxed">
              Mengaktifkan kembali <strong>Kabinet {cab.name}</strong> akan mengembalikan statusnya menjadi <strong>Periode Aktif</strong> dan mencatat tindakan ini pada Log Audit Sistem.
            </p>
          )}
        </div>
      </EditorialModal>
    </div>
  );
}
