/**
 * The admin agent's persistent Vercel Sandbox.
 *
 * One named sandbox holds three things, so memory and computation share the
 * same persistent environment:
 *   - `memory.md`        long-lived context the admin asked us to remember
 *   - `data/*.json`      full copies of the store data the tools fetched
 *   - scratch space for whatever the agent computes with `bash`
 *
 * Server-only: it authenticates with the Vercel OIDC token and must never be
 * imported from client code. No application secret is ever written into the
 * sandbox or passed to its commands.
 */
import { Sandbox } from "@vercel/sandbox";

const SANDBOX_NAME = "ship-it-shop-admin";
const HOME = "/vercel/sandbox";
export const MEMORY_PATH = `${HOME}/memory.md`;
export const DATA_DIR = `${HOME}/data`;

const MAX_OUTPUT_CHARS = 12_000;
const MAX_MEMORY_CHARS = 8_000;

export async function getAdminSandbox(): Promise<Sandbox> {
  return Sandbox.getOrCreate({
    name: SANDBOX_NAME,
    persistent: true,
    timeout: 10 * 60 * 1000,
  });
}

function truncate(text: string): { text: string; truncated: boolean } {
  if (text.length <= MAX_OUTPUT_CHARS) return { text, truncated: false };
  return {
    text: `${text.slice(0, MAX_OUTPUT_CHARS)}\n… [output truncated]`,
    truncated: true,
  };
}

export type BashResult = {
  exitCode: number;
  stdout: string;
  stderr: string;
  truncated: boolean;
  timedOut: boolean;
  durationMs: number;
};

export async function runBash(
  command: string,
  timeoutMs = 60_000,
): Promise<BashResult> {
  const sandbox = await getAdminSandbox();
  const started = Date.now();
  try {
    const finished = await sandbox.runCommand("bash", ["-c", command], {
      timeoutMs,
    });
    const [out, err] = await Promise.all([finished.stdout(), finished.stderr()]);
    const o = truncate(out);
    const e = truncate(err);
    const durationMs = Date.now() - started;
    // On timeout the SDK kills the process with SIGKILL (exit 137).
    const timedOut = finished.exitCode === 137 && durationMs >= timeoutMs - 500;
    return {
      exitCode: timedOut ? 124 : finished.exitCode,
      stdout: o.text,
      stderr: timedOut
        ? `${e.text}\nCommand timed out after ${Math.round(timeoutMs / 1000)}s.`.trim()
        : e.text,
      truncated: o.truncated || e.truncated,
      timedOut,
      durationMs,
    };
  } catch (error) {
    const durationMs = Date.now() - started;
    if (durationMs >= timeoutMs - 500) {
      return {
        exitCode: 124,
        stdout: "",
        stderr: `Command timed out after ${Math.round(timeoutMs / 1000)}s.`,
        truncated: false,
        timedOut: true,
        durationMs,
      };
    }
    throw error;
  }
}

/** Reads the memory file; a missing file means "no saved memory yet". */
export async function readMemory(): Promise<string> {
  const sandbox = await getAdminSandbox();
  const buffer = await sandbox.readFileToBuffer({ path: MEMORY_PATH });
  if (!buffer) return "";
  const text = buffer.toString("utf8").trim();
  // Keep the newest entries if the file ever grows past the prompt budget.
  return text.length > MAX_MEMORY_CHARS ? text.slice(-MAX_MEMORY_CHARS) : text;
}

/** Appends one line to the memory file. Idempotent for an identical line. */
export async function appendMemory(line: string): Promise<{ saved: boolean }> {
  const sandbox = await getAdminSandbox();
  const existing = (await sandbox.readFileToBuffer({ path: MEMORY_PATH }))
    ?.toString("utf8")
    .trimEnd();
  const lines = existing ? existing.split("\n") : [];
  if (lines.includes(line)) return { saved: false };
  lines.push(line);
  await sandbox.writeFiles([
    { path: MEMORY_PATH, content: `${lines.join("\n")}\n` },
  ]);
  return { saved: true };
}

/** Stores the full result of a data tool in the sandbox and returns its path. */
export async function saveDataFile(
  name: string,
  payload: unknown,
): Promise<string> {
  const sandbox = await getAdminSandbox();
  const path = `${DATA_DIR}/${name}.json`;
  await sandbox.runCommand("mkdir", ["-p", DATA_DIR]);
  await sandbox.writeFiles([
    { path, content: JSON.stringify(payload, null, 1) },
  ]);
  return path;
}
