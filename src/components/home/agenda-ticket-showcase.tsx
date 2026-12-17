"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Calendar, ArrowRight } from "lucide-react";
import { useAppData } from "@/lib/client/app-data";
import { PublicEventCard } from "@/components/public/public-event-card";
import { PublicEventDetailModal } from "@/components/public/public-event-detail-modal";
import type { AppEvent } from "@/types/domain";

export const AgendaTicketShowcase: React.FC = () => {
  const { store } = useAppData();
  const [detailEvent, setDetailEvent] = useState<AppEvent | null>(null);

  const publishedEvents = store.events
    .filter(
      (e) =>
        e.status === "published" &&
        e.visibility === "public" &&
        e.ticket_visibility !== "private",
    )
    .slice(0, 4);

  const detailTicketType = detailEvent
    ? store.ticket_types.find((tt) => tt.event_id === detailEvent.id) ?? null
    : null;

  return (
    <section className="py-12 sm:py-16 lg:py-20 bg-gradient-to-b from-[#FFFFFF] via-[#FAF5F2] to-[#F8EFF1] border-b border-wine-950/10 relative overflow-hidden">
      {/* Background Ambience */}
      <div className="absolute top-0 right-1/4 w-80 h-80 bg-gold-400/10 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10 space-y-8 sm:space-y-10">
        {/* Section Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-wine-950/10 pb-5">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-gold-100/90 border border-gold-300 text-brand-burgundy text-[11px] sm:text-xs font-semibold uppercase tracking-wider shadow-sm">
              <Calendar className="w-3.5 h-3.5 text-gold-600" />
              <span>Agenda &amp; Tiket Acara</span>
            </div>
            <h2 className="font-serif text-2xl sm:text-4xl font-extrabold text-wine-950 tracking-tight">
              Event &amp; Kegiatan <span className="text-brand-burgundy italic">Mendatang</span>
            </h2>
            <p className="font-ui text-xs sm:text-sm text-neutral-dark">
              Ikuti lokakarya bisnis, seminar inspiratif, dan jejaring eksklusif wirausaha Telkom University.
            </p>
          </div>

          <Link
            href="/aktivitas/agenda"
            className="min-h-[44px] inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-brand-burgundy hover:text-brand-darkWine underline underline-offset-4 group self-start md:self-end"
          >
            <span>Lihat Seluruh Kalender Agenda</span>
            <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" />
          </Link>
        </div>

        {/* VIP PERFORATED TICKET CARDS GRID (Reflows cleanly: 1 col phone -> 2 col tablet -> 4 col desktop) */}
        {publishedEvents.length === 0 ? (
          <div className="p-8 sm:p-10 rounded-2xl sm:rounded-3xl bg-white border border-gold-400/40 text-center space-y-2">
            <Calendar className="w-8 h-8 text-gold-600/70 mx-auto" />
            <p className="font-serif text-base font-bold text-wine-950">
              Belum ada agenda atau tiket acara publik yang dibuka saat ini.
            </p>
            <p className="font-ui text-xs text-neutral-dark max-w-md mx-auto">
              Agenda dan event resmi HIPMI PT Universitas Telkom yang telah dipublikasikan akan tampil otomatis di sini.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 lg:gap-7">
            {publishedEvents.map((evt) => {
              const primaryTt =
                store.ticket_types.find((tt) => tt.event_id === evt.id) ?? null;
              return (
                <PublicEventCard
                  key={evt.id}
                  event={evt}
                  ticketType={primaryTt}
                  imageSizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                  onOpenDesktopModal={setDetailEvent}
                />
              );
            })}
          </div>
        )}
      </div>

      <PublicEventDetailModal
        event={detailEvent}
        ticketType={detailTicketType}
        onClose={() => setDetailEvent(null)}
      />
    </section>
  );
};
