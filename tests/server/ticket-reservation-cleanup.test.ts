import { describe, expect, it, vi } from "vitest";
import { isReservationUnpaidExpired } from "@/lib/event-sales-window";
import { safePurgeExpiredTicketReservations } from "@/lib/server/ticket-reservation-cleanup";
import type { SupabaseClient } from "@supabase/supabase-js";

describe("ticket-reservation-cleanup", () => {
  it("flags unpaid/reserved reservations past 5-min expiry while keeping pending_verification and paid safe", () => {
    const now = new Date("2026-12-27T15:00:00.000Z").getTime();

    expect(
      isReservationUnpaidExpired(
        {
          payment_status: "unpaid",
          registration_status: "reserved",
          reservation_expires_at: "2026-12-27T15:04:00.000Z",
        },
        now,
      ),
    ).toBe(false);

    expect(
      isReservationUnpaidExpired(
        {
          payment_status: "unpaid",
          registration_status: "reserved",
          reservation_expires_at: "2026-12-27T15:00:00.000Z",
        },
        now,
      ),
    ).toBe(true);

    expect(
      isReservationUnpaidExpired(
        {
          payment_status: "pending_verification",
          registration_status: "pending_verification",
          reservation_expires_at: "2026-12-27T14:50:00.000Z",
        },
        now,
      ),
    ).toBe(false);

    expect(
      isReservationUnpaidExpired(
        {
          payment_status: "paid",
          registration_status: "approved",
          reservation_expires_at: "2026-12-27T14:00:00.000Z",
        },
        now,
      ),
    ).toBe(false);

    expect(
      isReservationUnpaidExpired(
        {
          payment_status: "expired",
          registration_status: "expired",
          reservation_expires_at: "2026-12-27T14:00:00.000Z",
        },
        now,
      ),
    ).toBe(true);
  });

  it("calls expire_stale_reservations RPC and fails open on transient RPC errors", async () => {
    const rpcOk = vi.fn().mockResolvedValue({ data: 2, error: null });
    const count = await safePurgeExpiredTicketReservations({
      rpc: rpcOk,
    } as unknown as SupabaseClient);
    expect(rpcOk).toHaveBeenCalledWith("expire_stale_reservations");
    expect(count).toBe(2);

    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    const rpcFail = vi.fn().mockResolvedValue({ data: null, error: { message: "boom" } });
    const fallback = await safePurgeExpiredTicketReservations({
      rpc: rpcFail,
    } as unknown as SupabaseClient);
    expect(fallback).toBe(0);
    warnSpy.mockRestore();
  });

  it("deletes expired proof-free candidates while skipping any row with an issued ticket", async () => {
    const deleteInIds: string[] = [];
    const mockAdmin = {
      rpc: vi.fn().mockResolvedValue({ data: 0, error: null }),
      from: (table: string) => {
        if (table === "ticket_reservations") {
          return {
            select: () => ({
              is: () => ({
                in: () => ({
                  or: () => ({
                    limit: async () => ({
                      data: [{ id: "res-stale-1" }, { id: "res-with-ticket" }],
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
            delete: () => ({
              in: (_col: string, ids: string[]) => {
                deleteInIds.push(...ids);
                return {
                  is: () => ({
                    in: () => ({
                      or: async () => ({ error: null }),
                    }),
                  }),
                };
              },
            }),
          };
        }
        return {
          select: () => ({
            in: async () => ({
              data: [{ reservation_id: "res-with-ticket" }],
              error: null,
            }),
          }),
        };
      },
    } as unknown as SupabaseClient;

    const purged = await safePurgeExpiredTicketReservations(mockAdmin);
    expect(purged).toBe(1);
    expect(deleteInIds).toEqual(["res-stale-1"]);
  });
});
