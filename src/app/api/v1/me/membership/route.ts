import { fetchMappedUserProfile } from "@/lib/server/bootstrap";
import { ApiError, apiError, apiOk, requireAuth } from "@/lib/server/http";
import { resolvePublicAssetUrl } from "@/lib/server/r2";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    const admin = createSupabaseAdminClient();

    const [profile, activeCabRes, assignmentsRes, rosterRes] = await Promise.all([
      fetchMappedUserProfile(auth.userId),
      admin
        .from("cabinets")
        .select(
          "id, name, period_label, logo_key, philosophy, vision, mission, period_start, period_end, status",
        )
        .eq("status", "active")
        .maybeSingle(),
      admin
        .from("cabinet_assignments")
        .select(
          "id, user_id, cabinet_id, master_position_id, base_role, position_title, field_id, compartment_id, assigned_by, sk_number, status, started_at, ended_at",
        )
        .eq("user_id", auth.userId)
        .order("started_at", { ascending: false }),
      admin
        .from("project_roster")
        .select(
          "id, project_id, user_id, name, nim, role_title, access_level, is_cadre, status, joined_at, ended_at",
        )
        .eq("user_id", auth.userId)
        .order("joined_at", { ascending: false }),
    ]);

    if (!profile) {
      throw new ApiError(404, "Profil tidak ditemukan", "NOT_FOUND");
    }

    if (activeCabRes.error) {
      throw new Error(
        `Failed to load active cabinet: ${activeCabRes.error.message}`,
      );
    }
    if (assignmentsRes.error) {
      throw new Error(
        `Failed to load cabinet assignments: ${assignmentsRes.error.message}`,
      );
    }
    if (rosterRes.error) {
      throw new Error(
        `Failed to load project roster: ${rosterRes.error.message}`,
      );
    }

    const rawCab = activeCabRes.data as {
      id: string;
      name: string;
      period_label: string;
      logo_key: string | null;
      philosophy: string | null;
      vision: string | null;
      mission: unknown;
      period_start: string;
      period_end: string;
      status: "active" | "archived";
    } | null;

    const activeCabinet = rawCab
      ? {
          id: rawCab.id,
          name: rawCab.name,
          period: rawCab.period_label,
          period_label: rawCab.period_label,
          logo: resolvePublicAssetUrl(rawCab.logo_key) ?? "",
          logo_key: rawCab.logo_key ?? null,
          philosophy: rawCab.philosophy ?? "",
          vision: rawCab.vision ?? "",
          mission: Array.isArray(rawCab.mission)
            ? rawCab.mission.filter((m): m is string => typeof m === "string")
            : [],
          period_start: rawCab.period_start,
          period_end: rawCab.period_end,
          status: rawCab.status,
        }
      : null;

    return apiOk({
      profile,
      activeCabinet,
      cabinetAssignments: assignmentsRes.data ?? [],
      projectRoster: rosterRes.data ?? [],
    });
  } catch (error) {
    return apiError(error);
  }
}
