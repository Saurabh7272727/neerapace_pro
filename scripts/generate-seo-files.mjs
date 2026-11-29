import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const cwd = process.cwd();
const webRoot = cwd.endsWith(path.join("apps", "web")) ? cwd : path.join(cwd, "apps", "web");
const publicRoot = path.join(webRoot, "public");
const repositoryRoot = path.resolve(webRoot, "../..");
let envFile = "";
try {
  envFile = await readFile(path.join(repositoryRoot, ".env"), "utf8");
} catch {}

const env = Object.fromEntries(
  envFile
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"))
    .map((line) => {
      const separator = line.indexOf("=");
      return separator === -1 ? [line, ""] : [line.slice(0, separator).trim(), line.slice(separator + 1).trim().replace(/^['"]|['"]$/g, "")];
    }),
);
const siteUrl = String(process.env.VITE_SITE_URL || env.VITE_SITE_URL || "").trim().replace(/\/+$/, "");

if (!siteUrl) {
  await writeFile(path.join(publicRoot, "robots.txt"), `User-agent: *
Allow: /
Disallow: /app/
Disallow: /api/
Disallow: /login
Disallow: /register
Disallow: /verify
Disallow: /forgot
Disallow: /reset
`);
  console.warn("SEO: VITE_SITE_URL is not set. Sitemap and Robots Sitemap URL were not generated.");
  process.exit(0);
}

let origin;
try {
  origin = new URL(siteUrl).origin;
} catch {
  throw new Error("VITE_SITE_URL must be an absolute URL with http:// or https://");
}

const routes = [
  ["/", "weekly"],
  ["/about", "monthly"],
  ["/programs", "weekly"],
  ["/coaches", "monthly"],
  ["/facilities", "monthly"],
  ["/gallery", "weekly"],
  ["/contact", "monthly"],
];

const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${routes.map(([route, changefreq]) => `  <url>
    <loc>${origin}${route}</loc>
    <changefreq>${changefreq}</changefreq>
  </url>`).join("\n")}
</urlset>
`;

await writeFile(path.join(publicRoot, "sitemap.xml"), sitemap);
const robots = `User-agent: *
Allow: /
Disallow: /app/
Disallow: /api/
Disallow: /login
Disallow: /register
Disallow: /verify
Disallow: /forgot
Disallow: /reset

Sitemap: ${origin}/sitemap.xml
`;
await writeFile(path.join(publicRoot, "robots.txt"), robots);
