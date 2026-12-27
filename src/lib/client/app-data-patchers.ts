import type {
  BootstrapCabinet,
  BootstrapCompanyPartner,
  BootstrapCompartment,
  BootstrapEvent,
  BootstrapField,
  BootstrapMedpartPackage,
  BootstrapPayload,
  BootstrapProject,
} from "@/types/bootstrap";
import type {
  AchievementItem,
  ArticleItem,
  CadreBusiness,
  CorrespondenceActivity,
  CorrespondenceRequest,
  CorrespondenceTemplate,
  DocumentItem,
  EventTicketType,
  FeedbackItem,
  FinanceTransaction,
  FundRequest,
  LPJItem,
  MedpartDocumentStatus,
  MedpartGateStatus,
  MedpartRequirementProof,
  MedpartSubmission,
} from "@/types/domain";

export const PUBLIC_MIRRORED_SLICES: ReadonlySet<keyof BootstrapPayload> = new Set([
  "cabinets",
  "leadershipProfiles",
  "fields",
  "compartments",
  "projects",
  "projectProgressNotes",
  "calendarEvents",
  "events",
  "ticketTypes",
  "articles",
  "businesses",
  "achievements",
  "medpartPackages",
  "cmsSettings",
]);

export function isPublicMirroredSlice(key: keyof BootstrapPayload): boolean {
  return PUBLIC_MIRRORED_SLICES.has(key);
}

export function upsertEntityInSlice<T extends { id: string }>(
  list: readonly T[],
  item: T,
  position: "prepend" | "append" = "append",
): T[] {
  const index = list.findIndex((existing) => existing.id === item.id);
  if (index >= 0) {
    const next = list.slice();
    next[index] = item;
    return next;
  }
  return position === "prepend" ? [item, ...list] : [...list, item];
}

export function patchEntityInSlice<T extends { id: string }>(
  list: readonly T[],
  id: string,
  patch: Partial<T> | ((current: T) => T),
): T[] {
  let changed = false;
  const next = list.map((item) => {
    if (item.id !== id) return item;
    changed = true;
    return typeof patch === "function" ? patch(item) : { ...item, ...patch };
  });
  return changed ? next : [...list];
}

export function removeEntityFromSlice<T extends { id: string }>(
  list: readonly T[],
  id: string,
): T[] {
  return list.filter((item) => item.id !== id);
}

export interface OptimisticSliceUpdateOptions<TResult, TSnapshot> {
  getState: () => BootstrapPayload;
  applyPatch: (
    updater: (prev: BootstrapPayload) => BootstrapPayload,
    options?: { touchesPublicSlice?: boolean },
  ) => void;
  captureSnapshot: (prev: BootstrapPayload) => TSnapshot;
  applyOptimistic: (prev: BootstrapPayload) => BootstrapPayload;
  rollback: (prev: BootstrapPayload, snapshot: TSnapshot) => BootstrapPayload;
  request: () => Promise<TResult>;
  applyConfirmed?: (prev: BootstrapPayload, result: TResult) => BootstrapPayload;
  touchesPublicSlice?: boolean;
}

export async function executeOptimisticSliceUpdate<TResult, TSnapshot>(
  opts: OptimisticSliceUpdateOptions<TResult, TSnapshot>,
): Promise<TResult> {
  const snapshot = opts.captureSnapshot(opts.getState());
  const patchOpts = opts.touchesPublicSlice ? { touchesPublicSlice: true } : undefined;
  opts.applyPatch(opts.applyOptimistic, patchOpts);

  try {
    const result = await opts.request();
    if (opts.applyConfirmed) {
      opts.applyPatch((prev) => opts.applyConfirmed!(prev, result), patchOpts);
    }
    return result;
  } catch (error) {
    opts.applyPatch((prev) => opts.rollback(prev, snapshot), patchOpts);
    throw error;
  }
}

type UnknownRecord = Record<string, unknown>;

function str(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function nullableStr(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function num(value: unknown, fallback = 0): number {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim()) {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return fallback;
}

function strArr(value: unknown, fallback: string[] = []): string[] {
  if (!Array.isArray(value)) return fallback;
  return value.filter((item): item is string => typeof item === "string");
}

export function normalizeFieldFromApi(
  raw: UnknownRecord,
  existing?: BootstrapField,
): BootstrapField {
  const iconUrl =
    str(raw.icon_path) ||
    str(raw.icon_url) ||
    existing?.icon_path ||
    "";
  return {
    ...(existing ?? ({} as BootstrapField)),
    id: str(raw.id, existing?.id),
    cabinet_id: str(raw.cabinet_id, existing?.cabinet_id),
    code: str(raw.code, existing?.code),
    name: str(raw.name, existing?.name),
    leader_name: str(raw.leader_name, existing?.leader_name ?? ""),
    leader_user_id: str(raw.leader_user_id, existing?.leader_user_id ?? ""),
    description: str(raw.description, existing?.description ?? ""),
    mandate: str(raw.mandate, existing?.mandate ?? ""),
    focus_areas: raw.focus_areas !== undefined ? strArr(raw.focus_areas) : (existing?.focus_areas ?? []),
    theme_color: raw.theme_color !== undefined ? nullableStr(raw.theme_color) : (existing?.theme_color ?? null),
    icon_key: raw.icon_key !== undefined ? nullableStr(raw.icon_key) : (existing?.icon_key ?? null),
    icon_path: iconUrl,
    sort_order: num(raw.sort_order, existing?.sort_order ?? 0),
  };
}

export function normalizeCompartmentFromApi(
  raw: UnknownRecord,
  existing?: BootstrapCompartment,
): BootstrapCompartment {
  return {
    ...(existing ?? ({} as BootstrapCompartment)),
    id: str(raw.id, existing?.id),
    field_id: str(raw.field_id, existing?.field_id),
    cabinet_id: str(raw.cabinet_id, existing?.cabinet_id),
    code: str(raw.code, existing?.code),
    name: str(raw.name, existing?.name),
    leader_name: str(raw.leader_name, existing?.leader_name ?? ""),
    leader_user_id: str(raw.leader_user_id, existing?.leader_user_id ?? ""),
    description: str(raw.description, existing?.description ?? ""),
    sort_order: num(raw.sort_order, existing?.sort_order ?? 0),
  };
}

export function normalizeProjectFromApi(
  raw: UnknownRecord,
  existing?: BootstrapProject,
): BootstrapProject {
  return {
    ...(existing ?? ({} as BootstrapProject)),
    id: str(raw.id, existing?.id),
    compartment_id: str(raw.compartment_id, existing?.compartment_id),
    field_id: str(raw.field_id, existing?.field_id),
    cabinet_id: str(raw.cabinet_id, existing?.cabinet_id),
    name: str(raw.name, existing?.name),
    purpose: str(raw.purpose, existing?.purpose ?? ""),
    description: str(raw.description, existing?.description ?? ""),
    lead_name: raw.lead_name !== undefined ? str(raw.lead_name) : existing?.lead_name,
    start_date: str(raw.start_date, existing?.start_date ?? ""),
    main_event_date: str(raw.main_event_date, existing?.main_event_date ?? ""),
    target_date: str(raw.target_date, existing?.target_date ?? ""),
    hide_main_event_date_public:
      typeof raw.hide_main_event_date_public === "boolean"
        ? raw.hide_main_event_date_public
        : (existing?.hide_main_event_date_public ?? false),
    location: str(raw.location, existing?.location ?? ""),
    logo_key: raw.logo_key !== undefined ? nullableStr(raw.logo_key) : (existing?.logo_key ?? null),
    cover_key: raw.cover_key !== undefined ? nullableStr(raw.cover_key) : (existing?.cover_key ?? null),
    logo_url: str(raw.logo_url) || existing?.logo_url,
    cover_url: str(raw.cover_url) || existing?.cover_url,
    tag: raw.tag !== undefined ? nullableStr(raw.tag) : existing?.tag,
    operational_status: str(
      raw.operational_status,
      existing?.operational_status ?? "planned",
    ) as BootstrapProject["operational_status"],
    publication_status: str(
      raw.publication_status,
      existing?.publication_status ?? "unpublished",
    ) as BootstrapProject["publication_status"],
  };
}

export function normalizeEventFromApi(
  raw: UnknownRecord,
  existing?: BootstrapEvent,
): BootstrapEvent {
  return {
    ...(existing ?? ({} as BootstrapEvent)),
    id: str(raw.id, existing?.id),
    cabinet_id: str(raw.cabinet_id, existing?.cabinet_id ?? ""),
    project_id: raw.project_id !== undefined ? (nullableStr(raw.project_id) ?? undefined) : existing?.project_id,
    field_id: raw.field_id !== undefined ? (nullableStr(raw.field_id) ?? undefined) : existing?.field_id,
    compartment_id: raw.compartment_id !== undefined ? (nullableStr(raw.compartment_id) ?? undefined) : existing?.compartment_id,
    title: str(raw.title, existing?.title),
    description: str(raw.description, existing?.description ?? ""),
    organizer_unit: str(raw.organizer_unit, existing?.organizer_unit ?? ""),
    lead_organizer_user_id: str(
      raw.lead_organizer_user_id,
      existing?.lead_organizer_user_id ?? "",
    ),
    poster_key: raw.poster_key !== undefined ? nullableStr(raw.poster_key) : (existing?.poster_key ?? null),
    poster_url: str(raw.poster_url) || existing?.poster_url || "",
    qris_image_key:
      raw.qris_image_key !== undefined ? nullableStr(raw.qris_image_key) : (existing?.qris_image_key ?? null),
    qris_image_url:
      raw.qris_image_url !== undefined ? nullableStr(raw.qris_image_url) : (existing?.qris_image_url ?? null),
    qris_demo_image:
      str(raw.qris_image_url) || str(raw.qris_demo_image) || existing?.qris_demo_image,
    category: str(raw.category, existing?.category ?? "gratis") as BootstrapEvent["category"],
    schedule_start: str(raw.schedule_start, existing?.schedule_start ?? ""),
    schedule_end: str(raw.schedule_end, existing?.schedule_end ?? ""),
    location: str(raw.location, existing?.location ?? ""),
    public_terms: str(raw.public_terms, existing?.public_terms ?? ""),
    benefits: raw.benefits !== undefined ? strArr(raw.benefits) : (existing?.benefits ?? []),
    whatsapp_group_url:
      raw.whatsapp_group_url !== undefined
        ? (nullableStr(raw.whatsapp_group_url) ?? null)
        : (existing?.whatsapp_group_url ?? null),
    visibility: str(raw.visibility, existing?.visibility ?? "public") as BootstrapEvent["visibility"],
    ticket_visibility:
      raw.ticket_visibility !== undefined
        ? (str(raw.ticket_visibility, "public") as "public" | "private")
        : (existing?.ticket_visibility ?? "public"),
    invite_token:
      raw.invite_token !== undefined
        ? (nullableStr(raw.invite_token) ?? null)
        : (existing?.invite_token ?? null),
    status: str(raw.status, existing?.status ?? "draft") as BootstrapEvent["status"],
    has_certificate:
      typeof raw.has_certificate === "boolean"
        ? raw.has_certificate
        : (existing?.has_certificate ?? false),
  };
}

export function normalizeTicketTypeFromApi(
  raw: UnknownRecord,
  existing?: EventTicketType,
): EventTicketType {
  return {
    ...(existing ?? ({} as EventTicketType)),
    id: str(raw.id, existing?.id),
    event_id: str(raw.event_id, existing?.event_id),
    name: str(raw.name, existing?.name),
    description: str(raw.description, existing?.description ?? ""),
    price: num(raw.price, existing?.price ?? 0),
    quota_total: num(raw.quota_total, existing?.quota_total ?? 0),
    quota_reserved: num(raw.quota_reserved, existing?.quota_reserved ?? 0),
    quota_sold: num(raw.quota_sold, existing?.quota_sold ?? 0),
    sales_start: str(raw.sales_start, existing?.sales_start ?? ""),
    sales_end: str(raw.sales_end, existing?.sales_end ?? ""),
    sales_phase:
      raw.sales_phase === "coming_soon" ||
      raw.sales_phase === "open" ||
      raw.sales_phase === "closed"
        ? raw.sales_phase
        : existing?.sales_phase,
    status: str(raw.status, existing?.status ?? "open") as EventTicketType["status"],
  };
}

export function normalizeCorrespondenceTemplateFromApi(
  raw: UnknownRecord,
  existing?: CorrespondenceTemplate,
): CorrespondenceTemplate {
  return {
    ...(existing ?? ({} as CorrespondenceTemplate)),
    id: str(raw.id, existing?.id),
    cabinet_id: str(raw.cabinet_id, existing?.cabinet_id ?? ""),
    name: str(raw.name, existing?.name ?? ""),
    template_url: str(raw.template_url, existing?.template_url ?? ""),
    description: str(raw.description, existing?.description ?? ""),
    created_by: str(raw.created_by, existing?.created_by ?? ""),
    created_at: str(raw.created_at, existing?.created_at ?? ""),
    updated_at: str(raw.updated_at, existing?.updated_at ?? ""),
  };
}

export function normalizeCorrespondenceActivityFromApi(
  raw: UnknownRecord,
  existing?: CorrespondenceActivity,
): CorrespondenceActivity {
  return {
    ...(existing ?? ({} as CorrespondenceActivity)),
    id: str(raw.id, existing?.id),
    cabinet_id: str(raw.cabinet_id, existing?.cabinet_id ?? ""),
    scope_type: str(
      raw.scope_type,
      existing?.scope_type ?? "compartment",
    ) as CorrespondenceActivity["scope_type"],
    project_id:
      raw.project_id !== undefined
        ? (nullableStr(raw.project_id) ?? undefined)
        : existing?.project_id,
    compartment_id:
      raw.compartment_id !== undefined
        ? (nullableStr(raw.compartment_id) ?? undefined)
        : existing?.compartment_id,
    field_id:
      raw.field_id !== undefined
        ? (nullableStr(raw.field_id) ?? undefined)
        : existing?.field_id,
    unit_name: str(raw.unit_name, existing?.unit_name ?? ""),
    created_by: str(raw.created_by, existing?.created_by ?? ""),
    creator_name:
      raw.creator_name !== undefined
        ? (nullableStr(raw.creator_name) ?? undefined)
        : existing?.creator_name,
    activity_name: str(raw.activity_name, existing?.activity_name ?? ""),
    activity_date: str(raw.activity_date, existing?.activity_date ?? "").slice(0, 10),
    created_at: str(raw.created_at, existing?.created_at ?? ""),
    updated_at: str(raw.updated_at, existing?.updated_at ?? ""),
  };
}

export function normalizeCorrespondenceFromApi(
  raw: UnknownRecord,
  existing?: CorrespondenceRequest,
): CorrespondenceRequest {
  const rawChecklists = raw.correspondence_checklists ?? raw.checklist;
  const checklist = Array.isArray(rawChecklists)
    ? rawChecklists.map((c) => {
      const rec = c as UnknownRecord;
      return {
        id: nullableStr(rec.id) ?? undefined,
        item: str(rec.item) || str(rec.item_label),
        checked:
          typeof rec.checked === "boolean"
            ? rec.checked
            : Boolean(rec.is_checked),
      };
    })
    : (existing?.checklist ?? []);

  return {
    ...(existing ?? ({} as CorrespondenceRequest)),
    id: str(raw.id, existing?.id),
    cabinet_id: str(raw.cabinet_id, existing?.cabinet_id ?? ""),
    activity_id:
      raw.activity_id !== undefined
        ? (nullableStr(raw.activity_id) ?? undefined)
        : existing?.activity_id,
    document_type:
      raw.document_type !== undefined
        ? (nullableStr(raw.document_type) as CorrespondenceRequest["document_type"]) ?? undefined
        : existing?.document_type,
    compartment_id:
      raw.compartment_id !== undefined
        ? (nullableStr(raw.compartment_id) ?? undefined)
        : existing?.compartment_id,
    field_id:
      raw.field_id !== undefined
        ? (nullableStr(raw.field_id) ?? undefined)
        : existing?.field_id,
    project_id:
      raw.project_id !== undefined
        ? (nullableStr(raw.project_id) ?? undefined)
        : existing?.project_id,
    submitter_user_id: str(
      raw.submitter_user_id,
      existing?.submitter_user_id ?? "",
    ),
    submitter_name: str(raw.submitter_name, existing?.submitter_name ?? ""),
    unit_name: str(raw.unit_name, existing?.unit_name ?? ""),
    title: str(raw.title, existing?.title ?? ""),
    purpose: str(raw.purpose, str(raw.title, existing?.purpose ?? "")),
    routing: str(
      raw.routing,
      existing?.routing ?? "Surat Umum",
    ) as CorrespondenceRequest["routing"],
    description: str(raw.description, existing?.description ?? ""),
    document_url:
      str(raw.document_url) ||
      str(raw.document_external_url) ||
      existing?.document_url ||
      "",
    document_key:
      raw.document_key !== undefined
        ? (nullableStr(raw.document_key) ?? undefined)
        : existing?.document_key,
    document_external_url:
      raw.document_external_url !== undefined
        ? (nullableStr(raw.document_external_url) ?? undefined)
        : existing?.document_external_url,
    destination_scope:
      (nullableStr(raw.destination_scope) as CorrespondenceRequest["destination_scope"]) ??
      existing?.destination_scope,
    destination_target:
      raw.destination_target !== undefined
        ? (nullableStr(raw.destination_target) ?? undefined)
        : existing?.destination_target,
    event_name:
      raw.event_name !== undefined
        ? (nullableStr(raw.event_name) ?? undefined)
        : existing?.event_name,
    status: str(raw.status, existing?.status ?? "submitted") as CorrespondenceRequest["status"],
    checklist,
    reviewer_notes:
      raw.reviewer_notes !== undefined
        ? (nullableStr(raw.reviewer_notes) ?? undefined)
        : existing?.reviewer_notes,
    ditmawa_status:
      (nullableStr(raw.ditmawa_status) as CorrespondenceRequest["ditmawa_status"]) ??
      existing?.ditmawa_status,
    ditmawa_notes:
      raw.ditmawa_notes !== undefined
        ? (nullableStr(raw.ditmawa_notes) ?? undefined)
        : existing?.ditmawa_notes,
    created_at: str(raw.created_at, existing?.created_at ?? ""),
    updated_at: str(raw.updated_at, existing?.updated_at ?? ""),
  };
}

export function normalizeFundRequestFromApi(
  raw: UnknownRecord,
  existing?: FundRequest,
): FundRequest {
  const rawItems = raw.fund_request_items ?? raw.items;
  const items = Array.isArray(rawItems)
    ? rawItems.map((it) => {
      const rec = it as UnknownRecord;
      return {
        description: str(rec.description),
        amount: num(rec.amount, 0),
      };
    })
    : (existing?.items ?? []);

  const rawTranches = raw.fund_disbursement_tranches ?? raw.tranches;
  const tranches = Array.isArray(rawTranches)
    ? rawTranches.map((tr) => {
      const rec = tr as UnknownRecord;
      return {
        id: nullableStr(rec.id) ?? undefined,
        tranche_number: num(rec.tranche_number, 1),
        amount: num(rec.amount, 0),
        disbursement_status: str(
          rec.disbursement_status ?? rec.status,
          "pending",
        ) as FundRequest["tranches"][number]["disbursement_status"],
        proof_object_key: nullableStr(rec.proof_object_key) ?? undefined,
        proof_file_name: nullableStr(rec.proof_file_name) ?? undefined,
        transferred_at: nullableStr(rec.transferred_at) ?? undefined,
        confirmed_at: nullableStr(rec.confirmed_at) ?? undefined,
      };
    })
    : (existing?.tranches ?? []);

  return {
    ...(existing ?? ({} as FundRequest)),
    id: str(raw.id, existing?.id),
    cabinet_id: str(raw.cabinet_id, existing?.cabinet_id ?? ""),
    submitter_user_id: str(
      raw.submitter_user_id,
      existing?.submitter_user_id ?? "",
    ),
    submitter_name: str(raw.submitter_name, existing?.submitter_name ?? ""),
    unit_name: str(raw.unit_name, existing?.unit_name ?? ""),
    project_id:
      raw.project_id !== undefined
        ? (nullableStr(raw.project_id) ?? undefined)
        : existing?.project_id,
    purpose: str(raw.purpose, existing?.purpose ?? ""),
    requested_amount: num(raw.requested_amount, existing?.requested_amount ?? 0),
    approved_amount:
      raw.approved_amount !== undefined && raw.approved_amount !== null
        ? num(raw.approved_amount)
        : existing?.approved_amount,
    items,
    proposal_url:
      str(raw.proposal_url) ||
      str(raw.proposal_file_key) ||
      existing?.proposal_url ||
      "",
    status: str(raw.status, existing?.status ?? "submitted") as FundRequest["status"],
    reviewer_notes:
      raw.reviewer_notes !== undefined
        ? (nullableStr(raw.reviewer_notes) ?? undefined)
        : existing?.reviewer_notes,
    disbursement_bank:
      raw.disbursement_bank !== undefined
        ? (nullableStr(raw.disbursement_bank) ?? undefined)
        : existing?.disbursement_bank,
    disbursement_account_number:
      raw.disbursement_account_number !== undefined
        ? (nullableStr(raw.disbursement_account_number) ?? undefined)
        : existing?.disbursement_account_number,
    tranches,
    created_at: str(raw.created_at, existing?.created_at ?? ""),
    updated_at: str(raw.updated_at, existing?.updated_at ?? ""),
  };
}

export function normalizeFinanceTxFromApi(
  raw: UnknownRecord,
  existing?: FinanceTransaction,
): FinanceTransaction {
  return {
    ...(existing ?? ({} as FinanceTransaction)),
    id: str(raw.id, existing?.id),
    cabinet_id: str(raw.cabinet_id, existing?.cabinet_id ?? ""),
    unit_id:
      raw.unit_id !== undefined
        ? (nullableStr(raw.unit_id) ?? undefined)
        : (nullableStr(raw.compartment_id) ?? nullableStr(raw.field_id) ?? existing?.unit_id),
    field_id:
      raw.field_id !== undefined
        ? (nullableStr(raw.field_id) ?? undefined)
        : existing?.field_id,
    compartment_id:
      raw.compartment_id !== undefined
        ? (nullableStr(raw.compartment_id) ?? undefined)
        : existing?.compartment_id,
    project_id:
      raw.project_id !== undefined
        ? (nullableStr(raw.project_id) ?? undefined)
        : existing?.project_id,
    event_id:
      raw.event_id !== undefined
        ? (nullableStr(raw.event_id) ?? undefined)
        : existing?.event_id,
    tranche_id:
      raw.tranche_id !== undefined
        ? (nullableStr(raw.tranche_id) ?? undefined)
        : existing?.tranche_id,
    date: str(raw.date) || str(raw.tx_date) || existing?.date || "",
    type: str(raw.type, existing?.type ?? "expense") as FinanceTransaction["type"],
    wallet_scope:
      raw.wallet_scope !== undefined
        ? (str(raw.wallet_scope) as FinanceTransaction["wallet_scope"])
        : existing?.wallet_scope,
    transfer_kind:
      raw.transfer_kind !== undefined
        ? (str(raw.transfer_kind) as FinanceTransaction["transfer_kind"])
        : existing?.transfer_kind,
    activity_name:
      raw.activity_name !== undefined
        ? str(raw.activity_name, "")
        : (existing?.activity_name ?? ""),
    category: str(raw.category, existing?.category ?? ""),
    amount: num(raw.amount, existing?.amount ?? 0),
    description: str(raw.description, existing?.description ?? ""),
    source_account: str(raw.source_account, existing?.source_account ?? ""),
    destination_account:
      raw.destination_account !== undefined
        ? (nullableStr(raw.destination_account) ?? undefined)
        : existing?.destination_account,
    status: str(raw.status, existing?.status ?? "posted") as FinanceTransaction["status"],
    reference_id:
      raw.reference_id !== undefined
        ? (nullableStr(raw.reference_id) ?? undefined)
        : (nullableStr(raw.reference_code) ?? existing?.reference_id),
    linked_transaction_id:
      raw.linked_transaction_id !== undefined
        ? (nullableStr(raw.linked_transaction_id) ?? undefined)
        : existing?.linked_transaction_id,
    proof_object_key:
      raw.proof_object_key !== undefined
        ? (nullableStr(raw.proof_object_key) ?? undefined)
        : existing?.proof_object_key,
    proof_file_name:
      raw.proof_file_name !== undefined
        ? (nullableStr(raw.proof_file_name) ?? undefined)
        : existing?.proof_file_name,
    proof_external_url:
      raw.proof_external_url !== undefined
        ? (nullableStr(raw.proof_external_url) ?? undefined)
        : existing?.proof_external_url,
    proof_preview_url:
      str(raw.proof_preview_url) || existing?.proof_preview_url,
    rejection_reason:
      raw.rejection_reason !== undefined
        ? (nullableStr(raw.rejection_reason) ?? undefined)
        : existing?.rejection_reason,
  };
}

export function normalizeCabinetFromApi(
  raw: UnknownRecord,
  existing?: BootstrapCabinet,
): BootstrapCabinet {
  return {
    ...(existing ?? ({} as BootstrapCabinet)),
    id: str(raw.id, existing?.id),
    name: str(raw.name, existing?.name),
    period_label: str(raw.period_label, existing?.period_label ?? ""),
    period: str(raw.period_label) || str(raw.period) || existing?.period,
    logo_key: raw.logo_key !== undefined ? nullableStr(raw.logo_key) : (existing?.logo_key ?? null),
    logo: str(raw.logo) || str(raw.logo_url) || existing?.logo || "",
    philosophy: str(raw.philosophy, existing?.philosophy ?? ""),
    vision: str(raw.vision, existing?.vision ?? ""),
    mission: raw.mission !== undefined ? strArr(raw.mission) : (existing?.mission ?? []),
    logo_mindmap_items: Array.isArray(raw.logo_mindmap_items)
      ? (raw.logo_mindmap_items as BootstrapCabinet["logo_mindmap_items"])
      : (existing?.logo_mindmap_items ?? []),
    period_start: str(raw.period_start, existing?.period_start ?? ""),
    period_end: str(raw.period_end, existing?.period_end ?? ""),
    status: str(raw.status, existing?.status ?? "active") as BootstrapCabinet["status"],
    archived_at:
      raw.archived_at !== undefined ? nullableStr(raw.archived_at) : (existing?.archived_at ?? null),
  };
}

export function normalizeArticleFromApi(
  raw: UnknownRecord,
  existing?: ArticleItem,
): ArticleItem {
  return {
    ...(existing ?? ({} as ArticleItem)),
    id: str(raw.id, existing?.id),
    title: str(raw.title, existing?.title),
    slug: str(raw.slug, existing?.slug ?? ""),
    excerpt: str(raw.excerpt, existing?.excerpt ?? ""),
    body: str(raw.body, existing?.body ?? ""),
    cover_url: str(raw.cover_url) || existing?.cover_url || "",
    source_url:
      raw.source_url !== undefined
        ? (nullableStr(raw.source_url) ?? undefined)
        : existing?.source_url,
    category: str(raw.category, existing?.category ?? ""),
    author_name: str(raw.author_name, existing?.author_name ?? ""),
    status: str(raw.status, existing?.status ?? "draft") as ArticleItem["status"],
    published_at:
      raw.published_at !== undefined
        ? (nullableStr(raw.published_at) ?? undefined)
        : existing?.published_at,
    created_at: str(raw.created_at, existing?.created_at ?? ""),
  };
}

export function normalizeAchievementFromApi(
  raw: UnknownRecord,
  existing?: AchievementItem,
): AchievementItem {
  const rawCadres = Array.isArray(raw.achievement_cadres)
    ? (raw.achievement_cadres as AchievementItem["achievement_cadres"])
    : existing?.achievement_cadres;
  const derivedNames = rawCadres
    ? rawCadres.map((c) => c.cadre_name_snapshot).filter(Boolean)
    : [];
  const derivedNims = rawCadres
    ? rawCadres
        .map((c) => c.cadre_nim_snapshot?.trim() || "")
        .filter(Boolean)
    : [];
  return {
    ...(existing ?? ({} as AchievementItem)),
    id: str(raw.id, existing?.id),
    title: str(raw.title, existing?.title),
    category: str(raw.category, existing?.category ?? ""),
    level: str(raw.level, existing?.level ?? "Universitas") as AchievementItem["level"],
    year: str(raw.year, existing?.year ?? ""),
    description: str(raw.description, existing?.description ?? ""),
    linked_cadre_ids:
      raw.linked_cadre_ids !== undefined
        ? strArr(raw.linked_cadre_ids)
        : (existing?.linked_cadre_ids ?? []),
    cadre_names:
      raw.cadre_names !== undefined
        ? strArr(raw.cadre_names)
        : derivedNames.length > 0
          ? derivedNames
          : (existing?.cadre_names ?? []),
    cadre_nims:
      raw.cadre_nims !== undefined
        ? strArr(raw.cadre_nims)
        : derivedNims.length > 0
          ? derivedNims
          : (existing?.cadre_nims ?? []),
    achievement_cadres: rawCadres,
    documentation_url:
      str(raw.documentation_url) || existing?.documentation_url || "",
    status: str(raw.status, existing?.status ?? "draft") as AchievementItem["status"],
    published_at:
      raw.published_at !== undefined
        ? (nullableStr(raw.published_at) ?? undefined)
        : existing?.published_at,
  };
}

export function normalizeBusinessFromApi(
  raw: UnknownRecord,
  existing?: CadreBusiness,
): CadreBusiness {
  return {
    ...(existing ?? ({} as CadreBusiness)),
    id: str(raw.id, existing?.id),
    owner_user_id: str(raw.owner_user_id, existing?.owner_user_id ?? ""),
    owner_name: str(raw.owner_name, existing?.owner_name ?? ""),
    name: str(raw.name, existing?.name),
    category: str(raw.category, existing?.category ?? ""),
    description: str(raw.description, existing?.description ?? ""),
    image_url: str(raw.image_url) || existing?.image_url || "",
    products_services:
      raw.products_services !== undefined
        ? strArr(raw.products_services)
        : (existing?.products_services ?? []),
    contact_public: str(raw.contact_public, existing?.contact_public ?? ""),
    social_links: Array.isArray(raw.social_links)
      ? (raw.social_links as CadreBusiness["social_links"])
      : (existing?.social_links ?? []),
    review_status: str(
      raw.review_status,
      existing?.review_status ?? "draft",
    ) as CadreBusiness["review_status"],
    publication_status: str(
      raw.publication_status,
      existing?.publication_status ?? "unpublished",
    ) as CadreBusiness["publication_status"],
    reviewer_notes:
      raw.reviewer_notes !== undefined
        ? (nullableStr(raw.reviewer_notes) ?? undefined)
        : existing?.reviewer_notes,
    created_at: str(raw.created_at, existing?.created_at ?? ""),
  };
}

export function normalizeCompanyFromApi(
  raw: UnknownRecord,
  existing?: BootstrapCompanyPartner,
): BootstrapCompanyPartner {
  return {
    ...(existing ?? ({} as BootstrapCompanyPartner)),
    id: str(raw.id, existing?.id),
    name: str(raw.name, existing?.name),
    category: str(raw.category, existing?.category ?? "Sponsor"),
    industry: str(raw.industry, existing?.industry ?? ""),
    social_media_url: str(raw.social_media_url, existing?.social_media_url ?? ""),
    email: str(raw.email, existing?.email ?? ""),
    whatsapp_number: str(raw.whatsapp_number, existing?.whatsapp_number ?? ""),
    address: str(raw.address, existing?.address ?? ""),
    official_contact: str(raw.official_contact, existing?.official_contact ?? ""),
    pic_private_name:
      raw.pic_private_name !== undefined
        ? nullableStr(raw.pic_private_name)
        : (existing?.pic_private_name ?? null),
    pic_private_contact:
      raw.pic_private_contact !== undefined
        ? nullableStr(raw.pic_private_contact)
        : (existing?.pic_private_contact ?? null),
    relation_status: str(
      raw.relation_status,
      existing?.relation_status ?? "Aktif",
    ) as BootstrapCompanyPartner["relation_status"],
    history_notes: Array.isArray(raw.history_notes)
      ? (raw.history_notes as BootstrapCompanyPartner["history_notes"])
      : (existing?.history_notes ?? []),
  };
}

export function normalizeDocumentFromApi(
  raw: UnknownRecord,
  existing?: DocumentItem,
): DocumentItem {
  return {
    ...(existing ?? ({} as DocumentItem)),
    id: str(raw.id, existing?.id),
    cabinet_id: str(raw.cabinet_id, existing?.cabinet_id ?? ""),
    uploader_user_id: str(raw.uploader_user_id, existing?.uploader_user_id ?? ""),
    title: str(raw.title, existing?.title),
    category: str(raw.category, existing?.category ?? "Lainnya") as DocumentItem["category"],
    file_or_url: str(raw.file_or_url) || str(raw.external_url) || existing?.file_or_url || "",
    version: num(raw.version, existing?.version ?? 1),
    status: str(raw.status, existing?.status ?? "active") as DocumentItem["status"],
    related_project_id:
      raw.related_project_id !== undefined
        ? (nullableStr(raw.related_project_id) ?? undefined)
        : existing?.related_project_id,
    created_at: str(raw.created_at, existing?.created_at ?? ""),
    updated_at: str(raw.updated_at, existing?.updated_at ?? ""),
  };
}

export function normalizeLpjFromApi(
  raw: UnknownRecord,
  existing?: LPJItem,
): LPJItem {
  return {
    ...(existing ?? ({} as LPJItem)),
    id: str(raw.id, existing?.id),
    project_id: str(raw.project_id, existing?.project_id),
    cabinet_id: str(raw.cabinet_id, existing?.cabinet_id ?? ""),
    submitter_user_id: str(raw.submitter_user_id, existing?.submitter_user_id ?? ""),
    title: str(raw.title, existing?.title),
    section_1_identity: str(raw.section_1_identity, existing?.section_1_identity ?? ""),
    section_2_summary: str(raw.section_2_summary, existing?.section_2_summary ?? ""),
    section_3_execution: str(raw.section_3_execution, existing?.section_3_execution ?? ""),
    section_4_attendance: str(raw.section_4_attendance, existing?.section_4_attendance ?? ""),
    section_5_finance: str(raw.section_5_finance, existing?.section_5_finance ?? ""),
    section_6_documentation: str(raw.section_6_documentation, existing?.section_6_documentation ?? ""),
    section_7_evaluation: str(raw.section_7_evaluation, existing?.section_7_evaluation ?? ""),
    status: str(raw.status, existing?.status ?? "draft") as LPJItem["status"],
    reviewer_user_id:
      raw.reviewer_user_id !== undefined
        ? (nullableStr(raw.reviewer_user_id) ?? undefined)
        : existing?.reviewer_user_id,
    reviewer_notes:
      raw.reviewer_notes !== undefined
        ? (nullableStr(raw.reviewer_notes) ?? undefined)
        : existing?.reviewer_notes,
    created_at: str(raw.created_at, existing?.created_at ?? ""),
    updated_at: str(raw.updated_at, existing?.updated_at ?? ""),
  };
}

export function normalizeMedpartPackageFromApi(
  raw: UnknownRecord,
  existing?: BootstrapMedpartPackage,
): BootstrapMedpartPackage {
  const activeVal =
    typeof raw.active === "boolean"
      ? raw.active
      : typeof raw.is_active === "boolean"
        ? raw.is_active
        : (existing?.active ?? true);

  const reqStr = str(raw.requirements, existing?.requirements ?? "");
  const requirementItems =
    raw.requirement_items !== undefined
      ? strArr(raw.requirement_items)
      : existing?.requirement_items && existing.requirement_items.length > 0
        ? existing.requirement_items
        : reqStr
            .split(/\r?\n|,/)
            .map((s) => s.trim())
            .filter(Boolean);

  return {
    ...(existing ?? ({} as BootstrapMedpartPackage)),
    id: str(raw.id, existing?.id),
    name: str(raw.name, existing?.name),
    type: str(raw.type, existing?.type ?? "Gratis") as BootstrapMedpartPackage["type"],
    price: num(raw.price, existing?.price ?? 0),
    description:
      raw.description !== undefined
        ? str(raw.description, "")
        : (existing?.description ?? ""),
    benefits: raw.benefits !== undefined ? strArr(raw.benefits) : (existing?.benefits ?? []),
    requirements: reqStr || requirementItems.join("\n"),
    requirement_items: requirementItems,
    active: activeVal,
    qris_note:
      raw.qris_note !== undefined
        ? (nullableStr(raw.qris_note) ?? undefined)
        : existing?.qris_note,
    qris_image_key:
      raw.qris_image_key !== undefined
        ? nullableStr(raw.qris_image_key)
        : (existing?.qris_image_key ?? null),
    qris_image_url:
      raw.qris_image_url !== undefined
        ? nullableStr(raw.qris_image_url)
        : (existing?.qris_image_url ?? null),
  };
}

function normalizeReqProofs(
  raw: unknown,
  existing?: MedpartRequirementProof[],
): MedpartRequirementProof[] {
  if (!Array.isArray(raw)) return existing ?? [];
  const list: MedpartRequirementProof[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const obj = item as UnknownRecord;
    const label = str(obj.requirement_label);
    const url = str(obj.proof_url);
    if (!label && !url) continue;
    list.push({ requirement_label: label || "Persyaratan", proof_url: url });
  }
  return list;
}

export function normalizeMedpartSubmissionFromApi(
  raw: UnknownRecord,
  existing?: MedpartSubmission,
): MedpartSubmission {
  const pkgType = str(
    raw.package_type,
    existing?.package_type ?? "Gratis",
  ) as MedpartSubmission["package_type"];
  const posterVal =
    str(raw.poster_link) ||
    str(raw.poster_url) ||
    str(raw.poster_object_key) ||
    str(raw.material_link) ||
    existing?.poster_url ||
    "";

  return {
    ...(existing ?? ({} as MedpartSubmission)),
    id: str(raw.id, existing?.id),
    package_id:
      raw.package_id !== undefined
        ? nullableStr(raw.package_id)
        : (existing?.package_id ?? null),
    tracking_code: str(raw.tracking_code, existing?.tracking_code ?? ""),
    applicant_name:
      str(raw.applicant_name) || str(raw.contact_name) || existing?.applicant_name || "",
    organization:
      str(raw.organization) || str(raw.organization_name) || existing?.organization || "",
    contact_email: str(raw.contact_email, existing?.contact_email ?? ""),
    contact_phone: str(raw.contact_phone, existing?.contact_phone ?? ""),
    event_instagram:
      raw.event_instagram !== undefined
        ? str(raw.event_instagram, "")
        : (existing?.event_instagram ?? ""),
    event_name: str(raw.event_name, existing?.event_name ?? ""),
    package_type: pkgType,
    package_name:
      str(raw.package_name) ||
      str(raw.package_name_snapshot) ||
      existing?.package_name ||
      "",
    amount: num(raw.amount, existing?.amount ?? 0),
    requested_publish_date:
      str(raw.requested_publish_date) ||
      str(raw.event_date) ||
      existing?.requested_publish_date ||
      "",
    proposal_link:
      raw.proposal_link !== undefined
        ? str(raw.proposal_link, "")
        : (existing?.proposal_link ?? ""),
    poster_url: posterVal,
    event_description:
      raw.event_description !== undefined
        ? str(raw.event_description, "")
        : (existing?.event_description ?? ""),
    requirement_proofs:
      raw.requirement_proofs !== undefined
        ? normalizeReqProofs(raw.requirement_proofs, existing?.requirement_proofs)
        : (existing?.requirement_proofs ?? []),
    payment_proof_url:
      str(raw.payment_proof_url) ||
      str(raw.payment_proof_key) ||
      existing?.payment_proof_url,
    payment_status:
      raw.payment_status !== undefined
        ? (str(raw.payment_status) as MedpartGateStatus)
        : (existing?.payment_status ?? (pkgType === "Berbayar" ? "pending" : "not_required")),
    payment_reject_reason:
      raw.payment_reject_reason !== undefined
        ? (nullableStr(raw.payment_reject_reason) ?? undefined)
        : existing?.payment_reject_reason,
    requirement_status:
      raw.requirement_status !== undefined
        ? (str(raw.requirement_status) as MedpartGateStatus)
        : (existing?.requirement_status ?? (pkgType === "Gratis" ? "pending" : "not_required")),
    requirement_reject_reason:
      raw.requirement_reject_reason !== undefined
        ? (nullableStr(raw.requirement_reject_reason) ?? undefined)
        : existing?.requirement_reject_reason,
    document_status:
      raw.document_status !== undefined
        ? (str(raw.document_status) as MedpartDocumentStatus)
        : (existing?.document_status ?? "pending"),
    document_revision_reason:
      raw.document_revision_reason !== undefined
        ? (nullableStr(raw.document_revision_reason) ?? undefined)
        : existing?.document_revision_reason,
    status: str(raw.status, existing?.status ?? "submitted") as MedpartSubmission["status"],
    reviewer_notes:
      raw.reviewer_notes !== undefined
        ? (nullableStr(raw.reviewer_notes) ?? undefined)
        : existing?.reviewer_notes,
    resubmitted_at:
      raw.resubmitted_at !== undefined
        ? (nullableStr(raw.resubmitted_at) ?? undefined)
        : existing?.resubmitted_at,
    published_at:
      raw.published_at !== undefined
        ? (nullableStr(raw.published_at) ?? undefined)
        : existing?.published_at,
    created_at: str(raw.created_at, existing?.created_at ?? ""),
  };
}

export function normalizeFeedbackFromApi(
  raw: UnknownRecord,
  existing?: FeedbackItem,
): FeedbackItem {
  return {
    ...(existing ?? ({} as FeedbackItem)),
    id: str(raw.id, existing?.id),
    category: str(raw.category, existing?.category ?? "Saran") as FeedbackItem["category"],
    title: str(raw.title, existing?.title ?? ""),
    message: str(raw.message, existing?.message ?? ""),
    sender_name_optional:
      raw.sender_name_optional !== undefined
        ? (nullableStr(raw.sender_name_optional) ?? undefined)
        : existing?.sender_name_optional,
    sender_contact_optional:
      raw.sender_contact_optional !== undefined
        ? (nullableStr(raw.sender_contact_optional) ?? undefined)
        : existing?.sender_contact_optional,
    receipt_code: str(raw.receipt_code, existing?.receipt_code ?? ""),
    status: str(raw.status, existing?.status ?? "submitted") as FeedbackItem["status"],
    routed_to_unit:
      nullableStr(raw.routed_to_unit) ??
      nullableStr(raw.routed_unit_label) ??
      existing?.routed_to_unit,
    followup_notes:
      raw.followup_notes !== undefined
        ? (nullableStr(raw.followup_notes) ?? undefined)
        : existing?.followup_notes,
    created_at: str(raw.created_at, existing?.created_at ?? ""),
  };
}
