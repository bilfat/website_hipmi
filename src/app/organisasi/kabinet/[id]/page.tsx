"use client";

import { use } from "react";
import Image from "next/image";
import Link from "next/link";
import { PublicShell } from "@/components/layout/public-shell";
import { useAppData } from "@/lib/client/app-data";
import { OFFICIAL_VISION, OFFICIAL_MISSION_ITEMS } from "@/lib/constants/visi-misi";
import { Target, ShieldCheck, ArrowRight, ArrowLeft } from "lucide-react";

export default function CabinetDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { store } = useAppData();

  const cabinet = store.cabinets.find((c) => c.id === id);

  if (!cabinet) {
    return (
      <PublicShell>
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-20 text-center space-y-4">
          <h1 className="font-display text-2xl sm:text-3xl font-bold text-wine-950">Kabinet Tidak Ditemukan</h1>
          <p className="font-ui text-neutral-dark text-sm">Data kabinet yang Anda cari tidak tersedia dalam direktori.</p>
          <Link
            href="/organisasi/kabinet"
            className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-brand-burgundy text-white text-xs font-semibold"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Daftar Kabinet</span>
          </Link>
        </div>
      </PublicShell>
    );
  }

  const fields = store.fields.filter((f) => f.cabinet_id === cabinet.id);
  const isOfficialCabinet = cabinet.status === "active";
  const displayedVision = isOfficialCabinet || !cabinet.vision ? OFFICIAL_VISION : cabinet.vision;
  const useOfficialMissions = isOfficialCabinet || !cabinet.mission?.length;

  return (
    <PublicShell>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10 sm:space-y-12 pb-16">
        {/* Breadcrumb Back */}
        <Link
          href="/organisasi/kabinet"
          className="min-h-[44px] sm:min-h-0 inline-flex items-center gap-1.5 text-xs font-ui text-neutral-dark hover:text-brand-burgundy transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Kembali ke Daftar Kabinet</span>
        </Link>

        {/* Header Profile */}
        <div className="p-4 sm:p-6 lg:p-8 rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border shadow-card space-y-5 sm:space-y-6">
          <div className="flex flex-col sm:flex-row items-center sm:items-start gap-4 sm:gap-6 text-center sm:text-left">
            <div className="w-20 h-20 sm:w-24 sm:h-24 relative rounded-xl sm:rounded-2xl bg-surface-warm-white p-3 border border-neutral-border flex items-center justify-center shrink-0">
              <Image
                src={cabinet.logo || "/assets/assets_logo/logo_hipmi.png"}
                alt={cabinet.name}
                width={72}
                height={72}
                className="object-contain w-full h-full"
              />
            </div>
            <div className="space-y-2 flex-1">
              <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                <span className="px-3 py-1 rounded-full text-[11px] font-ui tabular-nums font-bold uppercase bg-status-success-surface text-status-success border border-status-success/30">
                  {cabinet.status}
                </span>
                <span className="text-xs text-neutral-muted font-ui tabular-nums">
                  {cabinet.period_start} — {cabinet.period_end}
                </span>
              </div>
              <h1 className="font-display text-2xl sm:text-3xl lg:text-4xl font-bold text-wine-950">
                Kabinet {cabinet.name}
              </h1>
              <p className="font-ui text-xs sm:text-sm text-neutral-dark leading-relaxed italic max-w-3xl">
                &ldquo;{cabinet.philosophy}&rdquo;
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6 pt-4 sm:pt-6 border-t border-neutral-border">
            <div className="p-4 sm:p-6 rounded-xl sm:rounded-2xl bg-surface-ivory border border-neutral-border space-y-2.5 text-xs sm:text-sm">
              <div className="flex items-center gap-2 text-wine-950 font-ui font-bold text-xs uppercase tracking-wider">
                <Target className="w-4 h-4 text-brand-burgundy shrink-0" />
                <span>Visi Kabinet</span>
              </div>
              <p className="font-ui text-neutral-dark leading-relaxed">{displayedVision}</p>
            </div>

            <div className="p-4 sm:p-6 rounded-xl sm:rounded-2xl bg-surface-ivory border border-neutral-border space-y-3 text-xs sm:text-sm">
              <div className="flex items-center gap-2 text-wine-950 font-ui font-bold text-xs uppercase tracking-wider">
                <ShieldCheck className="w-4 h-4 text-gold-700 shrink-0" />
                <span>{useOfficialMissions ? "5 Misi Strategis" : "Misi Utama"}</span>
              </div>
              {useOfficialMissions ? (
                <ul className="space-y-2.5 font-ui">
                  {OFFICIAL_MISSION_ITEMS.map((m) => {
                    const Icon = m.icon;
                    return (
                      <li key={m.num} className="flex items-start gap-2.5 leading-relaxed">
                        <span className="w-6 h-6 rounded-full bg-gold-100 border border-gold-300 text-brand-burgundy font-ui tabular-nums text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                          {m.num}
                        </span>
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-1.5 text-wine-950 font-semibold text-xs">
                            <Icon className="w-3.5 h-3.5 text-brand-burgundy shrink-0" />
                            <span>{m.title}</span>
                          </div>
                          <p className="text-xs text-neutral-dark leading-relaxed">{m.desc}</p>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <ul className="space-y-1.5 font-ui text-xs text-neutral-dark list-disc list-inside">
                  {cabinet.mission.map((m, idx) => (
                    <li key={idx}>{m}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>

        {/* Mindmap / Struktur Hirarki Interaktif */}
        <div className="space-y-6">
          <div>
            <span className="text-[11px] uppercase font-ui font-bold tracking-wider text-brand-burgundy">
              Bagan Struktur
            </span>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-wine-950 mt-1">
              Hierarki Struktur &amp; Kompartemen
            </h2>
            <p className="font-ui text-xs sm:text-sm text-neutral-dark mt-1">
              Klik pada kartu bidang atau kompartemen untuk mempelajari deskripsi tupoksi dan program kerja terkait.
            </p>
          </div>

          {/* Top Level Top Management */}
          <div className="p-4 sm:p-6 rounded-xl sm:rounded-2xl bg-brand-dark-wine text-white border border-brand-antique-gold/40 text-center space-y-4">
            <p className="text-[11px] font-ui font-bold text-gold-300 uppercase tracking-widest">
              Top Management Kabinet
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
              <span className="px-4 py-2 rounded-xl bg-wine-900/90 border border-brand-antique-gold/30 text-xs font-ui font-semibold text-gold-200">
                Ketua Umum
              </span>
              <span className="px-4 py-2 rounded-xl bg-wine-900/90 border border-brand-antique-gold/30 text-xs font-ui font-semibold text-gold-200">
                Wakil Ketua Umum
              </span>
              <span className="px-4 py-2 rounded-xl bg-wine-900/90 border border-brand-antique-gold/30 text-xs font-ui font-semibold text-gold-200">
                Sekretaris Jenderal
              </span>
              <span className="px-4 py-2 rounded-xl bg-wine-900/90 border border-brand-antique-gold/30 text-xs font-ui font-semibold text-gold-200">
                Bendahara Umum
              </span>
              <span className="px-4 py-2 rounded-xl bg-wine-900/90 border border-brand-antique-gold/30 text-xs font-ui font-semibold text-gold-200">
                Sekretaris Umum
              </span>
            </div>
          </div>

          {/* 4 Bidang & Their Compartments */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
            {fields.map((field) => {
              const compartments = store.compartments.filter((c) => c.field_id === field.id);

              return (
                <div
                  key={field.id}
                  className="p-4 sm:p-6 rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border shadow-card space-y-4 flex flex-col justify-between"
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-2">
                      <span className="px-2.5 py-1 rounded-lg bg-gold-50 text-brand-burgundy border border-gold-300 font-ui tabular-nums text-xs font-bold">
                        {field.code}
                      </span>
                      <Link
                        href={`/organisasi/bidang/${field.id}`}
                        className="min-h-[44px] sm:min-h-0 text-xs font-ui font-semibold text-brand-burgundy hover:text-brand-dark-wine flex items-center gap-1"
                      >
                        <span>Buka Bidang</span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>

                    <div>
                      <h3 className="font-display font-bold text-lg text-wine-950">
                        {field.name}
                      </h3>
                      <p className="font-ui text-xs text-neutral-dark mt-1 leading-relaxed">
                        {field.description}
                      </p>
                      <p className="font-ui text-[11px] text-neutral-muted mt-2 font-medium">
                        Kepala Bidang: <strong className="text-wine-950">{field.leader_name}</strong>
                      </p>
                    </div>

                    {/* Sub-Kompartemen List */}
                    <div className="pt-3 border-t border-neutral-border space-y-2">
                      <p className="text-[11px] font-semibold text-neutral-dark uppercase font-ui tabular-nums">
                        Kompartemen di Bawah Bidang ({compartments.length}):
                      </p>
                      <div className="space-y-2">
                        {compartments.map((comp) => (
                          <Link
                            key={comp.id}
                            href={`/organisasi/kompartemen/${comp.id}`}
                            className="min-h-[44px] p-3 rounded-xl bg-surface-ivory hover:bg-gold-50/70 border border-neutral-border hover:border-brand-antique-gold/60 transition-all flex items-center justify-between gap-2 text-xs group"
                          >
                            <div className="min-w-0">
                              <span className="font-ui tabular-nums text-[11px] text-brand-burgundy font-bold mr-2">
                                {comp.code}
                              </span>
                              <strong className="font-ui text-wine-950 group-hover:text-brand-burgundy">
                                {comp.name}
                              </strong>
                              <p className="font-ui text-[11px] text-neutral-muted mt-0.5">Kakom: {comp.leader_name}</p>
                            </div>
                            <ArrowRight className="w-3.5 h-3.5 text-neutral-muted group-hover:text-brand-burgundy transition-colors shrink-0" />
                          </Link>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </PublicShell>
  );
}
