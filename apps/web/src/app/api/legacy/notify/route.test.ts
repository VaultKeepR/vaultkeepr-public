import { describe, it, expect, afterEach, vi } from "vitest";

const sendMail = vi.hoisted(() => vi.fn(async () => ({})));
const createTransport = vi.hoisted(() =>
  vi.fn((_options?: { tls?: { rejectUnauthorized?: boolean } }) => ({
    sendMail,
  })),
);
vi.mock("nodemailer", () => ({
  default: { createTransport },
}));

const OWNER = "0x1111111111111111111111111111111111111111";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  createTransport.mockClear();
  sendMail.mockClear();
});

describe("legacy notify cron authentication and logging", () => {
  it("accepts the shared CRON_SECRET when LEGACY_CRON_SECRET is not set, and never logs the full email", async () => {
    process.env.CRON_SECRET = "cron-shared-test";
    delete process.env.LEGACY_CRON_SECRET;
    vi.resetModules();
    const { POST } = await import("./route");
    const logs: string[] = [];
    vi.spyOn(console, "log").mockImplementation((...args: unknown[]) => {
      logs.push(args.map(String).join(" "));
    });
    const request = new Request("http://localhost/api/legacy/notify", {
      method: "POST",
      headers: {
        authorization: "Bearer cron-shared-test",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        ownerAddress: OWNER,
        email: "beneficiary@example.com",
        type: "claim_ready",
        locale: "en",
      }),
    });
    const res = await POST(request as never);
    expect(res.status).toBe(200);
    expect(sendMail).toHaveBeenCalledTimes(1);
    expect(logs.join("\n")).not.toContain("beneficiary@example.com");
  });

  it("does not write user-controlled line breaks or control characters to logs", async () => {
    vi.stubEnv("CRON_SECRET", "cron-shared-test");
    delete process.env.LEGACY_CRON_SECRET;
    vi.resetModules();
    const { POST } = await import("./route");
    const logs: string[] = [];
    vi.spyOn(console, "log").mockImplementation((...args: unknown[]) => {
      logs.push(args.map(String).join(" "));
    });
    const request = new Request("http://localhost/api/legacy/notify", {
      method: "POST",
      headers: {
        authorization: "Bearer cron-shared-test",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        ownerAddress: OWNER,
        email: "\r\nINFO forged log line beneficiary@example.com",
        type: "claim_ready",
        locale: "en",
      }),
    });
    const res = await POST(request as never);
    expect(res.status).toBe(200);
    expect(logs).toHaveLength(1);
    expect(logs[0]).toBe("[legacy/notify] Email sent");
    expect(logs.join("\n")).not.toMatch(/[\r\n]/);
    expect(logs.join("\n")).not.toContain("forged");
  });

  async function sendNotification() {
    vi.stubEnv("CRON_SECRET", "cron-shared-test");
    delete process.env.LEGACY_CRON_SECRET;
    vi.resetModules();
    const { POST } = await import("./route");
    const request = new Request("http://localhost/api/legacy/notify", {
      method: "POST",
      headers: {
        authorization: "Bearer cron-shared-test",
        "content-type": "application/json",
      },
      body: JSON.stringify({
        ownerAddress: OWNER,
        email: "beneficiary@example.com",
        type: "claim_ready",
        locale: "en",
      }),
    });
    return POST(request as never);
  }

  it("verifies the SMTP TLS certificate by default", async () => {
    vi.stubEnv("SMTP_TLS_REJECT_UNAUTHORIZED", "");
    delete process.env.SMTP_TLS_REJECT_UNAUTHORIZED;
    const res = await sendNotification();
    expect(res.status).toBe(200);
    expect(createTransport).toHaveBeenCalledWith(
      expect.objectContaining({
        tls: { rejectUnauthorized: true },
      }),
    );
  });

  it("only disables SMTP TLS verification on explicit opt-out", async () => {
    vi.stubEnv("SMTP_TLS_REJECT_UNAUTHORIZED", "false");
    const res = await sendNotification();
    expect(res.status).toBe(200);
    const options = createTransport.mock.calls[0]?.[0];
    expect(options?.tls?.rejectUnauthorized).toBe(false);
  });
});
