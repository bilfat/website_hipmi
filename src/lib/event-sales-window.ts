import type { AppEvent, EventTicketType, TicketSalesPhase } from "@/types/domain";

const YMD_REGEX = /^(\d{4}-\d{2}-\d{2})/;

/**
 * Extracts a YYYY-MM-DD date string in Asia/Jakarta (WIB) from either a YYYY-MM-DD input
 * or a full ISO timestamp.
 */
export function toWibDateInputValue(iso?: string | null, fallback = ""): string {
  if (!iso) return fallback;
  const trimmed = iso.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  const d = new Date(trimmed);
  if (Number.isNaN(d.getTime())) return fallback;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d);
}

/**
 * Converts a YYYY-MM-DD string (or timestamp) to the start of that calendar day in WIB (00:00:00+07:00).
 */
export function parseWibSalesStartIso(dateOrIso: string): string {
  const match = dateOrIso.trim().match(YMD_REGEX);
  const ymd = match ? match[1] : toWibDateInputValue(dateOrIso);
  if (!ymd) {
    throw new Error("Tanggal mulai penjualan tiket tidak valid");
  }
  const d = new Date(`${ymd}T00:00:00+07:00`);
  if (Number.isNaN(d.getTime())) {
    throw new Error("Tanggal mulai penjualan tiket tidak valid");
  }
  return d.toISOString();
}

/**
 * Converts a YYYY-MM-DD string (or timestamp) to the end of that calendar day in WIB (23:59:59+07:00).
 */
export function parseWibSalesEndIso(dateOrIso: string): string {
  const match = dateOrIso.trim().match(YMD_REGEX);
  const ymd = match ? match[1] : toWibDateInputValue(dateOrIso);
  if (!ymd) {
    throw new Error("Tanggal tutup penjualan tiket tidak valid");
  }
  const d = new Date(`${ymd}T23:59:59+07:00`);
  if (Number.isNaN(d.getTime())) {
    throw new Error("Tanggal tutup penjualan tiket tidak valid");
  }
  return d.toISOString();
}

export interface SalesWindowTicketLike {
  status?: string | null;
  price?: number | null;
  quota_total?: number | null;
  quota_reserved?: number | null;
  quota_sold?: number | null;
  sales_start?: string | null;
  sales_end?: string | null;
  sales_phase?: TicketSalesPhase | null;
}

/**
 * Computes whether ticket sales are currently before opening ("coming_soon"), active ("open"),
 * or closed ("closed"), using raw timestamps when available or falling back to server-derived `sales_phase`.
 */
export function getTicketSalesPhase(
  ticketType?: SalesWindowTicketLike | null,
  nowMs = Date.now(),
): TicketSalesPhase {
  if (!ticketType) return "open";

  const hasStart = Boolean(ticketType.sales_start && ticketType.sales_start.trim());
  const hasEnd = Boolean(ticketType.sales_end && ticketType.sales_end.trim());

  if (hasStart || hasEnd) {
    if (hasStart) {
      const startMs = new Date(ticketType.sales_start!).getTime();
      if (Number.isFinite(startMs) && nowMs < startMs) {
        return "coming_soon";
      }
    }
    if (hasEnd) {
      const endMs = new Date(ticketType.sales_end!).getTime();
      if (Number.isFinite(endMs) && nowMs > endMs) {
        return "closed";
      }
    }
    if (ticketType.status === "closed") {
      return "closed";
    }
    return "open";
  }

  if (ticketType.sales_phase) {
    return ticketType.sales_phase;
  }

  return ticketType.status === "closed" ? "closed" : "open";
}

/**
 * Strips raw `sales_start` and `sales_end` timestamps from public payloads while preserving
 * a derived `sales_phase` so internal ticket sales schedules never leak to public visitors.
 */
export function sanitizePublicTicketType<T extends Record<string, unknown>>(
  raw: T,
  nowMs = Date.now(),
): Omit<T, "sales_start" | "sales_end"> & { sales_phase: TicketSalesPhase } {
  const salesPhase = getTicketSalesPhase(
    {
      status: typeof raw.status === "string" ? raw.status : undefined,
      sales_start: typeof raw.sales_start === "string" ? raw.sales_start : undefined,
      sales_end: typeof raw.sales_end === "string" ? raw.sales_end : undefined,
      sales_phase:
        raw.sales_phase === "coming_soon" ||
        raw.sales_phase === "open" ||
        raw.sales_phase === "closed"
          ? raw.sales_phase
          : undefined,
    },
    nowMs,
  );

  const { sales_start: _start, sales_end: _end, ...rest } = raw;
  void _start;
  void _end;
  return {
    ...rest,
    sales_phase: salesPhase,
  };
}

export type PublicEventAvailabilityState = "coming_soon" | "open" | "sold_out" | "closed";

export interface PublicEventAvailability {
  state: PublicEventAvailabilityState;
  salesPhase: TicketSalesPhase;
  isOpen: boolean;
  isComingSoon: boolean;
  isClosed: boolean;
  isSoldOut: boolean;
  remainingQuota: number;
  topBadgeLabel: string;
  statusPillLabel: string;
  actionButtonLabel: string | null;
  sortPriority: number;
}

/**
 * Unified public availability state for cards, detail pages, registration routes, and invites.
 */
export function getEventPublicAvailability(
  event?: { status?: string | null; category?: string | null } | null,
  ticketType?: SalesWindowTicketLike | null,
  nowMs = Date.now(),
): PublicEventAvailability {
  const remainingQuota = ticketType
    ? Math.max(
        0,
        Number(ticketType.quota_total ?? 0) -
          Number(ticketType.quota_reserved ?? 0) -
          Number(ticketType.quota_sold ?? 0),
      )
    : 0;
  const isFree =
    event?.category === "gratis" || Number(ticketType?.price ?? 0) === 0;
  const salesPhase = getTicketSalesPhase(ticketType, nowMs);

  const isEventClosed =
    event?.status === "completed" || event?.status === "cancelled";
  const isSoldOut = ticketType
    ? ticketType.status === "sold_out" || remainingQuota === 0
    : false;

  if (isEventClosed || salesPhase === "closed") {
    return {
      state: "closed",
      salesPhase: "closed",
      isOpen: false,
      isComingSoon: false,
      isClosed: true,
      isSoldOut,
      remainingQuota,
      topBadgeLabel: "TUTUP",
      statusPillLabel: "Event Tutup",
      actionButtonLabel: "Event Tutup",
      sortPriority: 3,
    };
  }

  if (salesPhase === "coming_soon") {
    return {
      state: "coming_soon",
      salesPhase: "coming_soon",
      isOpen: false,
      isComingSoon: true,
      isClosed: false,
      isSoldOut,
      remainingQuota,
      topBadgeLabel: "COMING SOON",
      statusPillLabel: "Coming Soon",
      actionButtonLabel: "Coming Soon",
      sortPriority: 1,
    };
  }

  if (isSoldOut) {
    return {
      state: "sold_out",
      salesPhase: "open",
      isOpen: false,
      isComingSoon: false,
      isClosed: false,
      isSoldOut: true,
      remainingQuota: 0,
      topBadgeLabel: "HABIS",
      statusPillLabel: "Tiket Habis",
      actionButtonLabel: "Tiket Habis",
      sortPriority: 2,
    };
  }

  return {
    state: "open",
    salesPhase: "open",
    isOpen: true,
    isComingSoon: false,
    isClosed: false,
    isSoldOut: false,
    remainingQuota,
    topBadgeLabel: isFree ? "GRATIS" : "TERBUKA",
    statusPillLabel: "Tersedia",
    actionButtonLabel: null,
    sortPriority: 0,
  };
}

/**
 * Computes aggregated public availability across 1 or multiple ticket tiers of an event.
 * - Single-tier events preserve a 1-step checkout flow directly to `/daftar` and show single price.
 * - Multi-tier events route through `/tiket`, aggregate overall availability (`open` if any tier
 *   is open, else `coming_soon` if any is coming soon, else `sold_out` or `closed`), and show price range.
 */
export interface MultiTierEventPublicSummary {
  isMultiTier: boolean;
  tierCount: number;
  availability: PublicEventAvailability;
  badgeText: string;
  priceLabel: string;
  ctaPathSuffix: "daftar" | "tiket";
}

export function getMultiTierEventPublicSummary(
  event?: {
    id?: string;
    status?: string | null;
    category?: string | null;
  } | null,
  ticketTypes: SalesWindowTicketLike[] = [],
  nowMs = Date.now(),
  fallbackTag = "Tiket Reguler",
  fallbackPriceDisplay = "GRATIS",
): MultiTierEventPublicSummary {
  const validTiers = ticketTypes.filter((tt) => tt.status !== "draft");
  if (validTiers.length <= 1) {
    const single = validTiers[0] ?? null;
    const avail = getEventPublicAvailability(event, single, nowMs);
    const isFree = event?.category === "gratis" || Number(single?.price ?? 0) === 0;
    const singlePrice = Number(single?.price ?? 0);
    const priceLabel = isFree
      ? "GRATIS"
      : singlePrice > 0
        ? `Rp ${singlePrice.toLocaleString("id-ID")}`
        : fallbackPriceDisplay;
    const tierName =
      "name" in (single ?? {}) && typeof (single as { name?: unknown }).name === "string"
        ? String((single as { name?: string }).name)
        : "";
    return {
      isMultiTier: false,
      tierCount: validTiers.length,
      availability: avail,
      badgeText: tierName || fallbackTag,
      priceLabel,
      ctaPathSuffix: "daftar",
    };
  }

  const tierAvailabilities = validTiers.map((tt) => ({
    tier: tt,
    avail: getEventPublicAvailability(event, tt, nowMs),
  }));

  const isEventClosed =
    event?.status === "completed" || event?.status === "cancelled";
  const allFree =
    event?.category === "gratis" ||
    validTiers.every((t) => Number(t.price ?? 0) === 0);

  const openEntry = tierAvailabilities.find((x) => x.avail.state === "open");
  const comingEntry = tierAvailabilities.find(
    (x) => x.avail.state === "coming_soon",
  );
  const soldOutEntry = tierAvailabilities.find(
    (x) => x.avail.state === "sold_out",
  );

  let availability: PublicEventAvailability;
  if (isEventClosed || (!openEntry && !comingEntry && !soldOutEntry)) {
    availability = {
      state: "closed",
      salesPhase: "closed",
      isOpen: false,
      isComingSoon: false,
      isClosed: true,
      isSoldOut: false,
      remainingQuota: 0,
      topBadgeLabel: "TUTUP",
      statusPillLabel: "Event Tutup",
      actionButtonLabel: "Event Tutup",
      sortPriority: 3,
    };
  } else if (openEntry) {
    availability = {
      state: "open",
      salesPhase: "open",
      isOpen: true,
      isComingSoon: false,
      isClosed: false,
      isSoldOut: false,
      remainingQuota: tierAvailabilities.reduce(
        (sum, x) => sum + (x.avail.isOpen ? x.avail.remainingQuota : 0),
        0,
      ),
      topBadgeLabel: allFree ? "GRATIS" : "TERBUKA",
      statusPillLabel: "Tersedia",
      actionButtonLabel: null,
      sortPriority: 0,
    };
  } else if (comingEntry) {
    availability = {
      state: "coming_soon",
      salesPhase: "coming_soon",
      isOpen: false,
      isComingSoon: true,
      isClosed: false,
      isSoldOut: false,
      remainingQuota: 0,
      topBadgeLabel: "COMING SOON",
      statusPillLabel: "Coming Soon",
      actionButtonLabel: "Coming Soon",
      sortPriority: 1,
    };
  } else {
    availability = {
      state: "sold_out",
      salesPhase: "open",
      isOpen: false,
      isComingSoon: false,
      isClosed: false,
      isSoldOut: true,
      remainingQuota: 0,
      topBadgeLabel: "HABIS",
      statusPillLabel: "Tiket Habis",
      actionButtonLabel: "Tiket Habis",
      sortPriority: 2,
    };
  }

  let priceLabel = "GRATIS";
  if (!allFree) {
    const paidPrices = validTiers
      .map((t) => Number(t.price ?? 0))
      .filter((p) => Number.isFinite(p) && p >= 0);
    const minP = Math.min(...paidPrices);
    const maxP = Math.max(...paidPrices);
    priceLabel =
      minP === maxP
        ? minP === 0
          ? "GRATIS"
          : `Rp ${minP.toLocaleString("id-ID")}`
        : minP === 0
          ? `Gratis – Rp ${maxP.toLocaleString("id-ID")}`
          : `Mulai Rp ${minP.toLocaleString("id-ID")}`;
  }

  return {
    isMultiTier: true,
    tierCount: validTiers.length,
    availability,
    badgeText: `${validTiers.length} Kategori Tiket`,
    priceLabel,
    ctaPathSuffix: "tiket",
  };
}

/**
 * Returns true if an unpaid reservation has exceeded its 5-minute TTL (or is marked expired).
 */
export function isReservationUnpaidExpired(
  row: {
    payment_status?: string | null;
    registration_status?: string | null;
    reservation_expires_at?: string | null;
  },
  nowMs = Date.now(),
): boolean {
  if (row.payment_status === "expired" || row.registration_status === "expired") {
    return true;
  }
  if (row.payment_status === "unpaid" && row.reservation_expires_at) {
    const expMs = new Date(row.reservation_expires_at).getTime();
    if (Number.isFinite(expMs) && expMs <= nowMs) {
      return true;
    }
  }
  return false;
}

export function getPublicEventSortPriority(
  event: AppEvent,
  ticketTypes: EventTicketType[],
  nowMs = Date.now(),
): number {
  const eventTiers = ticketTypes.filter((tt) => tt.event_id === event.id);
  return getMultiTierEventPublicSummary(event, eventTiers, nowMs).availability
    .sortPriority;
}
