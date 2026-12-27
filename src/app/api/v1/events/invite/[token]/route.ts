import { NextRequest } from "next/server";
import { ApiError, apiError, apiOk } from "@/lib/server/http";
import { enforcePublicRateLimit } from "@/lib/server/rate-limit";
import { resolvePublicAssetUrl } from "@/lib/server/r2";
import { createSupabaseAdminClient } from "@/lib/server/supabase";
import { sanitizePublicTicketType } from "@/lib/event-sales-window";

export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ token: string }> },
) {
  try {
    await enforcePublicRateLimit(request, "event-invite-read", 60, 60);
    const { token } = await context.params;
    const cleanToken = (token || "").trim();
    if (!cleanToken || cleanToken.length < 4 || cleanToken.length > 80) {
      throw new ApiError(400, "Token undangan tidak valid", "INVALID_INVITE_TOKEN");
    }

    const admin = createSupabaseAdminClient();
    const { data, error } = await admin
      .from("events")
      .select("*, event_ticket_types(*)")
      .eq("invite_token", cleanToken)
      .in("status", ["published", "ongoing", "completed"])
      .maybeSingle();

    if (error || !data) {
      throw new ApiError(404, "Event undangan tidak ditemukan atau belum tayang", "EVENT_NOT_FOUND");
    }

    const row = data as Record<string, unknown>;
    const ticketTypes = Array.isArray(row.event_ticket_types)
      ? (row.event_ticket_types as Array<Record<string, unknown>>)
          .filter((type) => type.status !== "draft")
          .map((type) =>
            sanitizePublicTicketType({
              id: type.id,
              event_id: type.event_id,
              name: type.name,
              description: type.description,
              price: type.price,
              quota_total: type.quota_total,
              quota_reserved: type.quota_reserved,
              quota_sold: type.quota_sold,
              sales_start: type.sales_start,
              sales_end: type.sales_end,
              status: type.status,
            }),
          )
      : [];

    return apiOk({
      event: {
        id: row.id,
        cabinet_id: row.cabinet_id,
        project_id: row.project_id,
        title: row.title,
        description: row.description,
        organizer_unit: row.organizer_unit,
        category: row.category,
        schedule_start: row.schedule_start,
        schedule_end: row.schedule_end,
        location: row.location,
        public_terms: row.public_terms,
        benefits: Array.isArray(row.benefits) ? row.benefits : [],
        whatsapp_group_url: row.whatsapp_group_url ?? null,
        visibility: row.visibility,
        ticket_visibility: row.ticket_visibility ?? "private",
        status: row.status,
        has_certificate: Boolean(row.has_certificate),
        poster_url: resolvePublicAssetUrl(row.poster_key as string | null) ?? "",
        qris_image_url:
          resolvePublicAssetUrl(row.qris_image_key as string | null) ?? null,
        event_ticket_types: ticketTypes,
      },
    });
  } catch (error) {
    return apiError(error);
  }
}
