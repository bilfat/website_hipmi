import type { ServerPermissions } from "@/lib/server/permissions";
import { createSupabaseAdminClient } from "@/lib/server/supabase";

export type AiScopeTier = "cabinet_full" | "field" | "compartment" | "project";

export interface AiScopeInfo {
  tier: AiScopeTier;
  label: string;
  description: string;
}

export interface AiRawCabinetSnapshot {
  cabinet: {
    id: string;
    name: string;
    period_label: string;
  } | null;
  fields: Array<{
    id: string;
    code: string;
    name: string;
  }>;
  compartments: Array<{
    id: string;
    field_id: string;
    code: string;
    name: string;
  }>;
  projects: Array<{
    id: string;
    field_id: string;
    compartment_id: string | null;
    name: string;
    operational_status: string;
    start_date: string | null;
    main_event_date: string | null;
    target_date: string | null;
    latest_progress?: string | null;
  }>;
  correspondenceActivities: Array<{
    id: string;
    scope_type: string;
    field_id: string | null;
    compartment_id: string | null;
    project_id: string | null;
    unit_name: string;
    activity_name: string;
    activity_date: string | null;
  }>;
  correspondenceRequests: Array<{
    id: string;
    document_type: string;
    field_id: string | null;
    compartment_id: string | null;
    project_id: string | null;
    unit_name: string;
    title: string;
    routing: string;
    status: string;
    reviewer_notes: string | null;
    created_at: string;
  }>;
  financeTransactions: Array<{
    id: string;
    wallet_scope: string;
    field_id: string | null;
    compartment_id: string | null;
    project_id: string | null;
    type: "income" | "expense";
    amount: number;
    status: string;
    activity_name: string | null;
    category: string | null;
    tx_date: string;
  }>;
  events: Array<{
    id: string;
    field_id: string | null;
    compartment_id: string | null;
    project_id: string | null;
    title: string;
    organizer_unit: string | null;
    schedule_start: string;
    location: string | null;
    status: string;
    sold_count: number;
    revenue_total: number;
  }>;
  calendarEvents: Array<{
    id: string;
    title: string;
    category: string;
    start_time: string;
    location: string | null;
    field_id: string | null;
    compartment_id: string | null;
    project_id: string | null;
  }>;
  duesSummary: {
    termCount: number;
    paidConfirmedCount: number;
    pendingReviewCount: number;
    collectedAmount: number;
  } | null;
  specialServicesSummary: {
    cadreRegistryCount?: number;
    verifiedCadresCount?: number;
    feedbackReviewCount?: number;
    feedbackClosedCount?: number;
    achievementsCount?: number;
    articlesCount?: number;
    businessesPublishedCount?: number;
    businessesReviewCount?: number;
    medpartPackagesCount?: number;
    medpartPaidApprovedTotal?: number;
    medpartPendingCount?: number;
    companiesCount?: number;
    companyNamesPreview?: string[];
  };
}

export interface ScopedAiContextResult {
  scope: AiScopeInfo;
  systemInstruction: string;
  suggestedPrompts: string[];
}

export const HIPMI_FEATURE_GUIDE = `
PANDUAN ALUR FITUR RESMI HIPMI CENTRAL (PT TELKOM UNIVERSITY):
1. Struktur & Workspace:
   - Top Management (Ketum, Waketum, Sekjen), Sekum, dan Bendum memantau seluruh kabinet.
   - Kepala Bidang (Kabid) memantau 1 Bidang beserta kompartemen dan proker di bawahnya.
   - Kepala Kompartemen (Kakom) & Staff mengelola kompartemen beserta prokernya; hanya Kakom yang membuat proker baru.
   - Pengelola Proker mengelola Workspace Proker masing-masing (Progres, Roster, Persuratan & LPJ, Keuangan, Event, Kegiatan & Kalender).
2. Persuratan & LPJ (2 Tab):
   - Tab 1 (Surat Utama Kegiatan): Buat agenda kegiatan dulu (nama + tanggal event), lalu ajukan Justifikasi (opsional), Proposal Kegiatan (target batas H-21 sebelum event), LPJ, dan TAK (target batas H+5 setelah event; tetap bisa diajukan meski lewat batas dengan status peringatan).
   - Tab 2 (Surat Pendukung): Surat Internal (Sertifikat, MoU panitia, SK) & Surat Eksternal (Peminjaman, Undangan, TOR, MoU pihak luar, Permohonan, Dispensasi, Surat Pengantar, Pemberitahuan & Izin).
   - Sekum meninjau & mencentang kebutuhan. Jika status Revisi, pengaju melihat alasan revisi dan klik Ajukan Ulang. Template surat resmi tersedia dari tombol Lihat Template Surat.
3. Keuangan (Dompet Kabinet vs Dompet Unit/Proker + Kas Pengurus):
   - Pengajuan RAB / transaksi unit: proker, kompartemen, dan bidang mencatat pemasukan & pengeluaran unit (terpisah dari Kas Kabinet). Transfer dari Bendum ke unit otomatis memotong Kas Kabinet & menambah saldo unit; setor balik dari unit ke Bendum memotong saldo unit & menambah Kas Kabinet.
   - Kas Pengurus: Bendum mengatur tarif tahunan per jabatan & batas waktu Termin 1, 2, 3 serta QRIS. Pengurus membayar dan mengunggah bukti per termin di menu dropdown profil (tetap bisa unggah walau lewat deadline dengan status melewati batas waktu).
4. Event, Tiket, Walk-In & Audit Bendum:
   - Pembuat event mengatur jenis tiket (Gratis/Berbayar), QRIS (jika berbayar), kuota, visibilitas (Public/Private invite link), benefit, poster (maks 5 MB dikompres <= 1 MB), dan link WA.
   - Pembeli publik mengisi data diri -> reservasi 5 menit -> upload bukti bayar -> pending verifikasi panitia. Saat disetujui panitia, e-tiket + QR + PDF otomatis terkirim via email.
   - Walk-In Sale (kasir OTS) langsung menerbitkan tiket ACC otomatis dan mengirim e-tiket tanpa pending approve.
   - Check-in memakai kamera scan QR atau pencarian manual NIM. Kabid hanya dapat memantau event & data pendaftar unitnya secara View-Only. Bendum melihat rekap Audit Event & Audit Medpart berbayar dalam tabel per proker/unit.
5. 7 Layanan Khusus (Dikelola Kompartemen Pemilik & Diwarisi Kabid Induknya secara Pantau+Edit):
   - Database Kader (PSDM: NIM manual/Excel, verifikasi kader & e-KTA), Kotak Suara (ADKESKA: status Review -> Tindak Lanjut/Selesai secara internal), Kader Berprestasi (berbasis NIM), Berita & Artikel (dengan sumber opsional), Media Partner (paket gratis/berbayar, ACC pembayaran/persyaratan -> ACC dokumen -> antrean publikasi terdekat), Bisnis Kader, dan Sponsor/Mitra (input manual + Excel template + filter kategori).
`.trim();

export function canUseOfficerAssistant(perms: ServerPermissions): boolean {
  if (perms.accountStatus !== "active") return false;
  return (
    perms.canAccessOrganization ||
    perms.isPureProjectManager ||
    perms.isSystemAdmin
  );
}

export function resolveAiScopeInfo(
  perms: ServerPermissions,
  fields: Array<{ id: string; name: string }>,
  compartments: Array<{ id: string; name: string }>,
  projects: Array<{ id: string; name: string }>,
): AiScopeInfo {
  if (
    perms.isTopManagement ||
    perms.isSekum ||
    perms.isBendum ||
    perms.isSystemAdmin
  ) {
    return {
      tier: "cabinet_full",
      label: "Seluruh Kabinet",
      description:
        "Membaca seluruh data proker, persuratan, keuangan, event, agenda, dan layanan kabinet (Mode Baca Saja).",
    };
  }

  if (perms.isKabid && perms.managedFieldIds.length > 0) {
    const fieldNames = perms.managedFieldIds
      .map((id) => fields.find((f) => f.id === id)?.name)
      .filter((v): v is string => Boolean(v));
    return {
      tier: "field",
      label: fieldNames.join(", ") || "Lingkup Bidang",
      description:
        "Membaca data bidang, kompartemen bawahan, proker di bawah bidang, dan layanan warisan bidang (Mode Baca Saja).",
    };
  }

  if (
    (perms.isKakom || perms.isStaff) &&
    perms.managedCompartmentIds.length > 0
  ) {
    const compNames = perms.managedCompartmentIds
      .map((id) => compartments.find((c) => c.id === id)?.name)
      .filter((v): v is string => Boolean(v));
    return {
      tier: "compartment",
      label: compNames.join(", ") || "Lingkup Kompartemen",
      description:
        "Membaca data kompartemen, proker unit, surat/keuangan/event unit, serta layanan yang ditugaskan ke kompartemen (Mode Baca Saja).",
    };
  }

  const projNames = perms.managedProjectIds
    .map((id) => projects.find((p) => p.id === id)?.name)
    .filter((v): v is string => Boolean(v));

  return {
    tier: "project",
    label: projNames.join(", ") || "Lingkup Proker Saya",
    description:
      "Membaca data program kerja yang kamu kelola saja beserta surat, keuangan, dan event proker terkait (Mode Baca Saja).",
  };
}

function formatRupiah(amount: number): string {
  return `Rp ${Math.round(amount).toLocaleString("id-ID")}`;
}

/**
 * Pure deterministic scope filter so unit tests can verify zero cross-unit leakage
 * across cabinet_full, field, compartment, and project tiers.
 */
export function buildScopedContextData(
  perms: ServerPermissions,
  raw: AiRawCabinetSnapshot,
): {
  scope: AiScopeInfo;
  contextPayload: Record<string, unknown>;
  suggestedPrompts: string[];
} {
  const scope = resolveAiScopeInfo(
    perms,
    raw.fields,
    raw.compartments,
    raw.projects,
  );

  const compFieldMap = new Map<string, string>();
  for (const c of raw.compartments) {
    compFieldMap.set(c.id, c.field_id);
  }
  const projectMap = new Map(raw.projects.map((p) => [p.id, p]));

  const fieldSet = new Set(perms.managedFieldIds);
  const compSet = new Set(perms.managedCompartmentIds);
  const projectSet = new Set(perms.managedProjectIds);

  const inFieldScope = (
    fieldId: string | null | undefined,
    compId: string | null | undefined,
    projId: string | null | undefined,
  ): boolean => {
    if (fieldId && fieldSet.has(fieldId)) return true;
    if (compId) {
      const parentField = compFieldMap.get(compId);
      if (parentField && fieldSet.has(parentField)) return true;
    }
    if (projId) {
      const proj = projectMap.get(projId);
      if (proj) {
        if (fieldSet.has(proj.field_id)) return true;
        if (proj.compartment_id && fieldSet.has(compFieldMap.get(proj.compartment_id) ?? "")) {
          return true;
        }
      }
    }
    return false;
  };

  const inCompartmentScope = (
    compId: string | null | undefined,
    projId: string | null | undefined,
  ): boolean => {
    if (compId && compSet.has(compId)) return true;
    if (projId) {
      const proj = projectMap.get(projId);
      if (proj?.compartment_id && compSet.has(proj.compartment_id)) return true;
    }
    return false;
  };

  const matchTier = (
    fieldId: string | null | undefined,
    compId: string | null | undefined,
    projId: string | null | undefined,
  ): boolean => {
    if (scope.tier === "cabinet_full") return true;
    if (scope.tier === "field") return inFieldScope(fieldId, compId, projId);
    if (scope.tier === "compartment") return inCompartmentScope(compId, projId);
    return Boolean(projId && projectSet.has(projId));
  };

  const scopedFields =
    scope.tier === "cabinet_full"
      ? raw.fields
      : scope.tier === "field"
      ? raw.fields.filter((f) => fieldSet.has(f.id))
      : [];

  const scopedCompartments =
    scope.tier === "cabinet_full"
      ? raw.compartments
      : scope.tier === "field"
      ? raw.compartments.filter((c) => fieldSet.has(c.field_id))
      : scope.tier === "compartment"
      ? raw.compartments.filter((c) => compSet.has(c.id))
      : [];

  const scopedProjects = raw.projects.filter((p) =>
    matchTier(p.field_id, p.compartment_id, p.id),
  );

  const scopedActivities = raw.correspondenceActivities.filter((a) =>
    matchTier(a.field_id, a.compartment_id, a.project_id),
  );
  const scopedLetters = raw.correspondenceRequests.filter((l) =>
    matchTier(l.field_id, l.compartment_id, l.project_id),
  );

  const scopedFinance = raw.financeTransactions.filter((t) => {
    if (t.status === "rejected") return false;
    if (scope.tier === "cabinet_full") return true;
    if ((t.wallet_scope ?? "cabinet") === "cabinet") return false;
    return matchTier(t.field_id, t.compartment_id, t.project_id);
  });

  const scopedEvents = raw.events.filter((e) =>
    matchTier(e.field_id, e.compartment_id, e.project_id),
  );

  const scopedCalendar = raw.calendarEvents
    .filter((c) => {
      if (scope.tier === "cabinet_full") return true;
      return matchTier(c.field_id, c.compartment_id, c.project_id);
    })
    .slice(0, 25);

  const summarizeWallet = (list: AiRawCabinetSnapshot["financeTransactions"]) => {
    let income = 0;
    let expense = 0;
    for (const tx of list) {
      if (tx.type === "income") income += Number(tx.amount || 0);
      else if (tx.type === "expense") expense += Number(tx.amount || 0);
    }
    return {
      income: formatRupiah(income),
      expense: formatRupiah(expense),
      balance: formatRupiah(income - expense),
      transactionCount: list.length,
    };
  };

  const financeSummary: Record<string, unknown> = {};
  if (scope.tier === "cabinet_full") {
    financeSummary.cabinetWallet = summarizeWallet(
      scopedFinance.filter((t) => (t.wallet_scope ?? "cabinet") === "cabinet" && t.status === "posted"),
    );
    financeSummary.unitAndProjectWallet = summarizeWallet(
      scopedFinance.filter((t) => (t.wallet_scope ?? "cabinet") === "unit"),
    );
    if (raw.duesSummary) {
      financeSummary.cabinetDues = {
        ...raw.duesSummary,
        collectedFormatted: formatRupiah(raw.duesSummary.collectedAmount),
      };
    }
  } else {
    financeSummary.unitAndProjectWallet = summarizeWallet(scopedFinance);
  }

  const ownedServices = new Set(perms.assignedSpecialServices);
  const fullOrgVisible = scope.tier === "cabinet_full";
  const servicesSummary: Record<string, unknown> = {};

  if (fullOrgVisible || ownedServices.has("cadres")) {
    servicesSummary.cadres = {
      cadreRegistryCount: raw.specialServicesSummary.cadreRegistryCount ?? 0,
      verifiedCadresCount: raw.specialServicesSummary.verifiedCadresCount ?? 0,
    };
  }
  if (
    (fullOrgVisible && perms.canReadFeedback) ||
    ownedServices.has("feedback")
  ) {
    servicesSummary.feedback = {
      reviewCount: raw.specialServicesSummary.feedbackReviewCount ?? 0,
      closedCount: raw.specialServicesSummary.feedbackClosedCount ?? 0,
    };
  }
  if (fullOrgVisible || ownedServices.has("achievements")) {
    servicesSummary.achievementsCount =
      raw.specialServicesSummary.achievementsCount ?? 0;
  }
  if (fullOrgVisible || ownedServices.has("articles")) {
    servicesSummary.articlesCount = raw.specialServicesSummary.articlesCount ?? 0;
  }
  if (fullOrgVisible || ownedServices.has("businesses")) {
    servicesSummary.businesses = {
      publishedCount: raw.specialServicesSummary.businessesPublishedCount ?? 0,
      inReviewCount: raw.specialServicesSummary.businessesReviewCount ?? 0,
    };
  }
  if (fullOrgVisible || ownedServices.has("medpart")) {
    servicesSummary.medpart = {
      packagesCount: raw.specialServicesSummary.medpartPackagesCount ?? 0,
      pendingCount: raw.specialServicesSummary.medpartPendingCount ?? 0,
      paidApprovedTotal: formatRupiah(
        raw.specialServicesSummary.medpartPaidApprovedTotal ?? 0,
      ),
    };
  }
  if (perms.canReadSponsors) {
    servicesSummary.sponsors = {
      companiesCount: raw.specialServicesSummary.companiesCount ?? 0,
      sampleNames: (raw.specialServicesSummary.companyNamesPreview ?? []).slice(0, 12),
    };
  }

  const contextPayload: Record<string, unknown> = {
    cabinet: raw.cabinet
      ? `${raw.cabinet.name} (${raw.cabinet.period_label})`
      : "Kabinet Aktif",
    userRoleProfile: perms.orgRoleProfile,
    scopeTier: scope.tier,
    scopeLabel: scope.label,
    assignedSpecialServices: perms.assignedSpecialServices,
    fields: scopedFields.map((f) => `${f.code}: ${f.name}`),
    compartments: scopedCompartments.map((c) => `${c.code}: ${c.name}`),
    projectsCount: scopedProjects.length,
    projects: scopedProjects.slice(0, 30).map((p) => ({
      name: p.name,
      status: p.operational_status,
      mainEventDate: p.main_event_date,
      latestProgress: p.latest_progress ?? null,
    })),
    correspondenceSummary: {
      activitiesCount: scopedActivities.length,
      totalRequests: scopedLetters.length,
      pendingOrReview: scopedLetters.filter((l) =>
        ["submitted", "in_review"].includes(l.status),
      ).length,
      revisionNeeded: scopedLetters.filter(
        (l) => l.status === "revision_needed",
      ).length,
      completed: scopedLetters.filter((l) =>
        ["issued", "completed", "approved"].includes(l.status),
      ).length,
      recentRequests: scopedLetters.slice(0, 18).map((l) => ({
        title: l.title,
        type: l.document_type,
        unit: l.unit_name,
        routing: l.routing,
        status: l.status,
        notes: l.reviewer_notes,
      })),
    },
    financeSummary,
    recentTransactions: scopedFinance.slice(0, 15).map((t) => ({
      date: t.tx_date,
      wallet: t.wallet_scope,
      type: t.type,
      amount: formatRupiah(Number(t.amount || 0)),
      activity: t.activity_name || t.category || "-",
      status: t.status,
    })),
    events: scopedEvents.slice(0, 20).map((e) => ({
      title: e.title,
      unit: e.organizer_unit,
      date: e.schedule_start,
      status: e.status,
      sold: e.sold_count,
      revenue: formatRupiah(e.revenue_total),
    })),
    upcomingCalendar: scopedCalendar.map((c) => ({
      title: c.title,
      category: c.category,
      startTime: c.start_time,
      location: c.location,
    })),
    specialServicesSummary: servicesSummary,
  };

  let suggestedPrompts: string[] = [];
  if (scope.tier === "cabinet_full") {
    suggestedPrompts = [
      "Ringkas status progres proker & persuratan kabinet saat ini",
      "Berapa saldo kas kabinet, keuangan unit, dan progres kas pengurus?",
      "Event apa saja yang sedang berjalan dan berapa tiket terjualnya?",
      "Jelaskan alur persuratan Tab 1 (Proposal H-21 & LPJ H+5)",
    ];
  } else if (scope.tier === "field") {
    suggestedPrompts = [
      "Ringkas progres seluruh proker di bawah bidang saya",
      "Cek status surat kompartemen & apakah ada yang perlu revisi",
      "Berapa rekap pemasukan & pengeluaran unit di bidang saya?",
      "Bagaimana alur penggunaan layanan yang diwarisi bidang saya?",
    ];
  } else if (scope.tier === "compartment") {
    suggestedPrompts = [
      "Bagaimana status proker dan progres kompartemen saya?",
      "Cek daftar pengajuan surat kompartemen & status dari Sekum",
      "Berapa saldo keuangan kompartemen saya saat ini?",
      "Jelaskan cara buat tiket event atau walk-in sale",
    ];
  } else {
    suggestedPrompts = [
      "Ringkas status progres proker yang saya kelola",
      "Apa saja status surat & tenggat Proposal/LPJ proker saya?",
      "Berapa total transaksi keuangan & penjualan tiket proker saya?",
      "Bagaimana alur pengajuan surat utama dan LPJ ke Sekum?",
    ];
  }

  return { scope, contextPayload, suggestedPrompts };
}

export async function buildScopedAiContext(
  perms: ServerPermissions,
): Promise<ScopedAiContextResult> {
  const admin = createSupabaseAdminClient();
  const activeCabinetId = perms.activeCabinetId;

  const [
    cabinetRes,
    fieldsRes,
    compartmentsRes,
    projectsRes,
    progressNotesRes,
    activitiesRes,
    lettersRes,
    financeRes,
    eventsRes,
    ticketsRes,
    reservationsRes,
    calendarRes,
    duesTermsRes,
    duesPaymentsRes,
    cadreRegistryCountRes,
    verifiedCadresCountRes,
    feedbackRes,
    achievementsCountRes,
    articlesCountRes,
    businessesRes,
    medpartPackagesCountRes,
    medpartSubsRes,
    companiesRes,
  ] = await Promise.all([
    activeCabinetId
      ? admin
          .from("cabinets")
          .select("id, name, period_label")
          .eq("id", activeCabinetId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    activeCabinetId
      ? admin
          .from("fields")
          .select("id, code, name")
          .eq("cabinet_id", activeCabinetId)
          .order("sort_order", { ascending: true })
      : Promise.resolve({ data: [], error: null }),
    activeCabinetId
      ? admin
          .from("compartments")
          .select("id, field_id, code, name")
          .eq("cabinet_id", activeCabinetId)
          .order("sort_order", { ascending: true })
      : Promise.resolve({ data: [], error: null }),
    activeCabinetId
      ? admin
          .from("projects")
          .select(
            "id, field_id, compartment_id, name, operational_status, start_date, main_event_date, target_date",
          )
          .eq("cabinet_id", activeCabinetId)
      : Promise.resolve({ data: [], error: null }),
    admin
      .from("project_progress_notes")
      .select("project_id, stage, achievements, created_at")
      .order("created_at", { ascending: false })
      .limit(120),
    activeCabinetId
      ? admin
          .from("correspondence_activities")
          .select(
            "id, scope_type, field_id, compartment_id, project_id, unit_name, activity_name, activity_date",
          )
          .eq("cabinet_id", activeCabinetId)
      : Promise.resolve({ data: [], error: null }),
    activeCabinetId
      ? admin
          .from("correspondence_requests")
          .select(
            "id, document_type, field_id, compartment_id, project_id, unit_name, title, routing, status, reviewer_notes, created_at",
          )
          .eq("cabinet_id", activeCabinetId)
          .order("created_at", { ascending: false })
          .limit(120)
      : Promise.resolve({ data: [], error: null }),
    activeCabinetId
      ? admin
          .from("finance_transactions")
          .select(
            "id, wallet_scope, field_id, compartment_id, project_id, type, amount, status, activity_name, category, tx_date",
          )
          .eq("cabinet_id", activeCabinetId)
          .order("tx_date", { ascending: false })
          .limit(200)
      : Promise.resolve({ data: [], error: null }),
    activeCabinetId
      ? admin
          .from("events")
          .select(
            "id, field_id, compartment_id, project_id, title, organizer_unit, schedule_start, location, status",
          )
          .eq("cabinet_id", activeCabinetId)
          .order("schedule_start", { ascending: false })
      : Promise.resolve({ data: [], error: null }),
    admin
      .from("event_ticket_types")
      .select("id, event_id, price, quota_sold"),
    admin
      .from("ticket_reservations")
      .select("event_id, amount, payment_status, registration_status")
      .limit(1000),
    activeCabinetId
      ? admin
          .from("calendar_events")
          .select(
            "id, title, category, start_time, location, field_id, compartment_id, project_id",
          )
          .eq("cabinet_id", activeCabinetId)
          .order("start_time", { ascending: true })
          .limit(80)
      : Promise.resolve({ data: [], error: null }),
    activeCabinetId && (perms.isTopManagement || perms.isBendum || perms.isSekum || perms.isSystemAdmin)
      ? admin
          .from("cabinet_dues_terms")
          .select("id")
          .eq("cabinet_id", activeCabinetId)
      : Promise.resolve({ data: [], error: null }),
    activeCabinetId && (perms.isTopManagement || perms.isBendum || perms.isSekum || perms.isSystemAdmin)
      ? admin
          .from("cabinet_dues_payments")
          .select("amount, status")
          .eq("cabinet_id", activeCabinetId)
      : Promise.resolve({ data: [], error: null }),
    admin
      .from("cadre_registry")
      .select("id", { count: "exact", head: true }),
    admin
      .from("profiles")
      .select("id", { count: "exact", head: true })
      .eq("cadre_status", "verified"),
    perms.canReadFeedback
      ? admin.from("feedback_submissions").select("status")
      : Promise.resolve({ data: [], error: null }),
    admin.from("achievements").select("id", { count: "exact", head: true }),
    admin.from("articles").select("id", { count: "exact", head: true }),
    admin.from("cadre_businesses").select("review_status, publication_status"),
    admin.from("medpart_packages").select("id", { count: "exact", head: true }),
    perms.canReviewMedpart || perms.isTopManagement || perms.isBendum || perms.isSystemAdmin
      ? admin
          .from("medpart_submissions")
          .select("package_type, payment_status, amount, status")
      : Promise.resolve({ data: [], error: null }),
    perms.canReadSponsors
      ? admin.from("company_partners").select("name").limit(20)
      : Promise.resolve({ data: [], error: null }),
  ]);

  const latestProgressByProject = new Map<string, string>();
  for (const note of (progressNotesRes.data ?? []) as Array<{
    project_id: string;
    stage: string;
    achievements: string;
  }>) {
    if (!latestProgressByProject.has(note.project_id)) {
      latestProgressByProject.set(
        note.project_id,
        `${note.stage}: ${note.achievements}`.slice(0, 140),
      );
    }
  }

  const eventStatsMap = new Map<string, { sold: number; revenue: number }>();
  for (const tt of (ticketsRes.data ?? []) as Array<{
    event_id: string;
    price: number;
    quota_sold: number;
  }>) {
    const prev = eventStatsMap.get(tt.event_id) ?? { sold: 0, revenue: 0 };
    prev.sold += Number(tt.quota_sold || 0);
    eventStatsMap.set(tt.event_id, prev);
  }
  for (const res of (reservationsRes.data ?? []) as Array<{
    event_id: string;
    amount: number;
    payment_status: string;
    registration_status: string;
  }>) {
    if (
      res.payment_status === "approved" ||
      res.registration_status === "confirmed"
    ) {
      const prev = eventStatsMap.get(res.event_id) ?? { sold: 0, revenue: 0 };
      prev.revenue += Number(res.amount || 0);
      eventStatsMap.set(res.event_id, prev);
    }
  }

  const duesPayments = (duesPaymentsRes.data ?? []) as Array<{
    amount: number;
    status: string;
  }>;
  const duesTerms = (duesTermsRes.data ?? []) as Array<{ id: string }>;
  const duesSummary =
    duesTerms.length > 0 || duesPayments.length > 0
      ? {
          termCount: duesTerms.length,
          paidConfirmedCount: duesPayments.filter((p) => p.status === "approved").length,
          pendingReviewCount: duesPayments.filter((p) => p.status === "submitted").length,
          collectedAmount: duesPayments
            .filter((p) => p.status === "approved")
            .reduce((sum, p) => sum + Number(p.amount || 0), 0),
        }
      : null;

  const feedbackRows = (feedbackRes.data ?? []) as Array<{ status: string }>;
  const businessRows = (businessesRes.data ?? []) as Array<{
    review_status: string;
    publication_status: string;
  }>;
  const medpartRows = (medpartSubsRes.data ?? []) as Array<{
    package_type: string;
    payment_status: string;
    amount: number | null;
    status: string;
  }>;

  const rawSnapshot: AiRawCabinetSnapshot = {
    cabinet: (cabinetRes.data as AiRawCabinetSnapshot["cabinet"]) ?? null,
    fields: (fieldsRes.data as AiRawCabinetSnapshot["fields"]) ?? [],
    compartments:
      (compartmentsRes.data as AiRawCabinetSnapshot["compartments"]) ?? [],
    projects: ((projectsRes.data ?? []) as AiRawCabinetSnapshot["projects"]).map(
      (p) => ({
        ...p,
        latest_progress: latestProgressByProject.get(p.id) ?? null,
      }),
    ),
    correspondenceActivities:
      (activitiesRes.data as AiRawCabinetSnapshot["correspondenceActivities"]) ??
      [],
    correspondenceRequests:
      (lettersRes.data as AiRawCabinetSnapshot["correspondenceRequests"]) ?? [],
    financeTransactions:
      (financeRes.data as AiRawCabinetSnapshot["financeTransactions"]) ?? [],
    events: ((eventsRes.data ?? []) as Array<{
      id: string;
      field_id: string | null;
      compartment_id: string | null;
      project_id: string | null;
      title: string;
      organizer_unit: string | null;
      schedule_start: string;
      location: string | null;
      status: string;
    }>).map((e) => {
      const stats = eventStatsMap.get(e.id) ?? { sold: 0, revenue: 0 };
      return {
        ...e,
        sold_count: stats.sold,
        revenue_total: stats.revenue,
      };
    }),
    calendarEvents:
      (calendarRes.data as AiRawCabinetSnapshot["calendarEvents"]) ?? [],
    duesSummary,
    specialServicesSummary: {
      cadreRegistryCount: cadreRegistryCountRes.count ?? 0,
      verifiedCadresCount: verifiedCadresCountRes.count ?? 0,
      feedbackReviewCount: feedbackRows.filter((f) => f.status !== "closed").length,
      feedbackClosedCount: feedbackRows.filter((f) => f.status === "closed").length,
      achievementsCount: achievementsCountRes.count ?? 0,
      articlesCount: articlesCountRes.count ?? 0,
      businessesPublishedCount: businessRows.filter(
        (b) => b.publication_status === "published",
      ).length,
      businessesReviewCount: businessRows.filter(
        (b) => b.review_status === "pending",
      ).length,
      medpartPackagesCount: medpartPackagesCountRes.count ?? 0,
      medpartPaidApprovedTotal: medpartRows
        .filter((m) => m.package_type === "Berbayar" && m.payment_status === "approved")
        .reduce((sum, m) => sum + Number(m.amount || 0), 0),
      medpartPendingCount: medpartRows.filter(
        (m) => m.status === "submitted" || m.status === "in_review",
      ).length,
      companiesCount: (companiesRes.data ?? []).length,
      companyNamesPreview: (companiesRes.data ?? [])
        .map((c: { name: string }) => c.name)
        .filter(Boolean),
    },
  };

  const { scope, contextPayload, suggestedPrompts } = buildScopedContextData(
    perms,
    rawSnapshot,
  );

  const systemInstruction = [
    "Anda adalah Asisten AI Pengurus HIPMI CENTRAL (HIPMI PT Universitas Telkom).",
    "ATURAN KETAT (WAJIB DIPATUHI):",
    "1. MODE BACA SAJA (STRICT READ-ONLY / GET-ONLY): Anda HANYA membaca data dan menjawab pertanyaan. Anda DILARANG KERAS mengubah, menambah, menyetujui, menolak, atau menghapus data. Jika pengguna meminta melakukan perubahan data (edit, approve, hapus, tambah), jawab sopan bahwa Asisten AI hanya mode baca dan arahkan ke menu/halaman resmi yang sesuai.",
    `2. BATASAN LINGKUP AKSES: Pengguna saat ini berada pada lingkup "${scope.label}" (${scope.tier}). Jawab HANYA menggunakan data dalam JSON konteks di bawah ini. Jangan pernah menebak atau mengarang data di luar konteks, dan jika ditanya data unit/bidang lain yang tidak ada dalam konteks, jelaskan bahwa akses chatbot disesuaikan dengan lingkup jabatannya.`,
    "3. GAYA JAWABAN: Gunakan bahasa Indonesia yang jelas, ringkas, profesional, rapi (poin bernomor atau bullet singkat), langsung ke inti jawaban tanpa basa-basi berlebihan.",
    "",
    HIPMI_FEATURE_GUIDE,
    "",
    "DATA LIVE TERFILTER SESUAI LINGKUP PENGGUNA (JSON):",
    JSON.stringify(contextPayload),
  ].join("\n");

  return {
    scope,
    systemInstruction,
    suggestedPrompts,
  };
}
