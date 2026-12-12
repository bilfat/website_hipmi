import {
  assertValidId,
  canReadCadreDirectory,
  escapeLikePattern,
  throwMappedDbError,
  type SupabaseLikeError,
} from "@/lib/server/admin-domain";
import { fetchMappedUserProfile } from "@/lib/server/bootstrap";
import { ApiError, apiError, apiOk, requireAuth } from "@/lib/server/http";
import { resolvePublicAssetUrl } from "@/lib/server/r2";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);
    const { id } = await context.params;
    assertValidId(id, "Cadre ID");

    if (auth.userId !== id && !canReadCadreDirectory(auth.perms)) {
      throw new ApiError(
        403,
        "FORBIDDEN: Anda tidak memiliki akses ke rekam jejak kader ini",
        "FORBIDDEN",
      );
    }

    const profile = await fetchMappedUserProfile(id);
    if (!profile) {
      throw new ApiError(404, "Kader tidak ditemukan", "USER_NOT_FOUND");
    }

    const admin = createSupabaseAdminClient();
    const isSelf = auth.userId === id;
    const hideTicketsForBendum = auth.perms.isBendum && !isSelf;

    const [
      assignmentsRes,
      cabinetsRes,
      rosterByUserRes,
      rosterByNimRes,
      pmRes,
      ticketsByNimRes,
      ticketsByEmailRes,
      businessesRes,
      achCadresRes,
      corrRes,
      fundsRes,
      activityRes,
    ] = await Promise.all([
      admin
        .from("cabinet_assignments")
        .select(
          "id, user_id, cabinet_id, master_position_id, base_role, position_title, field_id, compartment_id, sk_number, status, started_at, ended_at",
        )
        .eq("user_id", id)
        .order("started_at", { ascending: false }),
      admin.from("cabinets").select("id, name, period_label, status"),
      admin
        .from("project_roster")
        .select(
          "id, project_id, user_id, name, nim, role_title, access_level, is_cadre, status, joined_at, ended_at",
        )
        .eq("user_id", id),
      profile.nim
        ? admin
            .from("project_roster")
            .select(
              "id, project_id, user_id, name, nim, role_title, access_level, is_cadre, status, joined_at, ended_at",
            )
            .ilike("nim", escapeLikePattern(profile.nim))
        : Promise.resolve({ data: [], error: null }),
      admin
        .from("project_managers")
        .select("id, project_id, user_id, status, assigned_at, ended_at")
        .eq("user_id", id),
      !hideTicketsForBendum && profile.nim
        ? admin
            .from("issued_tickets")
            .select(
              "id, reservation_id, event_id, ticket_type_id, ticket_token, participant_name, participant_nim, participant_email, certificate_number, issued_at, is_checked_in, checked_in_at",
            )
            .ilike("participant_nim", escapeLikePattern(profile.nim))
        : Promise.resolve({ data: [], error: null }),
      !hideTicketsForBendum && profile.email
        ? admin
            .from("issued_tickets")
            .select(
              "id, reservation_id, event_id, ticket_type_id, ticket_token, participant_name, participant_nim, participant_email, certificate_number, issued_at, is_checked_in, checked_in_at",
            )
            .ilike("participant_email", escapeLikePattern(profile.email))
        : Promise.resolve({ data: [], error: null }),
      admin
        .from("cadre_businesses")
        .select(
          "id, owner_user_id, name, category, description, image_key, review_status, publication_status, created_at",
        )
        .eq("owner_user_id", id),
      admin
        .from("achievement_cadres")
        .select("achievement_id, cadre_name_snapshot")
        .eq("profile_id", id),
      admin
        .from("correspondence_requests")
        .select("id, status")
        .eq("submitter_user_id", id),
      admin
        .from("fund_requests")
        .select("id, status")
        .eq("submitter_user_id", id),
      admin
        .from("activity_logs")
        .select("id, actor_user_id, actor_name, action, target, module, created_at")
        .eq("actor_user_id", id)
        .order("created_at", { ascending: false })
        .limit(50),
    ]);

    const queryChecks: Array<[{ error: SupabaseLikeError | null }, string]> = [
      [assignmentsRes, "Gagal memuat riwayat penugasan kader"],
      [cabinetsRes, "Gagal memuat daftar kabinet"],
      [rosterByUserRes, "Gagal memuat keikutsertaan proker kader"],
      [rosterByNimRes, "Gagal memuat keikutsertaan proker berdasarkan NIM"],
      [pmRes, "Gagal memuat riwayat pengelola proker"],
      [ticketsByNimRes, "Gagal memuat riwayat tiket berdasarkan NIM"],
      [ticketsByEmailRes, "Gagal memuat riwayat tiket berdasarkan email"],
      [businessesRes, "Gagal memuat daftar bisnis kader"],
      [achCadresRes, "Gagal memuat daftar prestasi kader"],
      [corrRes, "Gagal memuat ringkasan persuratan kader"],
      [fundsRes, "Gagal memuat ringkasan pengajuan dana kader"],
      [activityRes, "Gagal memuat riwayat aktivitas kader"],
    ];

    for (const [result, defaultMessage] of queryChecks) {
      if (result.error) {
        throwMappedDbError(result.error, { defaultMessage });
      }
    }

    const cabinetMap = new Map<
      string,
      { id: string; name: string; period_label: string; status: string }
    >();
    for (const cab of (cabinetsRes.data ?? []) as Array<{
      id: string;
      name: string;
      period_label: string;
      status: string;
    }>) {
      cabinetMap.set(cab.id, cab);
    }

    const cabinetAssignments = (
      (assignmentsRes.data ?? []) as Array<Record<string, unknown>>
    ).map((asg) => {
      const cab = cabinetMap.get(String(asg.cabinet_id));
      return {
        ...asg,
        cabinet_name: cab?.name ?? null,
        cabinet_period_label: cab?.period_label ?? null,
      };
    });

    const rosterById = new Map<string, Record<string, unknown>>();
    for (const row of [
      ...((rosterByUserRes.data ?? []) as Array<Record<string, unknown>>),
      ...((rosterByNimRes.data ?? []) as Array<Record<string, unknown>>),
    ]) {
      rosterById.set(String(row.id), row);
    }
    const projectRoster = Array.from(rosterById.values());

    const ticketById = new Map<string, Record<string, unknown>>();
    for (const tkt of [
      ...((ticketsByNimRes.data ?? []) as Array<Record<string, unknown>>),
      ...((ticketsByEmailRes.data ?? []) as Array<Record<string, unknown>>),
    ]) {
      ticketById.set(String(tkt.id), tkt);
    }
    const issuedTickets = Array.from(ticketById.values());

    const canSeeAllBusinesses =
      isSelf || auth.perms.canManageBusinesses || auth.perms.isTopManagement;
    const cadreBusinesses = (
      (businessesRes.data ?? []) as Array<{
        id: string;
        owner_user_id: string;
        name: string;
        category: string;
        description: string | null;
        image_key: string | null;
        review_status: string;
        publication_status: string;
        created_at: string;
      }>
    )
      .filter(
        (b) =>
          canSeeAllBusinesses ||
          (b.review_status === "approved" &&
            b.publication_status === "published"),
      )
      .map((b) => ({
        id: b.id,
        owner_user_id: b.owner_user_id,
        name: b.name,
        category: b.category,
        description: b.description ?? "",
        image_url: resolvePublicAssetUrl(b.image_key) ?? "",
        review_status: b.review_status,
        publication_status: b.publication_status,
        created_at: b.created_at,
      }));

    const achIds = Array.from(
      new Set(
        ((achCadresRes.data ?? []) as Array<{ achievement_id: string }>).map(
          (a) => a.achievement_id,
        ),
      ),
    );
    let achievements: Array<Record<string, unknown>> = [];
    if (achIds.length > 0) {
      const { data: achRows, error: achErr } = await admin
        .from("achievements")
        .select(
          "id, title, category, level, year, medal_title, organizer, status, published_at, documentation_key",
        )
        .in("id", achIds);

      if (achErr) {
        throwMappedDbError(achErr, {
          defaultMessage: "Gagal memuat detail prestasi kader",
        });
      }

      const canSeeAllAch =
        isSelf ||
        auth.perms.canManageAchievements ||
        auth.perms.canManageCadres ||
        auth.perms.isTopManagement;
      achievements = ((achRows ?? []) as Array<Record<string, unknown>>)
        .filter((a) => canSeeAllAch || a.status === "published")
        .map((a) => ({
          ...a,
          documentation_url:
            resolvePublicAssetUrl(a.documentation_key as string | null) ?? "",
        }));
    }

    const corrRows = (corrRes.data ?? []) as Array<{
      id: string;
      status: string;
    }>;
    const fundRows = (fundsRes.data ?? []) as Array<{
      id: string;
      status: string;
    }>;
    const activities = (activityRes.data ?? []) as Array<
      Record<string, unknown>
    >;

    return apiOk({
      profile,
      cabinet_assignments: cabinetAssignments,
      project_roster: projectRoster,
      project_managers: pmRes.data ?? [],
      issued_tickets: issuedTickets,
      attendance_summary: {
        total_tickets: hideTicketsForBendum ? 0 : issuedTickets.length,
        checked_in_count: hideTicketsForBendum
          ? 0
          : issuedTickets.filter((t) => Boolean(t.is_checked_in)).length,
      },
      cadre_businesses: cadreBusinesses,
      achievements,
      summary: {
        correspondence_submitted_count: corrRows.length,
        fund_requests_submitted_count: fundRows.length,
        activity_logs: activities,
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
