import { randomBytes } from "node:crypto";
import { z } from "zod";
import {
  canReadCadreDirectory,
  escapeLikePattern,
  nullableTrimmed,
  optionalNullableId,
  requireCadreVerifier,
  resolveActorName,
  resolveOrGenerateUniqueMemberId,
  throwMappedDbError,
} from "@/lib/server/admin-domain";
import {
  fetchMappedUserProfile,
  mapProfileRowToUser,
  PROFILE_SELECT_COLUMNS,
  type RawProfileRow,
} from "@/lib/server/bootstrap";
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
  recordAuditLog,
} from "@/lib/server/logging";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import type { BaseRole, CadreStatus } from "@/types/domain";

export const dynamic = "force-dynamic";

const VALID_CADRE_STATUSES = new Set<CadreStatus>([
  "not_verified",
  "candidate",
  "pending_verification",
  "verified",
  "rejected",
]);

const createCadreSchema = z
  .object({
    name: z.string().trim().min(2, "Nama minimal 2 karakter").max(150),
    email: z
      .string()
      .trim()
      .toLowerCase()
      .pipe(z.email("Format email tidak valid")),
    nim: z.string().trim().min(3, "NIM minimal 3 karakter").max(40),
    phone: nullableTrimmed(30).optional(),
    faculty_id: optionalNullableId,
    study_program_id: optionalNullableId,
    study_program: nullableTrimmed(150).optional(),
    batch_year: nullableTrimmed(16).optional(),
    cadre_status: z
      .enum([
        "not_verified",
        "candidate",
        "pending_verification",
        "verified",
        "rejected",
      ])
      .optional()
      .default("verified"),
    cadre_level: z.coerce.number().int().min(1).max(3).nullable().optional(),
    member_id: nullableTrimmed(80).optional(),
  })
  .strict();

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!canReadCadreDirectory(auth.perms)) {
      throw new ApiError(
        403,
        "FORBIDDEN: Anda tidak memiliki akses ke direktori kader organisasi",
        "FORBIDDEN",
      );
    }

    const { searchParams } = new URL(request.url);
    const statusParam = searchParams.get("status")?.trim() ?? "";
    const queryParam = searchParams.get("q")?.trim().toLowerCase() ?? "";

    if (statusParam && !VALID_CADRE_STATUSES.has(statusParam as CadreStatus)) {
      throw new ApiError(
        400,
        "Filter status kader tidak valid",
        "INVALID_CADRE_STATUS",
      );
    }
    const canReadPrivateProfiles = auth.perms.canManageCadres || auth.perms.isSystemAdmin;
    if (!canReadPrivateProfiles && statusParam && statusParam !== "verified") {
      throw new ApiError(403, "Status kader privat hanya untuk verifikator", "FORBIDDEN");
    }
    const effectiveStatus = canReadPrivateProfiles ? statusParam : "verified";

    const admin = createSupabaseAdminClient();
    const [profilesRes, facultiesRes, studyProgramsRes, assignmentsRes] =
      await Promise.all([
        effectiveStatus
          ? admin
              .from("profiles")
              .select(PROFILE_SELECT_COLUMNS)
              .eq("cadre_status", effectiveStatus)
              .order("name", { ascending: true })
          : admin
              .from("profiles")
              .select(PROFILE_SELECT_COLUMNS)
              .order("name", { ascending: true }),
        admin.from("faculties").select("id, name"),
        admin.from("study_programs").select("id, name"),
        auth.perms.activeCabinetId
          ? admin
              .from("cabinet_assignments")
              .select("user_id, base_role, status")
              .eq("cabinet_id", auth.perms.activeCabinetId)
              .eq("status", "active")
          : Promise.resolve({ data: [], error: null }),
      ]);

    if (profilesRes.error) {
      throwMappedDbError(profilesRes.error, {
        defaultMessage: "Gagal memuat direktori kader",
      });
    }

    const facultyNameMap = new Map<string, string>();
    for (const f of (facultiesRes.data ?? []) as Array<{
      id: string;
      name: string;
    }>) {
      facultyNameMap.set(f.id, f.name);
    }

    const studyProgramNameMap = new Map<string, string>();
    for (const sp of (studyProgramsRes.data ?? []) as Array<{
      id: string;
      name: string;
    }>) {
      studyProgramNameMap.set(sp.id, sp.name);
    }

    const rolesByUser = new Map<string, BaseRole[]>();
    for (const asg of (assignmentsRes.data ?? []) as Array<{
      user_id: string;
      base_role: BaseRole;
    }>) {
      const list = rolesByUser.get(asg.user_id) ?? [];
      list.push(asg.base_role);
      rolesByUser.set(asg.user_id, list);
    }

    const mapped = ((profilesRes.data ?? []) as RawProfileRow[])
      .map((row) =>
        mapProfileRowToUser(row, {
          activeRoles: rolesByUser.get(row.id) ?? [],
          facultyNameMap,
          studyProgramNameMap,
        }),
      )
      .map((user) => canReadPrivateProfiles ? user : {
        ...user,
        email: "",
        phone: "",
        account_status: "active" as const,
        is_system_admin: false,
        notif_in_app: false,
        notif_email: false,
        notif_event: false,
        two_factor_enabled: false,
      })
      .filter((u) => {
        if (!queryParam) return true;
        return (
          u.name.toLowerCase().includes(queryParam) ||
          (u.nim ?? "").toLowerCase().includes(queryParam) ||
          (canReadPrivateProfiles && u.email.toLowerCase().includes(queryParam)) ||
          (u.member_id ?? "").toLowerCase().includes(queryParam) ||
          (u.study_program ?? "").toLowerCase().includes(queryParam)
        );
      });

    return apiOk({ cadres: mapped });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth(request);
    requireCadreVerifier(auth.perms);

    const rawBody = await parseJsonBody(request);
    const parsed = createCadreSchema.parse(rawBody);

    const admin = createSupabaseAdminClient();

    const [dupEmailRes, dupNimRes] = await Promise.all([
      admin
        .from("profiles")
        .select("id")
        .ilike("email", escapeLikePattern(parsed.email))
        .limit(1)
        .maybeSingle(),
      admin
        .from("profiles")
        .select("id")
        .ilike("nim", escapeLikePattern(parsed.nim))
        .limit(1)
        .maybeSingle(),
    ]);

    if (dupEmailRes.error) {
      throwMappedDbError(dupEmailRes.error, {
        defaultMessage: "Gagal memeriksa keunikan email",
      });
    }
    if (dupEmailRes.data) {
      throw new ApiError(
        409,
        "Email ini sudah terdaftar dalam sistem",
        "EMAIL_ALREADY_EXISTS",
      );
    }
    if (dupNimRes.error) {
      throwMappedDbError(dupNimRes.error, {
        defaultMessage: "Gagal memeriksa keunikan NIM",
      });
    }
    if (dupNimRes.data) {
      throw new ApiError(
        409,
        "NIM ini sudah terdaftar dalam sistem",
        "NIM_ALREADY_EXISTS",
      );
    }

    const tempPassword = `${randomBytes(16).toString("hex")}Aa1!`;
    const authAdmin = (
      admin as unknown as {
        auth?: {
          admin?: {
            createUser?: (args: Record<string, unknown>) => Promise<{
              data: { user: { id: string } | null };
              error: { message: string } | null;
            }>;
          };
        };
      }
    ).auth?.admin;

    if (typeof authAdmin?.createUser !== "function") {
      throw new ApiError(
        503,
        "Supabase Auth Admin client tidak tersedia untuk pembuatan akun kader",
        "AUTH_ADMIN_UNAVAILABLE",
      );
    }

    const { data: createdAuth, error: authErr } = await authAdmin.createUser({
      email: parsed.email,
      password: tempPassword,
      email_confirm: true,
      user_metadata: {
        name: parsed.name,
        nim: parsed.nim,
        ...(parsed.phone ? { phone: parsed.phone } : {}),
        ...(parsed.faculty_id ? { faculty_id: parsed.faculty_id } : {}),
        ...(parsed.study_program_id
          ? { study_program_id: parsed.study_program_id }
          : {}),
        ...(parsed.study_program
          ? { study_program: parsed.study_program }
          : {}),
        ...(parsed.batch_year ? { batch_year: parsed.batch_year } : {}),
      },
    });

    if (authErr || !createdAuth?.user) {
      if (
        authErr &&
        /already.*(registered|exists)|duplicate/i.test(authErr.message)
      ) {
        throw new ApiError(
          409,
          "Email ini sudah terdaftar dalam sistem",
          "EMAIL_ALREADY_EXISTS",
        );
      }
      throw new ApiError(
        400,
        authErr?.message || "Gagal membuat akun pengguna baru",
        "CREATE_USER_FAILED",
      );
    }

    const createdUserId = createdAuth.user.id;

    let resolvedMemberId: string | null = parsed.member_id ?? null;
    if (parsed.cadre_status === "verified" || resolvedMemberId) {
      resolvedMemberId = await resolveOrGenerateUniqueMemberId(admin, {
        userId: createdUserId,
        nim: parsed.nim,
        explicitMemberId: parsed.member_id,
      });
    }

    const resolvedCadreLevel =
      parsed.cadre_level !== undefined
        ? parsed.cadre_level
        : parsed.cadre_status === "verified"
          ? 1
          : null;

    const { error: updateErr } = await admin
      .from("profiles")
      .update({
        name: parsed.name,
        nim: parsed.nim,
        phone: parsed.phone ?? null,
        faculty_id: parsed.faculty_id ?? null,
        study_program_id: parsed.study_program_id ?? null,
        ...(parsed.study_program !== undefined
          ? { study_program: parsed.study_program }
          : {}),
        batch_year: parsed.batch_year ?? null,
        account_status: "active",
        cadre_status: parsed.cadre_status,
        cadre_level: resolvedCadreLevel,
        member_id: resolvedMemberId,
      })
      .eq("id", createdUserId);

    if (updateErr) {
      throwMappedDbError(updateErr, {
        defaultMessage: "Gagal menyimpan data kader pada profil",
        conflictMessage: "NIM atau nomor e-KTA sudah terdaftar",
      });
    }

    // Link existing cadre_registry record if matching NIM exists
    const { data: regMatch } = await admin
      .from("cadre_registry")
      .select("id")
      .ilike("nim", escapeLikePattern(parsed.nim))
      .limit(1)
      .maybeSingle();

    if (regMatch) {
      await admin
        .from("cadre_registry")
        .update({ matched_profile_id: createdUserId })
        .eq("id", (regMatch as { id: string }).id);
    }

    const cadre = await fetchMappedUserProfile(createdUserId);
    const actorName = await resolveActorName(admin, auth.userId, auth.email);

    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: "CREATE_CADRE",
      resourceType: "User",
      resourceId: createdUserId,
      beforeState: null,
      afterState: {
        id: createdUserId,
        name: parsed.name,
        nim: parsed.nim,
        cadre_status: parsed.cadre_status,
        cadre_level: resolvedCadreLevel,
        member_id: resolvedMemberId,
      },
    });

    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: "menambahkan data kader baru",
      target: `${parsed.name} (NIM: ${parsed.nim})`,
      module: "Database Kader",
    });

    if (parsed.cadre_status === "verified") {
      await createUserNotification({
        userId: createdUserId,
        category: "cadre",
        title: "Akun Kader Terdaftar & Terverifikasi",
        message: `Akun kader Anda telah didaftarkan dengan nomor e-KTA ${resolvedMemberId}.`,
        sourceRoute: "/personal/keanggotaan",
      });
    }

    return apiOk({ cadre }, 201);
  } catch (error) {
    return apiError(error);
  }
}
