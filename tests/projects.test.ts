import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  classifyScript,
  detectProjectPackageManager,
  discoverLocalProjects,
  readProjectAt,
  resolveInstalledVersion,
} from "../src/lib/projects";

const tempDirs: string[] = [];

function createTempWorkspace(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "packdeck-test-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("project discovery and package.json analysis", () => {
  it("detects package managers from lockfiles and packageManager field", () => {
    const root = createTempWorkspace();
    const bunProj = path.join(root, "bun-app");
    const pnpmProj = path.join(root, "pnpm-app");
    const fieldProj = path.join(root, "corepack-app");
    fs.mkdirSync(bunProj);
    fs.mkdirSync(pnpmProj);
    fs.mkdirSync(fieldProj);

    fs.writeFileSync(path.join(bunProj, "bun.lock"), "");
    fs.writeFileSync(path.join(pnpmProj, "pnpm-lock.yaml"), "");

    expect(detectProjectPackageManager(bunProj)).toEqual({
      packageManager: "bun",
      source: "lockfile",
      lockfileName: "bun.lock",
    });
    expect(detectProjectPackageManager(pnpmProj)).toEqual({
      packageManager: "pnpm",
      source: "lockfile",
      lockfileName: "pnpm-lock.yaml",
    });
    expect(detectProjectPackageManager(fieldProj, "yarn@4.5.0")).toEqual({
      packageManager: "yarn",
      source: "packageManagerField",
    });
    expect(detectProjectPackageManager(fieldProj, undefined, "pnpm")).toEqual({
      packageManager: "pnpm",
      source: "default",
    });
  });

  it("reads dependencies, resolves installed node_modules versions, and classifies scripts", () => {
    const root = createTempWorkspace();
    const projDir = path.join(root, "web-app");
    fs.mkdirSync(path.join(projDir, "node_modules", "@scope", "pkg"), { recursive: true });
    fs.mkdirSync(path.join(projDir, "node_modules", "zod"), { recursive: true });

    fs.writeFileSync(path.join(projDir, "pnpm-lock.yaml"), "lockfileVersion: '9.0'\n");
    fs.writeFileSync(
      path.join(projDir, "package.json"),
      JSON.stringify({
        name: "web-app",
        version: "1.0.0",
        dependencies: { zod: "^3.23.0", "@scope/pkg": "^1.0.0" },
        devDependencies: { vitest: "^3.0.0" },
        scripts: {
          dev: "vite",
          build: "vite build",
          test: "vitest run",
          lint: "eslint .",
          typecheck: "tsc --noEmit",
        },
      }),
    );
    fs.writeFileSync(path.join(projDir, "node_modules", "zod", "package.json"), JSON.stringify({ version: "3.23.8" }));
    fs.writeFileSync(
      path.join(projDir, "node_modules", "@scope", "pkg", "package.json"),
      JSON.stringify({ version: "1.2.4" }),
    );

    expect(resolveInstalledVersion(projDir, "zod")).toBe("3.23.8");
    expect(resolveInstalledVersion(projDir, "@scope/pkg")).toBe("1.2.4");

    const proj = readProjectAt(projDir);
    expect(proj).not.toBeNull();
    expect(proj?.packageManager).toBe("pnpm");
    expect(proj?.counts).toEqual({
      dependencies: 2,
      devDependencies: 1,
      peerDependencies: 0,
      optionalDependencies: 0,
      total: 3,
    });

    const zodDep = proj?.dependencies.find((d) => d.name === "zod");
    expect(zodDep?.installedVersion).toBe("3.23.8");

    expect(classifyScript("dev", "vite")).toEqual({ category: "dev", isLongRunning: true });
    expect(classifyScript("test", "vitest run")).toEqual({ category: "test", isLongRunning: false });
    expect(classifyScript("build", "tsc && vite build")).toEqual({ category: "build", isLongRunning: false });
  });

  it("discovers projects while skipping node_modules and prioritizing pinned/active projects", () => {
    const root = createTempWorkspace();
    const alpha = path.join(root, "alpha");
    const beta = path.join(root, "beta");
    const hidden = path.join(root, ".hidden-proj");
    const nestedMod = path.join(alpha, "node_modules", "ignored-pkg");

    fs.mkdirSync(nestedMod, { recursive: true });
    fs.mkdirSync(beta, { recursive: true });
    fs.mkdirSync(hidden, { recursive: true });

    fs.writeFileSync(path.join(alpha, "package.json"), JSON.stringify({ name: "alpha" }));
    fs.writeFileSync(path.join(beta, "package.json"), JSON.stringify({ name: "beta" }));
    fs.writeFileSync(path.join(hidden, "package.json"), JSON.stringify({ name: "hidden" }));
    fs.writeFileSync(path.join(nestedMod, "package.json"), JSON.stringify({ name: "ignored-pkg" }));

    const found = discoverLocalProjects({
      projectDirectoriesPref: root,
      scanDepth: 3,
      pinnedPaths: [beta],
    });

    expect(found.map((p) => p.name)).toEqual(["beta", "alpha"]);
    expect(found[0].isPinned).toBe(true);
  });
});
