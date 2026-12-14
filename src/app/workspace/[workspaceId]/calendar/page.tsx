"use client";

import { use } from "react";
import Link from "next/link";
import { useAppData } from "@/lib/client/app-data";
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  Plus,
  Clock,
  MapPin,
} from "lucide-react";

export default function WorkspaceCalendarPage({
  params,
}: {
  params: Promise<{ workspaceId: string }>;
}) {
  const { workspaceId } = use(params);
  const { store } = useAppData();

  const field = store.fields.find((f) => f.id === workspaceId);
  const compartment = store.compartments.find((c) => c.id === workspaceId);
  const project = store.projects.find((p) => p.id === workspaceId);

  const unitName = project
    ? project.name
    : compartment
    ? compartment.name
    : field
    ? field.name
    : "Workspace Unit";

  const workspaceCalendarEvents = (store.calendar_events || []).filter((e) => {
    const evt = e as typeof e & {
      project_id?: string | null;
      compartment_id?: string | null;
      field_id?: string | null;
    };
    return (
      evt.project_id === workspaceId ||
      evt.compartment_id === workspaceId ||
      evt.field_id === workspaceId
    );
  });

  return (
    <div className="space-y-6 pb-12">
      <div className="p-5 sm:p-6 rounded-3xl bg-white border border-[#E2D7D0] shadow-[0_6px_24px_rgba(61,15,22,0.05)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <Link
            href={`/workspace/${workspaceId}`}
            className="text-xs font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>Kembali ke Workspace</span>
          </Link>
          <h1 className="text-2xl sm:text-3xl font-display font-bold text-wine-950 tracking-tight">
            Kalender {unitName}
          </h1>
          <p className="text-xs text-neutral-dark">
            Jadwal operasional khusus untuk lingkup kerja {unitName}.
          </p>
        </div>

        <Link
          href={`/calendar/events/form?mode=create&workspaceId=${workspaceId}`}
          className="min-h-[42px] inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white font-semibold text-xs shadow-sm transition-colors self-start sm:self-auto shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Jadwal Baru Unit Ini</span>
        </Link>
      </div>

      {workspaceCalendarEvents.length === 0 ? (
        <div className="p-10 sm:p-12 text-center rounded-3xl bg-white border border-dashed border-[#D8CAC1] shadow-[0_4px_16px_rgba(61,15,22,0.04)] space-y-4">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-[#F8EFF1] border border-[#EBD8DD] flex items-center justify-center text-brand-burgundy">
            <CalendarIcon className="w-6 h-6" />
          </div>
          <div className="max-w-md mx-auto space-y-1">
            <h3 className="text-base font-bold text-wine-950 font-display">
              Belum Ada Jadwal Khusus Unit
            </h3>
            <p className="text-xs text-neutral-dark leading-relaxed">
              Tambahkan agenda rapat, milestone, atau deadline proker untuk unit {unitName} agar tim selalu sinkron.
            </p>
          </div>
          <Link
            href={`/calendar/events/form?mode=create&workspaceId=${workspaceId}`}
            className="min-h-[42px] inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-brand-burgundy text-white font-semibold text-xs hover:bg-brand-darkWine transition-colors shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Buat Agenda Sekarang</span>
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {workspaceCalendarEvents.map((evt) => {
            const startDate = new Date(evt.start_time);
            return (
              <div
                key={evt.id}
                className="p-5 rounded-3xl bg-white border border-[#E2D7D0] border-t-[3px] border-t-[#5A1722] hover:border-brand-burgundy/50 shadow-[0_4px_18px_rgba(61,15,22,0.04)] hover:shadow-[0_8px_24px_rgba(61,15,22,0.08)] transition-all flex flex-col justify-between space-y-3"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold border ${
                        evt.visibility === "public"
                          ? "bg-emerald-50 text-emerald-800 border-emerald-200"
                          : "bg-stone-100 text-stone-700 border-stone-200"
                      }`}
                    >
                      {evt.visibility === "public" ? "Publik" : "Internal Unit"}
                    </span>
                    <span className="text-[11px] font-mono font-semibold text-[#5C5350]">
                      {evt.category}
                    </span>
                  </div>

                  <div>
                    <h3 className="text-base font-bold text-wine-950 font-display">{evt.title}</h3>
                    <p className="text-xs text-neutral-dark line-clamp-2 mt-1 leading-relaxed">
                      {evt.description}
                    </p>
                  </div>

                  <div className="p-3 rounded-2xl bg-[#FAF6F3] border border-[#E7DDD5] text-xs text-wine-950 space-y-1.5">
                    <div className="flex items-center gap-2">
                      <Clock className="w-4 h-4 text-brand-burgundy shrink-0" />
                      <span className="font-medium font-mono">
                        {startDate.toLocaleDateString("id-ID", {
                          weekday: "short",
                          day: "numeric",
                          month: "short",
                        })}
                        , {startDate.toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })} WIB
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <MapPin className="w-4 h-4 text-[#8C563E] shrink-0" />
                      <span>{evt.location || "Lokasi menyusul"}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#E7DDD5]">
                  <Link
                    href={`/calendar/events/${evt.id}`}
                    className="min-h-[40px] px-4 py-2 rounded-full border border-[#E2D7D0] bg-[#FAF6F3] hover:border-brand-burgundy/40 text-wine-950 text-xs font-semibold inline-flex items-center transition-colors"
                  >
                    Detail Agenda
                  </Link>
                  <Link
                    href={`/calendar/events/form?mode=edit&recordId=${evt.id}`}
                    className="min-h-[40px] px-4 py-2 rounded-full bg-brand-burgundy hover:bg-brand-darkWine text-white text-xs font-semibold inline-flex items-center transition-colors"
                  >
                    Edit
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
