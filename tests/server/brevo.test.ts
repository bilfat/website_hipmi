import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ConfigError } from "@/lib/server/env";
import { ApiError } from "@/lib/server/http";

const { mockSupabaseFrom, mockCreateSupabaseAdminClient } = vi.hoisted(() => {
  const mockSupabaseFrom = vi.fn();
  const mockCreateSupabaseAdminClient = vi.fn(() => ({
    from: mockSupabaseFrom,
  }));
  return { mockSupabaseFrom, mockCreateSupabaseAdminClient };
});

vi.mock("@/lib/server/supabase", () => ({
  createSupabaseAdminClient: mockCreateSupabaseAdminClient,
}));

import {
  maskEmail,
  sendAccountVerificationEmail,
  sendBrevoEmail,
  sendIssuedTicketEmail,
  sendPasswordResetEmail,
  sendTicketOtpEmail,
} from "@/lib/server/brevo";
import { GET as getHealth } from "@/app/api/v1/health/route";

const TEST_SECRETS = {
  NEXT_PUBLIC_SUPABASE_URL: "https://secret-project.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-secret-token-value",
  SUPABASE_SERVICE_ROLE_KEY: "service-role-secret-key-value",
  R2_ACCOUNT_ID: "r2-secret-account-id",
  R2_ACCESS_KEY_ID: "r2-secret-access-key-id",
  R2_SECRET_ACCESS_KEY: "r2-super-secret-key",
  R2_PUBLIC_BUCKET: "hipmi-public",
  R2_PRIVATE_BUCKET: "hipmi-private",
  NEXT_PUBLIC_R2_PUBLIC_URL: "https://cdn.hipmi-secret.test",
  BREVO_API_KEY: "xkeysib-super-secret-brevo-key",
  BREVO_SENDER_EMAIL: "noreply@hipmi.test",
  BREVO_SENDER_NAME: "HIPMI PT Central",
};

function clearServiceEnvVars() {
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.R2_ACCOUNT_ID;
  delete process.env.R2_ACCESS_KEY_ID;
  delete process.env.R2_SECRET_ACCESS_KEY;
  delete process.env.R2_PUBLIC_BUCKET;
  delete process.env.R2_PRIVATE_BUCKET;
  delete process.env.NEXT_PUBLIC_R2_PUBLIC_URL;
  delete process.env.BREVO_API_KEY;
  delete process.env.BREVO_SENDER_EMAIL;
  delete process.env.BREVO_SENDER_NAME;
}

function setAllServiceEnvVars() {
  Object.assign(process.env, TEST_SECRETS);
}

describe("maskEmail", () => {
  it("masks normal local-parts of length >= 3 keeping first 2 chars", () => {
    expect(maskEmail("raka.pratama@gmail.com")).toBe("ra***@gmail.com");
    expect(maskEmail("abc@hipmi.id")).toBe("ab***@hipmi.id");
  });

  it("masks 2-char local-parts keeping first 1 char", () => {
    expect(maskEmail("ab@gmail.com")).toBe("a***@gmail.com");
  });

  it("masks 1-char local-parts without revealing the char", () => {
    expect(maskEmail("a@gmail.com")).toBe("***@gmail.com");
  });

  it("trims surrounding whitespace before masking", () => {
    expect(maskEmail("  raka.pratama@gmail.com  ")).toBe("ra***@gmail.com");
  });

  it("returns *** when input has no valid @", () => {
    expect(maskEmail("")).toBe("***");
    expect(maskEmail("not-an-email")).toBe("***");
    expect(maskEmail("@gmail.com")).toBe("***");
    expect(maskEmail("user@")).toBe("***");
    expect(maskEmail("a@b@c.com")).toBe("***");
  });
});

describe("Brevo transactional email service", () => {
  const originalEnv = { ...process.env };
  const originalFetch = global.fetch;

  beforeEach(() => {
    process.env = { ...originalEnv };
    clearServiceEnvVars();
    vi.clearAllMocks();
  });

  afterEach(() => {
    process.env = originalEnv;
    global.fetch = originalFetch;
  });

  it("sendTicketOtpEmail posts to Brevo SMTP API with api-key header and expected payload", async () => {
    process.env.BREVO_API_KEY = TEST_SECRETS.BREVO_API_KEY;
    process.env.BREVO_SENDER_EMAIL = TEST_SECRETS.BREVO_SENDER_EMAIL;
    process.env.BREVO_SENDER_NAME = TEST_SECRETS.BREVO_SENDER_NAME;

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ messageId: "<otp-msg-123@brevo>" }), {
        status: 201,
        headers: { "content-type": "application/json" },
      }),
    );
    global.fetch = fetchMock as typeof fetch;

    const result = await sendTicketOtpEmail({
      toEmail: "peserta@example.com",
      nim: "2210511042",
      otpCode: "849201",
      expiresMinutes: 10,
      cabinetName: "Kabinet ARTHAKARSA",
      hipmiLogoUrl: "https://hipmicentral.test/assets/assets_logo/logo_hipmi.png",
      cabinetLogoUrl: "https://hipmicentral.test/assets/assets_logo/logo_ARTHAKARSA.PNG",
    });

    expect(result).toEqual({ messageId: "<otp-msg-123@brevo>" });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.brevo.com/v3/smtp/email");
    expect(init.method).toBe("POST");
    expect(init.signal).toBeInstanceOf(AbortSignal);

    const headers = new Headers(init.headers);
    expect(headers.get("api-key")).toBe(TEST_SECRETS.BREVO_API_KEY);
    expect(headers.get("content-type")).toBe("application/json");

    const parsedBody = JSON.parse(String(init.body));
    expect(parsedBody.sender).toEqual({
      email: TEST_SECRETS.BREVO_SENDER_EMAIL,
      name: TEST_SECRETS.BREVO_SENDER_NAME,
    });
    expect(parsedBody.to).toEqual([{ email: "peserta@example.com" }]);
    expect(typeof parsedBody.subject).toBe("string");
    expect(parsedBody.subject.length).toBeGreaterThan(0);
    expect(parsedBody.htmlContent).toContain("2210511042");
    expect(parsedBody.htmlContent).toContain("849201");
    expect(parsedBody.htmlContent).toContain("10");
    expect(parsedBody.htmlContent).toContain("logo_hipmi.png");
    expect(parsedBody.htmlContent).toContain("logo_ARTHAKARSA.PNG");
    expect(parsedBody.htmlContent).toContain("#5A1722");
    expect(parsedBody.htmlContent).toContain("#E8B577");
  });

  it("sendTicketOtpEmail escapes HTML entities in nim and otpCode", async () => {
    process.env.BREVO_API_KEY = TEST_SECRETS.BREVO_API_KEY;
    process.env.BREVO_SENDER_EMAIL = TEST_SECRETS.BREVO_SENDER_EMAIL;
    process.env.BREVO_SENDER_NAME = TEST_SECRETS.BREVO_SENDER_NAME;

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ messageId: "<otp-xss@brevo>" }), { status: 201 }),
    );
    global.fetch = fetchMock as typeof fetch;

    await sendTicketOtpEmail({
      toEmail: "peserta@example.com",
      nim: `<img src=x onerror="alert(1)">`,
      otpCode: `123&'456`,
      expiresMinutes: 5,
    });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const parsedBody = JSON.parse(String(init.body));
    expect(parsedBody.htmlContent).not.toContain("<img");
    expect(parsedBody.htmlContent).toContain("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;");
    expect(parsedBody.htmlContent).toContain("123&amp;&#39;456");
  });

  it("sendIssuedTicketEmail escapes HTML entities in user fields and returns messageId", async () => {
    process.env.BREVO_API_KEY = TEST_SECRETS.BREVO_API_KEY;
    process.env.BREVO_SENDER_EMAIL = TEST_SECRETS.BREVO_SENDER_EMAIL;
    process.env.BREVO_SENDER_NAME = TEST_SECRETS.BREVO_SENDER_NAME;

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ messageId: "<ticket-msg-456@brevo>" }), {
        status: 201,
        headers: { "content-type": "application/json" },
      }),
    );
    global.fetch = fetchMock as typeof fetch;

    const result = await sendIssuedTicketEmail({
      toEmail: "raka@example.com",
      participantName: `Raka <script>alert("xss")</script> & 'Co'`,
      eventTitle: `HIPMI "Summit" <2026> & Beyond`,
      ticketToken: "TKT-998877",
      scheduleLabel: "Sabtu, 19 Des 2026 • 09:00 WIB",
      location: "Aula Utama & Gedung B",
      ticketUrl: "https://hipmi.test/tickets/TKT-998877?source=email&v=1",
    });

    expect(result).toEqual({ messageId: "<ticket-msg-456@brevo>" });
    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const parsedBody = JSON.parse(String(init.body));
    expect(parsedBody.to).toEqual([
      {
        email: "raka@example.com",
        name: `Raka <script>alert("xss")</script> & 'Co'`,
      },
    ]);

    const html: string = parsedBody.htmlContent;
    expect(html).not.toContain("<script>");
    expect(html).toContain("&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt; &amp; &#39;Co&#39;");
    expect(html).toContain("HIPMI &quot;Summit&quot; &lt;2026&gt; &amp; Beyond");
    expect(html).toContain("TKT-998877");
    expect(html).toContain("Aula Utama &amp; Gedung B");
    expect(html).toContain('href="https://hipmi.test/tickets/TKT-998877?source=email&amp;v=1"');
  });

  it("sendIssuedTicketEmail rejects non-http(s) ticketUrl values without calling fetch", async () => {
    process.env.BREVO_API_KEY = TEST_SECRETS.BREVO_API_KEY;
    process.env.BREVO_SENDER_EMAIL = TEST_SECRETS.BREVO_SENDER_EMAIL;
    process.env.BREVO_SENDER_NAME = TEST_SECRETS.BREVO_SENDER_NAME;

    const fetchMock = vi.fn();
    global.fetch = fetchMock as typeof fetch;

    await expect(
      sendIssuedTicketEmail({
        toEmail: "raka@example.com",
        participantName: "Raka",
        eventTitle: "HIPMI Summit",
        ticketToken: "TKT-1",
        scheduleLabel: "Besok",
        location: "Kampus",
        ticketUrl: "javascript:alert(1)",
      }),
    ).rejects.toBeInstanceOf(ApiError);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("throws ApiError(502) without leaking apiKey when Brevo returns non-2xx", async () => {
    process.env.BREVO_API_KEY = TEST_SECRETS.BREVO_API_KEY;
    process.env.BREVO_SENDER_EMAIL = TEST_SECRETS.BREVO_SENDER_EMAIL;
    process.env.BREVO_SENDER_NAME = TEST_SECRETS.BREVO_SENDER_NAME;

    global.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ message: "Unauthorized" }), { status: 401 }),
    ) as typeof fetch;

    let caught: unknown;
    try {
      await sendBrevoEmail({
        toEmail: "raka@example.com",
        subject: "Test",
        htmlContent: "<p>Hello</p>",
      });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(ApiError);
    const apiErr = caught as ApiError;
    expect(apiErr.status).toBe(502);
    expect(apiErr.code).toBe("EMAIL_DELIVERY_FAILED");
    expect(apiErr.message).not.toContain(TEST_SECRETS.BREVO_API_KEY);
  });

  it("throws ApiError(502) without leaking apiKey when fetch rejects on network failure", async () => {
    process.env.BREVO_API_KEY = TEST_SECRETS.BREVO_API_KEY;
    process.env.BREVO_SENDER_EMAIL = TEST_SECRETS.BREVO_SENDER_EMAIL;
    process.env.BREVO_SENDER_NAME = TEST_SECRETS.BREVO_SENDER_NAME;

    global.fetch = vi
      .fn()
      .mockRejectedValue(new Error(`ECONNREFUSED ${TEST_SECRETS.BREVO_API_KEY}`)) as typeof fetch;

    let caught: unknown;
    try {
      await sendBrevoEmail({
        toEmail: "raka@example.com",
        subject: "Test",
        htmlContent: "<p>Hello</p>",
      });
    } catch (err) {
      caught = err;
    }

    expect(caught).toBeInstanceOf(ApiError);
    const apiErr = caught as ApiError;
    expect(apiErr.status).toBe(502);
    expect(apiErr.code).toBe("EMAIL_DELIVERY_FAILED");
    expect(apiErr.message).not.toContain(TEST_SECRETS.BREVO_API_KEY);
  });

  it("throws ConfigError when Brevo env vars are missing", async () => {
    const fetchMock = vi.fn();
    global.fetch = fetchMock as typeof fetch;

    await expect(
      sendBrevoEmail({
        toEmail: "raka@example.com",
        subject: "Test",
        htmlContent: "<p>Hello</p>",
      }),
    ).rejects.toBeInstanceOf(ConfigError);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("sendIssuedTicketEmail accepts uppercase HTTPS:// ticketUrl and strips CRLF from toName", async () => {
    process.env.BREVO_API_KEY = TEST_SECRETS.BREVO_API_KEY;
    process.env.BREVO_SENDER_EMAIL = TEST_SECRETS.BREVO_SENDER_EMAIL;
    process.env.BREVO_SENDER_NAME = TEST_SECRETS.BREVO_SENDER_NAME;

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ messageId: "<upper-proto@brevo>" }), { status: 201 }),
    );
    global.fetch = fetchMock as typeof fetch;

    await sendIssuedTicketEmail({
      toEmail: "raka@example.com",
      participantName: "Raka\r\nBcc: attacker@evil.com",
      eventTitle: "HIPMI Summit",
      ticketToken: "TKT-998877",
      scheduleLabel: "Besok",
      location: "Kampus",
      ticketUrl: "HTTPS://hipmi.test/tickets/TKT-998877",
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const parsedBody = JSON.parse(String(init.body));
    expect(parsedBody.to).toEqual([
      {
        email: "raka@example.com",
        name: "Raka Bcc: attacker@evil.com",
      },
    ]);
    expect(parsedBody.to[0].name).not.toMatch(/[\r\n]/);
    expect(parsedBody.htmlContent).toContain('href="HTTPS://hipmi.test/tickets/TKT-998877"');
  });

  it("throws ApiError(502) when fetch aborts on timeout", async () => {
    process.env.BREVO_API_KEY = TEST_SECRETS.BREVO_API_KEY;
    process.env.BREVO_SENDER_EMAIL = TEST_SECRETS.BREVO_SENDER_EMAIL;
    process.env.BREVO_SENDER_NAME = TEST_SECRETS.BREVO_SENDER_NAME;

    global.fetch = vi
      .fn()
      .mockRejectedValue(new DOMException("The operation was aborted due to timeout", "TimeoutError")) as typeof fetch;

    await expect(
      sendBrevoEmail({
        toEmail: "raka@example.com",
        subject: "Test",
        htmlContent: "<p>Hello</p>",
      }),
    ).rejects.toMatchObject({
      status: 502,
      code: "EMAIL_DELIVERY_FAILED",
    });
  });

  it("sendBrevoEmail omits attachment when attachments are empty and serializes attachment array when provided", async () => {
    process.env.BREVO_API_KEY = TEST_SECRETS.BREVO_API_KEY;
    process.env.BREVO_SENDER_EMAIL = TEST_SECRETS.BREVO_SENDER_EMAIL;
    process.env.BREVO_SENDER_NAME = TEST_SECRETS.BREVO_SENDER_NAME;

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ messageId: "<no-att@brevo>" }), { status: 201 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ messageId: "<with-att@brevo>" }), { status: 201 }),
      );
    global.fetch = fetchMock as typeof fetch;

    await sendBrevoEmail({
      toEmail: "raka@example.com",
      subject: "No Attachment",
      htmlContent: "<p>Hi</p>",
      attachments: [],
    });

    const firstBody = JSON.parse(String((fetchMock.mock.calls[0] as [string, RequestInit])[1].body));
    expect(firstBody).not.toHaveProperty("attachment");

    await sendBrevoEmail({
      toEmail: "raka@example.com",
      subject: "With Attachment",
      htmlContent: "<p>Hi</p>",
      attachments: [{ name: "E-Ticket-EVT-1.pdf", content: "JVBERi0xLjQK" }],
    });

    const secondBody = JSON.parse(String((fetchMock.mock.calls[1] as [string, RequestInit])[1].body));
    expect(secondBody.attachment).toEqual([
      { name: "E-Ticket-EVT-1.pdf", content: "JVBERi0xLjQK" },
    ]);
  });

  it("sendIssuedTicketEmail renders official HIPMI PT TELKOM header, Kabinet, QR/Barcode images, and PDF attachment", async () => {
    process.env.BREVO_API_KEY = TEST_SECRETS.BREVO_API_KEY;
    process.env.BREVO_SENDER_EMAIL = TEST_SECRETS.BREVO_SENDER_EMAIL;
    process.env.BREVO_SENDER_NAME = TEST_SECRETS.BREVO_SENDER_NAME;

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ messageId: "<branded-ticket@brevo>" }), { status: 201 }),
    );
    global.fetch = fetchMock as typeof fetch;

    await sendIssuedTicketEmail({
      toEmail: "raka@example.com",
      participantName: "Raka Pratama",
      participantNim: "1301220001",
      cabinetName: "ARTHAKARSA 2026/2027",
      hipmiLogoUrl: "https://hipmi.test/assets/assets_logo/logo_hipmi.png",
      cabinetLogoUrl: "https://hipmi.test/assets/assets_logo/logo_ARTHAKARSA.PNG",
      eventTitle: "HIPMI PT Telkom Founders Summit",
      ticketTypeName: "Reguler Mahasiswa",
      ticketToken: "EVT-A1B2C3-001122334455",
      scheduleLabel: "Sabtu, 19 Desember 2026 • 09:00 – 15:00 WIB",
      dayLabel: "Sabtu",
      dateLabel: "19 Desember 2026",
      timeLabel: "09:00 – 15:00 WIB",
      location: "Telkom University Convention Hall",
      ticketUrl: "https://hipmi.test/tiket/EVT-A1B2C3-001122334455",
      qrImageUrl: "https://hipmi.test/api/v1/ticketing/tickets/EVT-A1B2C3-001122334455/qr",
      barcodeImageUrl: "https://hipmi.test/api/v1/ticketing/tickets/EVT-A1B2C3-001122334455/barcode",
      pdfDownloadUrl: "https://hipmi.test/api/v1/ticketing/tickets/EVT-A1B2C3-001122334455/pdf",
      pdfBase64: "JVBERi0xLjQK",
    });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const parsedBody = JSON.parse(String(init.body));
    const html: string = parsedBody.htmlContent;

    expect(html).toContain("EVENT HIPMI PT TELKOM");
    expect(html).toContain("Kabinet ARTHAKARSA 2026/2027");
    expect(html).toContain("logo_hipmi.png");
    expect(html).toContain("logo_ARTHAKARSA.PNG");
    expect(html).not.toContain("Kabinet Kabinet");
    expect(html).toContain("Reguler Mahasiswa");
    expect(html).toContain("1301220001");
    expect(html).toContain("Sabtu, 19 Desember 2026");
    expect(html).toContain("09:00 – 15:00 WIB");
    expect(html).toContain('<img src="https://hipmi.test/api/v1/ticketing/tickets/EVT-A1B2C3-001122334455/qr"');
    expect(html).toContain('<img src="https://hipmi.test/api/v1/ticketing/tickets/EVT-A1B2C3-001122334455/barcode"');
    expect(html).toContain("Unduh E-Ticket (PDF)");
    expect(html).toContain('href="https://hipmi.test/api/v1/ticketing/tickets/EVT-A1B2C3-001122334455/pdf"');
    expect(parsedBody.attachment).toEqual([
      {
        name: "E-Ticket-EVT-A1B2C3-001122334455.pdf",
        content: "JVBERi0xLjQK",
      },
    ]);
  });

  it("sendIssuedTicketEmail defaults cabinet to Kabinet ARTHAKARSA and rejects unsafe QR/Barcode/PDF URLs", async () => {
    process.env.BREVO_API_KEY = TEST_SECRETS.BREVO_API_KEY;
    process.env.BREVO_SENDER_EMAIL = TEST_SECRETS.BREVO_SENDER_EMAIL;
    process.env.BREVO_SENDER_NAME = TEST_SECRETS.BREVO_SENDER_NAME;

    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ messageId: "<default-cab@brevo>" }), { status: 201 }),
    );
    global.fetch = fetchMock as typeof fetch;

    await sendIssuedTicketEmail({
      toEmail: "raka@example.com",
      participantName: "Raka",
      eventTitle: "HIPMI Summit",
      ticketToken: "EVT-112233-AABBCCDDEEFF",
      scheduleLabel: "Sabtu, 19 Desember 2026 • 09:00 WIB",
      location: "Kampus",
      ticketUrl: "https://hipmi.test/tiket/EVT-112233-AABBCCDDEEFF",
    });

    const parsedBody = JSON.parse(String((fetchMock.mock.calls[0] as [string, RequestInit])[1].body));
    expect(parsedBody.htmlContent).toContain("EVENT HIPMI PT TELKOM");
    expect(parsedBody.htmlContent).toContain("Kabinet ARTHAKARSA");
    expect(parsedBody).not.toHaveProperty("attachment");

    await expect(
      sendIssuedTicketEmail({
        toEmail: "raka@example.com",
        participantName: "Raka",
        eventTitle: "HIPMI Summit",
        ticketToken: "EVT-112233-AABBCCDDEEFF",
        scheduleLabel: "Besok",
        location: "Kampus",
        ticketUrl: "https://hipmi.test/tiket/1",
        qrImageUrl: "javascript:alert(1)",
      }),
    ).rejects.toBeInstanceOf(ApiError);

    await expect(
      sendIssuedTicketEmail({
        toEmail: "raka@example.com",
        participantName: "Raka",
        eventTitle: "HIPMI Summit",
        ticketToken: "EVT-112233-AABBCCDDEEFF",
        scheduleLabel: "Besok",
        location: "Kampus",
        ticketUrl: "https://hipmi.test/tiket/1",
        pdfDownloadUrl: "data:text/html,<script>alert(1)</script>",
      }),
    ).rejects.toBeInstanceOf(ApiError);

    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("GET /api/v1/health", () => {
  const originalEnv = { ...process.env };

  beforeEach(() => {
    process.env = { ...originalEnv };
    clearServiceEnvVars();
    vi.clearAllMocks();
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  it("returns unconfigured flags cleanly without crashing when env vars are missing", async () => {
    const response = await getHealth();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");

    const body = await response.json();
    expect(body.ok).toBe(true);
    expect(body.services).toEqual({
      supabase: { configured: false, reachable: false },
      r2Configured: false,
      brevoConfigured: false,
    });
    expect(typeof body.timestamp).toBe("string");
    expect(Number.isNaN(Date.parse(body.timestamp))).toBe(false);
    expect(mockCreateSupabaseAdminClient).not.toHaveBeenCalled();
  });

  it("checks Supabase reachability when configured and never leaks secrets", async () => {
    setAllServiceEnvVars();

    const limitMock = vi.fn().mockResolvedValue({ data: null, error: null });
    const selectMock = vi.fn().mockReturnValue({ limit: limitMock });
    mockSupabaseFrom.mockReturnValue({ select: selectMock });

    const response = await getHealth();

    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");

    const rawText = await response.text();
    const body = JSON.parse(rawText);

    expect(body.ok).toBe(true);
    expect(body.services).toEqual({
      supabase: { configured: true, reachable: true },
      r2Configured: true,
      brevoConfigured: true,
    });
    expect(typeof body.timestamp).toBe("string");

    expect(mockSupabaseFrom).toHaveBeenCalledWith("cabinets");
    expect(selectMock).toHaveBeenCalledWith("id", { head: true, count: "exact" });
    expect(limitMock).toHaveBeenCalledWith(1);

    for (const secretValue of Object.values(TEST_SECRETS)) {
      expect(rawText).not.toContain(secretValue);
    }
  });

  it("marks supabase reachable=false when query returns error or throws without leaking details", async () => {
    setAllServiceEnvVars();

    const limitMock = vi.fn().mockResolvedValue({
      data: null,
      error: { message: `DB failed at ${TEST_SECRETS.NEXT_PUBLIC_SUPABASE_URL}` },
    });
    const selectMock = vi.fn().mockReturnValue({ limit: limitMock });
    mockSupabaseFrom.mockReturnValue({ select: selectMock });

    const response = await getHealth();
    expect(response.status).toBe(200);

    const rawText = await response.text();
    const body = JSON.parse(rawText);

    expect(body.ok).toBe(true);
    expect(body.services).toEqual({
      supabase: { configured: true, reachable: false },
      r2Configured: true,
      brevoConfigured: true,
    });
    expect(rawText).not.toContain(TEST_SECRETS.NEXT_PUBLIC_SUPABASE_URL);
    expect(rawText).not.toContain("DB failed");
  });

  it("marks supabase reachable=false when query throws an exception", async () => {
    setAllServiceEnvVars();

    const limitMock = vi.fn().mockRejectedValue(new Error("ECONNREFUSED secret-stack"));
    const selectMock = vi.fn().mockReturnValue({ limit: limitMock });
    mockSupabaseFrom.mockReturnValue({ select: selectMock });

    const response = await getHealth();
    expect(response.status).toBe(200);

    const rawText = await response.text();
    const body = JSON.parse(rawText);
    expect(body.ok).toBe(true);
    expect(body.services.supabase).toEqual({ configured: true, reachable: false });
    expect(rawText).not.toContain("ECONNREFUSED");
    expect(rawText).not.toContain("secret-stack");
  });

  it("sendAccountVerificationEmail & sendPasswordResetEmail render branded Burgundy-Gold HTML with dual logos & escaped content", async () => {
    process.env.BREVO_API_KEY = TEST_SECRETS.BREVO_API_KEY;
    process.env.BREVO_SENDER_EMAIL = TEST_SECRETS.BREVO_SENDER_EMAIL;
    process.env.BREVO_SENDER_NAME = TEST_SECRETS.BREVO_SENDER_NAME;

    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ messageId: "<verify-1@brevo>" }), { status: 201 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ messageId: "<reset-1@brevo>" }), { status: 201 }),
      );
    global.fetch = fetchMock as typeof fetch;

    await sendAccountVerificationEmail({
      toEmail: "mhs@gmail.com",
      recipientName: "Rian <script>alert(1)</script>",
      nim: "1301220001",
      cabinetName: "ARTHAKARSA",
      hipmiLogoUrl: "https://hipmicentral.test/assets/assets_logo/logo_hipmi.png",
      cabinetLogoUrl: "https://hipmicentral.test/assets/assets_logo/logo_ARTHAKARSA.PNG",
      verificationUrl: "https://hipmicentral.test/verifikasi-email/konfirmasi?token_hash=abc123&type=signup",
    });

    await sendPasswordResetEmail({
      toEmail: "mhs@gmail.com",
      recipientName: "Rian",
      cabinetName: "ARTHAKARSA",
      hipmiLogoUrl: "https://hipmicentral.test/assets/assets_logo/logo_hipmi.png",
      cabinetLogoUrl: "https://hipmicentral.test/assets/assets_logo/logo_ARTHAKARSA.PNG",
      resetUrl: "https://hipmicentral.test/reset-password?token_hash=rec123&type=recovery",
    });

    expect(fetchMock).toHaveBeenCalledTimes(2);
    const verifyBody = JSON.parse(String((fetchMock.mock.calls[0] as [string, RequestInit])[1].body));
    expect(verifyBody.htmlContent).toContain("#5A1722");
    expect(verifyBody.htmlContent).toContain("#E8B577");
    expect(verifyBody.htmlContent).toContain("logo_hipmi.png");
    expect(verifyBody.htmlContent).toContain("logo_ARTHAKARSA.PNG");
    expect(verifyBody.htmlContent).toContain("Verifikasi Email Sekarang");
    expect(verifyBody.htmlContent).toContain("30 menit");
    expect(verifyBody.htmlContent).toContain("1301220001");
    expect(verifyBody.htmlContent).not.toContain("<script>");

    const resetBody = JSON.parse(String((fetchMock.mock.calls[1] as [string, RequestInit])[1].body));
    expect(resetBody.htmlContent).toContain("Atur Ulang Kata Sandi");
    expect(resetBody.htmlContent).toContain("/reset-password?token_hash=rec123&amp;type=recovery");
  });
});
