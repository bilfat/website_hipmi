import { beforeEach, describe, expect, it, vi } from "vitest";

const { after, from, dispatch, insertQuery, updateQuery } = vi.hoisted(() => {
  const insertQuery = { select: vi.fn(), single: vi.fn() };
  const updateQuery = { eq: vi.fn() };
  const table = { insert: vi.fn(() => insertQuery), update: vi.fn(() => updateQuery) };
  return {
    after: vi.fn(),
    from: vi.fn(() => table),
    dispatch: vi.fn(),
    insertQuery,
    updateQuery,
  };
});

vi.mock("next/server", () => ({ after }));
vi.mock("@/lib/server/supabase", () => ({
  createSupabaseAdminClient: () => ({ from }),
}));
vi.mock("@/lib/server/ticket-email-dispatch", () => ({
  dispatchIssuedTicketEmail: dispatch,
}));

import { scheduleIssuedTicketEmail } from "@/lib/server/ticket-email-schedule";

const input = {
  ticketId: "ticket-1",
  ticketToken: "EVT-A1B2C3-001122334455",
  recipientEmail: "raka@example.test",
  request: new Request("https://example.test/api/v1/ticketing/reservations"),
};

describe("ticket email after-response scheduling", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    insertQuery.select.mockReturnValue(insertQuery);
    insertQuery.single.mockResolvedValue({ data: { id: "log-1" }, error: null });
    updateQuery.eq.mockResolvedValue({ error: null });
    dispatch.mockResolvedValue({ status: "sent", error: null });
  });

  it("records pending before returning and sends only after the response", async () => {
    await expect(scheduleIssuedTicketEmail(input)).resolves.toEqual({ status: "pending", error: null });
    expect(dispatch).not.toHaveBeenCalled();
    expect(after).toHaveBeenCalledTimes(1);
    const callback = after.mock.calls[0][0] as () => Promise<void>;
    await callback();
    expect(dispatch).toHaveBeenCalledWith(input.ticketToken, input.request);
    expect(from).toHaveBeenCalledWith("ticket_delivery_logs");
    expect(updateQuery.eq).toHaveBeenCalledWith("id", "log-1");
  });

  it("does not schedule an untracked email when the pending record cannot be saved", async () => {
    insertQuery.single.mockResolvedValueOnce({ data: null, error: { message: "db failure" } });
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => undefined);
    await expect(scheduleIssuedTicketEmail(input)).resolves.toEqual({
      status: "failed", error: "Email belum berhasil dijadwalkan",
    });
    expect(after).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });
});
