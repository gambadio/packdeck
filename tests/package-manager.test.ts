import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { environment, LaunchType } from "@raycast/api";
import { appleScriptCalls } from "./mocks/raycast-utils";
import { notifyBackgroundHealthChanges, resolveProjectHealthSnapshot } from "../src/lib/notifications";
import {
  buildAuditFixCommand,
  buildInstallCommand,
  buildReinstallCommand,
  buildRunScriptCommand,
  buildUninstallCommand,
  buildUpdateCommand,
  collectInstalledNodeModulesPackages,
  hasExplicitVersion,
  isValidPackageName,
  isValidVersionSpec,
  parseNpmAuditJson,
  parseNpmOutdatedJson,
  parseYarnAuditNdjson,
  parseYarnOutdatedNdjson,
  safeRollbackFileIfUnchanged,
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

  it("handles scoped versioned packages, Yarn Berry updates, and pinned reinstalls", () => {
    expect(hasExplicitVersion("@scope/pkg")).toBe(false);
    expect(hasExplicitVersion("@scope/pkg@2.0.0")).toBe(true);
    expect(hasExplicitVersion("lodash@4.17.21")).toBe(true);
    expect(hasExplicitVersion("lodash")).toBe(false);

    expect(buildUpdateCommand("npm", ["@scope/pkg@2.0.0"], { latest: true }).display).toBe(
      "npm install @scope/pkg@2.0.0",
    );
    expect(buildUpdateCommand("npm", ["@scope/pkg"], { latest: true }).display).toBe("npm install @scope/pkg@latest");
    expect(buildUpdateCommand("pnpm", ["@types/node@22.0.0"], { latest: true }).display).toBe(
      "pnpm add @types/node@22.0.0",
    );

    // Yarn Berry (>= 2) uses `yarn up -R` to stay within declared ranges instead of Classic `yarn upgrade`
    expect(buildUpdateCommand("yarn", ["react"], { latest: false, yarnMajor: 4 }).display).toBe("yarn up -R react");
    expect(buildUpdateCommand("yarn", [], { latest: false, yarnMajor: 4 }).display).toBe("yarn up -R * @*/*");
    expect(buildUpdateCommand("yarn", ["react"], { latest: false, yarnMajor: 1 }).display).toBe("yarn upgrade react");

    // Reinstall preserves declared version specs instead of silently upgrading to latest
    expect(buildReinstallCommand("pnpm", "zod", { versionSpec: "^3.23.0" }).display).toBe("pnpm add zod@^3.23.0");
    expect(buildReinstallCommand("npm", "zod", { versionSpec: "3.23.8", exact: true }).display).toBe(
      "npm install --save-exact zod@3.23.8",
    );
    expect(buildReinstallCommand("pnpm", "foo", { versionSpec: ">=1.0.0 <2.0.0" }).display).toBe("pnpm install");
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

  it("treats non-zero empty outdated stdout as failure instead of up-to-date", () => {
    expect(parseNpmOutdatedJson("", new Map(), 0)).toEqual([]);
    expect(parseNpmOutdatedJson("", new Map(), 127)).toBeNull();
  });

  it("parses yarn audit ndjson advisories and rejects error or incomplete streams", () => {
    const ndjson = [
      JSON.stringify({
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
      }),
      JSON.stringify({ type: "auditSummary", data: { vulnerabilities: { high: 1 } } }),
    ].join("\n");

    const parsed = parseYarnAuditNdjson(ndjson);
    expect(parsed).toHaveLength(1);
    expect(parsed?.[0]).toMatchObject({
      packageName: "tar",
      severity: "high",
      patchedVersions: ">=6.2.1",
    });

    // Missing summary or error record must return null so fallback or error reporting runs
    const errorOnly = JSON.stringify({ type: "error", data: "Network error" });
    expect(parseYarnAuditNdjson(errorOnly)).toBeNull();

    const errorWithSummary = [
      JSON.stringify({ type: "error", data: "503 Service Unavailable" }),
      JSON.stringify({ type: "auditSummary", data: {} }),
    ].join("\n");
    expect(parseYarnAuditNdjson(errorWithSummary)).toBeNull();
  });

  it("scans nested, scoped, pnpm/bun store packages and flags truncation", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "packdeck-nm-test-"));
    try {
      expect(collectInstalledNodeModulesPackages(tmpDir)).toEqual({
        payload: {},
        scannedTree: false,
        truncated: false,
        packageCount: 0,
      });

      const directPkg = path.join(tmpDir, "node_modules", "express");
      const nestedPkg = path.join(directPkg, "node_modules", "qs");
      const scopedPkg = path.join(tmpDir, "node_modules", "@scope", "helper");
      const pnpmTransitivePkg = path.join(tmpDir, "node_modules", ".pnpm", "tar@6.1.0", "node_modules", "tar");
      const bunTransitivePkg = path.join(tmpDir, "node_modules", ".bun", "ws@8.17.0", "node_modules", "ws");
      fs.mkdirSync(nestedPkg, { recursive: true });
      fs.mkdirSync(scopedPkg, { recursive: true });
      fs.mkdirSync(pnpmTransitivePkg, { recursive: true });
      fs.mkdirSync(bunTransitivePkg, { recursive: true });

      fs.writeFileSync(path.join(directPkg, "package.json"), JSON.stringify({ name: "express", version: "4.18.2" }));
      fs.writeFileSync(path.join(nestedPkg, "package.json"), JSON.stringify({ name: "qs", version: "6.11.0" }));
      fs.writeFileSync(
        path.join(scopedPkg, "package.json"),
        JSON.stringify({ name: "@scope/helper", version: "1.2.3" }),
      );
      fs.writeFileSync(
        path.join(pnpmTransitivePkg, "package.json"),
        JSON.stringify({ name: "tar", version: "6.1.0" }),
      );
      fs.writeFileSync(path.join(bunTransitivePkg, "package.json"), JSON.stringify({ name: "ws", version: "8.17.0" }));

      const result = collectInstalledNodeModulesPackages(tmpDir);
      expect(result.scannedTree).toBe(true);
      expect(result.truncated).toBe(false);
      expect(result.packageCount).toBe(5);
      expect(result.payload).toEqual({
        express: ["4.18.2"],
        qs: ["6.11.0"],
        "@scope/helper": ["1.2.3"],
        tar: ["6.1.0"],
        ws: ["8.17.0"],
      });

      // Capping maxPackages must mark truncated = true so audit is labeled partial
      const capped = collectInstalledNodeModulesPackages(tmpDir, 2);
      expect(capped.truncated).toBe(true);
      expect(capped.packageCount).toBe(2);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("rolls back package.json only when unchanged externally", () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "packdeck-rollback-test-"));
    try {
      const pkgPath = path.join(tmpDir, "package.json");
      const original = '{"name":"demo","dependencies":{"zod":"^3.23.0"}}\n';
      const moved = '{"name":"demo","devDependencies":{"zod":"^3.23.0"}}\n';
      const externalEdit = '{"name":"demo","devDependencies":{"zod":"^3.23.0"},"scripts":{"test":"vitest"}}\n';

      // Safe rollback when file matches our written content
      fs.writeFileSync(pkgPath, moved, "utf8");
      expect(safeRollbackFileIfUnchanged(pkgPath, moved, original)).toBe("rolled-back");
      expect(fs.readFileSync(pkgPath, "utf8")).toBe(original);

      // Refuses to erase later external edits
      fs.writeFileSync(pkgPath, externalEdit, "utf8");
      expect(safeRollbackFileIfUnchanged(pkgPath, moved, original)).toBe("conflict");
      expect(fs.readFileSync(pkgPath, "utf8")).toBe(externalEdit);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it("preserves prior warnings on failure and alerts independently when only one check fails", async () => {
    const previous = {
      projectPath: "/tmp/demo",
      projectName: "demo",
      packageManager: "npm" as const,
      outdatedCount: 3,
      majorOutdatedCount: 1,
      vulnerabilityCount: 2,
      criticalOrHighCount: 1,
      checkedAt: 1000,
    };

    const bothFailed = resolveProjectHealthSnapshot({
      projectPath: "/tmp/demo",
      projectName: "demo",
      packageManager: "npm",
      previous,
      outdatedResult: { status: "rejected", reason: new Error("Offline") },
      auditResult: {
        status: "fulfilled",
        value: {
          projectPath: "/tmp/demo",
          packageManager: "npm",
          timestamp: 2000,
          total: 0,
          counts: { critical: 0, high: 0, moderate: 0, low: 0, info: 0 },
          vulnerabilities: [],
          source: "registry-advisory",
          rawError: "fetch failed",
        },
      },
      now: 2000,
    });

    expect(bothFailed.vulnerabilityCount).toBe(2);
    expect(bothFailed.criticalOrHighCount).toBe(1);
    expect(bothFailed.outdatedCount).toBe(3);
    expect(bothFailed.checkedAt).toBe(1000);
    expect(bothFailed.outdatedError).toContain("Offline");
    expect(bothFailed.auditError).toContain("fetch failed");

    // Outdated check fails while audit discovers a NEW high vulnerability -> security alert must still fire!
    const partialSnap = resolveProjectHealthSnapshot({
      projectPath: "/tmp/demo",
      projectName: "demo",
      packageManager: "npm",
      previous,
      outdatedResult: { status: "rejected", reason: new Error("Outdated timed out") },
      auditResult: {
        status: "fulfilled",
        value: {
          projectPath: "/tmp/demo",
          packageManager: "npm",
          timestamp: 3000,
          total: 3,
          counts: { critical: 0, high: 2, moderate: 1, low: 0, info: 0 },
          vulnerabilities: [],
          source: "cli",
        },
      },
      now: 3000,
    });

    expect(partialSnap.outdatedError).toContain("Outdated timed out");
    expect(partialSnap.auditError).toBeUndefined();
    expect(partialSnap.criticalOrHighCount).toBe(2);

    const prevLaunchType = environment.launchType;
    appleScriptCalls.length = 0;
    try {
      (environment as { launchType: string }).launchType = LaunchType.Background;
      await notifyBackgroundHealthChanges([partialSnap], { "/tmp/demo": previous });
      expect(appleScriptCalls).toHaveLength(1);
      expect(appleScriptCalls[0].args?.[1]).toBe("Packdeck Security Alert");
      expect(appleScriptCalls[0].args?.[0]).toContain("demo (2 high/critical)");
    } finally {
      (environment as { launchType: string }).launchType = prevLaunchType;
    }
  });
});
