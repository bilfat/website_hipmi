"use client";

import { use } from "react";
import Link from "next/link";
import { useAppData } from "@/lib/client/app-data";
import { ActivityCalendarPanel } from "@/components/organization/activity-calendar-panel";
import { ChevronLeft } from "lucide-react";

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

  const backHref = project
    ? `/workspace/projects/${project.id}`
    : `/workspace/${workspaceId}`;
  const unitName = project
    ? project.name
    : compartment
    ? compartment.name
    : field
    ? field.name
    : "Workspace Unit";

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <Link
          href={backHref}
          className="text-xs font-semibold text-brand-burgundy hover:underline inline-flex items-center gap-1"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
          <span>Kembali ke {unitName}</span>
        </Link>
      </div>

      <ActivityCalendarPanel
        scopedProjectId={project?.id}
        scopedWorkspaceId={!project ? workspaceId : undefined}
      />
    </div>
  );
}
