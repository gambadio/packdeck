import { describe, expect, it } from "vitest";
import {
  buildAuditFixCommand,
  buildInstallCommand,
  buildRunScriptCommand,
  buildUninstallCommand,
  buildUpdateCommand,
  isValidPackageName,
  isValidVersionSpec,
  parseNpmAuditJson,
  parseNpmOutdatedJson,
  parseYarnAuditNdjson,
  parseYarnOutdatedNdjson,
} from "../src/lib/package-manager";
import { buildShellCommandLine, shellQuote } from "../src/lib/terminal";
import { DependencyKind } from "../src/types";

describe("package-manager command builders", () => {
  it("builds local and global install commands for npm, pnpm, yarn, and bun", () => {
    expect(buildInstallCommand("npm", "zod", { depType: "prod" }).display).toBe("npm install zod");
    expect(buildInstallCommand("npm", "vitest", { depType: "dev", exact: true }).display).toBe(
      "npm install --save-dev --save-exact vitest",
    );
    expect(buildInstallCommand("npm", "tsx", { isGlobal: true }).display).toBe("npm install -g tsx");

    expect(buildInstallCommand("pnpm", "zod", { depType: "dev" }).display).toBe("pnpm add -D zod");
    expect(buildInstallCommand("pnpm", "tsx", { isGlobal: true }).display).toBe("pnpm add -g tsx");

    expect(buildInstallCommand("yarn", "zod", { depType: "peer" }).display).toBe("yarn add -P zod");
    expect(buildInstallCommand("yarn", "tsx", { isGlobal: true }).display).toBe("yarn global add tsx");

    expect(buildInstallCommand("bun", "zod", { depType: "dev", exact: true }).display).toBe("bun add -d -E zod");
    expect(buildInstallCommand("bun", "tsx", { isGlobal: true }).display).toBe("bun add -g tsx");
  });

  it("builds uninstall, update, script, and audit fix commands", () => {
    expect(buildUninstallCommand("npm", "lodash").display).toBe("npm uninstall lodash");
    expect(buildUninstallCommand("pnpm", "lodash", { isGlobal: true }).display).toBe("pnpm remove -g lodash");
    expect(buildUninstallCommand("yarn", "lodash", { isGlobal: true }).display).toBe("yarn global remove lodash");
    expect(buildUninstallCommand("bun", "lodash").display).toBe("bun remove lodash");

    expect(buildUpdateCommand("npm", ["react"], { latest: true }).display).toBe("npm install react@latest");
    expect(buildUpdateCommand("pnpm", ["react"], { latest: false }).display).toBe("pnpm update react");
    expect(buildUpdateCommand("yarn", ["react"], { isGlobal: true, latest: false }).display).toBe(
      "yarn global upgrade react",
    );

    expect(buildRunScriptCommand("npm", "test", ["--watch"]).display).toBe("npm run test -- --watch");
    expect(buildRunScriptCommand("pnpm", "test", ["--watch"]).display).toBe("pnpm run test --watch");

    expect(buildAuditFixCommand("npm", false)?.display).toBe("npm audit fix");
    expect(buildAuditFixCommand("npm", true)?.display).toBe("npm audit fix --force");
    expect(buildAuditFixCommand("pnpm", false)?.display).toBe("pnpm audit --fix");
    expect(buildAuditFixCommand("bun", false)).toBeNull();
  });

  it("validates package names and version specs against flag injection", () => {
    expect(isValidPackageName("zod")).toBe(true);
    expect(isValidPackageName("@tanstack/react-query")).toBe(true);
    expect(isValidPackageName("--registry=https://evil.example")).toBe(false);
    expect(isValidPackageName("foo; rm -rf /")).toBe(false);

    expect(isValidVersionSpec("^3.24.0")).toBe(true);
    expect(isValidVersionSpec("latest")).toBe(true);
    expect(isValidVersionSpec("--flag")).toBe(false);
    expect(isValidVersionSpec("1.0.0 && whoami")).toBe(false);

    expect(shellQuote("it's $(safe)")).toBe("'it'\\''s $(safe)'");
    expect(buildShellCommandLine("npm", ["run", "dev"])).toBe("'npm' 'run' 'dev'");
  });
});

describe("outdated and audit JSON parsers", () => {
  it("parses npm/pnpm outdated JSON and sorts by bump severity", () => {
    const raw = JSON.stringify({
      lodash: { current: "4.17.20", wanted: "4.17.21", latest: "4.17.21" },
      react: { current: "18.2.0", wanted: "18.3.1", latest: "19.0.0" },
      zod: { current: "3.22.0", wanted: "3.23.8", latest: "3.23.8" },
    });
    const kinds = new Map<string, DependencyKind>([
      ["react", "dependencies"],
      ["zod", "dependencies"],
      ["lodash", "devDependencies"],
    ]);

    const parsed = parseNpmOutdatedJson(raw, kinds);
    expect(parsed).not.toBeNull();
    expect(parsed?.map((p) => `${p.name}:${p.bump}`)).toEqual(["react:major", "zod:minor", "lodash:patch"]);
    expect(parsed?.[2].dependencyType).toBe("devDependencies");
  });

  it("parses yarn outdated ndjson table output", () => {
    const ndjson = [
      JSON.stringify({ type: "info", data: "Legend" }),
      JSON.stringify({
        type: "table",
        data: {
          body: [["axios", "1.6.0", "1.7.2", "2.0.0", "dependencies", "https://axios-http.com"]],
        },
      }),
    ].join("\n");

    const parsed = parseYarnOutdatedNdjson(ndjson, new Map());
    expect(parsed).toHaveLength(1);
    expect(parsed?.[0]).toMatchObject({
      name: "axios",
      current: "1.6.0",
      wanted: "1.7.2",
      latest: "2.0.0",
      bump: "major",
    });
  });

  it("parses npm audit v2 JSON and sorts critical first", () => {
    const raw = JSON.stringify({
      vulnerabilities: {
        semver: {
          name: "semver",
          severity: "moderate",
          isDirect: false,
          range: "<7.5.2",
          fixAvailable: true,
          via: [{ source: 1092, name: "semver", title: "ReDoS in semver", severity: "moderate", url: "https://ghsa/1" }],
        },
        "bad-pkg": {
          name: "bad-pkg",
          severity: "critical",
          isDirect: true,
          range: "<2.0.0",
          fixAvailable: { name: "bad-pkg", version: "2.0.0", isSemVerMajor: true },
          via: [{ source: 2048, name: "bad-pkg", title: "RCE vulnerability", severity: "critical" }],
        },
      },
    });

    const parsed = parseNpmAuditJson(raw);
    expect(parsed).toHaveLength(2);
    expect(parsed?.[0].packageName).toBe("bad-pkg");
    expect(parsed?.[0].severity).toBe("critical");
    expect(parsed?.[1].packageName).toBe("semver");
  });

  it("parses yarn audit ndjson advisories", () => {
    const ndjson = JSON.stringify({
      type: "auditAdvisory",
      data: {
        advisory: {
          id: 999,
          module_name: "tar",
          title: "Arbitrary File Overwrite",
          severity: "high",
          vulnerable_versions: "<6.2.1",
          patched_versions: ">=6.2.1",
          url: "https://github.com/advisories/GHSA-1234",
          cves: ["CVE-2024-0001"],
        },
      },
    });

    const parsed = parseYarnAuditNdjson(ndjson);
    expect(parsed).toHaveLength(1);
    expect(parsed?.[0]).toMatchObject({
      packageName: "tar",
      severity: "high",
      patchedVersions: ">=6.2.1",
    });
  });
});
