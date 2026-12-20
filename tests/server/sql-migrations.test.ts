import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";

const schemaSql = () =>
  fs.readFileSync(
    path.join(process.cwd(), "supabase/migrations/202612120001_enums_and_core_tables.sql"),
    "utf8"
  );

describe("0001 schema migration invariants", () => {
  const requiredTables = [
    "faculties", "study_programs", "profiles", "cadre_registry",
    "cabinets", "cabinet_leadership_profiles", "fields", "compartments",
    "master_positions", "cabinet_assignments", "cabinet_service_assignments", "cabinet_policies",
    "projects", "project_managers", "project_roster", "project_progress_notes", "project_tasks", "pleno_notes",
    "calendar_events", "events", "event_ticket_types", "ticket_reservations", "issued_tickets", "ticket_delivery_logs", "public_ticket_otps",
    "correspondence_requests", "correspondence_checklists",
    "fund_requests", "fund_request_items", "fund_disbursement_tranches", "finance_transactions",
    "documents", "document_versions", "lpj_reports",
    "cadre_businesses", "company_partners", "partnership_histories", "articles",
    "achievements", "achievement_cadres", "medpart_packages", "medpart_submissions",
    "feedback_submissions", "cms_site_settings", "media_assets",
    "notifications", "activity_logs", "audit_logs",
  ];

  const canonicalEnums: Record<string, string[]> = {
    account_status_enum: ["active", "verification_pending", "inactive", "suspended"],
    cadre_status_enum: ["not_verified", "candidate", "pending_verification", "verified", "rejected"],
    base_role_enum: [
      "mahasiswa", "kader", "staff", "kakom", "kabid",
      "ketum", "waketum", "sekjen", "sekum", "bendum", "system_admin",
    ],
    position_level_enum: ["BPH", "Bidang", "Kompartemen", "Staff"],
    cabinet_status_enum: ["active", "archived"],
    assignment_status_enum: ["active", "ended"],
    special_service_key_enum: [
      "cadres", "achievements", "medpart", "articles", "feedback", "businesses", "companies",
    ],
    lpj_reviewer_scope_enum: ["top_management", "sekum", "both"],
    project_operational_status_enum: ["draft", "planned", "ongoing", "post_event", "cancelled", "archived"],
    project_publication_status_enum: ["unpublished", "draft", "review", "published"],
    manager_assignment_status_enum: ["active", "ended", "revoked"],
    roster_access_level_enum: ["Manager", "Member"],
    task_status_enum: ["To Do", "In Progress", "Blocked", "Done"],
    calendar_category_enum: ["Rapat", "Pleno", "Event Formal", "Main Event Proker", "Lainnya"],
    visibility_enum: ["public", "internal"],
    event_category_enum: ["gratis", "berbayar"],
    event_status_enum: ["draft", "published", "ongoing", "completed", "cancelled", "archived"],
    ticket_type_status_enum: ["draft", "scheduled", "open", "closed", "sold_out"],
    registration_status_enum: [
      "registered", "reserved", "expired", "pending_verification",
      "approved", "confirmed", "cancelled", "rejected", "issued", "checked_in", "absent",
    ],
    payment_status_enum: [
      "not_required", "unpaid", "pending_verification", "paid", "rejected", "failed", "expired",
    ],
    checkin_method_enum: ["qr_scan", "manual"],
    correspondence_scope_enum: ["internal", "external"],
    correspondence_routing_enum: ["Surat Umum", "Untuk Ditmawa"],
    correspondence_status_enum: [
      "draft", "submitted", "in_review", "revision_needed",
      "approved", "completed", "rejected", "reopened", "archived",
    ],
    ditmawa_status_enum: [
      "not_required", "not_dispatched", "submitted_to_ditmawa",
      "under_review_ditmawa", "approved_by_ditmawa", "revision_requested", "completed",
    ],
    fund_request_status_enum: [
      "draft", "submitted", "in_review", "revision_needed", "approved",
      "partially_disbursed", "fully_disbursed", "settled", "rejected",
    ],
    disbursement_status_enum: ["pending", "transferred", "confirmed", "disputed"],
    finance_tx_type_enum: ["income", "expense", "transfer"],
    finance_tx_status_enum: ["draft", "pending_confirmation", "posted", "rejected"],
    document_category_enum: ["Proposal", "Surat", "LPJ", "Dokumentasi", "Lainnya"],
    document_status_enum: ["draft", "active", "archived"],
    lpj_status_enum: ["draft", "submitted", "in_review", "revision_needed", "approved", "rejected", "archived"],
    business_review_status_enum: ["draft", "in_review", "revision_needed", "approved", "rejected"],
    business_publication_status_enum: ["unpublished", "draft", "published", "archived"],
    company_category_enum: ["Sponsor", "Mitra Strategis", "Media Partner", "Vendor"],
    company_relation_status_enum: ["Penjajakan", "Aktif", "Selesai"],
    article_status_enum: ["draft", "review", "published", "archived"],
    achievement_level_enum: ["Universitas", "Regional", "Nasional", "Internasional"],
    achievement_status_enum: ["draft", "review", "published"],
    medpart_package_type_enum: ["Gratis", "Berbayar"],
    medpart_status_enum: [
      "submitted", "payment_pending", "payment_verified", "pending_review",
      "revision_needed", "approved", "rejected", "published",
    ],
    feedback_category_enum: ["Aspirasi", "Kritik", "Saran", "Pertanyaan"],
    feedback_status_enum: ["submitted", "under_review", "routed_to_unit", "in_progress", "closed"],
  };

  it("enables pgcrypto and defines all 43 canonical enums accurately", () => {
    const sql = schemaSql();
    expect(sql).toMatch(/CREATE EXTENSION IF NOT EXISTS\s+pgcrypto\b/i);

    for (const [enumName, expectedValues] of Object.entries(canonicalEnums)) {
      const enumRegex = new RegExp(
        `CREATE TYPE\\s+public\\.${enumName}\\s+AS ENUM\\s*\\(([\\s\\S]*?)\\);`,
        "i"
      );
      const match = sql.match(enumRegex);
      expect(match, `Missing enum public.${enumName}`).not.toBeNull();

      const actualValues = Array.from(match![1].matchAll(/'([^']+)'/g)).map((m) => m[1]);
      expect(actualValues, `Values mismatch for ${enumName}`).toEqual(expectedValues);
    }

    expect(canonicalEnums.correspondence_status_enum).not.toContain("issued");
  });

  it("creates all 48 canonical tables in FK-safe dependency order without forward references", () => {
    const sql = schemaSql();
    expect(requiredTables).toHaveLength(48);

    const tablePositions = new Map<string, number>();
    const tableBlocks = new Map<string, string>();

    const tableBlockRegex = /CREATE TABLE\s+(?:IF NOT EXISTS\s+)?public\.([a-z0-9_]+)\s*\(([\s\S]*?)\n\);/gi;
    for (const m of sql.matchAll(tableBlockRegex)) {
      const tableName = m[1];
      tablePositions.set(tableName, m.index ?? 0);
      tableBlocks.set(tableName, m[2]);
    }

    for (const tbl of requiredTables) {
      expect(sql).toMatch(new RegExp(`CREATE TABLE\\s+(?:IF NOT EXISTS\\s+)?public\\.${tbl}\\b`, "i"));
      expect(tablePositions.has(tbl), `Missing parsed CREATE TABLE block for public.${tbl}`).toBe(true);
    }

    for (const [tableName, block] of tableBlocks.entries()) {
      const currentPos = tablePositions.get(tableName)!;
      for (const ref of block.matchAll(/REFERENCES\s+public\.([a-z0-9_]+)\s*\(/gi)) {
        const referencedTable = ref[1];
        const refPos = tablePositions.get(referencedTable);
        expect(refPos, `${tableName} references unknown table public.${referencedTable}`).toBeDefined();
        expect(
          refPos!,
          `Forward FK reference: public.${tableName} references public.${referencedTable} before it is created`
        ).toBeLessThan(currentPos);
      }
    }
  });

  it("enforces correspondence without letter numbering and with internal/external scope", () => {
    const sql = schemaSql();
    expect(sql).not.toMatch(/generated_letter_number|letter_sequence_no|letter_number_format|letter_number/i);
    expect(sql).toMatch(/correspondence_scope_enum/i);
    expect(sql).toMatch(/destination_scope/i);
    expect(sql).toMatch(/destination_target/i);
    expect(sql).toMatch(/event_name/i);
    expect(sql).toMatch(/document_external_url/i);
    expect(sql).toMatch(/document_key/i);
  });

  it("enforces single active cabinet, 1 active ticket per NIM per event, Ketum/Waketum unique, and 2-step deposit status", () => {
    const sql = schemaSql();
    expect(sql).toMatch(/WHERE\s+status\s*=\s*'active'/i);
    expect(sql).toMatch(/leader_role\s+text\s+NOT NULL\s+CHECK\s*\(\s*leader_role\s+IN\s*\(\s*'ketum'\s*,\s*'waketum'\s*\)\s*\)/i);
    expect(sql).toMatch(/UNIQUE\s*\(\s*cabinet_id\s*,\s*leader_role\s*\)/i);
    expect(sql).toMatch(/ON\s+public\.ticket_reservations\s*\(\s*event_id\s*,\s*lower\(\s*participant_nim\s*\)\s*\)\s*WHERE\s+registration_status\s+NOT IN\s*\(\s*'expired'\s*,\s*'cancelled'\s*,\s*'rejected'\s*\)/i);
    expect(sql).toMatch(/pending_confirmation/i);
    expect(sql).toMatch(/quota_reserved\s*\+\s*quota_sold\s*<=\s*quota_total/i);
    expect(sql).toMatch(/logo_key\s+IS\s+NULL/i);
    expect(sql).toMatch(/NOT\s*\(\s*publication_status\s*=\s*'published'\s+AND\s+review_status\s*<>\s*'approved'\s*\)/i);
  });

  it("includes events.has_certificate, public_ticket_otps.target_email, finance audit fields, and nullable achievement_cadres.profile_id", () => {
    const sql = schemaSql();

    const eventsMatch = sql.match(/CREATE TABLE\s+(?:IF NOT EXISTS\s+)?public\.events\s*\(([\s\S]*?)\n\);/i);
    expect(eventsMatch).not.toBeNull();
    expect(eventsMatch![1]).toMatch(/has_certificate\s+boolean\s+NOT NULL\s+DEFAULT\s+true/i);

    const otpsMatch = sql.match(/CREATE TABLE\s+(?:IF NOT EXISTS\s+)?public\.public_ticket_otps\s*\(([\s\S]*?)\n\);/i);
    expect(otpsMatch).not.toBeNull();
    expect(otpsMatch![1]).toMatch(/target_email\s+text\s+NOT NULL/i);

    const financeMatch = sql.match(/CREATE TABLE\s+(?:IF NOT EXISTS\s+)?public\.finance_transactions\s*\(([\s\S]*?)\n\);/i);
    expect(financeMatch).not.toBeNull();
    expect(financeMatch![1]).toMatch(/event_id\s+uuid\s+REFERENCES\s+public\.events/i);
    expect(financeMatch![1]).toMatch(/medpart_submission_id\s+uuid\s+REFERENCES\s+public\.medpart_submissions/i);
    expect(financeMatch![1]).toMatch(/confirmed_by\s+uuid/i);
    expect(financeMatch![1]).toMatch(/confirmed_at\s+timestamptz/i);
    expect(financeMatch![1]).toMatch(/rejection_reason\s+text/i);

    const achCadresMatch = sql.match(/CREATE TABLE\s+(?:IF NOT EXISTS\s+)?public\.achievement_cadres\s*\(([\s\S]*?)\n\);/i);
    expect(achCadresMatch).not.toBeNull();
    expect(achCadresMatch![1]).toMatch(/id\s+uuid\s+PRIMARY KEY\s+DEFAULT\s+gen_random_uuid\(\)/i);
    expect(achCadresMatch![1]).toMatch(/profile_id\s+uuid\s+REFERENCES\s+public\.profiles/i);
    expect(achCadresMatch![1]).not.toMatch(/PRIMARY KEY\s*\(\s*achievement_id\s*,\s*profile_id\s*\)/i);
    expect(sql).toMatch(/ON\s+public\.achievement_cadres\s*\(\s*achievement_id\s*,\s*profile_id\s*\)\s*WHERE\s+profile_id\s+IS\s+NOT NULL/i);
  });

  it("defines handle_new_auth_user() trigger matching cadre_registry and set_updated_at() triggers", () => {
    const sql = schemaSql();
    expect(sql).toMatch(/CREATE OR REPLACE FUNCTION\s+public\.handle_new_auth_user\(\)/i);
    expect(sql).toMatch(/SECURITY DEFINER\s+SET\s+search_path\s*=\s*public/i);
    expect(sql).toMatch(/cadre_registry/i);
    expect(sql).toMatch(/matched_profile_id/i);
    expect(sql).toMatch(/pending_verification/i);
    expect(sql).toMatch(/ON\s+auth\.users[\s\S]*EXECUTE\s+FUNCTION\s+public\.handle_new_auth_user\(\)/i);

    expect(sql).toMatch(/CREATE OR REPLACE FUNCTION\s+public\.set_updated_at\(\)/i);
    expect(sql).toMatch(/BEFORE UPDATE ON\s+public\.profiles[\s\S]*EXECUTE\s+FUNCTION\s+public\.set_updated_at\(\)/i);
    expect(sql).toMatch(/BEFORE UPDATE ON\s+public\.projects[\s\S]*EXECUTE\s+FUNCTION\s+public\.set_updated_at\(\)/i);
    expect(sql).toMatch(/BEFORE UPDATE ON\s+public\.finance_transactions[\s\S]*EXECUTE\s+FUNCTION\s+public\.set_updated_at\(\)/i);
  });
});

const readRepoFile = (relPath: string) =>
  fs.readFileSync(path.join(process.cwd(), relPath), "utf8");

const extractPoliciesForTable = (sql: string, tableName: string) =>
  Array.from(
    sql.matchAll(
      new RegExp(
        `CREATE POLICY\\s+[a-z0-9_]+\\s+ON\\s+public\\.${tableName}\\b[\\s\\S]*?;`,
        "gi"
      )
    )
  ).map((m) => m[0]);

const extractFunctions = (sql: string) =>
  Array.from(
    sql.matchAll(
      /CREATE(?:\s+OR\s+REPLACE)?\s+FUNCTION\s+public\.([a-z0-9_]+)\s*\([\s\S]*?\$\$;/gi
    )
  ).map((m) => ({ name: m[1], body: m[0] }));

describe("supabase/config.toml configuration", () => {
  it("configures project_id, Postgres 17, and seed.sql path", () => {
    const config = readRepoFile("supabase/config.toml");
    expect(config).toMatch(/project_id\s*=\s*"hipmi-central"/);
    expect(config).toMatch(/\[db\][\s\S]*major_version\s*=\s*17/);
    expect(config).toMatch(/\[db\.seed\][\s\S]*enabled\s*=\s*true/);
    expect(config).toMatch(/sql_paths\s*=\s*\[\s*['"]\.\/seed\.sql['"]\s*\]/);
  });
});

describe("0002 RLS policies & Segregation of Duties invariants", () => {
  const rlsSql = () => readRepoFile("supabase/migrations/202612120002_rls_policies.sql");

  const all48Tables = [
    "faculties", "study_programs", "profiles", "cadre_registry",
    "cabinets", "cabinet_leadership_profiles", "fields", "compartments",
    "master_positions", "cabinet_assignments", "cabinet_service_assignments", "cabinet_policies",
    "projects", "project_managers", "project_roster", "project_progress_notes", "project_tasks", "pleno_notes",
    "calendar_events", "events", "event_ticket_types", "ticket_reservations", "issued_tickets", "ticket_delivery_logs", "public_ticket_otps",
    "correspondence_requests", "correspondence_checklists",
    "fund_requests", "fund_request_items", "fund_disbursement_tranches", "finance_transactions",
    "documents", "document_versions", "lpj_reports",
    "cadre_businesses", "company_partners", "partnership_histories", "articles",
    "achievements", "achievement_cadres", "medpart_packages", "medpart_submissions",
    "feedback_submissions", "cms_site_settings", "media_assets",
    "notifications", "activity_logs", "audit_logs",
  ];

  it("enables Row-Level Security on all 48 tables", () => {
    const sql = rlsSql();
    expect(all48Tables).toHaveLength(48);
    for (const tbl of all48Tables) {
      expect(
        sql,
        `Missing ENABLE ROW LEVEL SECURITY for public.${tbl}`
      ).toMatch(new RegExp(`ALTER TABLE\\s+public\\.${tbl}\\s+ENABLE ROW LEVEL SECURITY;`, "i"));
    }
  });

  it("defines all 5 canonical helper functions with SECURITY DEFINER SET search_path = public", () => {
    const sql = rlsSql();
    const requiredHelpers = [
      "active_cabinet_id",
      "is_system_admin",
      "has_active_role",
      "owns_special_service",
      "manages_project",
    ];
    const fns = extractFunctions(sql);
    expect(fns.length).toBeGreaterThanOrEqual(5);

    for (const helper of requiredHelpers) {
      expect(
        fns.some((fn) => fn.name === helper),
        `Missing SQL helper function public.${helper}`
      ).toBe(true);
    }

    for (const fn of fns) {
      expect(
        fn.body,
        `Function public.${fn.name} must use SECURITY DEFINER SET search_path = public`
      ).toMatch(/SECURITY DEFINER[\s\S]*SET\s+search_path\s*=\s*public/i);
    }
  });

  it("locks feedback_submissions privacy (public INSERT only, NO public SELECT, NEVER is_system_admin)", () => {
    const sql = rlsSql();
    const policies = extractPoliciesForTable(sql, "feedback_submissions");
    expect(policies.length).toBeGreaterThanOrEqual(2);

    const insertPolicies = policies.filter((p) => /\bFOR\s+INSERT\b/i.test(p));
    const selectPolicies = policies.filter((p) => /\bFOR\s+SELECT\b/i.test(p));
    const updatePolicies = policies.filter((p) => /\bFOR\s+UPDATE\b/i.test(p));

    expect(insertPolicies.length).toBe(1);
    expect(selectPolicies.length).toBe(1);
    expect(updatePolicies.length).toBe(1);

    for (const p of selectPolicies) {
      expect(p).toMatch(/owns_special_service\s*\(\s*'feedback'\s*\)/i);
      expect(p).toMatch(/has_active_role\s*\(\s*ARRAY\[\s*'ketum'\s*,\s*'waketum'\s*,\s*'sekjen'\s*,\s*'sekum'\s*\]/i);
      expect(p).not.toMatch(/is_system_admin/i);
      expect(p).not.toMatch(/USING\s*\(\s*true\s*\)/i);
      expect(p).not.toMatch(/TO\s+anon\b/i);
    }

    for (const p of updatePolicies) {
      expect(p).toMatch(/owns_special_service\s*\(\s*'feedback'\s*\)/i);
      expect(p).not.toMatch(/has_active_role|ketum|waketum|sekjen|sekum/i);
      expect(p).not.toMatch(/is_system_admin/i);
      expect(p).not.toMatch(/USING\s*\(\s*true\s*\)/i);
      expect(p).not.toMatch(/TO\s+anon\b/i);
    }
  });

  it("enforces audit_logs as append-only (SELECT only for is_system_admin, NO INSERT/UPDATE/DELETE policies)", () => {
    const sql = rlsSql();
    const policies = extractPoliciesForTable(sql, "audit_logs");
    expect(policies).toHaveLength(1);
    expect(policies[0]).toMatch(/\bFOR\s+SELECT\b/i);
    expect(policies[0]).toMatch(/public\.is_system_admin\(\)/i);
    expect(policies.some((p) => /\bFOR\s+(UPDATE|DELETE|INSERT|ALL)\b/i.test(p))).toBe(false);
  });

  it("locks public_ticket_otps completely from anon/authenticated policies (service-role only)", () => {
    const sql = rlsSql();
    const policies = extractPoliciesForTable(sql, "public_ticket_otps");
    expect(policies).toHaveLength(0);
  });

  it("protects company_partners from anon public read and blocks pure is_system_admin bypass", () => {
    const sql = rlsSql();
    const policies = extractPoliciesForTable(sql, "company_partners");
    expect(policies.length).toBeGreaterThanOrEqual(2);
    for (const p of policies) {
      expect(p).not.toMatch(/is_system_admin/i);
      expect(p).not.toMatch(/USING\s*\(\s*true\s*\)/i);
      expect(p).not.toMatch(/TO\s+anon\b/i);
    }
  });

  it("enforces LPJ Bendum exclusion and bendum/sekum mutual exclusivity at RLS level", () => {
    const sql = rlsSql();
    expect(sql).toMatch(/CREATE OR REPLACE FUNCTION public\.can_review_lpj\(\)[\s\S]*NOT\s+public\.has_active_role\s*\(\s*ARRAY\[\s*'bendum'\s*\]/i);
    expect(sql).toMatch(/CREATE OR REPLACE FUNCTION public\.no_bendum_sekum_conflict\(/i);
  });

  it("blocks mutations on archived projects and archived cabinets across child tables while preserving reads", () => {
    const sql = rlsSql();
    const fns = extractFunctions(sql);
    const managesFn = fns.find((f) => f.name === "manages_project")!.body;
    const mutableFn = fns.find((f) => f.name === "is_project_mutable")?.body;
    const mutateFn = fns.find((f) => f.name === "can_mutate_project")?.body;
    const kakomMutateFn = fns.find((f) => f.name === "can_kakom_mutate_project")?.body;

    expect(managesFn).toMatch(/FROM\s+public\.project_managers\s+pm[\s\S]*JOIN\s+public\.projects\s+pr[\s\S]*JOIN\s+public\.cabinets\s+c[\s\S]*c\.status\s*=\s*'active'/i);
    expect(mutableFn, "Missing helper public.is_project_mutable").toBeDefined();
    expect(mutableFn!).toMatch(/operational_status\s*<>\s*'archived'/i);
    expect(mutableFn!).toMatch(/c\.status\s*=\s*'active'/i);

    expect(mutateFn, "Missing helper public.can_mutate_project").toBeDefined();
    expect(mutateFn!).toMatch(/public\.manages_project\s*\(\s*p_project_id\s*\)/i);
    expect(mutateFn!).toMatch(/public\.is_project_mutable\s*\(\s*p_project_id\s*\)/i);

    expect(kakomMutateFn, "Missing helper public.can_kakom_mutate_project").toBeDefined();
    expect(kakomMutateFn!).toMatch(/public\.is_project_kakom\s*\(\s*p_project_id\s*\)/i);
    expect(kakomMutateFn!).toMatch(/public\.is_project_mutable\s*\(\s*p_project_id\s*\)/i);

    const pmPolicies = extractPoliciesForTable(sql, "project_managers");
    expect(pmPolicies.some((pol) => /\bFOR\s+SELECT\b/i.test(pol))).toBe(true);
    for (const p of pmPolicies.filter((pol) => /\bFOR\s+(INSERT|UPDATE|DELETE)\b/i.test(pol))) {
      expect(p).toMatch(/public\.can_kakom_mutate_project\s*\(\s*project_id\s*\)/i);
    }

    for (const tbl of ["project_roster", "project_tasks", "project_progress_notes", "lpj_reports"]) {
      const policies = extractPoliciesForTable(sql, tbl);
      expect(policies.some((pol) => /\bFOR\s+SELECT\b/i.test(pol)), `Expected SELECT policy on ${tbl}`).toBe(true);
      const writePolicies = policies.filter((pol) => /\bFOR\s+(INSERT|UPDATE|DELETE|ALL)\b/i.test(pol));
      expect(writePolicies.length, `Expected write policies on ${tbl}`).toBeGreaterThan(0);
      expect(
        writePolicies.some((pol) => /public\.can_mutate_project\s*\(\s*project_id\s*\)/i.test(pol)),
        `Expected ${tbl} write policies to enforce public.can_mutate_project(project_id)`
      ).toBe(true);
    }
  });

  it("allows correspondence submitters to manage checklist items on draft/revision_needed requests", () => {
    const sql = rlsSql();
    const policies = extractPoliciesForTable(sql, "correspondence_checklists");
    const submitterPolicy = policies.find(
      (p) => /\bFOR\s+(ALL|INSERT|UPDATE|DELETE)\b/i.test(p) && /submitter_user_id\s*=\s*auth\.uid\(\)/i.test(p)
    );
    expect(submitterPolicy, "Missing submitter write policy on correspondence_checklists").toBeDefined();
    expect(submitterPolicy!).toMatch(/status\s+IN\s*\(\s*'draft'\s*,\s*'revision_needed'\s*\)/i);
  });

  it("scopes events_insert_authorized kakom rule to project_id IS NULL and requires can_mutate_project when linked", () => {
    const sql = rlsSql();
    const policies = extractPoliciesForTable(sql, "events");
    const insertPolicy = policies.find((p) => /\bFOR\s+INSERT\b/i.test(p));
    expect(insertPolicy).toBeDefined();
    expect(insertPolicy!).toMatch(/project_id\s+IS\s+NULL\s+AND\s+public\.has_active_role\s*\(\s*ARRAY\[\s*'kakom'\s*\]/i);
    expect(insertPolicy!).toMatch(/project_id\s+IS\s+NOT\s+NULL\s+AND\s+public\.can_mutate_project\s*\(\s*project_id\s*\)/i);
  });

  it("restricts profiles_update_cadre_service via can_cadre_service_update_profile immutable columns guard", () => {
    const sql = rlsSql();
    const fns = extractFunctions(sql);
    const guardFn = fns.find((f) => f.name === "can_cadre_service_update_profile")?.body;
    expect(guardFn, "Missing helper public.can_cadre_service_update_profile").toBeDefined();
    expect(guardFn!).toMatch(/public\.owns_special_service\s*\(\s*'cadres'\s*\)/i);
    for (const col of ["nim", "email", "account_status", "is_system_admin", "two_factor_enabled"]) {
      expect(guardFn!).toMatch(new RegExp(`cur\\.${col}\\s+IS\\s+NOT\\s+DISTINCT\\s+FROM\\s+p_${col}`, "i"));
    }

    const profilePolicies = extractPoliciesForTable(sql, "profiles");
    const cadreUpdatePolicy = profilePolicies.find((p) => /profiles_update_cadre_service/i.test(p));
    expect(cadreUpdatePolicy).toBeDefined();
    expect(cadreUpdatePolicy!).toMatch(/WITH CHECK[\s\S]*public\.can_cadre_service_update_profile\s*\(/i);
  });

  it("excludes bendum and unrelated staff from ticket_reservations and issued_tickets SELECT policies", () => {
    const sql = rlsSql();
    for (const table of ["ticket_reservations", "issued_tickets"]) {
      const policies = extractPoliciesForTable(sql, table);
      const selectPolicies = policies.filter((p) => /\bFOR\s+SELECT\b/i.test(p));
      expect(selectPolicies).toHaveLength(1);
      const policy = selectPolicies[0];

      expect(policy).not.toMatch(/public\.is_cabinet_member\s*\(/i);
      expect(policy).toMatch(/NOT\s+public\.has_active_role\s*\(\s*ARRAY\[\s*'bendum'\s*\]::public\.base_role_enum\[\]\s*\)/i);
      expect(policy).toMatch(/public\.has_active_role\s*\(\s*ARRAY\[\s*'ketum'\s*,\s*'waketum'\s*,\s*'sekjen'\s*,\s*'sekum'\s*\]::public\.base_role_enum\[\]\s*\)/i);
      expect(policy).toMatch(/e\.lead_organizer_user_id\s*=\s*auth\.uid\(\)/i);
      expect(policy).toMatch(/public\.manages_project\s*\(\s*e\.project_id\s*\)/i);
      expect(policy).toMatch(/user_id\s*=\s*auth\.uid\(\)/i);
    }
  });

  it("gates SECURITY DEFINER RPC helpers against unauthenticated boolean-oracle probing", () => {
    const sql = rlsSql();
    const fns = extractFunctions(sql);

    const adminFlagFn = fns.find((f) => f.name === "is_profile_admin_flag_unchanged")?.body;
    expect(adminFlagFn).toBeDefined();
    expect(adminFlagFn!).toMatch(/IF\s+NOT\s+\(\s*public\.owns_special_service\s*\(\s*'cadres'\s*\)\s+OR\s+public\.is_system_admin\(\)\s*\)\s+THEN\s+RETURN\s+false\s*;/i);

    const bendumSekumFn = fns.find((f) => f.name === "no_bendum_sekum_conflict")?.body;
    expect(bendumSekumFn).toBeDefined();
    expect(bendumSekumFn!).toMatch(/IF\s+NOT\s+public\.is_system_admin\(\)\s+THEN\s+RETURN\s+false\s*;/i);

    const projectMutableFn = fns.find((f) => f.name === "is_project_mutable")?.body;
    expect(projectMutableFn).toBeDefined();
    expect(projectMutableFn!).toMatch(/IF\s+NOT\s+\(\s*public\.is_cabinet_member\(\)\s+OR\s+public\.manages_project\s*\(\s*p_project_id\s*\)\s*\)\s+THEN\s+RETURN\s+false\s*;/i);
  });

  it("enforces anti-self-approval on tranche INSERT and immutable ownership fields on projects UPDATE", () => {
    const sql = rlsSql();
    const tranchePolicies = extractPoliciesForTable(sql, "fund_disbursement_tranches");
    const trancheInsert = tranchePolicies.find((p) => /fund_disbursement_tranches_insert_bendum/i.test(p));
    expect(trancheInsert).toBeDefined();
    expect(trancheInsert!).toMatch(/FROM\s+public\.fund_requests\s+fr[\s\S]*fr\.id\s*=\s*fund_request_id[\s\S]*fr\.submitter_user_id\s*<>\s*auth\.uid\(\)/i);

    const fns = extractFunctions(sql);
    const immutableProjFn = fns.find((f) => f.name === "can_update_project_immutable_fields")?.body;
    expect(immutableProjFn, "Missing helper public.can_update_project_immutable_fields").toBeDefined();
    expect(immutableProjFn!).toMatch(/public\.can_mutate_project\s*\(\s*p_id\s*\)/i);
    for (const col of ["cabinet_id", "field_id", "compartment_id", "created_by", "closed_by", "closed_at"]) {
      expect(immutableProjFn!).toMatch(new RegExp(`cur\\.${col}\\s+IS\\s+NOT\\s+DISTINCT\\s+FROM\\s+p_${col}`, "i"));
    }

    const projectPolicies = extractPoliciesForTable(sql, "projects");
    const projectUpdate = projectPolicies.find((p) => /projects_update_managers/i.test(p));
    expect(projectUpdate).toBeDefined();
    expect(projectUpdate!).toMatch(/WITH CHECK[\s\S]*public\.can_update_project_immutable_fields\s*\(/i);
  });
});

describe("0003 atomic RPC functions", () => {
  const rpcSql = () => readRepoFile("supabase/migrations/202612120003_atomic_rpcs.sql");

  it("defines all 5 canonical atomic RPCs with SECURITY DEFINER SET search_path = public and NO correspondence numbering", () => {
    const sql = rpcSql();
    expect(sql).not.toMatch(/issue_correspondence_number/i);

    const requiredRpcs = [
      "reserve_event_ticket",
      "expire_stale_reservations",
      "disburse_fund_tranche",
      "archive_project_if_ready",
      "archive_cabinet_cascade",
    ];
    const fns = extractFunctions(sql);
    for (const rpc of requiredRpcs) {
      expect(
        fns.some((fn) => fn.name === rpc),
        `Missing atomic RPC public.${rpc}`
      ).toBe(true);
    }

    for (const fn of fns) {
      expect(
        fn.body,
        `RPC public.${fn.name} must declare SECURITY DEFINER SET search_path = public`
      ).toMatch(/SECURITY DEFINER[\s\S]*SET\s+search_path\s*=\s*public/i);
    }
  });

  it("uses FOR UPDATE locks, handles free/paid 180s reservations, and SKIP LOCKED expiry", () => {
    const sql = rpcSql();
    const fns = extractFunctions(sql);
    const reserveFn = fns.find((f) => f.name === "reserve_event_ticket")!.body;
    const expireFn = fns.find((f) => f.name === "expire_stale_reservations")!.body;

    expect(reserveFn).toMatch(/RETURNS\s+jsonb/i);
    expect(reserveFn).toMatch(/FOR\s+UPDATE/i);
    expect(reserveFn).toMatch(/cabinet_policies/i);
    expect(reserveFn).toMatch(/ticket_reservation_ttl_sec[\s\S]*180/i);
    expect(reserveFn).toMatch(/issued_tickets/i);
    expect(reserveFn).toMatch(/not_required/i);
    expect(reserveFn).toMatch(/'reserved'/i);

    expect(expireFn).toMatch(/RETURNS\s+integer/i);
    expect(expireFn).toMatch(/FOR\s+UPDATE\s+SKIP\s+LOCKED/i);
    expect(expireFn).toMatch(/quota_reserved/i);
  });

  it("restricts reserve_event_ticket execution to service_role, guards internal events & p_user_id, and locks tiers deterministically", () => {
    const sql = rpcSql();
    const fns = extractFunctions(sql);
    const reserveFn = fns.find((f) => f.name === "reserve_event_ticket")!.body;

    // Critical #1: privilege lockdown + in-function visibility & p_user_id guards
    expect(sql).toMatch(/REVOKE\s+(?:ALL|EXECUTE)\s+ON\s+FUNCTION\s+public\.reserve_event_ticket\b[^;]*FROM\s+(?:PUBLIC|anon,\s*authenticated)/i);
    expect(sql).toMatch(/GRANT\s+EXECUTE\s+ON\s+FUNCTION\s+public\.reserve_event_ticket\b[^;]*TO\s+service_role\s*;/i);
    expect(sql).not.toMatch(/GRANT\s+EXECUTE\s+ON\s+FUNCTION\s+public\.reserve_event_ticket\b[^;]*\b(anon|authenticated)\b/i);
    expect(reserveFn).toMatch(/auth\.uid\(\)\s+IS\s+NULL\s+AND\s+p_user_id\s+IS\s+NOT\s+NULL/i);
    expect(reserveFn).toMatch(/v_event\.visibility\s*=\s*'internal'/i);
    expect(reserveFn).toMatch(/'TKT-'\s*\|\|\s*upper\(\s*substr\(\s*replace\(\s*gen_random_uuid\(\)::text\s*,\s*'-'\s*,\s*''\s*\)\s*,\s*1\s*,\s*16\s*\)\s*\)/i);

    // Important #1: deterministic ORDER BY id FOR UPDATE on event_ticket_types before locking ticket_reservations
    const lockAllTiersMatch = reserveFn.match(/FROM\s+public\.event_ticket_types[\s\S]*?WHERE\s+event_id\s*=\s*p_event_id[\s\S]*?ORDER\s+BY\s+id[\s\S]*?FOR\s+UPDATE/i);
    const lockResMatch = reserveFn.match(/FROM\s+public\.ticket_reservations[\s\S]*?FOR\s+UPDATE/i);
    expect(lockAllTiersMatch, "reserve_event_ticket must lock all event_ticket_types for p_event_id in ORDER BY id FOR UPDATE").not.toBeNull();
    expect(lockResMatch).not.toBeNull();
    expect(lockAllTiersMatch!.index!).toBeLessThan(lockResMatch!.index!);
  });

  it("implements disburse_fund_tranche, archive_project_if_ready, and archive_cabinet_cascade invariants", () => {
    const sql = rpcSql();
    const fns = extractFunctions(sql);
    const disburseFn = fns.find((f) => f.name === "disburse_fund_tranche")!.body;
    const archiveProjFn = fns.find((f) => f.name === "archive_project_if_ready")!.body;
    const archiveCabFn = fns.find((f) => f.name === "archive_cabinet_cascade")!.body;

    expect(disburseFn).toMatch(/RETURNS\s+uuid/i);
    expect(disburseFn).toMatch(/FOR\s+UPDATE/i);
    expect(disburseFn).toMatch(/submitter_user_id\s*=\s*p_actor_id/i);
    expect(disburseFn).toMatch(/p_proof_key/i);
    expect(disburseFn).toMatch(/'transferred'/i);
    expect(disburseFn).toMatch(/'partially_disbursed'/i);
    expect(disburseFn).toMatch(/INSERT\s+INTO\s+public\.finance_transactions/i);
    expect(disburseFn).toMatch(/'expense'/i);
    expect(disburseFn).toMatch(/'posted'/i);

    expect(archiveProjFn).toMatch(/RETURNS\s+jsonb/i);
    expect(archiveProjFn).toMatch(/FOR\s+UPDATE/i);
    expect(archiveProjFn).toMatch(/kakom/i);
    expect(archiveProjFn).toMatch(/cancelled/i);
    expect(archiveProjFn).toMatch(/project_managers/i);
    expect(archiveProjFn).toMatch(/incomplete_task_count/i);
    expect(archiveProjFn).toMatch(/operational_status\s*=\s*'archived'/i);

    expect(archiveCabFn).toMatch(/RETURNS\s+jsonb/i);
    expect(archiveCabFn).toMatch(/FOR\s+UPDATE/i);
    expect(archiveCabFn).toMatch(/is_system_admin/i);
    expect(archiveCabFn).toMatch(/cabinet_assignments/i);
    expect(archiveCabFn).toMatch(/'ended'/i);
    expect(archiveCabFn).toMatch(/status\s*=\s*'archived'/i);
  });
});

describe("supabase/seed.sql initial idempotent seed", () => {
  const seedSql = () => readRepoFile("supabase/seed.sql");

  it("uses deterministic UUIDs and ON CONFLICT DO NOTHING for full idempotency", () => {
    const sql = seedSql();
    expect(sql).toMatch(/ON\s+CONFLICT[\s\S]*DO\s+NOTHING/i);
    expect(sql).not.toMatch(/gen_random_uuid\s*\(/i);
  });

  it("seeds 7 Telkom University faculties, study programs, Kabinet ARTHAKARSA 2026/2027, 4 fields, and 8 compartments", () => {
    const sql = seedSql();
    for (const code of ["FIT", "FRI", "FTE", "FIF", "FEB", "FKS", "FIK"]) {
      expect(sql).toMatch(new RegExp(`'${code}'`));
    }
    expect(sql).toMatch(/INSERT\s+INTO\s+public\.study_programs/i);
    expect(sql).toMatch(/ARTHAKARSA 2026\/2027/);
    for (const fieldCode of ["B-01", "B-02", "B-03", "B-04"]) {
      expect(sql).toMatch(new RegExp(`'${fieldCode}'`));
    }
    for (const compCode of ["K-01", "K-02", "K-03", "K-04", "K-05", "K-06", "K-07", "K-08"]) {
      expect(sql).toMatch(new RegExp(`'${compCode}'`));
    }
  });

  it("seeds 8 master positions, 7 service assignments, cabinet policies, Ketum & Waketum profiles, and 4 CMS settings", () => {
    const sql = seedSql();
    for (const role of ["ketum", "waketum", "sekjen", "sekum", "bendum", "kabid", "kakom", "staff"]) {
      expect(sql).toMatch(new RegExp(`'${role}'`));
    }
    for (const svc of ["cadres", "achievements", "medpart", "articles", "feedback", "businesses", "companies"]) {
      expect(sql).toMatch(new RegExp(`'${svc}'`));
    }
    expect(sql).toMatch(/INSERT\s+INTO\s+public\.cabinet_policies/i);
    expect(sql).toMatch(/'both'/);
    expect(sql).toMatch(/180/);

    expect(sql).toMatch(/INSERT\s+INTO\s+public\.cabinet_leadership_profiles/i);
    expect(sql).toMatch(/Reysa Tridesta Caesyar/);
    expect(sql).toMatch(/Muhammad Riksa Biantara/);

    expect(sql).toMatch(/INSERT\s+INTO\s+public\.cms_site_settings/i);
    for (const key of ["homepage", "about_history", "kader_stages", "benefits"]) {
      expect(sql).toMatch(new RegExp(`'${key}'`));
    }
  });

  it("seeds 3 idempotent medpart_packages rows matching 0001 columns and enum values", () => {
    const sql = seedSql();
    expect(sql).toMatch(/INSERT\s+INTO\s+public\.medpart_packages\s*\(/i);
    expect(sql).toMatch(/'Paket Komunitas'[\s\S]*'Gratis'[\s\S]*\b0\b/);
    expect(sql).toMatch(/'Paket Reguler'[\s\S]*'Berbayar'[\s\S]*\b150000\b/);
    expect(sql).toMatch(/'Paket Eksklusif'[\s\S]*'Berbayar'[\s\S]*\b300000\b/);
  });
});

describe("0004 phase 1.5 ticket token and RLS fixes", () => {
  const migration0004Sql = () =>
    readRepoFile("supabase/migrations/202612120004_phase_1_5_ticket_token_and_rls_fixes.sql");

  it("drops and recreates ticket_delivery_logs_select_authorized excluding bendum and unrelated staff", () => {
    const sql = migration0004Sql();
    expect(sql).toMatch(
      /DROP\s+POLICY\s+IF\s+EXISTS\s+ticket_delivery_logs_select_authorized\s+ON\s+public\.ticket_delivery_logs\s*;/i,
    );

    const policies = extractPoliciesForTable(sql, "ticket_delivery_logs");
    expect(policies).toHaveLength(1);
    const policy = policies[0];

    expect(policy).toMatch(/\bFOR\s+SELECT\b/i);
    expect(policy).toMatch(/\bTO\s+authenticated\b/i);
    expect(policy).not.toMatch(/public\.is_cabinet_member\s*\(/i);
    expect(policy).toMatch(
      /NOT\s+public\.has_active_role\s*\(\s*ARRAY\[\s*'bendum'\s*\]::public\.base_role_enum\[\]\s*\)/i,
    );
    expect(policy).toMatch(
      /public\.has_active_role\s*\(\s*ARRAY\[\s*'ketum'\s*,\s*'waketum'\s*,\s*'sekjen'\s*,\s*'sekum'\s*\]::public\.base_role_enum\[\]\s*\)/i,
    );
    expect(policy).toMatch(/FROM\s+public\.issued_tickets\s+it/i);
    expect(policy).toMatch(/JOIN\s+public\.events\s+e\s+ON\s+e\.id\s*=\s*it\.event_id/i);
    expect(policy).toMatch(/it\.id\s*=\s*ticket_delivery_logs\.ticket_id/i);
    expect(policy).toMatch(/e\.lead_organizer_user_id\s*=\s*auth\.uid\(\)/i);
    expect(policy).toMatch(/public\.manages_project\s*\(\s*e\.project_id\s*\)/i);
  });

  it("updates reserve_event_ticket free ticket token to EVT-<EVENT6>-<RAND12> while preserving signature, locks, and service_role grant", () => {
    const sql = migration0004Sql();
    const fns = extractFunctions(sql);
    const reserveFn = fns.find((f) => f.name === "reserve_event_ticket")?.body;
    expect(reserveFn, "Missing CREATE OR REPLACE FUNCTION public.reserve_event_ticket in 0004").toBeDefined();

    expect(reserveFn!).toMatch(/RETURNS\s+jsonb/i);
    expect(reserveFn!).toMatch(/SECURITY DEFINER[\s\S]*SET\s+search_path\s*=\s*public/i);
    expect(reserveFn!).not.toMatch(/'TKT-'/);
    expect(reserveFn!).toMatch(
      /'EVT-'\s*\|\|\s*upper\(\s*substr\(\s*replace\(\s*p_event_id::text\s*,\s*'-'\s*,\s*''\s*\)\s*,\s*1\s*,\s*6\s*\)\s*\)\s*\|\|\s*'-'\s*\|\|\s*upper\(\s*substr\(\s*replace\(\s*gen_random_uuid\(\)::text\s*,\s*'-'\s*,\s*''\s*\)\s*,\s*1\s*,\s*12\s*\)\s*\)/i,
    );

    const lockAllTiersMatch = reserveFn!.match(
      /FROM\s+public\.event_ticket_types[\s\S]*?WHERE\s+event_id\s*=\s*p_event_id[\s\S]*?ORDER\s+BY\s+id[\s\S]*?FOR\s+UPDATE/i,
    );
    const lockResMatch = reserveFn!.match(/FROM\s+public\.ticket_reservations[\s\S]*?FOR\s+UPDATE/i);
    expect(lockAllTiersMatch).not.toBeNull();
    expect(lockResMatch).not.toBeNull();
    expect(lockAllTiersMatch!.index!).toBeLessThan(lockResMatch!.index!);

    expect(sql).toMatch(
      /REVOKE\s+ALL\s+ON\s+FUNCTION\s+public\.reserve_event_ticket\s*\(\s*uuid\s*,\s*uuid\s*,\s*uuid\s*,\s*text\s*,\s*text\s*,\s*text\s*,\s*text\s*,\s*text\s*,\s*text\s*\)\s+FROM\s+PUBLIC\s*,\s*anon\s*,\s*authenticated\s*;/i,
    );
    expect(sql).toMatch(
      /GRANT\s+EXECUTE\s+ON\s+FUNCTION\s+public\.reserve_event_ticket\s*\(\s*uuid\s*,\s*uuid\s*,\s*uuid\s*,\s*text\s*,\s*text\s*,\s*text\s*,\s*text\s*,\s*text\s*,\s*text\s*\)\s+TO\s+service_role\s*;/i,
    );
    expect(sql).not.toMatch(/GRANT\s+EXECUTE\s+ON\s+FUNCTION\s+public\.reserve_event_ticket\b[^;]*\b(anon|authenticated)\b/i);
  });

  it("drops audit_logs and activity_logs tables in 20261220010000 migration and cleans purge function", () => {
    const sql = fs.readFileSync(
      path.join(
        process.cwd(),
        "supabase/migrations/20261220010000_drop_audit_and_activity_logs.sql",
      ),
      "utf8",
    );
    expect(sql).toMatch(/DROP\s+TABLE\s+IF\s+EXISTS\s+public\.audit_logs\s+CASCADE/i);
    expect(sql).toMatch(/DROP\s+TABLE\s+IF\s+EXISTS\s+public\.activity_logs\s+CASCADE/i);
    expect(sql).not.toMatch(/DELETE\s+FROM\s+public\.activity_logs/i);
  });
});
