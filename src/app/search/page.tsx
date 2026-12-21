"use client";

import { useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { OrganizationShell } from "@/components/layout/organization-shell";
import { useAppData } from "@/lib/client/app-data";
import {
  Search,
  ChevronRight,
  FileText,
  DollarSign,
  Calendar,
  Users,
  Briefcase,
  Newspaper,
} from "lucide-react";

function UniversalSearchContent() {
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") || "";

  const { store } = useAppData();
  const [query, setQuery] = useState(initialQuery);
  const [filterType, setFilterType] = useState("all");

  const q = query.toLowerCase().trim();

  // 1. Search Events
  const matchedEvents = q
    ? store.events.filter(
        (e) => e.title.toLowerCase().includes(q) || e.description.toLowerCase().includes(q)
      )
    : [];

  // 2. Search Letters
  const matchedLetters = q
    ? store.correspondence.filter(
        (l) =>
          (l.title || "").toLowerCase().includes(q) ||
          (l.purpose || "").toLowerCase().includes(q),
      )
    : [];

  // 3. Search Fund Requests
  const matchedFunds = q
    ? store.fund_requests.filter(
        (f) =>
          (f.purpose || "").toLowerCase().includes(q) ||
          (f.unit_name || "").toLowerCase().includes(q),
      )
    : [];

  // 4. Search Cadres
  const matchedCadres = q
    ? store.users.filter(
        (u) =>
          (u.full_name || u.name || "").toLowerCase().includes(q) ||
          (u.nim || "").toLowerCase().includes(q) ||
          (u.study_program || "").toLowerCase().includes(q)
      )
    : [];

  // 5. Search Businesses
  const matchedBusinesses = q
    ? store.businesses.filter(
        (b) => b.name.toLowerCase().includes(q) || b.description.toLowerCase().includes(q)
      )
    : [];

  // 6. Search Articles
  const matchedArticles = q
    ? store.articles.filter(
        (a) =>
          (a.title || "").toLowerCase().includes(q) ||
          (a.excerpt || "").toLowerCase().includes(q),
      )
    : [];

  const totalResults =
    matchedEvents.length +
    matchedLetters.length +
    matchedFunds.length +
    matchedCadres.length +
    matchedBusinesses.length +
    matchedArticles.length;

  return (
    <OrganizationShell>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-6">
        {/* Breadcrumb & Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-border pb-5">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="text-xs font-medium text-neutral-muted">Universal Search Engine</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-display font-bold text-wine-950">
              Pencarian Global Terpadu
            </h1>
            <p className="text-xs text-neutral-dark mt-1">
              Cari data secara instan lintas modul agenda, persuratan, keuangan, direktori kader, bisnis, dan portal berita.
            </p>
          </div>
        </div>

        {/* Big Search Input */}
        <div className="relative">
          <Search className="w-5 h-5 text-neutral-muted absolute left-4 top-1/2 -translate-y-1/2" />
          <label htmlFor="global-search-input" className="sr-only">Kata kunci pencarian</label>
          <input
            id="global-search-input"
            type="text"
            placeholder="Ketik kata kunci (contoh: Expo, Rania, Surat, Pleno, Dana, Bisnis)..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="w-full min-h-[48px] pl-12 pr-4 py-3 rounded-xl border border-neutral-border bg-surface-white text-base sm:text-sm font-medium text-wine-950 placeholder:text-neutral-muted/90 focus:outline-none focus:ring-2 focus:ring-brand-burgundy/20 focus:border-brand-burgundy shadow-sm"
          />
        </div>

        {/* Filter buttons */}
        <div className="flex items-center gap-2 overflow-x-auto text-xs font-medium pb-1">
          {[
            { id: "all", label: `Semua (${totalResults})` },
            { id: "events", label: `Agenda (${matchedEvents.length})` },
            { id: "letters", label: `Surat (${matchedLetters.length})` },
            { id: "funds", label: `Keuangan (${matchedFunds.length})` },
            { id: "cadres", label: `Kader (${matchedCadres.length})` },
            { id: "businesses", label: `Bisnis (${matchedBusinesses.length})` },
            { id: "articles", label: `Artikel (${matchedArticles.length})` },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              aria-pressed={filterType === f.id}
              onClick={() => setFilterType(f.id)}
              className={`min-h-[44px] px-3.5 py-2 rounded-lg whitespace-nowrap border transition-all tabular-nums ${
                filterType === f.id
                  ? "bg-brand-burgundy text-white border-brand-burgundy shadow-sm font-semibold"
                  : "bg-surface-white text-neutral-dark border-neutral-border hover:border-brand-burgundy/40"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        {/* Search Results Display */}
        {!q ? (
          <div className="p-8 sm:p-12 text-center rounded-xl bg-surface-white border border-neutral-border text-neutral-muted text-xs">
            Masukkan kata kunci di atas untuk mencari data lintas sistem HIPMI CENTRAL.
          </div>
        ) : totalResults === 0 ? (
          <div className="p-8 sm:p-12 text-center rounded-xl bg-surface-white border border-neutral-border text-neutral-muted text-xs">
            Tidak ada data yang cocok dengan kata kunci "{query}".
          </div>
        ) : (
          <div className="space-y-4">
            {/* Events */}
            {(filterType === "all" || filterType === "events") &&
              matchedEvents.map((e) => (
                <Link
                  key={e.id}
                  href={`/calendar/events/${e.id}`}
                  className="min-h-[44px] p-4 rounded-lg bg-surface-white border border-neutral-border hover:border-brand-burgundy/40 shadow-sm flex items-center justify-between gap-3 group"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <Calendar className="w-5 h-5 text-brand-burgundy shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <span className="text-[11px] font-bold uppercase text-brand-burgundy">Agenda & Event</span>
                      <h2 className="font-bold text-sm text-wine-950 font-display group-hover:text-brand-burgundy">{e.title}</h2>
                      <p className="text-xs text-neutral-muted line-clamp-1">{e.description}</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-neutral-muted group-hover:text-brand-burgundy shrink-0" />
                </Link>
              ))}

            {/* Letters */}
            {(filterType === "all" || filterType === "letters") &&
              matchedLetters.map((l) => (
                <Link
                  key={l.id}
                  href={`/organization/correspondence/${l.id}`}
                  className="min-h-[44px] p-4 rounded-lg bg-surface-white border border-neutral-border hover:border-brand-burgundy/40 shadow-sm flex items-center justify-between gap-3 group"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <FileText className="w-5 h-5 text-brand-burgundy shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <span className="text-[11px] font-bold uppercase text-neutral-muted">Persuratan Sekum</span>
                      <h2 className="font-bold text-sm text-wine-950 font-display group-hover:text-brand-burgundy">{l.title}</h2>
                      <p className="text-xs text-neutral-muted line-clamp-1">Tujuan: {l.purpose} • {l.unit_name}</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-neutral-muted group-hover:text-brand-burgundy shrink-0" />
                </Link>
              ))}

            {/* Funds */}
            {(filterType === "all" || filterType === "funds") &&
              matchedFunds.map((f) => (
                <Link
                  key={f.id}
                  href={`/organization/finance/requests/${f.id}`}
                  className="min-h-[44px] p-4 rounded-lg bg-surface-white border border-neutral-border hover:border-brand-burgundy/40 shadow-sm flex items-center justify-between gap-3 group"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <DollarSign className="w-5 h-5 text-status-success shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <span className="text-[11px] font-bold uppercase text-status-success">Keuangan Bendum</span>
                      <h2 className="font-bold text-sm text-wine-950 font-display group-hover:text-brand-burgundy">{f.purpose}</h2>
                      <p className="text-xs text-neutral-muted font-ui tabular-nums">Rp {f.requested_amount.toLocaleString("id-ID")} • {f.unit_name}</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-neutral-muted group-hover:text-brand-burgundy shrink-0" />
                </Link>
              ))}

            {/* Cadres */}
            {(filterType === "all" || filterType === "cadres") &&
              matchedCadres.map((u) => (
                <Link
                  key={u.id}
                  href={`/organization/directory/cadres/${u.id}`}
                  className="min-h-[44px] p-4 rounded-lg bg-surface-white border border-neutral-border hover:border-brand-burgundy/40 shadow-sm flex items-center justify-between gap-3 group"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <Users className="w-5 h-5 text-status-info shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <span className="text-[11px] font-bold uppercase text-status-info">Database Kader PSDM</span>
                      <h2 className="font-bold text-sm text-wine-950 font-display group-hover:text-brand-burgundy">{u.full_name}</h2>
                      <p className="text-xs text-neutral-muted tabular-nums">NIM: {u.nim} • {u.study_program}</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-neutral-muted group-hover:text-brand-burgundy shrink-0" />
                </Link>
              ))}

            {/* Businesses */}
            {(filterType === "all" || filterType === "businesses") &&
              matchedBusinesses.map((b) => (
                <Link
                  key={b.id}
                  href={`/organization/directory/businesses/${b.id}`}
                  className="min-h-[44px] p-4 rounded-lg bg-surface-white border border-neutral-border hover:border-brand-burgundy/40 shadow-sm flex items-center justify-between gap-3 group"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <Briefcase className="w-5 h-5 text-gold-700 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <span className="text-[11px] font-bold uppercase text-gold-700">Bisnis Kader</span>
                      <h2 className="font-bold text-sm text-wine-950 font-display group-hover:text-brand-burgundy">{b.name}</h2>
                      <p className="text-xs text-neutral-muted">{b.category} • Pemilik: {b.owner_name}</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-neutral-muted group-hover:text-brand-burgundy shrink-0" />
                </Link>
              ))}

            {/* Articles */}
            {(filterType === "all" || filterType === "articles") &&
              matchedArticles.map((a) => (
                <Link
                  key={a.id}
                  href={`/organization/cms/articles/form?mode=edit&recordId=${a.id}`}
                  className="min-h-[44px] p-4 rounded-lg bg-surface-white border border-neutral-border hover:border-brand-burgundy/40 shadow-sm flex items-center justify-between gap-3 group"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <Newspaper className="w-5 h-5 text-brand-burgundy shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <span className="text-[11px] font-bold uppercase text-brand-burgundy">Artikel CMS</span>
                      <h2 className="font-bold text-sm text-wine-950 font-display group-hover:text-brand-burgundy">{a.title}</h2>
                      <p className="text-xs text-neutral-muted">{a.category} • Penulis: {a.author_name}</p>
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-neutral-muted group-hover:text-brand-burgundy shrink-0" />
                </Link>
              ))}
          </div>
        )}
      </div>
    </OrganizationShell>
  );
}

export default function UniversalSearchPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-neutral-muted">Memuat mesin pencari...</div>}>
      <UniversalSearchContent />
    </Suspense>
  );
}
