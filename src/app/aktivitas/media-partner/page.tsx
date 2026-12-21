"use client";

import Link from "next/link";
import { PublicShell } from "@/components/layout/public-shell";
import { useAppData } from "@/lib/client/app-data";
import {
  CheckCircle2,
  ArrowRight,
  Search,
  Send,
} from "lucide-react";

export default function MediaPartnerLandingPage() {
  const { store } = useAppData();
  const activePackages = (store.medpart_packages ?? []).filter((p) => p.active !== false);

  return (
    <PublicShell>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12 pb-16">

        {/* ==================== 1. EDITORIAL HEADER ==================== */}
        <section className="relative pt-4 sm:pt-6 space-y-4">
          <div className="max-w-3xl space-y-4">
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-gold-50/90 border border-gold-300 text-brand-burgundy text-xs font-ui font-bold tracking-wide shadow-sm">
              <span>PUBLIKASI &amp; KEMITRAAN RESMI • ARTHAKARSA</span>
            </span>
            <h1 className="font-display text-2xl sm:text-3xl lg:text-[2rem] font-bold text-wine-950 tracking-tight leading-[1.15]">
              Layanan Media Partner &amp; Publikasi
            </h1>
            <p className="text-sm sm:text-base text-neutral-dark leading-relaxed font-ui">
              Dukung publikasi kegiatan organisasi, kompetisi nasional, seminar, maupun produk inovasi Anda melalui kanal resmi HIPMI PT Universitas Telkom yang menjangkau ribuan mahasiswa dan jejaring pengusaha muda.
            </p>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
              <Link
                href="/aktivitas/media-partner/ajukan"
                className="min-h-[44px] px-6 py-3 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs sm:text-sm font-semibold shadow-card hover:shadow-card-hover transition-all flex items-center justify-center gap-2"
              >
                <Send className="w-4 h-4" />
                <span>Ajukan Kerjasama Sekarang</span>
              </Link>

              <Link
                href="/aktivitas/media-partner/cek-status"
                className="min-h-[44px] px-6 py-3 rounded-full bg-surface-card hover:bg-gold-50 text-wine-950 border border-gold-400 text-xs sm:text-sm font-semibold transition-all flex items-center justify-center gap-2 shadow-sm"
              >
                <Search className="w-4 h-4 text-brand-burgundy" />
                <span>Cek Status via Kode Tracking</span>
              </Link>
            </div>
          </div>
        </section>

        {/* ==================== 2. SOCIAL PROOF METRICS BAR ==================== */}
        <section className="p-5 sm:p-6 rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border shadow-sm">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-6 text-center">
            <div className="space-y-1">
              <span className="block font-display font-bold text-2xl sm:text-3xl text-brand-burgundy tabular-nums">
                5.000+
              </span>
              <span className="text-xs text-neutral-dark font-ui">Mahasiswa Aktif Terjangkau</span>
            </div>

            <div className="space-y-1">
              <span className="block font-display font-bold text-2xl sm:text-3xl text-gold-700 tabular-nums">
                15+
              </span>
              <span className="text-xs text-neutral-dark font-ui">Ormawa &amp; Komunitas Mitra</span>
            </div>

            <div className="space-y-1">
              <span className="block font-display font-bold text-2xl sm:text-3xl text-wine-950 tabular-nums">
                1x24 Jam
              </span>
              <span className="text-xs text-neutral-dark font-ui">SLA Verifikasi &amp; Review</span>
            </div>

            <div className="space-y-1">
              <span className="block font-display font-bold text-2xl sm:text-3xl text-status-success tabular-nums">
                100%
              </span>
              <span className="text-xs text-neutral-dark font-ui">Tracking Kode Transparan</span>
            </div>
          </div>
        </section>

        {/* ==================== 3. PAKET KERJASAMA GRID ==================== */}
        <section className="space-y-6">
          <div>
            <span className="text-xs uppercase font-ui font-bold text-brand-burgundy px-3 py-1 rounded-full bg-gold-50 border border-gold-300">
              Pilihan Kerjasama
            </span>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-wine-950 mt-2">
              Paket Kemitraan Media Partner
            </h2>
            <p className="text-xs sm:text-sm text-neutral-dark mt-1 font-ui">
              Pilih opsi yang paling sesuai dengan kebutuhan acara ormawa kampus maupun peluncuran brand komersial Anda.
            </p>
          </div>

          {activePackages.length === 0 ? (
            <div className="p-5 sm:p-8 rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border text-center space-y-2 text-xs text-neutral-dark">
              <p className="font-display text-base font-bold text-wine-950">
                Belum ada paket kemitraan media partner aktif.
              </p>
              <p>Silakan hubungi tim Medkom atau periksa kembali beberapa saat lagi.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 sm:gap-8 items-stretch">
              {activePackages.map((pkg, idx) => {
                const isPaid = pkg.price > 0 || pkg.type === "Berbayar";
                const isFeatured = isPaid && idx === 1;
                return (
                  <div
                    key={pkg.id}
                    className={`relative p-5 sm:p-8 rounded-xl sm:rounded-2xl bg-surface-card flex flex-col justify-between space-y-5 sm:space-y-6 transition-all ${isFeatured
                        ? "mt-3 md:mt-0 border border-gold-400 shadow-card-hover ring-2 ring-gold-400/20 transform md:-translate-y-2"
                        : "border border-neutral-border shadow-card hover:shadow-card-hover"
                      }`}
                  >
                    {isFeatured && (
                      <div className="absolute -top-3.5 left-1/2 -translate-x-1/2">
                        <span className="px-4 py-1 rounded-full bg-gold-400 text-wine-950 text-[11px] font-ui font-bold uppercase shadow-sm">
                          Paket Unggulan
                        </span>
                      </div>
                    )}

                    <div className="space-y-4 pt-1">
                      <span
                        className={`inline-block px-3 py-1 rounded-full text-xs font-ui font-bold uppercase border ${isPaid
                            ? "bg-gold-100 text-gold-900 border-gold-300"
                            : "bg-status-success-surface text-emerald-800 border-emerald-200"
                          }`}
                      >
                        {pkg.type}
                      </span>

                      <div>
                        <p className="font-display font-bold text-2xl sm:text-3xl text-wine-950 tabular-nums">
                          {pkg.price === 0 ? "Gratis" : `Rp ${pkg.price.toLocaleString("id-ID")}`}
                        </p>
                        <h3 className="text-sm font-semibold text-brand-burgundy mt-1">{pkg.name}</h3>
                        {pkg.description ? (
                          <p className="text-xs text-neutral-dark mt-1.5 font-ui leading-relaxed">
                            {pkg.description}
                          </p>
                        ) : pkg.requirements ? (
                          <p className="text-xs text-neutral-dark mt-1 font-ui">{pkg.requirements}</p>
                        ) : null}
                      </div>

                      {pkg.benefits && pkg.benefits.length > 0 && (
                        <ul className="space-y-2 text-xs text-neutral-dark pt-3 border-t border-neutral-border font-ui">
                          {pkg.benefits.map((benefit, bIdx) => (
                            <li key={bIdx} className="flex items-start gap-2">
                              <CheckCircle2
                                className={`w-4 h-4 shrink-0 mt-0.5 ${isPaid ? "text-gold-700" : "text-status-success"
                                  }`}
                              />
                              <span>{benefit}</span>
                            </li>
                          ))}
                        </ul>
                      )}

                      {!isPaid && (pkg.requirement_items?.length ?? 0) > 0 && (
                        <div className="pt-3 border-t border-neutral-border space-y-1.5">
                          <span className="text-[11px] font-ui uppercase tracking-wider font-bold text-wine-900 block">
                            Syarat Paket Gratis
                          </span>
                          <ul className="space-y-1 text-[11px] text-neutral-dark">
                            {pkg.requirement_items?.map((req, rIdx) => (
                              <li key={rIdx} className="flex items-start gap-1.5">
                                <span className="text-brand-burgundy font-bold">•</span>
                                <span>{req}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>

                    <Link
                      href={`/aktivitas/media-partner/ajukan?packageId=${pkg.id}`}
                      className={`w-full min-h-[44px] py-3 rounded-xl font-semibold text-xs transition-all flex items-center justify-center gap-2 ${isPaid
                          ? "bg-brand-burgundy hover:bg-brand-dark-wine text-white shadow-card"
                          : "bg-surface-ivory hover:bg-gold-50 text-wine-950 border border-neutral-border shadow-sm"
                        }`}
                    >
                      <span>Pilih {pkg.name}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* ==================== 4. ALUR PROSEDUR PENGAJUAN (4 LANGKAH MUDAH) ==================== */}
        <section className="p-5 sm:p-8 rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border space-y-6 shadow-sm">
          <div>
            <span className="text-xs uppercase font-ui font-bold text-brand-burgundy">
              Tata Cara Kemitraan
            </span>
            <h2 className="font-display text-xl sm:text-2xl font-bold text-wine-950 mt-1">
              Alur Pengajuan Media Partner
            </h2>
            <p className="text-xs sm:text-sm text-neutral-dark mt-1 font-ui">
              Proses transparan dan dapat dipantau setiap saat menggunakan kode tracking unik tanpa perlu membuat akun login.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
            <div className="p-4 rounded-xl bg-surface-ivory border border-neutral-border space-y-2">
              <span className="w-7 h-7 rounded-lg bg-brand-burgundy text-gold-200 font-bold font-ui tabular-nums text-xs flex items-center justify-center shadow-sm">
                1
              </span>
              <strong className="block text-wine-950 font-display text-sm">Isi Formulir Publik</strong>
              <p className="text-neutral-dark text-[11px] leading-relaxed">
                Lengkapi identitas acara, kontak narahubung, tautan Google Drive poster, dan pilih paket.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-surface-ivory border border-neutral-border space-y-2">
              <span className="w-7 h-7 rounded-lg bg-brand-burgundy text-gold-200 font-bold font-ui tabular-nums text-xs flex items-center justify-center shadow-sm">
                2
              </span>
              <strong className="block text-wine-950 font-display text-sm">Dapatkan ID Pengajuan</strong>
              <p className="text-neutral-dark text-[11px] leading-relaxed">
                Simpan ID pengajuan (misal: <code className="font-ui tabular-nums text-brand-burgundy">MP-A1B2C3D4</code>) &amp; Nama Event untuk cek status atau revisi.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-surface-ivory border border-neutral-border space-y-2">
              <span className="w-7 h-7 rounded-lg bg-brand-burgundy text-gold-200 font-bold font-ui tabular-nums text-xs flex items-center justify-center shadow-sm">
                3
              </span>
              <strong className="block text-wine-950 font-display text-sm">Review &amp; Konfirmasi</strong>
              <p className="text-neutral-dark text-[11px] leading-relaxed">
                Tim redaksi Medkominfo memeriksa kelayakan materi promosi dan penempatan logo dalam 24 jam.
              </p>
            </div>

            <div className="p-4 rounded-xl bg-surface-ivory border border-neutral-border space-y-2">
              <span className="w-7 h-7 rounded-lg bg-brand-burgundy text-gold-200 font-bold font-ui tabular-nums text-xs flex items-center justify-center shadow-sm">
                4
              </span>
              <strong className="block text-wine-950 font-display text-sm">Publikasi Tayang</strong>
              <p className="text-neutral-dark text-[11px] leading-relaxed">
                Materi promosi dipublikasikan secara terjadwal di Instagram Story/Feed dan portal warta website.
              </p>
            </div>
          </div>
        </section>

      </div>
    </PublicShell>
  );
}
