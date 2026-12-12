import {
  fetchCabinetOrThrow,
  requireSystemAdmin,
  throwMappedDbError,
} from "@/lib/server/admin-domain";
import { apiError, apiOk, requireAuth } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const TERMINAL_LETTER_STATUSES = new Set([
  "draft",
  "approved",
  "completed",
  "rejected",
  "archived",
]);
const TERMINAL_FUND_STATUSES = new Set(["draft", "settled", "rejected"]);
const TERMINAL_LPJ_STATUSES = new Set(["approved", "archived"]);

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    requireSystemAdmin(auth.perms);

    const { id } = await context.params;
    const admin = createSupabaseAdminClient();
    const cabinet = await fetchCabinetOrThrow(admin, id);

    const [projectsRes, lettersRes, fundsRes, lpjsRes, assignmentsRes] =
      await Promise.all([
        admin
          .from("projects")
          .select("id, operational_status")
          .eq("cabinet_id", cabinet.id),
        admin
          .from("correspondence_requests")
          .select("id, status")
          .eq("cabinet_id", cabinet.id),
        admin
          .from("fund_requests")
          .select("id, status")
          .eq("cabinet_id", cabinet.id),
        admin
          .from("lpj_reports")
          .select("id, status")
          .eq("cabinet_id", cabinet.id),
        admin
          .from("cabinet_assignments")
          .select("id, status")
          .eq("cabinet_id", cabinet.id)
          .eq("status", "active"),
      ]);

    if (projectsRes.error) {
      throwMappedDbError(projectsRes.error, {
        defaultMessage: "Gagal memeriksa status program kerja kabinet",
      });
    }
    if (lettersRes.error) {
      throwMappedDbError(lettersRes.error, {
        defaultMessage: "Gagal memeriksa status persuratan kabinet",
      });
    }
    if (fundsRes.error) {
      throwMappedDbError(fundsRes.error, {
        defaultMessage: "Gagal memeriksa status pengajuan dana kabinet",
      });
    }
    if (lpjsRes.error) {
      throwMappedDbError(lpjsRes.error, {
        defaultMessage: "Gagal memeriksa status LPJ kabinet",
      });
    }
    if (assignmentsRes.error) {
      throwMappedDbError(assignmentsRes.error, {
        defaultMessage: "Gagal memeriksa penugasan aktif kabinet",
      });
    }

    const projects = (projectsRes.data ?? []) as Array<{
      id: string;
      operational_status: string;
    }>;
    const letters = (lettersRes.data ?? []) as Array<{
      id: string;
      status: string;
    }>;
    const funds = (fundsRes.data ?? []) as Array<{
      id: string;
      status: string;
    }>;
    const lpjs = (lpjsRes.data ?? []) as Array<{
      id: string;
      status: string;
    }>;
    const activeAssignments = (assignmentsRes.data ?? []) as Array<{
      id: string;
      status: string;
    }>;

    const openProjectsCount = projects.filter(
      (p) =>
        p.operational_status !== "archived" &&
        p.operational_status !== "cancelled",
    ).length;
    const pendingLettersCount = letters.filter(
      (l) => !TERMINAL_LETTER_STATUSES.has(l.status),
    ).length;
    const unsettledFundsCount = funds.filter(
      (f) => !TERMINAL_FUND_STATUSES.has(f.status),
    ).length;
    const pendingLpjsCount = lpjs.filter(
      (l) => !TERMINAL_LPJ_STATUSES.has(l.status),
    ).length;
    const activeAssignmentsCount = activeAssignments.filter(
      (a) => a.status === "active",
    ).length;

    const totalBlockers =
      openProjectsCount +
      pendingLettersCount +
      unsettledFundsCount +
      pendingLpjsCount;
    const canArchive = cabinet.status === "active" && totalBlockers === 0;

    return apiOk({
      cabinet_id: cabinet.id,
      status: cabinet.status,
      open_projects_count: openProjectsCount,
      pending_letters_count: pendingLettersCount,
      unsettled_funds_count: unsettledFundsCount,
      pending_lpjs_count: pendingLpjsCount,
      active_assignments_count: activeAssignmentsCount,
      total_blockers: totalBlockers,
      canArchive,
    });
  } catch (error) {
    return apiError(error);
  }
}
