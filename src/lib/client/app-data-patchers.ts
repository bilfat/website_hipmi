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
  CorrespondenceRequest,
  DocumentItem,
  EventTicketType,
  FeedbackItem,
  FinanceTransaction,
  FundRequest,
  LPJItem,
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
    visibility: str(raw.visibility, existing?.visibility ?? "public") as BootstrapEvent["visibility"],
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
    status: str(raw.status, existing?.status ?? "open") as EventTicketType["status"],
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
        : existing?.unit_id,
    project_id:
      raw.project_id !== undefined
        ? (nullableStr(raw.project_id) ?? undefined)
        : existing?.project_id,
    date: str(raw.date) || str(raw.tx_date) || existing?.date || "",
    type: str(raw.type, existing?.type ?? "expense") as FinanceTransaction["type"],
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
        : existing?.reference_id,
    proof_object_key:
      raw.proof_object_key !== undefined
        ? (nullableStr(raw.proof_object_key) ?? undefined)
        : existing?.proof_object_key,
    proof_file_name:
      raw.proof_file_name !== undefined
        ? (nullableStr(raw.proof_file_name) ?? undefined)
        : existing?.proof_file_name,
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
        : (existing?.cadre_names ?? []),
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
    category: str(
      raw.category,
      existing?.category ?? "Mitra Strategis",
    ) as BootstrapCompanyPartner["category"],
    industry: str(raw.industry, existing?.industry ?? ""),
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

  return {
    ...(existing ?? ({} as BootstrapMedpartPackage)),
    id: str(raw.id, existing?.id),
    name: str(raw.name, existing?.name),
    type: str(raw.type, existing?.type ?? "Gratis") as BootstrapMedpartPackage["type"],
    price: num(raw.price, existing?.price ?? 0),
    benefits: raw.benefits !== undefined ? strArr(raw.benefits) : (existing?.benefits ?? []),
    requirements: str(raw.requirements, existing?.requirements ?? ""),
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

export function normalizeMedpartSubmissionFromApi(
  raw: UnknownRecord,
  existing?: MedpartSubmission,
): MedpartSubmission {
  return {
    ...(existing ?? ({} as MedpartSubmission)),
    id: str(raw.id, existing?.id),
    tracking_code: str(raw.tracking_code, existing?.tracking_code ?? ""),
    applicant_name:
      str(raw.applicant_name) || str(raw.contact_name) || existing?.applicant_name || "",
    organization:
      str(raw.organization) || str(raw.organization_name) || existing?.organization || "",
    contact_email: str(raw.contact_email, existing?.contact_email ?? ""),
    contact_phone: str(raw.contact_phone, existing?.contact_phone ?? ""),
    event_name: str(raw.event_name, existing?.event_name ?? ""),
    package_type: str(
      raw.package_type,
      existing?.package_type ?? "Gratis",
    ) as MedpartSubmission["package_type"],
    package_name: str(raw.package_name, existing?.package_name ?? ""),
    amount: num(raw.amount, existing?.amount ?? 0),
    requested_publish_date:
      str(raw.requested_publish_date) ||
      str(raw.event_date) ||
      existing?.requested_publish_date ||
      "",
    poster_url: str(raw.poster_url) || str(raw.material_link) || existing?.poster_url || "",
    payment_proof_url:
      str(raw.payment_proof_url) ||
      str(raw.payment_proof_key) ||
      existing?.payment_proof_url,
    status: str(raw.status, existing?.status ?? "submitted") as MedpartSubmission["status"],
    reviewer_notes:
      raw.reviewer_notes !== undefined
        ? (nullableStr(raw.reviewer_notes) ?? undefined)
        : existing?.reviewer_notes,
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
