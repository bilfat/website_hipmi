"use client";

import Link from "next/link";
import { useAppData } from "@/lib/client/app-data";
import { PublicShell } from "@/components/layout/public-shell";
import { HeroSection } from "@/components/hero/hero-section";
import { BenefitSection } from "@/components/home/benefit-section";
import { PillarsSection } from "@/components/home/pillars-section";
import { AgendaTicketShowcase } from "@/components/home/agenda-ticket-showcase";
import { BusinessAchievementShowcase } from "@/components/home/business-achievement-showcase";
import { CommunityCtaSection } from "@/components/home/community-cta-section";
import { Newspaper, ArrowRight, Calendar, User } from "lucide-react";

export default function HomePage() {
  const { store } = useAppData();

  // Filter latest published articles
  const publishedArticles = store.articles
    .filter((a) => a.status === "published")
    .slice(0, 3);

  const mainArticle = publishedArticles[0];
  const sideArticles = publishedArticles.slice(1);

  return (
    <PublicShell>
      {/* 1. ARTHAKARSA Premium Leadership Editorial Hero Slider */}
      <HeroSection />

      {/* 2. Benefit Masuk HIPMI (3 Keuntungan Utama Bergabung) */}
      <BenefitSection />

      {/* 3. 4 Pilar Bidang Utama ARTHAKARSA (Interactive Stage Bento) */}
      <PillarsSection />

      {/* 4. Agenda & Tiket Acara Terkini (VIP Perforated Tickets) */}
      <AgendaTicketShowcase />

      {/* 5. Etalase Bisnis Kader & Rekam Jejak Prestasi (Photos + Modals + IG/TikTok) */}
      <BusinessAchievementShowcase />

      {/* 6. Berita & Warta Terkini (Asymmetric Editorial Layout) */}
      <section className="py-12 sm:py-16 lg:py-24 bg-gradient-to-b from-surface-white via-surface-warm-white to-surface-soft-rose border-b border-wine-950/10 relative overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 space-y-8 sm:space-y-12">
          {/* Header */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-wine-950/10 pb-5">
            <div className="space-y-2">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-gold-100/90 border border-gold-300 text-brand-burgundy text-[11px] sm:text-xs font-ui font-semibold uppercase tracking-wider">
                <Newspaper className="w-3.5 h-3.5 text-gold-600" />
                <span>Warta &amp; Inspirasi</span>
              </div>
              <h2 className="font-display text-xl sm:text-3xl lg:text-[2rem] font-extrabold text-wine-950 tracking-tight leading-snug">
                Berita &amp; Artikel <span className="text-brand-burgundy italic">Terkini</span>
              </h2>
              <p className="font-ui text-xs sm:text-sm text-neutral-dark">
                Kabar kegiatan, rilis pers kabinet, dan gagasan seputar dunia wirausaha muda.
              </p>
            </div>
            <Link
              href="/aktivitas/berita"
              className="min-h-[44px] inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-brand-burgundy hover:text-brand-dark-wine underline underline-offset-4 group self-start md:self-end"
            >
              <span>Semua Berita</span>
              <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
            </Link>
          </div>

          {/* Asymmetric 1 Major + 2 Stacked Grid (Compact on Mobile, Full Editorial on sm/lg+) */}
          {publishedArticles.length === 0 ? (
            <div className="p-6 sm:p-10 rounded-xl sm:rounded-2xl bg-surface-white border border-neutral-border text-center space-y-2">
              <Newspaper className="w-8 h-8 text-gold-600/70 mx-auto" />
              <p className="font-display text-base font-bold text-wine-950">
                Belum ada berita atau rilis pers yang dipublikasikan.
              </p>
              <p className="font-ui text-xs text-neutral-dark max-w-md mx-auto">
                Artikel dan kabar kegiatan kabinet yang dipublikasikan melalui CMS akan tampil otomatis di sini.
              </p>
            </div>
          ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 sm:gap-8 items-stretch">
            {/* Major Featured Article (Left - 7 cols) */}
            {mainArticle && (
              <div className="lg:col-span-7">
                <Link
                  href={`/aktivitas/berita/${mainArticle.id}`}
                  className="h-full p-4 sm:p-8 rounded-xl sm:rounded-2xl bg-surface-white border border-neutral-border hover:border-brand-antique-gold/60 shadow-card hover:shadow-card-hover transition-all duration-300 flex flex-col justify-between group"
                >
                  <div className="space-y-2 sm:space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="px-2.5 py-0.5 sm:py-1 rounded-full bg-gold-100 text-brand-burgundy border border-gold-300 text-[11px] font-ui font-bold uppercase tracking-wider">
                        {mainArticle.category} • UTAMA
                      </span>
                      <span className="text-[11px] sm:text-xs font-ui tabular-nums text-neutral-dark flex items-center gap-1">
                        <Calendar className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-gold-600" />
                        <span>Terbitan Terbaru</span>
                      </span>
                    </div>

                    <h3 className="font-display font-extrabold text-base sm:text-xl lg:text-2xl text-wine-950 group-hover:text-brand-burgundy transition-colors leading-snug line-clamp-2 sm:line-clamp-none">
                      {mainArticle.title}
                    </h3>

                    <p className="font-ui text-xs sm:text-sm text-neutral-dark line-clamp-2 sm:line-clamp-4 leading-relaxed text-pretty">
                      {mainArticle.excerpt}
                    </p>
                  </div>

                  <div className="pt-3 mt-3 sm:pt-6 sm:mt-6 border-t border-wine-950/10 flex items-center justify-between gap-2 text-[11px] sm:text-xs text-neutral-dark">
                    <span className="font-ui font-medium flex items-center gap-1.5 truncate">
                      <User className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-brand-burgundy shrink-0" />
                      <span className="truncate">{mainArticle.author_name}</span>
                    </span>
                    <span className="text-brand-burgundy font-semibold group-hover:translate-x-1 transition-transform inline-flex items-center gap-1 shrink-0">
                      <span>Baca</span>
                      <span className="hidden sm:inline">Selengkapnya</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </Link>
              </div>
            )}

            {/* 2 Compact Articles Stacked (Right - 5 cols) */}
            <div className="lg:col-span-5 flex flex-col justify-between space-y-3 sm:space-y-6">
              {sideArticles.map((art) => (
                <Link
                  key={art.id}
                  href={`/aktivitas/berita/${art.id}`}
                  className="p-3.5 sm:p-6 rounded-xl sm:rounded-2xl bg-surface-white border border-neutral-border hover:border-brand-antique-gold/60 shadow-card hover:shadow-card-hover transition-all duration-300 flex flex-col justify-between group"
                >
                  <div className="space-y-1.5 sm:space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="px-2 sm:px-2.5 py-0.5 rounded-full bg-surface-warm-ivory text-brand-burgundy border border-gold-300 text-[11px] font-ui font-bold uppercase">
                        {art.category}
                      </span>
                      <span className="text-[11px] font-ui text-neutral-muted font-medium">
                        KABAR KABINET
                      </span>
                    </div>

                    <h3 className="font-display font-bold text-sm sm:text-lg text-wine-950 group-hover:text-brand-burgundy transition-colors line-clamp-2 leading-snug">
                      {art.title}
                    </h3>

                    <p className="font-ui text-[11px] sm:text-xs text-neutral-dark line-clamp-1 sm:line-clamp-2 leading-relaxed">
                      {art.excerpt}
                    </p>
                  </div>

                  <div className="pt-2.5 mt-2 sm:pt-4 sm:mt-3 border-t border-wine-950/10 flex items-center justify-between text-[11px] sm:text-xs text-neutral-dark">
                    <span className="font-ui text-[11px] truncate">{art.author_name}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-brand-burgundy group-hover:translate-x-1 transition-transform shrink-0" />
                  </div>
                </Link>
              ))}
            </div>
          </div>
          )}
        </div>
      </section>

      {/* 7. Layanan Publik: Kotak Suara & Media Partner */}
      <CommunityCtaSection />
    </PublicShell>
  );
}
