import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Require an object key to be attached to a record visible under the caller's
 * Supabase RLS policies before granting a private R2 download URL.
 */
export async function hasScopedPrivateObjectReference(
  db: SupabaseClient,
  objectKey: string,
): Promise<boolean> {
  const prefix = objectKey.split("/", 1)[0];
  const references: Record<string, Array<{ table: string; column: string }>> = {
    tickets: [{ table: "ticket_reservations", column: "proof_object_key" }],
    medpart: [
      { table: "medpart_submissions", column: "payment_proof_key" },
      { table: "medpart_submissions", column: "poster_object_key" },
    ],
    correspondence: [{ table: "correspondence_requests", column: "document_key" }],
    finance: [
      { table: "fund_requests", column: "proposal_key" },
      { table: "fund_disbursement_tranches", column: "proof_object_key" },
      { table: "finance_transactions", column: "proof_object_key" },
    ],
    documents: [{ table: "document_versions", column: "file_object_key" }],
    lpj: [{ table: "lpj_reports", column: "attachment_key" }],
    dues: [
      { table: "cabinet_dues_payments", column: "proof_object_key" },
      { table: "finance_transactions", column: "proof_object_key" },
    ],
  };

  const candidates = references[prefix] ?? [];
  for (const { table, column } of candidates) {
    const { data, error } = await db
      .from(table)
      .select("id")
      .eq(column, objectKey)
      .limit(1)
      .maybeSingle();
    if (error) return false;
    if (data) return true;
  }
  return false;
}
