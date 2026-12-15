"use client";

import { use } from "react";
import Link from "next/link";
import { useAppData } from "@/lib/client/app-data";
import {
  SPECIAL_SERVICES_CATALOG,
  getCabinetServiceAssignment,
} from "@/lib/admin/service-catalog";
import {
  Building,
  Layers,
  Users,
  FolderKanban,
  ArrowRight,
  Sliders,
  ShieldCheck,
  Archive,
  History,
  CheckCircle2,
  Award,
} from "lucide-react";

export default function AdminCabinetDashboardPage({
  params,
}: {
  params: Promise<{ cabinetId: string }>;
}) {
  const { cabinetId } = use(params);
  const { store } = useAppData();

  const cabinet = store.cabinets.find((c) => c.id === cabinetId) || store.cabinets[0];
  const fields = store.fields.filter((f) => f.cabinet_id === cabinet.id);
  const compartments = store.compartments.filter((c) => c.cabinet_id === cabinet.id);
  const projects = store.projects.filter((p) => p.cabinet_id === cabinet.id);
  const verifiedCadres = store.users.filter((u) => u.cadre_status === "verified");
  const serviceAssignment = getCabinetServiceAssignment(store, cabinet.id);
  const assignedServicesCount = SPECIAL_SERVICES_CATALOG.filter((svc) =>
    Boolean(serviceAssignment.service_owners[svc.key])
  ).length;

  const recentAudits = (store.audit_events || []).slice(0, 5);

  return (
    <div className="space-y-6 sm:space-y-7 pb-14">
      {/* Header */}
      <div className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E2D7D0] shadow-[0_6px_24px_rgba(61,15,22,0.05)] flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
        <div className="space-y-1.5 min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`text-[10px] font-mono font-bold uppercase px-2.5 py-0.5 rounded-full border ${
                cabinet.status === "active"
                  ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                  : "bg-stone-100 text-stone-700 border-stone-200"
              }`}
            >
              {cabinet.status === "active" ? "Kabinet Aktif" : "Kabinet Arsip"}
            </span>
            <span className="text-[11px] font-mono font-semibold text-[#6B6260]">
              Periode {cabinet.period || `${cabinet.period_start.slice(0, 4)}/${cabinet.period_end.slice(0, 4)}`}
            </span>
          </div>
          <h1 className="font-serif text-2xl sm:text-3xl lg:text-4xl font-bold text-wine-950 tracking-tight break-words">
            Administrasi {cabinet.name}
          </h1>
          <p className="text-sm text-neutral-dark max-w-3xl leading-relaxed">
            Ringkasan struktur kabinet, status distribusi 7 paket layanan khusus ke kompartemen, serta rekam jejak audit sistem.
          </p>
        </div>

        <Link
          href={`/admin/cabinets/${cabinet.id}/modules`}
          className="min-h-[44px] px-5 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-sm font-semibold shadow-sm inline-flex items-center justify-center gap-2 self-stretch sm:self-auto transition-colors sm:whitespace-nowrap shrink-0"
        >
          <Sliders className="w-4 h-4" />
          <span>Atur 7 Layanan Khusus</span>
        </Link>
      </div>

      {/* 4 Hierarchical KPI Cards (Distinct Elevated Surfaces) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 min-w-0">
        <Link
          href={`/admin/cabinets/${cabinet.id}/structure`}
          className="group p-4 sm:p-5 rounded-2xl border border-[#3D0F16] bg-gradient-to-br from-[#5A1722] via-[#47111A] to-[#2E0A10] text-white shadow-[0_10px_28px_rgba(61,15,22,0.18)] hover:-translate-y-0.5 transition-all space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-mono uppercase tracking-wider font-bold text-[#F5D6A8]">
              Bidang &amp; Kompartemen
            </span>
            <div className="w-8 h-8 rounded-xl bg-white/15 border border-[#E8B577]/30 text-[#E8B577] flex items-center justify-center shrink-0">
              <Building className="w-4 h-4" />
            </div>
          </div>
          <strong className="font-serif text-2xl sm:text-3xl font-bold text-white block">
            {fields.length} / {compartments.length}
          </strong>
          <span className="text-[11px] text-white/80 block">Bidang / Kompartemen aktif</span>
        </Link>

        <Link
          href={`/admin/cabinets/${cabinet.id}/cadres`}
          className="group p-4 sm:p-5 rounded-2xl bg-[#F2F9F5] border border-[#C6E2D3] border-t-[3px] border-t-[#2F7A59] hover:border-[#2F7A59] shadow-[0_4px_16px_rgba(47,122,89,0.06)] hover:-translate-y-0.5 transition-all space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-mono uppercase tracking-wider font-bold text-[#225E44]">
              Kader Terverifikasi
            </span>
            <div className="w-8 h-8 rounded-xl bg-[#DCF0E4] text-[#225E44] flex items-center justify-center shrink-0">
              <Users className="w-4 h-4" />
            </div>
          </div>
          <strong className="font-serif text-2xl sm:text-3xl font-bold text-[#153B2A] block">
            {verifiedCadres.length}
          </strong>
          <span className="text-[11px] text-[#35634E] block">
            Dari {store.users.length} total akun global
          </span>
        </Link>

        <Link
          href={`/admin/cabinets/${cabinet.id}/archive`}
          className="group p-4 sm:p-5 rounded-2xl bg-[#FDF7EE] border border-[#EAD5B7] border-t-[3px] border-t-[#B8734E] hover:border-[#B8734E] shadow-[0_4px_16px_rgba(184,115,78,0.07)] hover:-translate-y-0.5 transition-all space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-mono uppercase tracking-wider font-bold text-[#7E4725]">
              Program Kerja
            </span>
            <div className="w-8 h-8 rounded-xl bg-[#F6E4CC] text-[#8C4D27] flex items-center justify-center shrink-0">
              <FolderKanban className="w-4 h-4" />
            </div>
          </div>
          <strong className="font-serif text-2xl sm:text-3xl font-bold text-wine-950 block">
            {projects.length}
          </strong>
          <span className="text-[11px] text-[#6E4932] block">
            {projects.filter((p) => p.operational_status === "ongoing").length} sedang berjalan
          </span>
        </Link>

        <Link
          href={`/admin/cabinets/${cabinet.id}/modules`}
          className="group p-4 sm:p-5 rounded-2xl bg-[#FBF2F4] border border-[#E6CCD3] border-t-[3px] border-t-[#5A1722] hover:border-brand-burgundy shadow-[0_4px_16px_rgba(90,23,34,0.06)] hover:-translate-y-0.5 transition-all space-y-2"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-mono uppercase tracking-wider font-bold text-brand-burgundy">
              Layanan Terdistribusi
            </span>
            <div className="w-8 h-8 rounded-xl bg-[#F2DCE1] text-brand-burgundy flex items-center justify-center shrink-0">
              <Layers className="w-4 h-4" />
            </div>
          </div>
          <strong className="font-serif text-2xl sm:text-3xl font-bold text-wine-950 block">
            {assignedServicesCount} / 7
          </strong>
          <span className="text-[11px] text-[#693D45] block">
            {assignedServicesCount === 7
              ? "Semua paket memiliki pengelola"
              : `${7 - assignedServicesCount} layanan perlu ditetapkan`}
          </span>
        </Link>
      </div>

      {/* Balanced 3+2 Quick Administration Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-4 text-sm">
        {[
          {
            title: "Struktur & Penempatan",
            desc: "Tambah/hapus Bidang & Kompartemen, atur Master Jabatan, dan tempatkan pengurus via NIM.",
            href: `/admin/cabinets/${cabinet.id}/structure`,
            icon: Building,
            span: "lg:col-span-2",
          },
          {
            title: "Manajemen Pengguna",
            desc: "Lihat seluruh akun terdaftar, cek status akun & kader, koreksi NIM, dan verifikasi manual.",
            href: `/admin/cabinets/${cabinet.id}/users`,
            icon: Users,
            span: "lg:col-span-2",
          },
          {
            title: "Database Kader (NIM)",
            desc: "Input NIM manual atau impor Excel, unduh template, dan auto-verifikasi e-KTA kader.",
            href: `/admin/cabinets/${cabinet.id}/cadres`,
            icon: Award,
            span: "lg:col-span-2",
          },
          {
            title: "Hak Akses Admin",
            desc: "Kelola akun yang diizinkan membuka Admin Panel (terpisah dari jabatan struktural).",
            href: `/admin/cabinets/${cabinet.id}/permissions`,
            icon: ShieldCheck,
            span: "lg:col-span-3",
          },
          {
            title: "Validasi & Arsip Kabinet",
            desc: "Periksa kelengkapan proker/LPJ/surat/RAB sebelum mengarsipkan periode kabinet.",
            href: `/admin/cabinets/${cabinet.id}/archive`,
            icon: Archive,
            span: "sm:col-span-2 lg:col-span-3",
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.title}
              href={card.href}
              className={`${card.span} group p-5 rounded-3xl bg-white border border-[#E2D7D0] hover:border-brand-burgundy/50 shadow-[0_4px_18px_rgba(61,15,22,0.04)] hover:shadow-[0_8px_24px_rgba(61,15,22,0.08)] transition-all flex flex-col justify-between gap-4`}
            >
              <div className="space-y-2">
                <div className="w-10 h-10 rounded-xl bg-[#F8EFF1] border border-[#EBD8DD] text-brand-burgundy flex items-center justify-center">
                  <Icon className="w-4 h-4" />
                </div>
                <strong className="font-serif text-lg text-wine-950 group-hover:text-brand-burgundy block">
                  {card.title}
                </strong>
                <p className="text-xs sm:text-sm text-neutral-dark leading-relaxed">{card.desc}</p>
              </div>
              <span className="text-brand-burgundy font-semibold text-xs sm:text-sm inline-flex items-center gap-1.5">
                <span>Buka Menu</span>
                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
              </span>
            </Link>
          );
        })}
      </div>

      {/* Live 7 Special Services Assignment Overview + Recent Audit */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 min-w-0">
        <section className="lg:col-span-7 min-w-0 p-5 sm:p-6 rounded-3xl bg-white border border-[#E2D7D0] shadow-[0_6px_22px_rgba(61,15,22,0.05)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#E9E1DC]">
            <div className="min-w-0">
              <h2 className="font-serif text-lg sm:text-xl font-bold text-wine-950">
                Peta Pengelola 7 Layanan Khusus
              </h2>
              <p className="text-xs sm:text-sm text-neutral-dark">
                Setiap paket dikelola penuh (All-in-One) oleh 1 kompartemen &amp; langsung tampil di Topbar mereka.
              </p>
            </div>
            <Link
              href={`/admin/cabinets/${cabinet.id}/modules`}
              className="text-xs sm:text-sm font-semibold text-brand-burgundy hover:underline shrink-0"
            >
              Ubah Distribusi →
            </Link>
          </div>

          <div className="space-y-2.5 text-sm">
            {SPECIAL_SERVICES_CATALOG.map((svc) => {
              const compId = serviceAssignment.service_owners[svc.key];
              const comp = store.compartments.find((c) => c.id === compId);
              return (
                <div
                  key={svc.key}
                  className={`p-3 rounded-2xl border flex items-center justify-between gap-3 ${
                    comp
                      ? "bg-[#FAF6F3] border-[#E7DDD5]"
                      : "bg-amber-50/60 border-amber-200"
                  }`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2
                      className={`w-4 h-4 shrink-0 ${
                        comp ? "text-emerald-600" : "text-amber-600"
                      }`}
                    />
                    <strong className="text-wine-950 truncate">{svc.shortLabel}</strong>
                  </div>
                  <span
                    className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full border shrink-0 max-w-[140px] sm:max-w-none truncate ${
                      comp
                        ? "bg-white border-[#E2D7D0] text-brand-burgundy"
                        : "bg-amber-100 border-amber-300 text-amber-900"
                    }`}
                  >
                    {comp?.name || "Belum ditetapkan"}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-5 min-w-0 p-5 sm:p-6 rounded-3xl bg-white border border-[#E2D7D0] shadow-[0_6px_22px_rgba(61,15,22,0.05)] space-y-4">
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#E9E1DC]">
            <h2 className="font-serif text-lg font-bold text-wine-950 flex items-center gap-2 min-w-0">
              <History className="w-4 h-4 text-brand-burgundy shrink-0" />
              <span className="truncate">Audit Terbaru</span>
            </h2>
            <Link
              href={`/admin/cabinets/${cabinet.id}/audit`}
              className="text-xs font-semibold text-brand-burgundy hover:underline shrink-0"
            >
              Semua Log →
            </Link>
          </div>

          <div className="space-y-2.5 text-xs min-w-0">
            {recentAudits.length > 0 ? (
              recentAudits.map((aud) => (
                <div
                  key={aud.id}
                  className="p-3 rounded-2xl bg-[#FAF6F3] border border-[#E7DDD5] space-y-1 min-w-0"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[10px] font-mono font-bold uppercase text-brand-burgundy break-all">
                      {aud.action.replace(/_/g, " ")}
                    </span>
                    <span className="text-[10px] font-mono text-[#6B6260] shrink-0">
                      {new Date(aud.timestamp).toLocaleDateString("id-ID")}
                    </span>
                  </div>
                  <p className="text-wine-950 break-words [overflow-wrap:anywhere]">
                    <strong>{aud.actor_name}</strong>{" "}
                    {aud.after_state ? `→ ${aud.after_state}` : `(${aud.resource_type})`}
                  </p>
                </div>
              ))
            ) : (
              <p className="text-neutral-dark text-center p-6">Belum ada log audit tercatat.</p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
