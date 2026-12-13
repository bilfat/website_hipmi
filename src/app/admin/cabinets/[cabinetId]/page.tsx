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

  const recentAudits = (store.audit_events || []).slice(0, 5);

  return (
    <div className="space-y-7 pb-14">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span
              className={`text-[10px] font-mono font-bold uppercase px-2.5 py-0.5 rounded-full border ${
                cabinet.status === "active"
                  ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                  : "bg-neutral-100 text-neutral-700 border-neutral-200"
              }`}
            >
              {cabinet.status === "active" ? "Kabinet Aktif" : "Kabinet Arsip"}
            </span>
            <span className="text-[10px] font-mono text-neutral-light">
              Periode {cabinet.period || `${cabinet.period_start.slice(0, 4)}/${cabinet.period_end.slice(0, 4)}`}
            </span>
          </div>
          <h1 className="font-serif text-2xl sm:text-3xl font-bold text-wine-950 tracking-tight">
            Administrasi {cabinet.name}
          </h1>
          <p className="text-xs text-neutral-dark max-w-2xl">
            Ringkasan struktur kabinet, status distribusi 7 paket layanan khusus ke kompartemen, serta rekam jejak audit sistem.
          </p>
        </div>

        <Link
          href={`/admin/cabinets/${cabinet.id}/modules`}
          className="px-5 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold shadow-sm inline-flex items-center gap-1.5 self-start sm:self-auto"
        >
          <Sliders className="w-3.5 h-3.5" />
          <span>Atur 7 Layanan Khusus</span>
        </Link>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {[
          {
            label: "Bidang & Kompartemen",
            value: `${fields.length} / ${compartments.length}`,
            sub: "Bidang / Kompartemen aktif",
            href: `/admin/cabinets/${cabinet.id}/structure`,
            icon: Building,
          },
          {
            label: "Kader Terverifikasi",
            value: verifiedCadres.length,
            sub: `Dari ${store.users.length} total akun global`,
            href: `/admin/cabinets/${cabinet.id}/cadres`,
            icon: Users,
          },
          {
            label: "Program Kerja",
            value: projects.length,
            sub: `${projects.filter((p) => p.operational_status === "ongoing").length} sedang berjalan`,
            href: `/admin/cabinets/${cabinet.id}/archive`,
            icon: FolderKanban,
          },
          {
            label: "Layanan Terdistribusi",
            value: "7 / 7",
            sub: "Semua paket memiliki pengelola",
            href: `/admin/cabinets/${cabinet.id}/modules`,
            icon: Layers,
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Link
              key={kpi.label}
              href={kpi.href}
              className="p-4 sm:p-5 rounded-2xl bg-white border border-[#E9E1DC] hover:border-brand-burgundy/40 shadow-xs transition-all space-y-1.5"
            >
              <div className="flex items-center justify-between text-neutral-light">
                <span className="text-[10px] font-mono uppercase font-bold">{kpi.label}</span>
                <Icon className="w-4 h-4 text-brand-burgundy" />
              </div>
              <strong className="font-serif text-2xl font-bold text-wine-950 block">
                {kpi.value}
              </strong>
              <span className="text-[11px] text-neutral-dark block">{kpi.sub}</span>
            </Link>
          );
        })}
      </div>

      {/* Quick Administration Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
        {[
          {
            title: "Struktur & Penempatan",
            desc: "Tambah/hapus Bidang & Kompartemen, atur Master Jabatan, dan tempatkan pengurus via NIM.",
            href: `/admin/cabinets/${cabinet.id}/structure`,
            icon: Building,
          },
          {
            title: "Manajemen Pengguna",
            desc: "Kelola akun terdaftar, koreksi NIM, verifikasi kader manual, dan cek rekam jejak 7-tab.",
            href: `/admin/cabinets/${cabinet.id}/users`,
            icon: Users,
          },
          {
            title: "Database Kader (NIM)",
            desc: "Input NIM manual atau impor Excel, unduh template, dan auto-verifikasi e-KTA kader.",
            href: `/admin/cabinets/${cabinet.id}/cadres`,
            icon: Award,
          },
          {
            title: "Hak Akses Admin",
            desc: "Kelola akun yang diizinkan membuka Admin Panel (terpisah dari jabatan struktural).",
            href: `/admin/cabinets/${cabinet.id}/permissions`,
            icon: ShieldCheck,
          },
          {
            title: "Validasi & Arsip Kabinet",
            desc: "Periksa kelengkapan proker/LPJ/surat/RAB sebelum mengarsipkan periode kabinet.",
            href: `/admin/cabinets/${cabinet.id}/archive`,
            icon: Archive,
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <Link
              key={card.title}
              href={card.href}
              className="group p-5 rounded-3xl bg-white border border-[#E9E1DC] hover:border-brand-burgundy/45 shadow-xs transition-all flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="w-9 h-9 rounded-xl bg-brand-burgundy/10 text-brand-burgundy flex items-center justify-center">
                  <Icon className="w-4 h-4" />
                </div>
                <strong className="font-serif text-base text-wine-950 group-hover:text-brand-burgundy block">
                  {card.title}
                </strong>
                <p className="text-[11px] text-neutral-dark leading-relaxed">{card.desc}</p>
              </div>
              <span className="text-brand-burgundy font-semibold inline-flex items-center gap-1">
                <span>Buka Menu</span>
                <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
              </span>
            </Link>
          );
        })}
      </div>

      {/* Live 7 Special Services Assignment Overview + Recent Audit */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-7 p-5 sm:p-6 rounded-3xl bg-white border border-[#E9E1DC] shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#E9E1DC]">
            <div>
              <h2 className="font-serif text-lg font-bold text-wine-950">
                Peta Pengelola 7 Layanan Khusus
              </h2>
              <p className="text-xs text-neutral-dark">
                Setiap paket dikelola penuh (All-in-One) oleh 1 kompartemen &amp; langsung tampil di Topbar mereka.
              </p>
            </div>
            <Link
              href={`/admin/cabinets/${cabinet.id}/modules`}
              className="text-xs font-semibold text-brand-burgundy hover:underline shrink-0"
            >
              Ubah Distribusi →
            </Link>
          </div>

          <div className="space-y-2 text-xs">
            {SPECIAL_SERVICES_CATALOG.map((svc) => {
              const compId = serviceAssignment.service_owners[svc.key];
              const comp = store.compartments.find((c) => c.id === compId);
              return (
                <div
                  key={svc.key}
                  className="p-3 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    <strong className="text-wine-950 truncate">{svc.shortLabel}</strong>
                  </div>
                  <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-white border border-[#E9E1DC] text-brand-burgundy shrink-0">
                    {comp?.name || "Belum ditetapkan"}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-5 p-5 sm:p-6 rounded-3xl bg-white border border-[#E9E1DC] shadow-sm space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-[#E9E1DC]">
            <h2 className="font-serif text-lg font-bold text-wine-950 flex items-center gap-2">
              <History className="w-4 h-4 text-brand-burgundy" />
              <span>Audit Terbaru</span>
            </h2>
            <Link
              href={`/admin/cabinets/${cabinet.id}/audit`}
              className="text-xs font-semibold text-brand-burgundy hover:underline"
            >
              Semua Log →
            </Link>
          </div>

          <div className="space-y-2.5 text-xs">
            {recentAudits.length > 0 ? (
              recentAudits.map((aud) => (
                <div
                  key={aud.id}
                  className="p-3 rounded-2xl bg-[#FCF8F6] border border-[#E9E1DC] space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-mono font-bold uppercase text-brand-burgundy">
                      {aud.action.replace(/_/g, " ")}
                    </span>
                    <span className="text-[10px] font-mono text-neutral-light">
                      {new Date(aud.timestamp).toLocaleDateString("id-ID")}
                    </span>
                  </div>
                  <p className="text-wine-950">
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
