import { z } from "zod";
import {
  assertSafePublicObjectKey,
  isoDateSchema,
  mapCabinetRecord,
  nullableTrimmed,
  requireSystemAdmin,
  resolveActorName,
  throwMappedDbError,
  type CabinetDbRow,
} from "@/lib/server/admin-domain";
import {
  ApiError,
  apiError,
  apiOk,
  parseJsonBody,
  requireAuth,
} from "@/lib/server/http";
import { recordActivityLog, recordAuditLog } from "@/lib/server/logging";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

const mindmapItemSchema = z
  .object({
    id: z.string().trim().min(1).max(80),
    name: z.string().trim().min(1).max(150),
    category: z.string().trim().max(50).optional().default("left"),
    tag: z.string().trim().max(80).optional(),
    asset: z.string().trim().max(300).optional(),
    asset_key: z.string().trim().max(300).optional(),
    description: z.string().trim().max(1000).optional().default(""),
    fullPhilosophy: z.string().trim().max(2000).optional(),
  })
  .strict();

const createCabinetSchema = z
  .object({
    name: z.string().trim().min(2, "Nama kabinet minimal 2 karakter").max(150),
    period_label: z.string().trim().min(2).max(60).optional(),
    logo_key: nullableTrimmed(300).optional(),
    philosophy: z.string().trim().max(4000).optional().default(""),
    vision: z.string().trim().max(4000).optional().default(""),
    mission: z.array(z.string().trim().min(1).max(500)).optional().default([]),
    logo_mindmap_items: z.array(mindmapItemSchema).optional().default([]),
    period_start: isoDateSchema,
    period_end: isoDateSchema,
    status: z.enum(["active", "archived"]).optional().default("active"),
  })
  .strict();

export async function GET(request: Request) {
  try {
    await requireAuth(request);
    const admin = createSupabaseAdminClient();

    const { data, error } = await admin
      .from("cabinets")
      .select(
        "id, name, period_label, logo_key, philosophy, vision, mission, logo_mindmap_items, period_start, period_end, status, archived_at, created_at, updated_at",
      )
      .order("period_start", { ascending: false });

    if (error) {
      throwMappedDbError(error, {
        defaultMessage: "Gagal memuat daftar kabinet",
      });
    }

    const cabinets = ((data ?? []) as CabinetDbRow[]).map(mapCabinetRecord);
    return apiOk({ cabinets });
  } catch (error) {
    return apiError(error);
  }
}

export async function POST(request: Request) {
  try {
    const auth = await requireAuth(request);
    requireSystemAdmin(auth.perms);

    const rawBody = await parseJsonBody(request);
    const parsed = createCabinetSchema.parse(rawBody);

    if (parsed.period_end < parsed.period_start) {
      throw new ApiError(
        400,
        "Tanggal selesai periode tidak boleh lebih awal dari tanggal mulai",
        "INVALID_DATE_RANGE",
      );
    }

    const logoKey =
      parsed.logo_key !== undefined && parsed.logo_key !== null
        ? assertSafePublicObjectKey(parsed.logo_key, "logo_key")
        : null;

    const admin = createSupabaseAdminClient();

    if (parsed.status === "active") {
      const { data: existingActive, error: activeCheckError } = await admin
        .from("cabinets")
        .select("id")
        .eq("status", "active")
        .limit(1)
        .maybeSingle();

      if (activeCheckError) {
        throwMappedDbError(activeCheckError, {
          defaultMessage: "Gagal memeriksa status kabinet aktif",
        });
      }
      if (existingActive) {
        throw new ApiError(
          409,
          "Hanya boleh ada satu kabinet aktif pada satu waktu. Arsipkan kabinet aktif saat ini terlebih dahulu.",
          "ACTIVE_CABINET_EXISTS",
        );
      }
    }

    const periodLabel =
      parsed.period_label ??
      `${parsed.period_start.slice(0, 4)}/${parsed.period_end.slice(0, 4)}`;

    const { data: created, error: createError } = await admin
      .from("cabinets")
      .insert({
        name: parsed.name,
        period_label: periodLabel,
        logo_key: logoKey,
        philosophy: parsed.philosophy,
        vision: parsed.vision,
        mission: parsed.mission,
        logo_mindmap_items: parsed.logo_mindmap_items,
        period_start: parsed.period_start,
        period_end: parsed.period_end,
        status: parsed.status,
        archived_at:
          parsed.status === "archived" ? new Date().toISOString() : null,
      })
      .select(
        "id, name, period_label, logo_key, philosophy, vision, mission, logo_mindmap_items, period_start, period_end, status, archived_at, created_at, updated_at",
      )
      .single();

    if (createError || !created) {
      throwMappedDbError(createError, {
        defaultMessage: "Gagal membuat periode kabinet baru",
        conflictMessage: "Kabinet aktif sudah ada dalam sistem",
        conflictCode: "ACTIVE_CABINET_EXISTS",
      });
    }

    const cabinetRow = created as CabinetDbRow;

    const { error: policyError } = await admin
      .from("cabinet_policies")
      .upsert(
        {
          cabinet_id: cabinetRow.id,
          lpj_reviewer_scope: "both",
          ticket_reservation_ttl_sec: 180,
          updated_by: auth.userId,
        },
        { onConflict: "cabinet_id" },
      );

    if (policyError) {
      throwMappedDbError(policyError, {
        defaultMessage: "Kabinet dibuat tetapi gagal menginisialisasi kebijakan kabinet",
      });
    }

    const defaultPositions = [
      { title: "Ketua Umum", base_role: "ketum", level: "BPH", description: "Pimpinan tertinggi kabinet." },
      { title: "Wakil Ketua Umum", base_role: "waketum", level: "BPH", description: "Pendamping Ketua Umum." },
      { title: "Sekretaris Jenderal", base_role: "sekjen", level: "BPH", description: "Koordinator lintas bidang." },
      { title: "Sekretaris Umum", base_role: "sekum", level: "BPH", description: "Pengelola pusat persuratan, alur persetujuan & Ditmawa." },
      { title: "Wakil Sekretaris Umum", base_role: "sekum", level: "BPH", description: "Wakil Sekretaris Umum (hak akses setara Sekretaris Umum)." },
      { title: "Bendahara Umum", base_role: "bendum", level: "BPH", description: "Pengelola buku kas, review RAB, pencairan & rekonsiliasi." },
      { title: "Wakil Bendahara Umum", base_role: "bendum", level: "BPH", description: "Wakil Bendahara Umum (hak akses setara Bendahara Umum)." },
      { title: "Kepala Bidang", base_role: "kabid", level: "Bidang", description: "Pemantau kompartemen & program kerja di bawah Bidang." },
      { title: "Kepala Kompartemen", base_role: "kakom", level: "Kompartemen", description: "Pemilik unit kompartemen & proker." },
      { title: "Staff Kompartemen", base_role: "staff", level: "Staff", description: "Pelaksana operasional kompartemen." },
    ].map((pos) => ({ ...pos, cabinet_id: cabinetRow.id }));

    await admin
      .from("master_positions")
      .upsert(defaultPositions, { onConflict: "cabinet_id,title", ignoreDuplicates: true });

    const actorName = await resolveActorName(admin, auth.userId, auth.email);

    await recordAuditLog({
      actorId: auth.userId,
      actorName,
      action: "CREATE_CABINET",
      resourceType: "Cabinet",
      resourceId: cabinetRow.id,
      beforeState: null,
      afterState: cabinetRow,
    });

    await recordActivityLog({
      actorUserId: auth.userId,
      actorName,
      action: "menambahkan periode kabinet baru",
      target: cabinetRow.name,
      module: "Administrasi Kabinet",
    });

    return apiOk({ cabinet: mapCabinetRecord(cabinetRow) }, 201);
  } catch (error) {
    return apiError(error);
  }
}
