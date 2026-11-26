import { describe, expect, it } from "vitest";
import {
  classifyBump,
  cleanVersion,
  compareSemver,
  findWantedVersion,
  isOutdated,
  parseSemver,
  satisfiesSemverRange,
} from "../src/lib/semver";

describe("semver utilities", () => {
  it("cleans semver prefixes and range operators", () => {
    expect(cleanVersion("^1.2.3")).toBe("1.2.3");
    expect(cleanVersion("~0.14.2")).toBe("0.14.2");
    expect(cleanVersion("v20.11.0")).toBe("20.11.0");
    expect(cleanVersion(">=2.4.0 <3.0.0")).toBe("2.4.0");
    expect(cleanVersion("workspace:^1.5.0")).toBe("1.5.0");
  });

  it("parses valid semver versions including prereleases", () => {
    expect(parseSemver("3.2.1")).toEqual({
      major: 3,
      minor: 2,
      patch: 1,
      prerelease: [],
      raw: "3.2.1",
    });
    expect(parseSemver("4.0.0-beta.2")).toEqual({
      major: 4,
      minor: 0,
      patch: 0,
      prerelease: ["beta", "2"],
      raw: "4.0.0-beta.2",
    });
    expect(parseSemver("not-a-version")).toBeNull();
  });

  it("compares semver versions accurately including prerelease precedence", () => {
    expect(compareSemver("1.0.0", "1.0.0")).toBe(0);
    expect(compareSemver("2.0.0", "1.9.9")).toBe(1);
    expect(compareSemver("1.2.3", "1.10.0")).toBe(-1);
    expect(compareSemver("1.0.0", "1.0.0-alpha.1")).toBe(1);
    expect(compareSemver("1.0.0-beta.2", "1.0.0-beta.10")).toBe(-1);
    expect(compareSemver("1.0.0-rc.1", "1.0.0-beta.9")).toBe(1);
  });

  it("detects outdated status and classifies bump levels", () => {
    expect(isOutdated("1.2.3", "1.2.4")).toBe(true);
    expect(isOutdated("2.0.0", "1.9.9")).toBe(false);
    expect(isOutdated("1.2.3", "1.2.3")).toBe(false);

    expect(classifyBump("1.2.3", "2.0.0")).toBe("major");
    expect(classifyBump("1.2.3", "1.5.0")).toBe("minor");
    expect(classifyBump("1.2.3", "1.2.9")).toBe("patch");
    expect(classifyBump("1.2.3", "1.3.0-beta.1")).toBe("prerelease");
  });

  it("finds wanted versions respecting caret, tilde, and 0.x rules", () => {
    const versions = ["0.4.0", "0.4.5", "0.5.0", "1.0.0", "1.2.0", "1.2.5", "1.8.1", "2.0.0", "2.1.0-alpha.1"];

    expect(findWantedVersion("^1.2.0", versions, "2.0.0")).toBe("1.8.1");
    expect(findWantedVersion("~1.2.0", versions, "2.0.0")).toBe("1.2.5");
    expect(findWantedVersion("^0.4.0", versions, "2.0.0")).toBe("0.4.5");
    expect(findWantedVersion("1.2.0", versions, "2.0.0")).toBe("1.2.0");
    expect(findWantedVersion("*", versions, "2.0.0")).toBe("2.0.0");
  });

  it("evaluates compound comparator, OR, hyphen, and x-range semver expressions", () => {
    const versions = ["1.0.0", "1.2.0", "1.5.0", "1.9.4", "2.0.0", "2.3.1", "3.0.0"];

    expect(satisfiesSemverRange("1.9.4", ">=1.0.0 <2.0.0")).toBe(true);
    expect(satisfiesSemverRange("2.0.0", ">=1.0.0 <2.0.0")).toBe(false);
    expect(findWantedVersion(">=1.0.0 <2.0.0", versions, "3.0.0", "1.0.0")).toBe("1.9.4");

    expect(findWantedVersion("^1.0.0 || ^2.0.0", versions, "3.0.0", "1.0.0")).toBe("2.3.1");
    expect(findWantedVersion("1.0.0 - 1.5.0", versions, "3.0.0", "1.0.0")).toBe("1.5.0");
    expect(findWantedVersion("1.x", versions, "3.0.0", "1.0.0")).toBe("1.9.4");

    // Unrecognized ranges fall back to current version rather than jumping to latest
    expect(findWantedVersion("next-tag", versions, "3.0.0", "1.2.0")).toBe("1.2.0");
  });
});
