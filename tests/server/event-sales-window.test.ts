import { describe, expect, it } from "vitest";
import {
  getEventPublicAvailability,
  getMultiTierEventPublicSummary,
  getPublicEventSortPriority,
  getTicketSalesPhase,
  parseWibSalesEndIso,
  parseWibSalesStartIso,
  sanitizePublicTicketType,
  toWibDateInputValue,
} from "@/lib/event-sales-window";
import type { AppEvent, EventTicketType } from "@/types/domain";

describe("event-sales-window", () => {
  it("converts WIB calendar dates to exact 00:00 and 23:59:59 WIB boundaries", () => {
    const startIso = parseWibSalesStartIso("2027-01-10");
    const endIso = parseWibSalesEndIso("2027-01-20");

    expect(startIso).toBe("2027-01-09T17:00:00.000Z");
    expect(endIso).toBe("2027-01-20T16:59:59.000Z");
    expect(toWibDateInputValue(startIso)).toBe("2027-01-10");
    expect(toWibDateInputValue(endIso)).toBe("2027-01-20");
  });

  it("computes coming_soon, open, and closed phases across boundaries", () => {
    const ticket = {
      status: "open",
      sales_start: parseWibSalesStartIso("2027-01-10"),
      sales_end: parseWibSalesEndIso("2027-01-12"),
      quota_total: 50,
      quota_reserved: 0,
      quota_sold: 0,
    };

    const beforeStart = new Date("2027-01-09T23:59:59+07:00").getTime();
    const atStart = new Date("2027-01-10T00:00:00+07:00").getTime();
    const atEnd = new Date("2027-01-12T23:59:59+07:00").getTime();
    const afterEnd = new Date("2027-01-13T00:00:00+07:00").getTime();

    expect(getTicketSalesPhase(ticket, beforeStart)).toBe("coming_soon");
    expect(getTicketSalesPhase(ticket, atStart)).toBe("open");
    expect(getTicketSalesPhase(ticket, atEnd)).toBe("open");
    expect(getTicketSalesPhase(ticket, afterEnd)).toBe("closed");
  });

  it("redacts raw sales_start and sales_end in public payloads while preserving derived sales_phase", () => {
    const raw = {
      id: "tt-1",
      event_id: "ev-1",
      name: "Reguler",
      description: "",
      price: 25000,
      quota_total: 100,
      quota_reserved: 0,
      quota_sold: 5,
      sales_start: parseWibSalesStartIso("2027-02-01"),
      sales_end: parseWibSalesEndIso("2027-02-10"),
      status: "open",
    };

    const sanitized = sanitizePublicTicketType(
      raw,
      new Date("2027-01-25T12:00:00+07:00").getTime(),
    );

    expect("sales_start" in sanitized).toBe(false);
    expect("sales_end" in sanitized).toBe(false);
    expect(sanitized.sales_phase).toBe("coming_soon");
    expect(getTicketSalesPhase(sanitized)).toBe("coming_soon");
  });

  it("maps public availability labels and sorts open/coming_soon before sold_out/closed", () => {
    const comingSoonAvail = getEventPublicAvailability(
      { status: "published", category: "berbayar" },
      {
        status: "open",
        price: 50000,
        quota_total: 10,
        quota_reserved: 0,
        quota_sold: 0,
        sales_phase: "coming_soon",
      },
    );
    expect(comingSoonAvail.isComingSoon).toBe(true);
    expect(comingSoonAvail.isOpen).toBe(false);
    expect(comingSoonAvail.topBadgeLabel).toBe("COMING SOON");
    expect(comingSoonAvail.statusPillLabel).toBe("Coming Soon");

    const closedAvail = getEventPublicAvailability(
      { status: "published", category: "gratis" },
      {
        status: "open",
        price: 0,
        quota_total: 10,
        quota_reserved: 0,
        quota_sold: 0,
        sales_phase: "closed",
      },
    );
    expect(closedAvail.isClosed).toBe(true);
    expect(closedAvail.isOpen).toBe(false);
    expect(closedAvail.topBadgeLabel).toBe("TUTUP");
    expect(closedAvail.statusPillLabel).toBe("Event Tutup");

    const openEvent = { id: "ev-open", status: "published", category: "gratis" } as AppEvent;
    const comingEvent = { id: "ev-soon", status: "published", category: "gratis" } as AppEvent;
    const closedEvent = { id: "ev-closed", status: "published", category: "gratis" } as AppEvent;
    const types: EventTicketType[] = [
      { id: "t1", event_id: "ev-open", name: "Free", description: "", price: 0, quota_total: 10, quota_reserved: 0, quota_sold: 0, sales_phase: "open", status: "open" },
      { id: "t2", event_id: "ev-soon", name: "Free", description: "", price: 0, quota_total: 10, quota_reserved: 0, quota_sold: 0, sales_phase: "coming_soon", status: "open" },
      { id: "t3", event_id: "ev-closed", name: "Free", description: "", price: 0, quota_total: 10, quota_reserved: 0, quota_sold: 0, sales_phase: "closed", status: "open" },
    ];

    expect(getPublicEventSortPriority(openEvent, types)).toBeLessThan(
      getPublicEventSortPriority(comingEvent, types),
    );
    expect(getPublicEventSortPriority(comingEvent, types)).toBeLessThan(
      getPublicEventSortPriority(closedEvent, types),
    );
  });

  it("summarizes single-tier directly to daftar and multi-tier via tiket selector", () => {
    const paidEvent = { id: "ev-multi", status: "published", category: "berbayar" } as AppEvent;

    const singleSummary = getMultiTierEventPublicSummary(paidEvent, [
      { status: "open", price: 25000, quota_total: 50, quota_reserved: 0, quota_sold: 0, sales_phase: "open" },
    ]);
    expect(singleSummary.isMultiTier).toBe(false);
    expect(singleSummary.ctaPathSuffix).toBe("daftar");
    expect(singleSummary.priceLabel).toBe("Rp 25.000");

    const multiOpenSummary = getMultiTierEventPublicSummary(paidEvent, [
      { status: "open", price: 25000, quota_total: 50, quota_reserved: 0, quota_sold: 50, sales_phase: "closed" },
      { status: "open", price: 35000, quota_total: 100, quota_reserved: 0, quota_sold: 10, sales_phase: "open" },
      { status: "open", price: 75000, quota_total: 30, quota_reserved: 0, quota_sold: 0, sales_phase: "coming_soon" },
    ]);
    expect(multiOpenSummary.isMultiTier).toBe(true);
    expect(multiOpenSummary.ctaPathSuffix).toBe("tiket");
    expect(multiOpenSummary.availability.isOpen).toBe(true);
    expect(multiOpenSummary.badgeText).toBe("3 Kategori Tiket");
    expect(multiOpenSummary.priceLabel).toBe("Mulai Rp 25.000");

    const multiComingSummary = getMultiTierEventPublicSummary(paidEvent, [
      { status: "open", price: 25000, quota_total: 50, quota_reserved: 0, quota_sold: 0, sales_phase: "coming_soon" },
      { status: "open", price: 35000, quota_total: 100, quota_reserved: 0, quota_sold: 0, sales_phase: "coming_soon" },
    ]);
    expect(multiComingSummary.availability.isComingSoon).toBe(true);
    expect(multiComingSummary.availability.statusPillLabel).toBe("Coming Soon");

    const multiClosedSummary = getMultiTierEventPublicSummary(paidEvent, [
      { status: "open", price: 25000, quota_total: 50, quota_reserved: 0, quota_sold: 50, sales_phase: "closed" },
      { status: "open", price: 35000, quota_total: 100, quota_reserved: 0, quota_sold: 80, sales_phase: "closed" },
    ]);
    expect(multiClosedSummary.availability.isClosed).toBe(true);
    expect(multiClosedSummary.availability.statusPillLabel).toBe("Event Tutup");
  });
});
