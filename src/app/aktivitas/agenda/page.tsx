"use client";

import { useState, useMemo } from "react";
import Link from "next/link";
import { PublicShell } from "@/components/layout/public-shell";
import { useAppData } from "@/lib/client/app-data";
import { PublicEventCard } from "@/components/public/public-event-card";
import { PublicEventDetailModal } from "@/components/public/public-event-detail-modal";
import { getPublicEventSortPriority } from "@/lib/event-sales-window";
import type { AppEvent } from "@/types/domain";
import {
  Calendar,
  Ticket,
  Search,
  X,
} from "lucide-react";

export default function PublicEventsPage() {
  const { store } = useAppData();
  const [filterCategory, setFilterCategory] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [detailEvent, setDetailEvent] = useState<AppEvent | null>(null);

  const publicEvents = useMemo(() => {
    const visible = store.events.filter(
      (e) =>
        e.visibility === "public" &&
        e.ticket_visibility !== "private" &&
        (e.status === "published" ||
          e.status === "ongoing" ||
          e.status === "completed"),
    );
    return [...visible].sort((a, b) => {
      const pDiff =
        getPublicEventSortPriority(a, store.ticket_types) -
        getPublicEventSortPriority(b, store.ticket_types);
      if (pDiff !== 0) return pDiff;
      return (
        new Date(a.schedule_start).getTime() -
        new Date(b.schedule_start).getTime()
      );
    });
  }, [store.events, store.ticket_types]);

  const filteredEvents = useMemo(() => {
    return publicEvents.filter((evt) => {
      // Category filter
      if (filterCategory !== "all" && evt.category !== filterCategory) {
        return false;
      }

      // Search query
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchTitle = evt.title.toLowerCase().includes(query);
        const matchDesc = evt.description.toLowerCase().includes(query);
        const matchLoc = evt.location.toLowerCase().includes(query);
        if (!matchTitle && !matchDesc && !matchLoc) return false;
      }

      return true;
    });
  }, [publicEvents, filterCategory, searchQuery]);

  return (
    <PublicShell>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10 pb-16">
        
        {/* ==================== 1. EDITORIAL HEADER ==================== */}
        <section className="relative pt-4 sm:pt-6 space-y-4">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="max-w-3xl space-y-3">
              <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-gold-50/90 border border-gold-300 text-brand-burgundy text-xs font-ui font-bold tracking-wide shadow-sm">
                <span>AGENDA &amp; TIKET RESMI • ARTHAKARSA</span>
              </span>
              <h1 className="font-display text-2xl sm:text-3xl lg:text-[2rem] font-bold text-wine-950 tracking-tight leading-[1.15]">
                Kalender Agenda &amp; E-Tiket Acara
              </h1>
              <p className="text-sm sm:text-base text-neutral-dark leading-relaxed font-ui">
                Ikuti pameran bisnis akbar, workshop kepemimpinan digital, company visit, dan seminar wirausaha mahasiswa yang diselenggarakan oleh HIPMI PT Universitas Telkom.
              </p>
            </div>

            {/* Cek Tiket Button */}
            <Link
              href="/aktivitas/agenda/cek-tiket"
              className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 sm:py-3 rounded-full bg-surface-card hover:bg-gold-50 text-wine-950 border border-gold-400 text-xs sm:text-sm font-semibold shadow-sm hover:shadow transition-all shrink-0 self-start md:self-auto"
            >
              <Ticket className="w-4 h-4 text-brand-burgundy" />
              <span>Cek Status E-Tiket Saya</span>
            </Link>
          </div>
        </section>

        {/* ==================== 2. FILTER & SEARCH CONTROL ==================== */}
        <section className="space-y-4 pt-2">
          <div className="flex flex-col sm:flex-row gap-4 items-stretch sm:items-center justify-between">
            {/* Search Input */}
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-neutral-muted absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama acara, topik, atau lokasi..."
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

            {/* Counter */}
            <div className="text-xs text-neutral-dark flex items-center justify-between sm:justify-end gap-2">
              <span>
                Menampilkan <strong className="text-wine-950 font-ui tabular-nums">{filteredEvents.length}</strong> kegiatan
              </span>
              {(filterCategory !== "all" || searchQuery) && (
                <button
                  type="button"
                  onClick={() => {
                    setFilterCategory("all");
                    setSearchQuery("");
                  }}
                  className="min-h-[44px] inline-flex items-center text-brand-burgundy hover:text-brand-dark-wine font-semibold underline text-xs ml-2 px-1"
                >
                  Reset Filter
                </button>
              )}
            </div>
          </div>

          {/* Filter Tabs */}
          <div className="flex flex-wrap gap-2 border-b border-neutral-border pb-4">
            {[
              { id: "all", label: "Semua Kategori" },
              { id: "berbayar", label: "Event Berbayar (QRIS Instant)" },
              { id: "gratis", label: "Event Gratis Mahasiswa" },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                aria-pressed={filterCategory === tab.id}
                onClick={() => setFilterCategory(tab.id)}
                className={`min-h-[44px] px-4 py-2 rounded-full text-xs font-medium transition-all ${
                  filterCategory === tab.id
                    ? "bg-brand-burgundy text-white font-semibold shadow-sm"
                    : "bg-surface-card hover:bg-gold-50 text-neutral-dark border border-neutral-border"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </section>

        {/* ==================== 3. COMPACT EVENT CARDS GRID ==================== */}
        {filteredEvents.length === 0 ? (
          <div className="py-12 sm:py-16 px-5 sm:px-6 text-center rounded-xl sm:rounded-2xl bg-surface-card border border-neutral-border space-y-4 max-w-lg mx-auto">
            <div className="w-16 h-16 rounded-full bg-gold-50 border border-gold-200 flex items-center justify-center mx-auto text-brand-burgundy">
              <Calendar className="w-8 h-8 opacity-70" />
            </div>
            <div className="space-y-1">
              <h2 className="font-display text-lg font-bold text-wine-950">
                Tidak ada agenda yang cocok
              </h2>
              <p className="text-xs text-neutral-dark">
                Silakan ubah kata kunci pencarian atau ganti filter kategori acara.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setFilterCategory("all");
                setSearchQuery("");
              }}
              className="min-h-[44px] px-5 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-dark-wine text-white text-xs font-semibold transition-colors"
            >
              Reset Filter
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 lg:grid-cols-3 gap-2.5 sm:gap-6">
            {filteredEvents.map((evt) => {
              const evtTiers = store.ticket_types.filter(
                (tt) => tt.event_id === evt.id,
              );
              return (
                <PublicEventCard
                  key={evt.id}
                  event={evt}
                  ticketType={evtTiers[0] ?? null}
                  ticketTypes={evtTiers}
                  imageSizes="(max-width: 1024px) 50vw, 33vw"
                  onOpenDesktopModal={setDetailEvent}
                />
              );
            })}
          </div>
        )}

      </div>

      <PublicEventDetailModal
        event={detailEvent}
        ticketType={
          detailEvent
            ? store.ticket_types.find((tt) => tt.event_id === detailEvent.id) ?? null
            : null
        }
        ticketTypes={
          detailEvent
            ? store.ticket_types.filter((tt) => tt.event_id === detailEvent.id)
            : []
        }
        onClose={() => setDetailEvent(null)}
      />
    </PublicShell>
  );
}
