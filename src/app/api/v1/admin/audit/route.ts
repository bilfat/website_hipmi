import { NextResponse } from "next/server";
import {
  escapeCsvCell,
  throwMappedDbError,
} from "@/lib/server/admin-domain";
import { ApiError, apiError, apiOk, requireAuth } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

interface AuditRow {
  id: string;
  actor_id: string | null;
  actor_name: string;
  action: string;
  resource_type: string;
  resource_id: string;
  before_state: unknown;
  after_state: unknown;
  created_at: string;
}

function serializeAuditState(value: unknown): string | undefined {
  if (value === null || value === undefined) return undefined;
  return typeof value === "string" ? value : JSON.stringify(value);
}

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canViewAuditLogs) {
      throw new ApiError(
        403,
        "FORBIDDEN: Hanya Admin Sistem yang berhak mengakses log audit",
        "FORBIDDEN",
      );
    }

    const { searchParams } = new URL(request.url);
    const actionFilter = searchParams.get("action")?.trim() ?? "";
    const resourceTypeFilter =
      searchParams.get("resource_type")?.trim() ?? "";
    const queryFilter = searchParams.get("q")?.trim().toLowerCase() ?? "";
    const format = searchParams.get("format")?.trim().toLowerCase() ?? "json";
    const rawLimit = Number(searchParams.get("limit") ?? "200");
    const limit =
      Number.isFinite(rawLimit) && rawLimit > 0
        ? Math.min(1000, Math.floor(rawLimit))
        : 200;

    const admin = createSupabaseAdminClient();
    let query = admin
      .from("audit_logs")
      .select(
        "id, actor_id, actor_name, action, resource_type, resource_id, before_state, after_state, created_at",
      )
      .order("created_at", { ascending: false })
      .limit(limit);

    if (actionFilter) {
      query = query.eq("action", actionFilter);
    }
    if (resourceTypeFilter) {
      query = query.eq("resource_type", resourceTypeFilter);
    }

    const { data, error } = await query;
    if (error) {
      throwMappedDbError(error, {
        defaultMessage: "Gagal memuat catatan audit sistem",
      });
    }

    const mapped = ((data ?? []) as AuditRow[])
      .map((row) => ({
        id: row.id,
        actor_id: row.actor_id ?? "",
        actor_name: row.actor_name,
        action: row.action,
        resource_type: row.resource_type,
        resource_id: row.resource_id,
        before_state: serializeAuditState(row.before_state),
        after_state: serializeAuditState(row.after_state),
        timestamp: row.created_at,
        created_at: row.created_at,
      }))
      .filter((item) => {
        if (!queryFilter) return true;
        return (
          item.actor_name.toLowerCase().includes(queryFilter) ||
          item.action.toLowerCase().includes(queryFilter) ||
          item.resource_type.toLowerCase().includes(queryFilter) ||
          item.resource_id.toLowerCase().includes(queryFilter) ||
          (item.before_state ?? "").toLowerCase().includes(queryFilter) ||
          (item.after_state ?? "").toLowerCase().includes(queryFilter)
        );
      });

    if (format === "csv") {
      const headers = [
        "ID Audit",
        "Waktu",
        "ID Aktor",
        "Nama Aktor",
        "Tindakan",
        "Tipe Entitas",
        "ID Entitas",
        "Kondisi Sebelum",
        "Kondisi Sesudah",
      ];

      const lines = [
        headers.map((h) => escapeCsvCell(h)).join(","),
        ...mapped.map((log) =>
          [
            escapeCsvCell(log.id),
            escapeCsvCell(log.timestamp),
            escapeCsvCell(log.actor_id),
            escapeCsvCell(log.actor_name),
            escapeCsvCell(log.action),
            escapeCsvCell(log.resource_type),
            escapeCsvCell(log.resource_id),
            escapeCsvCell(log.before_state ?? ""),
            escapeCsvCell(log.after_state ?? ""),
          ].join(","),
        ),
      ];

      const csvBody = `\uFEFF${lines.join("\n")}`;
      const dateSlug = new Date().toISOString().slice(0, 10);

      return new NextResponse(csvBody, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="audit-logs-${dateSlug}.csv"`,
          "Cache-Control": "private, no-store",
        },
      });
    }

    return apiOk({
      logs: mapped,
      total: mapped.length,
    });
  } catch (error) {
    return apiError(error);
  }
}
