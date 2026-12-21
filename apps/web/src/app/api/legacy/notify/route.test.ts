import { describe, it, expect, afterEach, vi } from "vitest";

const sendMail = vi.hoisted(() => vi.fn(async () => ({})));
vi.mock("nodemailer", () => ({
  default: { createTransport: () => ({ sendMail }) },
}));

const OWNER = "0x1111111111111111111111111111111111111111";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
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
});
