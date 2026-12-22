"use client";

import Link from "next/link";
import { useAppData } from "@/lib/client/app-data";
import { ActivityCorrespondencePanel } from "@/components/organization/activity-correspondence-panel";
import {
  CheckCircle2,
  Clock,
  FileText,
  Mail,
} from "lucide-react";

export default function CorrespondenceMultiUnitPage() {
  const { store, permissions } = useAppData();

  const profile = permissions?.orgRoleProfile;
  const isSekum = Boolean(permissions?.isSekum || permissions?.canReviewLetter);
  const isUnitScoped = profile === "kakom" || profile === "kabid" || profile === "staff";

  const myComp =
    (profile === "kakom" || profile === "staff") && permissions?.managedCompartmentId
      ? store.compartments.find((c) => c.id === permissions.managedCompartmentId)
      : null;
  const myField =
    profile === "kabid" && permissions?.managedFieldId
      ? store.fields.find((f) => f.id === permissions.managedFieldId)
      : null;
  const myUnitName = myComp?.name || myField?.name || "";

  const activeCab =
    store.cabinets.find((c) => c.status === "active") ?? store.cabinets[0];
  const allCabActivities = (store.correspondence_activities || []).filter(
    (a) => !activeCab || a.cabinet_id === activeCab.id,
  );
  const allCabLetters = (store.correspondence || []).filter(
    (l) => !activeCab || l.cabinet_id === activeCab.id,
  );

  const scopedFieldCompIds = new Set(
    myField ? store.compartments.filter((c) => c.field_id === myField.id).map((c) => c.id) : [],
  );
  const scopedFieldProjIds = new Set(
    myField ? store.projects.filter((p) => p.field_id === myField.id).map((p) => p.id) : [],
  );
  const scopedCompProjIds = new Set(
    myComp ? store.projects.filter((p) => p.compartment_id === myComp.id).map((p) => p.id) : [],
  );

  const activities =
    profile === "kabid" && myField
      ? allCabActivities.filter(
          (a) =>
            a.field_id === myField.id ||
            (a.compartment_id && scopedFieldCompIds.has(a.compartment_id)) ||
            (a.project_id && scopedFieldProjIds.has(a.project_id)),
        )
      : (profile === "kakom" || profile === "staff") && myComp
        ? allCabActivities.filter(
            (a) =>
              a.compartment_id === myComp.id ||
              (a.project_id && scopedCompProjIds.has(a.project_id)),
          )
        : allCabActivities;

  const letters =
    profile === "kabid" && myField
      ? allCabLetters.filter(
          (l) =>
            l.field_id === myField.id ||
            (l.compartment_id && scopedFieldCompIds.has(l.compartment_id)) ||
            (l.project_id && scopedFieldProjIds.has(l.project_id)),
        )
      : (profile === "kakom" || profile === "staff") && myComp
        ? allCabLetters.filter(
            (l) =>
              l.compartment_id === myComp.id ||
              (l.project_id && scopedCompProjIds.has(l.project_id)),
          )
        : allCabLetters;

  const pendingReviewCount = letters.filter(
    (l) => l.status === "submitted" || l.status === "in_review",
  ).length;
  const revisionCount = letters.filter((l) => l.status === "revision_needed").length;
  const doneCount = letters.filter((l) =>
    ["completed", "approved", "issued"].includes(l.status),
  ).length;

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <span className="text-[11px] font-mono uppercase tracking-[0.18em] text-[#AF7D66] font-bold">
            {isSekum
              ? "Pusat Verifikasi Sekum · Persuratan & LPJ"
              : isUnitScoped
                ? `Administrasi ${myUnitName || "Unit"}`
                : "Monitoring Persuratan & LPJ"}
          </span>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-wine-950 tracking-tight">
            {isUnitScoped
              ? `Persuratan & LPJ ${myUnitName || "Unit"}`
              : "Persuratan & LPJ Organisasi"}
          </h1>
          <p className="text-xs sm:text-sm text-neutral-dark max-w-3xl">
            {isSekum
              ? "Pantau seluruh kegiatan proker maupun kompartemen dalam satu matriks 4 dokumen (Justifikasi, Proposal, LPJ, TAK), centang kelengkapan ceklis, dan tandai revisi atau selesai."
              : profile === "kabid"
                ? `Kelola surat tingkat bidang sekaligus pantau seluruh Surat Utama (H-21 / H+5) dan Surat Pendukung dari kompartemen & program kerja di bawah ${myUnitName || "Bidang Anda"}.`
                : isUnitScoped
                  ? "Catat agenda kegiatan unit terlebih dahulu untuk pengingat otomatis Proposal (H-21) dan LPJ/TAK (H+5), lalu ajukan paket surat ke Sekum."
                  : "Pantau seluruh Surat Utama Kegiatan (Justifikasi, Proposal H-21, LPJ/TAK H+5) serta Surat Pendukung Internal & Eksternal dari seluruh Proker, Kompartemen, dan Bidang."}
          </p>
        </div>

        {isSekum && (
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto shrink-0">
            <Link
              href="/organization/documents"
              className="min-h-[40px] px-4 py-2 rounded-full bg-[#FCF8F6] border border-[#E9E1DC] hover:border-brand-burgundy/40 text-xs font-semibold text-wine-900 inline-flex items-center gap-1.5"
            >
              <FileText className="w-3.5 h-3.5 text-brand-burgundy" />
              <span>Template Surat</span>
            </Link>
          </div>
        )}
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-2xl bg-white border border-[#E9E1DC] shadow-sm">
          <div className="flex items-center justify-between text-xs text-neutral-dark mb-1">
            <span>Agenda Kegiatan</span>
            <FileText className="w-4 h-4 text-brand-burgundy" />
          </div>
          <p className="font-serif text-2xl font-bold text-wine-950 tabular-nums">
            {activities.length}
          </p>
          <span className="text-[11px] text-neutral-dark">Terdaftar di tab Surat Utama</span>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-[#E9E1DC] shadow-sm">
          <div className="flex items-center justify-between text-xs text-neutral-dark mb-1">
            <span>Antrean Review</span>
            <Clock className="w-4 h-4 text-amber-700" />
          </div>
          <p className="font-serif text-2xl font-bold text-amber-800 tabular-nums">
            {pendingReviewCount}
          </p>
          <span className="text-[11px] text-neutral-dark">Menunggu ceklis Sekum</span>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-[#E9E1DC] shadow-sm">
          <div className="flex items-center justify-between text-xs text-neutral-dark mb-1">
            <span>Perlu Revisi</span>
            <Mail className="w-4 h-4 text-rose-700" />
          </div>
          <p className="font-serif text-2xl font-bold text-rose-700 tabular-nums">
            {revisionCount}
          </p>
          <span className="text-[11px] text-neutral-dark">Siap diajukan kembali</span>
        </div>

        <div className="p-4 rounded-2xl bg-white border border-[#E9E1DC] shadow-sm">
          <div className="flex items-center justify-between text-xs text-neutral-dark mb-1">
            <span>Dokumen Selesai</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-700" />
          </div>
          <p className="font-serif text-2xl font-bold text-emerald-800 tabular-nums">
            {doneCount}
          </p>
          <span className="text-[11px] text-neutral-dark">Seluruh ceklis terpenuhi</span>
        </div>
      </div>

      {/* Main 2-Tab Panel */}
      <div className="p-3.5 sm:p-5 rounded-xl bg-white border border-[#E6DCD6]">
        <ActivityCorrespondencePanel mode="organization" />
      </div>
    </div>
  );
}
