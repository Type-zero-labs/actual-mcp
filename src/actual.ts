// Thin lazy wrapper around @actual-app/api. Actual has no HTTP/MCP surface of
// its own — it ships a Node SDK that must download a budget file before any
// call works. We init once, on first use, and surface a clear error if the
// server env isn't set (never a stack trace to the agent).

import * as api from "@actual-app/api";

const SERVER = process.env.ACTUAL_SERVER_URL ?? "";
const PASSWORD = process.env.ACTUAL_PASSWORD ?? "";
const SYNC_ID = process.env.ACTUAL_SYNC_ID ?? "";
const DATA_DIR = process.env.ACTUAL_DATA_DIR ?? "/tmp/actual-mcp-data";

let ready = false;

export async function ensureActual(): Promise<void> {
  if (ready) return;
  if (!SERVER || !SYNC_ID) {
    throw new Error(
      "actual-mcp is not configured. Set ACTUAL_SERVER_URL, ACTUAL_PASSWORD and " +
        "ACTUAL_SYNC_ID (see README / .env.example).",
    );
  }
  await api.init({ dataDir: DATA_DIR, serverURL: SERVER, password: PASSWORD });
  await api.downloadBudget(SYNC_ID, PASSWORD ? { password: PASSWORD } : undefined);
  ready = true;
}

export async function shutdown(): Promise<void> {
  if (ready) {
    try {
      await api.shutdown();
    } catch {
      /* best-effort */
    }
    ready = false;
  }
}

export { api };
