import type { SupabaseClient } from "@supabase/supabase-js";
export { isReservationUnpaidExpired } from "@/lib/event-sales-window";

/**
 * Safely invokes the atomic `expire_stale_reservations` PostgreSQL RPC to release
 * held `quota_reserved` for expired unpaid reservations (> 5 min), and deletes any
 * already-expired proof-free unpaid reservations so stale rows never linger.
 */
export async function safePurgeExpiredTicketReservations(
  admin: SupabaseClient,
): Promise<number> {
  let rpcCount = 0;
  try {
    const rpc = (
      admin as unknown as {
        rpc?: (fn: string) => Promise<{ data?: unknown; error?: { message?: string } | null }>;
      }
    ).rpc;
    if (typeof rpc === "function") {
      const { data, error } = await rpc.call(admin, "expire_stale_reservations");
      if (error) {
        console.warn("safe_purge_expired_ticket_reservations_failed", error.message);
      } else if (typeof data === "number") {
        rpcCount = data;
      }
    }

    if (typeof (admin as unknown as { from?: unknown }).from === "function") {
      const { data: expiredRows, error: fetchErr } = await admin
        .from("ticket_reservations")
        .select("id")
        .is("proof_object_key", null)
        .in("payment_status", ["unpaid", "expired"])
        .or("registration_status.eq.expired,payment_status.eq.expired")
        .limit(100);

      if (!fetchErr && Array.isArray(expiredRows) && expiredRows.length > 0) {
        const candidateIds = expiredRows
          .map((r) => (typeof (r as { id?: unknown }).id === "string" ? (r as { id: string }).id : ""))
          .filter(Boolean);

        if (candidateIds.length > 0) {
          const { data: issuedRows } = await admin
            .from("issued_tickets")
            .select("reservation_id")
            .in("reservation_id", candidateIds);
          const issuedSet = new Set(
            (Array.isArray(issuedRows) ? issuedRows : [])
              .map((r) => (r as { reservation_id?: unknown }).reservation_id)
              .filter((id): id is string => typeof id === "string"),
          );
          const deletableIds = candidateIds.filter((id) => !issuedSet.has(id));
          if (deletableIds.length > 0) {
            const { error: delErr } = await admin
              .from("ticket_reservations")
              .delete()
              .in("id", deletableIds)
              .is("proof_object_key", null)
              .in("payment_status", ["unpaid", "expired"])
              .or("registration_status.eq.expired,payment_status.eq.expired");
            if (!delErr) {
              return Math.max(rpcCount, deletableIds.length);
            }
          }
        }
      }
    }

    return rpcCount;
  } catch (err) {
    console.warn(
      "safe_purge_expired_ticket_reservations_error",
      err instanceof Error ? err.message : "unknown",
    );
    return rpcCount;
  }
}
