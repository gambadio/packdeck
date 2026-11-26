// Lightweight stub for @raycast/utils when running unit tests outside Raycast runtime.
export const appleScriptCalls: Array<{ script: string; args?: string[] }> = [];

export async function runAppleScript(script: string, args?: string[]): Promise<string> {
  appleScriptCalls.push({ script, args });
  return "";
}
