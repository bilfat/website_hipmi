import { ApiError, apiError, apiOk, requireAuth } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (
      !auth.perms.isBendum &&
      !auth.perms.isTopManagement &&
      !auth.perms.isSekum &&
      !auth.perms.isSystemAdmin
    ) {
      throw new ApiError(403, "Akses ringkasan pendapatan ditolak", "FORBIDDEN");
    }
    if (!auth.perms.activeCabinetId) throw new ApiError(403, "Kabinet aktif tidak ditemukan", "FORBIDDEN");

    const admin = createSupabaseAdminClient();
    const { data: events, error: eventsError } = await admin.from("events")
      .select("id").eq("cabinet_id", auth.perms.activeCabinetId);
    if (eventsError) throw new ApiError(502, "Gagal memuat event pendapatan", "REVENUE_QUERY_FAILED");
    const eventIds = (events ?? []).map((event) => event.id);
    const [paidTicketsRes, paidMedpartRes, postedTxRes] = await Promise.all([
      eventIds.length === 0 ? Promise.resolve({ data: [], error: null }) : admin
        .from("ticket_reservations")
        .select("amount, event_id")
        .in("event_id", eventIds)
        .eq("payment_status", "paid"),
      admin
        .from("medpart_submissions")
        .select("amount, status, package_type")
        .eq("package_type", "Berbayar")
        .in("status", ["payment_verified", "approved", "published"]),
      admin
        .from("finance_transactions")
        .select("type, amount, status")
        .eq("cabinet_id", auth.perms.activeCabinetId)
        .eq("status", "posted"),
    ]);
    if (paidTicketsRes.error || paidMedpartRes.error || postedTxRes.error) {
      throw new ApiError(502, "Gagal menghitung pendapatan", "REVENUE_QUERY_FAILED");
    }

    const ticketRevenue = (paidTicketsRes.data ?? []).reduce(
      (sum, r) => sum + Number((r as { amount?: number }).amount || 0),
      0,
    );
    const medpartRevenue = (paidMedpartRes.data ?? []).reduce(
      (sum, r) => sum + Number((r as { amount?: number }).amount || 0),
      0,
    );

    const txs = (postedTxRes.data ?? []) as Array<{ type: string; amount: number }>;
    const cashIncome = txs
      .filter((t) => t.type === "income")
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);
    const cashExpense = txs
      .filter((t) => t.type === "expense")
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);

    return apiOk({
      ticket_revenue_aggregate: ticketRevenue,
      medpart_revenue_aggregate: medpartRevenue,
      posted_cash_income: cashIncome,
      posted_cash_expense: cashExpense,
      cash_balance: cashIncome - cashExpense,
    });
  } catch (error) {
    return apiError(error);
  }
}
