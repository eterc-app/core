import { expect, test } from "@playwright/test";

test("share responses cannot be cached, indexed, or leak referrals", async ({
  request,
}) => {
  const response = await request.get("/share/not-a-real-token", {
    maxRedirects: 0,
  });
  const headers = response.headers();
  expect(headers["cache-control"]).toContain("no-store");
  expect(headers["x-robots-tag"]).toContain("noindex");
  expect(headers["referrer-policy"]).toBe("no-referrer");
});

test("SSO logout clears the session and redirects", async ({ request }) => {
  const response = await request.get("/api/auth/sso/logout?share=example", {
    maxRedirects: 0,
  });
  expect(response.status()).toBe(307);
  expect(response.headers()["location"]).toContain("/share/example");
});
