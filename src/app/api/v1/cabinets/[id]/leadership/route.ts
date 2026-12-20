import { z } from "zod";
import {
  assertCabinetActive,
  assertSafePublicObjectKey,
  emptyStringToNull,
  fetchCabinetOrThrow,
  mapLeadershipRecord,
  nullableTrimmed,
  optionalNullableId,
  resolveActorName,
  safeHttpUrlSchema,
  throwMappedDbError,
  type LeadershipDbRow,
} from "@/lib/server/admin-domain";
import {
  ApiError,
  apiError,
  apiOk,
  parseJsonBody,
  requireAuth,
} from "@/lib/server/http";
import { recordActivityLog, recordAuditLog } from "@/lib/server/logging";
import {
  hydrateLeadershipRecords,
  resolveLinkedLeadershipUserId,
  syncProfileFromLeadershipUpdate,
} from "@/lib/server/leadership-sync";
import { cleanupReplacedR2Object } from "@/lib/server/r2";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const LEADERSHIP_SELECT =
  "id, cabinet_id, profile_id, leader_role, display_name, role_title, sub_role, tag, faculty_name, study_program_name, photo_key, is_full_body_photo, quote, duties, achievements, official_email, linkedin_url, updated_by, created_at, updated_at";

const upsertLeadershipSchema = z
  .object({
    leader_role: z.enum(["ketum", "waketum"]),
    display_name: z.string().trim().min(1, "Nama pimpinan wajib diisi").max(150),
    role_title: z.string().trim().min(1, "Judul jabatan wajib diisi").max(150),
    sub_role: z.string().trim().max(150).optional().default(""),
    tag: z.string().trim().max(80).optional().default(""),
    faculty_name: z.string().trim().max(150).optional().default(""),
    study_program_name: z.string().trim().max(150).optional().default(""),
    photo_key: nullableTrimmed(300).optional(),
    is_full_body_photo: z.boolean().optional().default(false),
    quote: z.string().trim().max(1500).optional().default(""),
    duties: z.array(z.string().trim().min(1).max(500)).optional().default([]),
    achievements: z
      .array(z.string().trim().min(1).max(500))
      .optional()
      .default([]),
    official_email: z
      .preprocess(
        emptyStringToNull,
        z.string().trim().toLowerCase().pipe(z.email("Format email tidak valid")).nullable(),
      )
      .optional(),
    instagram_url: safeHttpUrlSchema.optional(),
    linkedin_url: safeHttpUrlSchema.optional(),
    profile_id: optionalNullableId,
  })
  .strict();

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    await requireAuth(request);
    const { id } = await context.params;
    const admin = createSupabaseAdminClient();

    await fetchCabinetOrThrow(admin, id);

    const { data, error } = await admin
      .from("cabinet_leadership_profiles")
      .select(LEADERSHIP_SELECT)
      .eq("cabinet_id", id);

    if (error) {
      throwMappedDbError(error, {
        defaultMessage: "Gagal memuat profil pimpinan kabinet",
      });
    }

    const profiles = await hydrateLeadershipRecords(
      admin,
      id,
      (data ?? []) as LeadershipDbRow[],
    );
    const ketum = profiles.find((p) => p.leader_role === "ketum") ?? null;
    const waketum = profiles.find((p) => p.leader_role === "waketum") ?? null;

    return apiOk({
      cabinet_id: id,
      ketum,
      waketum,
      profiles,
    });
  } catch (error) {
    return apiError(error);
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  try {
    const auth = await requireAuth(request);

    const { id } = await context.params;
    const rawBody = await parseJsonBody(request);
    const parsed = upsertLeadershipSchema.parse(rawBody);

    const admin = createSupabaseAdminClient();
    const cabinet = await assertCabinetActive(admin, id);

    const { data: beforeRow, error: beforeErr } = await admin
      .from("cabinet_leadership_profiles")
      .select(LEADERSHIP_SELECT)
      .eq("cabinet_id", cabinet.id)
      .eq("leader_role", parsed.leader_role)
      .maybeSingle();

    if (beforeErr) {
      throwMappedDbError(beforeErr, {
        defaultMessage: "Gagal memuat profil pimpinan sebelumnya",
      });
    }

    const existingRow = beforeRow as LeadershipDbRow | null;
    const holdsTargetRole = (auth.perms.activeAssignments ?? []).some(
      (a) => a.cabinet_id === cabinet.id && a.base_role === parsed.leader_role,
    );

    if (!auth.perms.isSystemAdmin && !holdsTargetRole) {
      throw new ApiError(
        403,
        "Anda hanya dapat memperbarui profil publik sesuai jabatan pimpinan aktif Anda (atau melalui Admin Sistem).",
        "FORBIDDEN",
      );
    }

    const photoKey =
      parsed.photo_key !== undefined && parsed.photo_key !== null
        ? assertSafePublicObjectKey(parsed.photo_key, "photo_key")
        : null;

    if (parsed.profile_id) {
      const { data: profileRow, error: profileErr } = await admin
        .from("profiles")
        .select("id")
        .eq("id", parsed.profile_id)
        .maybeSingle();

      if (profileErr) {
        throwMappedDbError(profileErr, {
          defaultMessage: "Gagal memverifikasi profil tautan pimpinan",
          treatInvalidUuidAsNotFound: true,
          notFoundMessage: "Profil akun tertaut tidak ditemukan",
        });
      }
      if (!profileRow) {
        throw new ApiError(
          404,
          "Profil akun tertaut tidak ditemukan",
          "PROFILE_NOT_FOUND",
        );
      }
    }

    const socialUrl =
      parsed.instagram_url !== undefined
        ? parsed.instagram_url
        : parsed.linkedin_url;

    const explicitOrExistingProfileId = auth.perms.isSystemAdmin
      ? (parsed.profile_id ?? existingRow?.profile_id ?? null)
      : (existingRow?.profile_id ?? auth.userId);
    const resolvedProfileId = await resolveLinkedLeadershipUserId(
      admin,
      cabinet.id,
      parsed.leader_role,
      explicitOrExistingProfileId,
    );

    const { data: savedRow, error: upsertErr } = await admin
      .from("cabinet_leadership_profiles")
      .upsert(
        {
          cabinet_id: cabinet.id,
          profile_id: resolvedProfileId,
          leader_role: parsed.leader_role,
          display_name: parsed.display_name,
          role_title: parsed.role_title,
          sub_role: parsed.sub_role,
          tag: parsed.tag,
          faculty_name: parsed.faculty_name,
          study_program_name: parsed.study_program_name,
          photo_key: photoKey,
          is_full_body_photo: parsed.is_full_body_photo,
          quote: parsed.quote,
          duties: parsed.duties,
          achievements: parsed.achievements,
          official_email: parsed.official_email ?? null,
          linkedin_url: socialUrl ?? null,
          updated_by: auth.userId,
        },
        { onConflict: "cabinet_id,leader_role" },
      )
      .select(LEADERSHIP_SELECT)
      .single();

    if (upsertErr || !savedRow) {
      throwMappedDbError(upsertErr, {
        defaultMessage: "Gagal menyimpan profil pimpinan kabinet",
      });
    }

    const saved = savedRow as LeadershipDbRow;
    if (resolvedProfileId) {
      await syncProfileFromLeadershipUpdate(admin, {
        profileId: resolvedProfileId,
        displayName: parsed.display_name,
        facultyName: parsed.faculty_name,
        studyProgramName: parsed.study_program_name,
        photoKey,
      });
    }

    const prevPhotoKey = beforeRow?.photo_key ?? null;
    if (prevPhotoKey && prevPhotoKey !== photoKey) {
      const { data: stillUsedProfile } = await admin
        .from("profiles")
        .select("id")
        .eq("avatar_key", prevPhotoKey)
        .limit(1);
      if (!stillUsedProfile || stillUsedProfile.length === 0) {
        await cleanupReplacedR2Object({
          bucketType: "public",
          oldKey: prevPhotoKey,
          newKey: photoKey,
        });
      }
    }
    const actorName = await resolveActorName(admin, auth.userId, auth.email);

    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: "UPSERT_CABINET_LEADERSHIP",
      resourceType: "CabinetLeadershipProfile",
      resourceId: `${cabinet.id}:${parsed.leader_role}`,
      beforeState: beforeRow ?? null,
      afterState: saved,
    });

    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: `memperbarui profil ${parsed.leader_role.toUpperCase()} kabinet`,
      target: `${parsed.display_name} (${cabinet.name})`,
      module: "Administrasi Kabinet",
    });

    return apiOk({ profile: mapLeadershipRecord(saved) });
  } catch (error) {
    return apiError(error);
  }
}
