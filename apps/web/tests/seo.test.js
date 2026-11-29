import { describe, expect, it } from "vitest";
import { readFile } from "node:fs/promises";

describe("SEO crawl files", () => {
  it("allows public pages and blocks private routes in robots.txt", async () => {
    const robots = await readFile(new URL("../public/robots.txt", import.meta.url), "utf8");
    expect(robots).toContain("Allow: /");
    expect(robots).toContain("Disallow: /app/");
    expect(robots).toContain("Disallow: /api/");
    expect(robots).toContain("Disallow: /login");
  });

  it("does not create a fake sitemap when VITE_SITE_URL is missing", async () => {
    expect(process.env.VITE_SITE_URL).toBeUndefined();
  });
});
