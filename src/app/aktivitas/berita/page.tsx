"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import Image from "next/image";
import { PublicShell } from "@/components/layout/public-shell";
import { useAppData } from "@/lib/client/app-data";
import {
  Newspaper,
  Calendar,
  ArrowRight,
  ExternalLink,
  Search,
  X,
} from "lucide-react";
import { getArticleVisual } from "@/lib/ui/visuals";

export default function PublicArticlesPage() {
  const { store } = useAppData();
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");

  const publishedArticles = useMemo(() => {
    return store.articles.filter((a) => a.status === "published");
  }, [store.articles]);

  const filteredArticles = useMemo(() => {
    return publishedArticles.filter((art) => {
      const matchCategory = selectedCategory === "all" || art.category === selectedCategory;
      const matchSearch =
        searchQuery.trim() === "" ||
        art.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        art.excerpt.toLowerCase().includes(searchQuery.toLowerCase()) ||
        art.author_name.toLowerCase().includes(searchQuery.toLowerCase());
      return matchCategory && matchSearch;
    });
  }, [publishedArticles, selectedCategory, searchQuery]);

  // Featured article (first one if no search/filter)
  const featuredArticle = useMemo(() => {
    return publishedArticles[0];
  }, [publishedArticles]);

  const otherArticles = useMemo(() => {
    if (selectedCategory !== "all" || searchQuery.trim() !== "") {
      return filteredArticles;
    }
    return filteredArticles.slice(1);
  }, [filteredArticles, selectedCategory, searchQuery]);

  return (
    <PublicShell>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-12 pb-16">
        
        {/* ==================== 1. EDITORIAL HEADER ==================== */}
        <section className="relative pt-4 sm:pt-6 space-y-4">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="max-w-3xl space-y-3">
              <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-gold-50/90 border border-gold-300 text-brand-burgundy text-xs font-ui font-bold tracking-wide shadow-sm">
                <span>WARTA &amp; PUBLIKASI RESMI • ARTHAKARSA</span>
              </span>
              <h1 className="font-display text-2xl sm:text-3xl lg:text-[2rem] font-bold text-wine-950 tracking-tight leading-[1.15]">
                Berita &amp; Wawasan Bisnis Mahasiswa
              </h1>
              <p className="text-xs sm:text-base text-neutral-dark leading-relaxed font-ui">
                Kumpulan liputan resmi kepengurusan, siaran pers, profil kader berprestasi, serta artikel edukasi praktis seputar ekosistem kewirausahaan kampus.
              </p>
            </div>

            {/* Search Input */}
            <div className="relative w-full md:w-80">
              <Search className="w-4 h-4 text-neutral-muted absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Cari judul artikel atau topik..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full min-h-[44px] pl-11 pr-11 py-2.5 rounded-xl bg-surface-card border border-neutral-border text-base sm:text-sm text-wine-950 placeholder:text-neutral-muted/90 focus:outline-none focus:border-brand-burgundy focus:ring-2 focus:ring-brand-burgundy/10 shadow-sm transition-all"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="absolute right-0.5 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-full hover:bg-surface-soft-neutral text-neutral-dark"
                  aria-label="Hapus pencarian"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        </section>

        {/* ==================== 2. FEATURED ARTICLE SPOTLIGHT (HEADLINE) ==================== */}
        {featuredArticle && !searchQuery && selectedCategory === "all" && (
          <section className="relative overflow-hidden rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border shadow-card hover:shadow-card-hover transition-all duration-300">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 lg:gap-8 items-center p-4 sm:p-8">
              
              {/* Left Column: Cover Photo */}
              <div className="lg:col-span-7 relative group overflow-hidden rounded-xl aspect-[16/9] bg-neutral-900 border border-neutral-border shadow-sm">
                <Image
                  src={featuredArticle.cover_url || getArticleVisual(featuredArticle.id).image}
                  alt={featuredArticle.title}
                  fill
                  className="object-cover group-hover:scale-105 transition-transform duration-700 ease-out"
                  sizes="(max-width: 1024px) 100vw, 60vw"
                  priority
                />
                <div className="absolute inset-0 bg-gradient-to-t from-wine-950/80 via-transparent to-transparent" />

                <div className="absolute top-3 left-3 sm:top-4 sm:left-4">
                  <span className="px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-full bg-gold-400 text-wine-950 text-[11px] sm:text-xs font-ui font-bold uppercase shadow-sm">
                    ★ Berita Utama
                  </span>
                </div>

                <div className="absolute bottom-3 left-3 right-3 sm:bottom-4 sm:left-4 sm:right-4 flex items-center justify-between text-[11px] sm:text-xs text-white/95 font-ui">
                  <span className="px-2.5 py-0.5 rounded-lg bg-black/70 border border-white/20 text-gold-300">
                    {featuredArticle.category}
                  </span>
                  <span className="tabular-nums">{getArticleVisual(featuredArticle.id).readTime}</span>
                </div>
              </div>

              {/* Right Column: Editorial Text */}
              <div className="lg:col-span-5 space-y-3 sm:space-y-4">
                <div className="flex items-center gap-2 text-[11px] sm:text-xs text-neutral-muted font-ui tabular-nums">
                  <Calendar className="w-3.5 h-3.5 text-brand-burgundy" />
                  <span>
                    {new Date(featuredArticle.created_at).toLocaleDateString("id-ID", {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    })}
                  </span>
                </div>

                <Link href={`/aktivitas/berita/${featuredArticle.id}`} className="block group">
                  <h2 className="font-display text-lg sm:text-2xl font-bold text-wine-950 group-hover:text-brand-burgundy transition-colors leading-tight line-clamp-2 sm:line-clamp-none">
                    {featuredArticle.title}
                  </h2>
                </Link>

                <p className="text-xs sm:text-sm text-neutral-dark leading-relaxed font-ui line-clamp-2 sm:line-clamp-3">
                  {featuredArticle.excerpt}
                </p>

                <div className="pt-3 border-t border-neutral-border flex flex-col items-start gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2 text-xs text-neutral-dark min-w-0">
                    <div className="w-6 h-6 rounded-full bg-brand-burgundy text-gold-200 text-[11px] font-display font-bold flex items-center justify-center shrink-0">
                      {featuredArticle.author_name.charAt(0)}
                    </div>
                    <span className="truncate">{featuredArticle.author_name}</span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0 w-full sm:w-auto">
                    {featuredArticle.source_url && (
                      <a
                        href={featuredArticle.source_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[44px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-surface-card hover:bg-gold-50 text-wine-950 border border-neutral-border text-xs font-semibold transition-all"
                      >
                        <span>Buka Sumber</span>
                        <ExternalLink className="w-3.5 h-3.5 text-brand-burgundy" />
                      </a>
                    )}
                    <Link
                      href={`/aktivitas/berita/${featuredArticle.id}`}
                      className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs font-semibold shadow-sm transition-all shrink-0"
                    >
                      <span>Baca Warta</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                </div>
              </div>

            </div>
          </section>
        )}

        {/* ==================== 3. CATEGORY FILTER TABS ==================== */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-neutral-border pb-4">
            <div className="flex flex-wrap gap-2">
              {[
                { id: "all", label: "Semua Kategori" },
                { id: "Organisasi", label: "Organisasi" },
                { id: "Edukasi Bisnis", label: "Edukasi Bisnis" },
                { id: "Proker", label: "Program Kerja" },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  aria-pressed={selectedCategory === tab.id}
                  onClick={() => setSelectedCategory(tab.id)}
                  className={`min-h-[44px] px-4 py-2 rounded-full text-xs font-medium transition-all ${
                    selectedCategory === tab.id
                      ? "bg-brand-burgundy text-white font-semibold shadow-sm"
                      : "bg-surface-card hover:bg-gold-50 text-neutral-dark border border-neutral-border"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="text-xs text-neutral-dark">
              <span>
                Menampilkan <strong className="text-wine-950 font-ui tabular-nums">{filteredArticles.length}</strong> warta wirausaha
              </span>
            </div>
          </div>
        </section>

        {/* ==================== 4. ARTICLES GRID (COMPACT EDITORIAL) ==================== */}
        {otherArticles.length === 0 ? (
          <div className="py-12 sm:py-16 px-5 sm:px-6 text-center rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border space-y-4 max-w-lg mx-auto">
            <div className="w-16 h-16 rounded-full bg-gold-50 border border-gold-200 flex items-center justify-center mx-auto text-brand-burgundy">
              <Newspaper className="w-8 h-8 opacity-70" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-lg font-bold text-wine-950">
                Tidak ada artikel yang cocok
              </h2>
              <p className="text-xs text-neutral-dark">
                Silakan coba kata kunci lain atau pilih kategori yang berbeda.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedCategory("all");
                setSearchQuery("");
              }}
              className="min-h-[44px] px-5 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs font-semibold transition-colors"
            >
              Reset Filter
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-6">
            {otherArticles.map((art) => {
              const visual = getArticleVisual(art.id);
              const pubDate = new Date(art.created_at);

              return (
                <div
                  key={art.id}
                  className="group relative flex flex-col justify-between overflow-hidden rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border shadow-card hover:shadow-card-hover hover:border-gold-400/60 transition-all duration-300 sm:transform sm:hover:-translate-y-1 min-w-0"
                >
                  {/* THUMBNAIL */}
                  <div className="relative aspect-[16/10] sm:aspect-[16/9] w-full shrink-0 overflow-hidden bg-neutral-900">
                    <Image
                      src={art.cover_url || visual.image}
                      alt={art.title}
                      fill
                      className="object-cover group-hover:scale-105 transition-transform duration-700 ease-out"
                      sizes="(max-width: 1024px) 50vw, 33vw"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-wine-950/80 via-transparent to-transparent" />

                    {/* Category Overlay Tag */}
                    <div className="absolute top-2 left-2 sm:top-3 sm:left-3 max-w-[calc(100%-16px)]">
                      <span className="px-2 sm:px-2.5 py-0.5 sm:py-1 rounded-full text-[11px] font-ui font-bold uppercase bg-black/75 text-gold-300 border border-gold-400/30 truncate max-w-full inline-block">
                        {art.category}
                      </span>
                    </div>

                    {/* Read Time Overlay */}
                    <div className="absolute bottom-1.5 right-1.5 sm:bottom-3 sm:right-3">
                      <span className="text-[11px] font-ui tabular-nums text-white/95 bg-black/70 px-1.5 sm:px-2 py-0.5 rounded">
                        {visual.readTime}
                      </span>
                    </div>
                  </div>

                  {/* CARD BODY */}
                  <div className="p-2.5 sm:p-5 space-y-2 sm:space-y-3 flex-1 min-w-0 flex flex-col justify-between">
                    <div className="space-y-1 sm:space-y-2">
                      <div className="flex items-center gap-1 text-[11px] text-neutral-muted font-ui tabular-nums">
                        <Calendar className="w-3 h-3 text-brand-burgundy shrink-0" />
                        <span className="truncate">
                          {pubDate.toLocaleDateString("id-ID", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </span>
                      </div>

                      <Link href={`/aktivitas/berita/${art.id}`} className="block">
                        <h3 className="font-display font-bold text-xs sm:text-base text-wine-950 group-hover:text-brand-burgundy transition-colors line-clamp-2 leading-snug">
                          {art.title}
                        </h3>
                      </Link>

                      <p className="hidden sm:block text-xs text-neutral-dark line-clamp-2 leading-relaxed font-ui">
                        {art.excerpt}
                      </p>
                    </div>

                    {/* CARD FOOTER */}
                    <div className="pt-2 sm:pt-3 border-t border-neutral-border flex flex-col items-stretch gap-1.5 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs text-neutral-dark min-w-0">
                        <div className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-gold-100 text-brand-burgundy font-display font-bold text-[11px] flex items-center justify-center shrink-0">
                          {art.author_name.charAt(0)}
                        </div>
                        <span className="text-[11px] sm:text-xs truncate">{art.author_name}</span>
                      </div>

                      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-1.5 shrink-0">
                        {art.source_url && (
                          <a
                            href={art.source_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="hidden sm:inline-flex min-h-[36px] items-center justify-center gap-1 text-[11px] font-semibold text-wine-800 hover:text-brand-burgundy px-2.5 py-1.5 rounded-full border border-neutral-border bg-surface-white"
                          >
                            <span>Buka Sumber</span>
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        )}
                        <Link
                          href={`/aktivitas/berita/${art.id}`}
                          className="min-h-[38px] sm:min-h-[36px] inline-flex items-center justify-center gap-1 text-[11px] sm:text-xs font-semibold text-brand-burgundy hover:text-brand-dark-wine group/btn shrink-0 py-1.5 px-2 rounded-lg sm:rounded-none bg-surface-ivory sm:bg-transparent"
                        >
                          <span>Baca</span>
                          <ArrowRight className="w-3 h-3 sm:w-3.5 sm:h-3.5 group-hover/btn:translate-x-1 transition-transform" />
                        </Link>
                      </div>
                    </div>

                  </div>
                </div>
              );
            })}
          </div>
        )}

      </div>
    </PublicShell>
  );
}
