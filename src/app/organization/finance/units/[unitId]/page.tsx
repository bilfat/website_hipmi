"use client";

import { use } from "react";
import Link from "next/link";
import { useAppData } from "@/lib/client/app-data";
import { UnitActivityFinancePanel } from "@/components/organization/unit-activity-finance-panel";
import { ChevronLeft } from "lucide-react";

export default function UnitFinancePage({
  params,
}: {
  params: Promise<{ unitId: string }>;
}) {
  const { unitId } = use(params);
  const { store, permissions } = useAppData();

  const field = store.fields.find((f) => f.id === unitId);
  const compartment = store.compartments.find((c) => c.id === unitId);
  const project = store.projects.find((p) => p.id === unitId);
  const unitName = project
    ? `Proker: ${project.name}`
    : compartment
      ? compartment.name
      : field
        ? field.name
        : "Unit Organisasi";

  const canWrite = Boolean(
    permissions?.isSystemAdmin ||
      (project && permissions?.managedProjectIds.includes(project.id)) ||
      (compartment && permissions?.managedCompartmentIds.includes(compartment.id)) ||
      (field && permissions?.managedFieldIds.includes(field.id)),
  );

  const isExecutiveMonitor =
    !canWrite &&
    Boolean(
      permissions?.isBendum ||
        permissions?.isTopManagement ||
        permissions?.isSekum,
    );

  return (
    <div className="space-y-6 pb-12">
      <div className="space-y-1">
        <div className="flex items-center gap-2">
          <Link
            href={isExecutiveMonitor ? "/organization/finance/units" : "/organization/finance"}
            className="text-xs font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
            <span>
              {isExecutiveMonitor ? "Pantau Keuangan Unit" : "Keuangan Organisasi"}
            </span>
          </Link>
          <span className="text-[10px] font-mono uppercase tracking-[0.18em] text-[#AF7D66] font-bold">
            • Buku Kas Unit
          </span>
        </div>
        <h1 className="font-serif text-2xl sm:text-3xl font-bold text-wine-950 tracking-tight">
          Keuangan: {unitName}
        </h1>
        <p className="text-xs text-neutral-dark max-w-2xl">
          Catatan pemasukan &amp; pengeluaran per kegiatan beserta bukti foto / link bukti untuk lingkup {unitName}.
        </p>
      </div>

      <UnitActivityFinancePanel
        unitLabel={unitName}
        cabinetId={project?.cabinet_id || compartment?.cabinet_id || field?.cabinet_id}
        projectId={project ? project.id : null}
        compartmentId={compartment ? compartment.id : null}
        fieldId={field ? field.id : null}
        canWrite={canWrite}
        readOnlyNotice={
          isExecutiveMonitor
            ? permissions?.isBendum
              ? "Mode Pemantauan Bendahara Umum — Melihat rincian pemasukan, pengeluaran kegiatan, dan bukti transaksi unit secara real-time."
              : "Mode Pemantauan Pimpinan Kabinet (Read-Only) — Melihat rincian pemasukan, pengeluaran kegiatan, dan bukti transaksi unit secara real-time."
            : undefined
        }
      />
    </div>
  );
}
