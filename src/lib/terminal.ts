import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { TerminalApp } from "../types";
import { execCommand } from "./env";

function shellQuote(value: string): string {
  return `'${value.replace(/'/g, "'\\''")}'`;
}

function appleScriptQuote(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

export async function runCommandInTerminal(
  projectPath: string,
  commandString: string,
  terminal: TerminalApp = "Terminal",
): Promise<{ launched: boolean; error?: string }> {
  const fullCmd = `cd ${shellQuote(projectPath)} && ${commandString}`;

  if (terminal === "Terminal") {
    const script = [
      'tell application "Terminal"',
      "activate",
      `do script "${appleScriptQuote(fullCmd)}"`,
      "end tell",
    ].join("\n");
    const res = await execCommand("/usr/bin/osascript", ["-e", script], { timeoutMs: 10_000 });
    return res.exitCode === 0 ? { launched: true } : { launched: false, error: res.stderr };
  }

  if (terminal === "iTerm") {
    const script = [
      'tell application "iTerm"',
      "activate",
      "if (count of windows) = 0 then",
      "create window with default profile",
      "else",
      "tell current window to create tab with default profile",
      "end if",
      `tell current session of current window to write text "${appleScriptQuote(fullCmd)}"`,
      "end tell",
    ].join("\n");
    const res = await execCommand("/usr/bin/osascript", ["-e", script], { timeoutMs: 10_000 });
    return res.exitCode === 0 ? { launched: true } : { launched: false, error: res.stderr };
  }

  // For Warp, Ghostty, Alacritty, Kitty: create an executable .command launcher script in tmpdir
  // and open it with the chosen terminal app (safe, supports spaces & interactive TTY)
  const tmpScript = path.join(os.tmpdir(), `packdeck-run-${Date.now()}.command`);
  const scriptContent = [
    "#!/bin/zsh",
    `cd ${shellQuote(projectPath)} || exit 1`,
    `echo "\\033[1;36m▶ Packdeck:\\033[0m ${commandString.replace(/"/g, '\\"')}"`,
    commandString,
    "exec $SHELL -l",
  ].join("\n");

  fs.writeFileSync(tmpScript, `${scriptContent}\n`, { mode: 0o755 });

  const appNameMap: Record<Exclude<TerminalApp, "Terminal" | "iTerm">, string> = {
    Warp: "Warp",
    Ghostty: "Ghostty",
    Alacritty: "Alacritty",
    Kitty: "kitty",
  };

  const res = await execCommand("/usr/bin/open", ["-a", appNameMap[terminal], tmpScript], { timeoutMs: 10_000 });
  if (res.exitCode !== 0) {
    // Graceful fallback to macOS Terminal.app
    return runCommandInTerminal(projectPath, commandString, "Terminal");
  }
  return { launched: true };
}
