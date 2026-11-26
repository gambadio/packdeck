import { afterEach, describe, expect, it, vi } from "vitest";
import {
  encodePackageName,
  fetchBulkSecurityAdvisories,
  fetchPackageDetail,
  normalizeRegistryUrl,
  searchNpmPackages,
} from "../src/lib/registry";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("npm registry client", () => {
  it("normalizes registry URLs and encodes scoped package names", () => {
    expect(normalizeRegistryUrl("https://registry.npmjs.org///")).toBe("https://registry.npmjs.org");
    expect(normalizeRegistryUrl("")).toBe("https://registry.npmjs.org");
    expect(normalizeRegistryUrl("file:///etc/passwd")).toBe("https://registry.npmjs.org");
    expect(normalizeRegistryUrl("not-a-url")).toBe("https://registry.npmjs.org");
    expect(encodePackageName("lodash")).toBe("lodash");
    expect(encodePackageName("@tanstack/react-query")).toBe("@tanstack%2Freact-query");
  });

  it("skips 1-character queries that trigger npm search HTTP 400", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch");
    expect(await searchNpmPackages("z")).toEqual([]);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("searches npm registry and merges weekly downloads", async () => {
    const fetchMock = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/-/v1/search")) {
        return new Response(
          JSON.stringify({
            objects: [
              {
                package: {
                  name: "zod",
                  version: "3.24.0",
                  description: "TypeScript-first schema validation",
                  keywords: ["schema", "typescript"],
                  date: "2026-01-10T00:00:00.000Z",
                  links: {
                    npm: "https://www.npmjs.com/package/zod",
                    repository: "git+https://github.com/colinhacks/zod.git",
                  },
                },
                score: {
                  final: 0.95,
                  detail: { quality: 0.98, popularity: 0.92, maintenance: 0.96 },
                },
              },
            ],
          }),
          { status: 200 },
        );
      }
      if (url.includes("api.npmjs.org/downloads/point/last-week")) {
        return new Response(JSON.stringify({ downloads: 15_400_000 }), { status: 200 });
      }
      return new Response("{}", { status: 404 });
    });

    const results = await searchNpmPackages("zod-unit-test", { includeDownloads: true });
    expect(fetchMock).toHaveBeenCalled();
    expect(results).toHaveLength(1);
    expect(results[0]).toMatchObject({
      name: "zod",
      version: "3.24.0",
      weeklyDownloads: 15_400_000,
      links: {
        repository: "https://github.com/colinhacks/zod",
      },
    });
  });

  it("fetches package details with dist-tags, types detection, and GitHub changelog links", async () => {
    vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("api.npmjs.org/downloads/point/last-week")) {
        return new Response(JSON.stringify({ downloads: 2_500_000 }), { status: 200 });
      }
      if (url.includes("api.npmjs.org/downloads/point/last-month")) {
        return new Response(JSON.stringify({ downloads: 10_000_000 }), { status: 200 });
      }
      return new Response(
        JSON.stringify({
          name: "hono",
          description: "Ultrafast web framework",
          "dist-tags": { latest: "4.6.0", next: "4.7.0-rc.1" },
          readme: "# Hono\nFast framework.",
          license: "MIT",
          repository: { url: "git+https://github.com/honojs/hono.git" },
          time: { "4.6.0": "2026-01-12T00:00:00.000Z", "4.5.0": "2025-12-01T00:00:00.000Z" },
          versions: {
            "4.5.0": { version: "4.5.0" },
            "4.6.0": {
              version: "4.6.0",
              types: "./dist/types/index.d.ts",
              dist: { unpackedSize: 256_000, fileCount: 48 },
            },
          },
        }),
        { status: 200 },
      );
    });

    const detail = await fetchPackageDetail("hono-unit-test");
    expect(detail.latestVersion).toBe("4.6.0");
    expect(detail.hasTypes).toBe(true);
    expect(detail.weeklyDownloads).toBe(2_500_000);
    expect(detail.monthlyDownloads).toBe(10_000_000);
    expect(detail.releasesUrl).toBe("https://github.com/honojs/hono/releases");
    expect(detail.changelogUrl).toBe("https://github.com/honojs/hono/blob/HEAD/CHANGELOG.md");
    expect(detail.versions[0].version).toBe("4.6.0");
    expect(detail.versions[0].distTag).toBe("latest");
  });

  it("parses bulk security advisories", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          lodash: [
            {
              id: 1001,
              title: "Prototype Pollution",
              severity: "high",
              vulnerable_versions: "<4.17.21",
              url: "https://github.com/advisories/GHSA-xxxx",
              cwe: ["CWE-1321"],
            },
          ],
        }),
        { status: 200 },
      ),
    );

    const vulns = await fetchBulkSecurityAdvisories({ lodash: ["4.17.15"] });
    expect(vulns).toHaveLength(1);
    expect(vulns[0]).toMatchObject({
      packageName: "lodash",
      severity: "high",
      title: "Prototype Pollution",
    });
  });
});
