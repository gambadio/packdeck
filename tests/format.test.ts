import { describe, expect, it } from "vitest";
import {
  deriveGitHubLinks,
  formatBytes,
  formatDuration,
  formatNumber,
  formatScorePercent,
  normalizeRepositoryUrl,
  stripAnsi,
  wrapCodeBlock,
} from "../src/lib/format";

describe("format utilities", () => {
  it("formats numbers compactly", () => {
    expect(formatNumber(42)).toBe("42");
    expect(formatNumber(1250)).toBe("1.3K");
    expect(formatNumber(4_860_000)).toBe("4.9M");
    expect(formatNumber(1_200_000_000)).toBe("1.2B");
  });

  it("formats bytes and durations cleanly", () => {
    expect(formatBytes(0)).toBe("0 B");
    expect(formatBytes(1536)).toBe("1.5 KB");
    expect(formatBytes(2_621_440)).toBe("2.5 MB");
    expect(formatDuration(420)).toBe("420ms");
    expect(formatDuration(2450)).toBe("2.5s");
    expect(formatDuration(72_000)).toBe("1m 12s");
    expect(formatScorePercent(0.876)).toBe("88%");
  });

  it("normalizes diverse repository URLs and derives GitHub links", () => {
    expect(normalizeRepositoryUrl("git+https://github.com/colinhacks/zod.git")).toBe(
      "https://github.com/colinhacks/zod",
    );
    expect(normalizeRepositoryUrl({ url: "git://github.com/vercel/next.js.git" })).toBe(
      "https://github.com/vercel/next.js",
    );
    expect(normalizeRepositoryUrl("github:vitejs/vite")).toBe("https://github.com/vitejs/vite");
    expect(normalizeRepositoryUrl("git@github.com:raycast/extensions.git")).toBe(
      "https://github.com/raycast/extensions",
    );

    expect(deriveGitHubLinks("https://github.com/colinhacks/zod")).toEqual({
      releasesUrl: "https://github.com/colinhacks/zod/releases",
      changelogUrl: "https://github.com/colinhacks/zod/blob/HEAD/CHANGELOG.md",
      issuesUrl: "https://github.com/colinhacks/zod/issues",
    });
  });

  it("strips ANSI codes and safely fences markdown code blocks", () => {
    expect(stripAnsi("\u001b[32mPASS\u001b[0m tests")).toBe("PASS tests");
    expect(wrapCodeBlock("hello ```world```", "text")).toBe("````text\nhello ```world```\n````");
  });
});
