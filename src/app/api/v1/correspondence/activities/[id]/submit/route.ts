import { z } from "zod";
import {
  assertCabinetActive,
  assertValidId,
  nullableTrimmed,
  safeHttpUrlSchema,
  throwMappedDbError,
} from "@/lib/server/admin-domain";
import {
  ApiError,
  apiError,
  apiOk,
  parseJsonBody,
  requireAuth,
} from "@/lib/server/http";
import {
  createUserNotification,
  recordActivityLog,
} from "@/lib/server/logging";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import { assertActiveCabinetScope } from "@/lib/server/scope-access";
import { resolveActorName } from "@/lib/server/workspace-domain";
import type { CorrespondenceDocType } from "@/types/domain";

export const dynamic = "force-dynamic";

const DOC_TYPE_LABELS: Record<CorrespondenceDocType, string> = {
  justifikasi: "Surat Justifikasi",
  proposal: "Proposal Kegiatan",
  lpj: "LPJ Kegiatan",
  tak: "Pengajuan TAK",
};

const packageSchema = z.object({
  document_type: z.enum(["justifikasi", "proposal", "lpj", "tak"]),
  document_external_url: safeHttpUrlSchema.refine(
    (url): url is string => typeof url === "string" && url.length > 0,
    "Tautan dokumen wajib berupa URL http:// atau https://",
  ),
  title: z.string().trim().min(2).max(250).optional(),
  routing: z.enum(["Surat Umum", "Untuk Ditmawa"]).optional(),
  destination_scope: z.enum(["internal", "external"]).optional(),
  destination_target: nullableTrimmed(250).optional(),
  description: z.string().trim().max(4000).optional(),
  checklists: z
    .array(z.string().trim().min(1).max(300))
    .min(1, "Minimal 1 item kebutuhan surat harus diisi"),
});

const submitActivityPackagesSchema = z
  .object({
    packages: z
      .array(packageSchema)
      .min(1, "Minimal 1 tab surat harus diisi sebelum diajukan ke Sekum"),
  })
  .strict();

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    const { id } = await context.params;
    assertValidId(id, "Activity ID");

    const parsed = submitActivityPackagesSchema.parse(await parseJsonBody(request));
    const admin = createSupabaseAdminClient();

    const { data: activityRow } = await admin
      .from("correspondence_activities")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (!activityRow) {
      throw new ApiError(404, "Kegiatan persuratan tidak ditemukan", "NOT_FOUND");
    }

    const activity = activityRow as {
      id: string;
      cabinet_id: string;
      scope_type: "project" | "compartment" | "field";
      project_id: string | null;
      compartment_id: string | null;
      field_id: string | null;
      unit_name: string;
      created_by: string;
      activity_name: string;
      activity_date: string;
    };

    await assertCabinetActive(admin, activity.cabinet_id);
    assertActiveCabinetScope(auth.perms, activity.cabinet_id);

    const canSubmitForActivity =
      !auth.perms.isSekum &&
      auth.perms.canCreateLetter &&
      (activity.created_by === auth.userId ||
        (activity.project_id
          ? auth.perms.managedProjectIds.includes(activity.project_id)
          : false) ||
        (activity.compartment_id
          ? auth.perms.managedCompartmentIds.includes(activity.compartment_id)
          : false) ||
        (activity.field_id
          ? auth.perms.managedFieldIds.includes(activity.field_id)
          : false));

    if (!canSubmitForActivity) {
      throw new ApiError(
        403,
        "Anda tidak berwenang mengajukan surat untuk kegiatan ini",
        "FORBIDDEN",
      );
    }

    const { data: existingDocs } = await admin
      .from("correspondence_requests")
      .select("id, document_type, status")
      .eq("activity_id", activity.id);

    const existingByType = new Map<string, { id: string; status: string }>();
    for (const d of existingDocs ?? []) {
      const rec = d as { id: string; document_type: string | null; status: string };
      if (rec.document_type) {
        existingByType.set(rec.document_type, { id: rec.id, status: rec.status });
      }
    }

    const savedRequests: Record<string, unknown>[] = [];
    const actorName = await resolveActorName(admin, auth.userId, auth.email);

    for (const pkg of parsed.packages) {
      const existing = existingByType.get(pkg.document_type);
      const docLabel = DOC_TYPE_LABELS[pkg.document_type];
      const title = pkg.title || `${docLabel} — ${activity.activity_name}`;
      const routing =
        pkg.routing ??
        (pkg.document_type === "proposal" ||
        pkg.document_type === "lpj" ||
        pkg.document_type === "tak"
          ? "Untuk Ditmawa"
          : "Surat Umum");
      const destinationScope = pkg.destination_scope ?? "internal";
      const destinationTarget =
        pkg.destination_target ||
        (routing === "Untuk Ditmawa"
          ? "Ditmawa Universitas Telkom"
          : "Sekretaris Umum HIPMI PT");

      let requestId: string;

      if (existing) {
        if (!["draft", "revision_needed"].includes(existing.status)) {
          throw new ApiError(
            409,
            `${docLabel} untuk kegiatan ini sudah berstatus "${existing.status}" dan tidak dapat ditimpa sebelum diminta revisi`,
            "DOCUMENT_LOCKED",
          );
        }
        const { data: updated, error: updateErr } = await admin
          .from("correspondence_requests")
          .update({
            title,
            routing,
            destination_scope: destinationScope,
            destination_target: destinationTarget,
            event_name: activity.activity_name,
            description: pkg.description ?? "",
            document_external_url: pkg.document_external_url,
            status: "submitted",
            completed_at: null,
          })
          .eq("id", existing.id)
          .select("*")
          .single();
        if (updateErr || !updated) {
          throwMappedDbError(updateErr, {
            defaultMessage: `Gagal mengajukan ulang ${docLabel}`,
          });
        }
        requestId = (updated as { id: string }).id;
        await admin
          .from("correspondence_checklists")
          .delete()
          .eq("correspondence_id", requestId);
      } else {
        const { data: inserted, error: insertErr } = await admin
          .from("correspondence_requests")
          .insert({
            cabinet_id: activity.cabinet_id,
            activity_id: activity.id,
            document_type: pkg.document_type,
            project_id: activity.project_id,
            compartment_id: activity.compartment_id,
            field_id: activity.field_id,
            submitter_user_id: auth.userId,
            unit_name: activity.unit_name,
            title,
            destination_scope: destinationScope,
            destination_target: destinationTarget,
            event_name: activity.activity_name,
            routing,
            description: pkg.description ?? "",
            document_external_url: pkg.document_external_url,
            status: "submitted",
            ditmawa_status:
              routing === "Untuk Ditmawa" ? "not_dispatched" : "not_required",
          })
          .select("*")
          .single();

        if (insertErr || !inserted) {
          throwMappedDbError(insertErr, {
            defaultMessage: `Gagal mengajukan ${docLabel}`,
          });
        }
        requestId = (inserted as { id: string }).id;
      }

      const { data: checklistRows, error: clErr } = await admin
        .from("correspondence_checklists")
        .insert(
          pkg.checklists.map((label, idx) => ({
            correspondence_id: requestId,
            item_label: label,
            is_checked: false,
            sort_order: idx,
          })),
        )
        .select("*");

      if (clErr) {
        throwMappedDbError(clErr, {
          defaultMessage: `Gagal menyimpan daftar kebutuhan ${docLabel}`,
        });
      }

      const { data: fullRow } = await admin
        .from("correspondence_requests")
        .select(
          "*, correspondence_checklists(id, item_label, is_checked, checked_by, sort_order, checked_at)",
        )
        .eq("id", requestId)
        .single();

      savedRequests.push({
        ...(fullRow ?? { id: requestId, correspondence_checklists: checklistRows ?? [] }),
        submitter_name: actorName,
      });
    }

    // Notify active Sekum officers in the cabinet
    const { data: sekumUsers } = await admin
      .from("cabinet_assignments")
      .select("user_id")
      .eq("cabinet_id", activity.cabinet_id)
      .eq("base_role", "sekum")
      .eq("status", "active");

    const docSummary = parsed.packages
      .map((p) => DOC_TYPE_LABELS[p.document_type])
      .join(", ");

    await Promise.all([
      ...((sekumUsers ?? []) as Array<{ user_id: string }>).map((s) =>
        createUserNotification({
          userId: s.user_id,
          category: "correspondence",
          title: `Pengajuan Surat Kegiatan: ${activity.activity_name}`,
          message: `${activity.unit_name} mengajukan ${docSummary} untuk ditinjau.`,
          sourceRoute: `/organization/correspondence`,
        }),
      ),
      recordActivityLog({
        actorUserId: auth.userId,
        actorName,
        action: "mengajukan paket surat kegiatan",
        target: `${activity.activity_name} (${docSummary})`,
        module: "Persuratan",
        projectId: activity.project_id,
      }),
    ]);

    return apiOk({ requests: savedRequests }, 201);
  } catch (error) {
    return apiError(error);
  }
}
