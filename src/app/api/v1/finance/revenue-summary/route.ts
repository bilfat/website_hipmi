import { ApiError, apiError, apiOk, requireAuth } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const auth = await requireAuth(request);
    if (!auth.perms.canAccessOrganization && !auth.perms.isSystemAdmin) {
      throw new ApiError(403, "Akses ringkasan pendapatan ditolak", "FORBIDDEN");
    }

    const admin = createSupabaseAdminClient();
    const [paidTicketsRes, paidMedpartRes, postedTxRes] = await Promise.all([
      admin
        .from("ticket_reservations")
        .select("total_amount, event_id")
        .eq("status", "paid"),
      admin
        .from("medpart_submissions")
        .select("price_snapshot, payment_status")
        .eq("payment_status", "payment_verified"),
      admin
        .from("finance_transactions")
        .select("type, amount, status")
        .eq("status", "posted"),
    ]);

    const ticketRevenue = (paidTicketsRes.data ?? []).reduce(
      (sum, r) => sum + Number((r as { total_amount?: number }).total_amount || 0),
      0,
    );
    const medpartRevenue = (paidMedpartRes.data ?? []).reduce(
      (sum, r) => sum + Number((r as { price_snapshot?: number }).price_snapshot || 0),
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
