"use client";

import { use } from "react";
import Link from "next/link";
import Image from "next/image";
import { PublicShell } from "@/components/layout/public-shell";
import { useAppData } from "@/lib/client/app-data";
import { ArrowLeft, ArrowRight, Calendar, ExternalLink } from "lucide-react";
import { getArticleVisual } from "@/lib/ui/visuals";

export default function ArticleDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { store } = useAppData();

  const article = store.articles.find(
    (a) => (a.id === id || a.slug === id) && a.status === "published",
  );
  const relatedArticles = store.articles
    .filter((a) => a.id !== article?.id && a.status === "published")
    .slice(0, 3);
  const visual = getArticleVisual(article?.id || "");

  if (!article) {
    return (
      <PublicShell>
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-20 text-center space-y-4">
          <h1 className="font-display text-2xl font-bold text-wine-950">Warta Tidak Ditemukan</h1>
          <p className="text-neutral-dark text-sm">Artikel atau liputan yang Anda cari tidak tersedia.</p>
          <Link
            href="/aktivitas/berita"
            className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs font-semibold transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali ke Warta Organisasi</span>
          </Link>
        </div>
      </PublicShell>
    );
  }

  const pubDate = new Date(article.created_at);

  return (
    <PublicShell>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10 pb-16">
        
        {/* Breadcrumb */}
        <div className="pt-2">
          <Link
            href="/aktivitas/berita"
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-full bg-surface-card hover:bg-gold-50 text-xs text-neutral-dark hover:text-brand-burgundy border border-neutral-border transition-colors shadow-sm"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Kembali ke Warta &amp; Berita Organisasi</span>
          </Link>
        </div>

        {/* Article Header */}
        <header className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-3 py-1 rounded-full bg-gold-50 border border-gold-300 text-brand-burgundy text-xs font-ui font-bold uppercase">
              {article.category}
            </span>
            <span className="text-xs text-neutral-muted font-ui tabular-nums">• {visual.readTime}</span>
          </div>

          <h1 className="font-display text-2xl sm:text-3xl lg:text-[2rem] font-bold text-wine-950 leading-[1.2]">
            {article.title}
          </h1>

          <div className="flex flex-wrap items-center gap-3 sm:gap-4 text-xs text-neutral-muted pt-2 border-y border-neutral-border py-3">
            <span className="flex items-center gap-2 text-neutral-dark font-medium">
              <div className="w-6 h-6 rounded-full bg-brand-burgundy text-gold-200 text-[11px] font-display font-bold flex items-center justify-center shrink-0">
                {article.author_name.charAt(0)}
              </div>
              <span>Penulis: <strong>{article.author_name}</strong></span>
            </span>
            <span>•</span>
            <span className="flex items-center gap-1.5 font-ui tabular-nums">
              <Calendar className="w-3.5 h-3.5 text-brand-burgundy" />
              <span>
                {pubDate.toLocaleDateString("id-ID", {
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })}
              </span>
            </span>
          </div>
        </header>

        {/* Cover Photo */}
        <div className="relative aspect-[16/9] w-full rounded-xl sm:rounded-2xl overflow-hidden shadow-card-hover border border-neutral-border bg-neutral-900">
          <Image
            src={article.cover_url || visual.image}
            alt={article.title}
            fill
            className="object-cover"
            priority
            sizes="(max-width: 1024px) 100vw, 896px"
          />
        </div>

        {/* Article Excerpt Lead */}
        <p className="font-display italic text-base sm:text-lg text-wine-900 border border-neutral-border leading-relaxed bg-surface-ivory p-4 sm:p-5 rounded-xl">
          {article.excerpt}
        </p>

        {/* Article Body */}
        <article className="prose prose-neutral max-w-none text-xs sm:text-sm text-neutral-dark leading-relaxed space-y-4 font-ui">
          <p>{article.body}</p>
          <p>
            Kegiatan dan publikasi ini merupakan bagian dari realisasi komitmen HIPMI Perguruan Tinggi Universitas Telkom dalam mendukung tridharma perguruan tinggi, pembinaan jiwa kepemimpinan mandiri, dan akselerasi wirausaha muda kampus menuju kemandirian ekonomi nasional.
          </p>
        </article>

        {article.source_url && (
          <div className="p-4 rounded-xl bg-surface-ivory border border-neutral-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-0.5 min-w-0">
              <span className="text-[11px] font-ui font-bold uppercase tracking-wider text-brand-burgundy block">
                Referensi / Sumber Eksternal
              </span>
              <p className="text-xs text-neutral-dark truncate">
                {article.source_url}
              </p>
            </div>
            <a
              href={article.source_url}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs font-semibold shadow-sm shrink-0 self-start sm:self-center transition-colors"
            >
              <span>Buka Sumber</span>
              <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        )}

        {/* Related Articles */}
        <section className="pt-10 border-t border-neutral-border space-y-6">
          <h2 className="font-display font-bold text-xl text-wine-950">
            Warta Terkait Lainnya
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {relatedArticles.map((rel) => {
              const relVisual = getArticleVisual(rel.id);

              return (
                <Link
                  key={rel.id}
                  href={`/aktivitas/berita/${rel.id}`}
                  className="group p-4 rounded-xl bg-surface-card border border-neutral-border hover:border-gold-400 hover:shadow-card transition-all flex flex-col justify-between space-y-3"
                >
                  <div className="space-y-2">
                    <div className="relative aspect-[16/9] w-full rounded-lg overflow-hidden bg-neutral-900">
                      <Image
                        src={rel.cover_url || relVisual.image}
                        alt={rel.title}
                        fill
                        className="object-cover group-hover:scale-105 transition-transform"
                        sizes="(max-width: 768px) 100vw, 30vw"
                      />
                    </div>
                    <span className="text-[11px] font-ui text-gold-700 font-bold uppercase block">
                      {rel.category}
                    </span>
                    <h3 className="font-display font-bold text-sm text-wine-950 group-hover:text-brand-burgundy line-clamp-2 transition-colors">
                      {rel.title}
                    </h3>
                  </div>
                  <span className="text-[11px] text-brand-burgundy font-semibold flex items-center gap-1 group-hover:translate-x-0.5 transition-transform">
                    <span>Baca Warta</span>
                    <ArrowRight className="w-3 h-3" />
                  </span>
                </Link>
              );
            })}
          </div>
        </section>

      </div>
    </PublicShell>
  );
}
