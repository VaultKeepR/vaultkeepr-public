import { test, expect } from "@playwright/test";








test.describe("API Endpoints", () => {
  test("POST /api/errors returns 404 when disabled (default)", async ({
    request
  }) => {
    const res = await request.post("/api/errors", {
      data: {
        errors: [
        {
          ts: new Date().toISOString(),
          component: "test",
          runtime: "web",
          message: "test error"
        }]

      }
    });


    expect(res.status()).toBe(404);
    const body = await res.json();
    expect(body.error).toBe("disabled");
  });

  test("POST /api/contact rejects without PoW (empty body)", async ({ request }) => {
    const res = await request.post("/api/contact", {
      data: {},
      headers: { "X-Test-Id": `empty-body-${Date.now()}` }
    });


    expect(res.status()).toBe(403);
    const body = await res.json();
    expect(body.error).toBe("invalid_pow");
  });

  test("POST /api/contact rejects without PoW (invalid email)", async ({ request }) => {
    const res = await request.post("/api/contact", {
      data: {
        name: "Test",
        email: "not-an-email",
        message: "Hello"
      },
      headers: { "X-Test-Id": `invalid-email-${Date.now()}` }
    });


    expect(res.status()).toBe(403);
    const body = await res.json();
    expect(body.error).toBe("invalid_pow");
  });

  test("GET /new-sitemap.xml returns valid sitemap", async ({ request }) => {
    const res = await request.get("/new-sitemap.xml");
    expect(res.status()).toBe(200);

    const text = await res.text();
    expect(text).toContain("<urlset");
    expect(text).toContain("/download");
    // /pricing is the canonical commercial page; /premium is a noindex funnel
    // (see apps/web/src/app/premium/page.tsx) and must stay out of the sitemap.
    expect(text).toContain("/pricing");
    expect(text).not.toContain("<loc>http://localhost:3000/premium</loc>");
  });

  test("GET /sitemap.xml permanently redirects to /new-sitemap.xml", async ({ request }) => {
    const res = await request.get("/sitemap.xml", { maxRedirects: 0 });
    expect(res.status()).toBe(308);
  });

  test("GET /robots.txt returns valid robots file", async ({ request }) => {
    const res = await request.get("/robots.txt");
    expect(res.status()).toBe(200);

    const text = await res.text();
    expect(text.toLowerCase()).toContain("user-agent");
    expect(text.toLowerCase()).toContain("sitemap");
  });
});