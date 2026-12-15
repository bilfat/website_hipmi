import { ApiError, apiError, apiOk, requireAuth } from "@/lib/server/http";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export const dynamic = "force-dynamic";

export type AuditUnitType = "proker" | "kompartemen" | "bidang" | "kabinet";

export interface EventAuditItem {
  event_id: string;
  event_title: string;
  category: "gratis" | "berbayar";
  ticket_name: string;
  ticket_price: number;
  sold_count: number;
  online_sold: number;
  walkin_sold: number;
  total_revenue: number;
}

export interface MedpartAuditPackageSummary {
  package_id: string | null;
  package_name: string;
  unit_price: number;
  approved_count: number;
  subtotal_revenue: number;
}

export interface MedpartAuditItem {
  id: string;
  tracking_code: string;
  applicant_name: string;
  event_name: string;
  organization: string;
  package_name: string;
  amount: number;
  requested_publish_date: string;
  payment_proof_key: string | null;
  payment_status: string;
  document_status: string;
  status: string;
  created_at: string;
}

export interface EventAuditLevelTotals {
  proker: { units: number; events: number; sold: number; revenue: number };
  kompartemen: { units: number; events: number; sold: number; revenue: number };
  bidang: { units: number; events: number; sold: number; revenue: number };
  kabinet: { units: number; events: number; sold: number; revenue: number };
}

export interface EventAuditGroup {
  unit_key: string;
  unit_type: AuditUnitType;
  unit_id: string;
  unit_name: string;
  parent_label: string | null;
  events: EventAuditItem[];
  subtotal_sold: number;
  subtotal_revenue: number;
}

interface RawEventAuditRow {
  id: string;
  title: string;
  category: "gratis" | "berbayar";
  organizer_unit?: string | null;
  project_id?: string | null;
  compartment_id?: string | null;
  field_id?: string | null;
  projects?:
    | { id: string; name: string; field_id?: string | null; compartment_id?: string | null }
    | Array<{ id: string; name: string; field_id?: string | null; compartment_id?: string | null }>
    | null;
  compartments?:
    | { id: string; name: string }
    | Array<{ id: string; name: string }>
    | null;
  fields?:
    | { id: string; name: string }
    | Array<{ id: string; name: string }>
    | null;
  event_ticket_types?: Array<{
    id: string;
    name: string;
    price: number;
    quota_sold: number;
    quota_total: number;
  }> | null;
}

function unwrapSingle<T>(val: T | T[] | null | undefined): T | null {
  if (Array.isArray(val)) return val[0] ?? null;
  return val ?? null;
}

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
    if (!auth.perms.activeCabinetId) {
      throw new ApiError(403, "Kabinet aktif tidak ditemukan", "FORBIDDEN");
    }

    const admin = createSupabaseAdminClient();
    const { data: events, error: eventsError } = await admin
      .from("events")
      .select(
        "id, title, category, organizer_unit, project_id, compartment_id, field_id, projects(id, name, field_id, compartment_id), compartments(id, name), fields(id, name), event_ticket_types(id, name, price, quota_sold, quota_total)",
      )
      .eq("cabinet_id", auth.perms.activeCabinetId)
      .order("schedule_start", { ascending: false });

    if (eventsError) {
      throw new ApiError(502, "Gagal memuat event pendapatan", "REVENUE_QUERY_FAILED");
    }

    const eventRows = (events ?? []) as RawEventAuditRow[];
    const eventIds = eventRows.map((event) => event.id);

    // Query strictly non-PII numeric aggregates for audit reporting
    const [paidTicketsRes, paidMedpartRes, postedTxRes] = await Promise.all([
      eventIds.length === 0
        ? Promise.resolve({ data: [], error: null })
        : admin
            .from("ticket_reservations")
            .select("event_id, amount, payment_status, registration_status, sale_channel")
            .in("event_id", eventIds)
            .in("payment_status", ["paid", "not_required"])
            .neq("registration_status", "cancelled")
            .neq("registration_status", "expired"),
      admin
        .from("medpart_submissions")
        .select(
          "id, package_id, tracking_code, applicant_name, event_name, organization, package_name_snapshot, amount, requested_publish_date, payment_proof_key, payment_status, document_status, status, package_type, created_at",
        )
        .eq("package_type", "Berbayar")
        .eq("payment_status", "approved")
        .order("created_at", { ascending: false }),
      admin
        .from("finance_transactions")
        .select("type, amount, status, wallet_scope")
        .eq("cabinet_id", auth.perms.activeCabinetId)
        .eq("status", "posted"),
    ]);

    if (paidTicketsRes.error || paidMedpartRes.error || postedTxRes.error) {
      throw new ApiError(502, "Gagal menghitung pendapatan", "REVENUE_QUERY_FAILED");
    }

    const statsByEvent = new Map<
      string,
      { sold: number; online: number; walkin: number; revenue: number }
    >();

    for (const r of (paidTicketsRes.data ?? []) as Array<{
      event_id: string;
      amount?: number | null;
      payment_status?: string | null;
      sale_channel?: string | null;
    }>) {
      const curr = statsByEvent.get(r.event_id) ?? {
        sold: 0,
        online: 0,
        walkin: 0,
        revenue: 0,
      };
      curr.sold += 1;
      if (r.sale_channel === "walk_in") {
        curr.walkin += 1;
      } else {
        curr.online += 1;
      }
      if (r.payment_status === "paid") {
        curr.revenue += Number(r.amount || 0);
      }
      statsByEvent.set(r.event_id, curr);
    }

    const groupMap = new Map<string, EventAuditGroup>();
    const allAuditItems: EventAuditItem[] = [];

    for (const ev of eventRows) {
      const proj = unwrapSingle(ev.projects);
      const comp = unwrapSingle(ev.compartments);
      const fld = unwrapSingle(ev.fields);
      const primaryTt = Array.isArray(ev.event_ticket_types)
        ? ev.event_ticket_types[0]
        : undefined;

      const evStats = statsByEvent.get(ev.id) ?? {
        sold: 0,
        online: 0,
        walkin: 0,
        revenue: 0,
      };
      const soldCount =
        evStats.sold > 0 ? evStats.sold : Number(primaryTt?.quota_sold || 0);
      const unitPrice =
        ev.category === "gratis" ? 0 : Number(primaryTt?.price || 0);
      const totalRevenue =
        evStats.revenue > 0
          ? evStats.revenue
          : ev.category === "gratis"
            ? 0
            : soldCount * unitPrice;

      const item: EventAuditItem = {
        event_id: ev.id,
        event_title: ev.title,
        category: ev.category,
        ticket_name: primaryTt?.name || "Tiket Reguler",
        ticket_price: unitPrice,
        sold_count: soldCount,
        online_sold: evStats.online,
        walkin_sold: evStats.walkin,
        total_revenue: totalRevenue,
      };
      allAuditItems.push(item);

      let unitType: AuditUnitType = "kabinet";
      let unitId = "kabinet";
      let unitName = ev.organizer_unit?.trim() || "Kabinet Umum";
      let parentLabel: string | null = null;

      if (ev.project_id && proj) {
        unitType = "proker";
        unitId = proj.id;
        unitName = proj.name;
        parentLabel = comp?.name || fld?.name || null;
      } else if (ev.compartment_id && comp) {
        unitType = "kompartemen";
        unitId = comp.id;
        unitName = comp.name;
        parentLabel = fld?.name || null;
      } else if (ev.field_id && fld) {
        unitType = "bidang";
        unitId = fld.id;
        unitName = fld.name;
      }

      const groupKey = `${unitType}:${unitId}:${unitName}`;
      const existingGroup = groupMap.get(groupKey) ?? {
        unit_key: groupKey,
        unit_type: unitType,
        unit_id: unitId,
        unit_name: unitName,
        parent_label: parentLabel,
        events: [],
        subtotal_sold: 0,
        subtotal_revenue: 0,
      };
      existingGroup.events.push(item);
      existingGroup.subtotal_sold += item.sold_count;
      existingGroup.subtotal_revenue += item.total_revenue;
      groupMap.set(groupKey, existingGroup);
    }

    const typeRank: Record<AuditUnitType, number> = {
      proker: 1,
      kompartemen: 2,
      bidang: 3,
      kabinet: 4,
    };
    const eventAuditGroups = Array.from(groupMap.values()).sort(
      (a, b) =>
        typeRank[a.unit_type] - typeRank[b.unit_type] ||
        b.subtotal_revenue - a.subtotal_revenue ||
        a.unit_name.localeCompare(b.unit_name),
    );

    const ticketRevenue = allAuditItems.reduce((sum, i) => sum + i.total_revenue, 0);
    const totalTicketSold = allAuditItems.reduce((sum, i) => sum + i.sold_count, 0);

    const eventAuditLevelTotals: EventAuditLevelTotals = {
      proker: { units: 0, events: 0, sold: 0, revenue: 0 },
      kompartemen: { units: 0, events: 0, sold: 0, revenue: 0 },
      bidang: { units: 0, events: 0, sold: 0, revenue: 0 },
      kabinet: { units: 0, events: 0, sold: 0, revenue: 0 },
    };
    for (const grp of eventAuditGroups) {
      const bucket = eventAuditLevelTotals[grp.unit_type];
      bucket.units += 1;
      bucket.events += grp.events.length;
      bucket.sold += grp.subtotal_sold;
      bucket.revenue += grp.subtotal_revenue;
    }

    const medpartRows = (paidMedpartRes.data ?? []) as Array<{
      id: string;
      package_id: string | null;
      tracking_code: string;
      applicant_name: string | null;
      event_name: string;
      organization: string;
      package_name_snapshot: string;
      amount: number | null;
      requested_publish_date: string;
      payment_proof_key: string | null;
      payment_status: string | null;
      document_status: string | null;
      status: string;
      created_at: string;
    }>;
    const medpartRevenue = medpartRows.reduce(
      (sum, m) => sum + Number(m.amount || 0),
      0,
    );
    const medpartPkgMap = new Map<string, MedpartAuditPackageSummary>();
    const medpartAuditItems: MedpartAuditItem[] = [];
    for (const m of medpartRows) {
      const amt = Number(m.amount || 0);
      const pkgKey = m.package_id || m.package_name_snapshot;
      const existing = medpartPkgMap.get(pkgKey) ?? {
        package_id: m.package_id ?? null,
        package_name: m.package_name_snapshot || "Paket Berbayar",
        unit_price: amt,
        approved_count: 0,
        subtotal_revenue: 0,
      };
      existing.approved_count += 1;
      existing.subtotal_revenue += amt;
      medpartPkgMap.set(pkgKey, existing);

      medpartAuditItems.push({
        id: m.id,
        tracking_code: m.tracking_code,
        applicant_name: m.applicant_name || "-",
        event_name: m.event_name,
        organization: m.organization,
        package_name: m.package_name_snapshot,
        amount: amt,
        requested_publish_date: m.requested_publish_date,
        payment_proof_key: m.payment_proof_key ?? null,
        payment_status: m.payment_status ?? "approved",
        document_status: m.document_status ?? "pending",
        status: m.status,
        created_at: m.created_at,
      });
    }
    const medpartAuditPackages = Array.from(medpartPkgMap.values()).sort(
      (a, b) => b.subtotal_revenue - a.subtotal_revenue,
    );

    const postedCabinetTx = (postedTxRes.data ?? []).filter(
      (t) => ((t as { wallet_scope?: string }).wallet_scope ?? "cabinet") === "cabinet",
    );
    const postedIncome = postedCabinetTx
      .filter((t) => (t as { type?: string }).type === "income")
      .reduce((sum, t) => sum + Number((t as { amount?: number }).amount || 0), 0);
    const postedExpense = postedCabinetTx
      .filter((t) => (t as { type?: string }).type === "expense")
      .reduce((sum, t) => sum + Number((t as { amount?: number }).amount || 0), 0);

    return apiOk({
      ticket_revenue_aggregate: ticketRevenue,
      ticket_sold_aggregate: totalTicketSold,
      medpart_revenue_aggregate: medpartRevenue,
      medpart_approved_count: medpartAuditItems.length,
      medpart_audit_packages: medpartAuditPackages,
      medpart_audit_items: medpartAuditItems,
      posted_cash_balance: postedIncome - postedExpense,
      event_audit_groups: eventAuditGroups,
      event_audit_level_totals: eventAuditLevelTotals,
      grand_total_sold: totalTicketSold,
      grand_total_revenue: ticketRevenue,
    });
  } catch (error) {
    return apiError(error);
  }
}
