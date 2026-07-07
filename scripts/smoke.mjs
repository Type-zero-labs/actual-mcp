#!/usr/bin/env node
// Connection smoke test — proves the server can reach your Actual instance and
// read it, printing only counts (never names or amounts). Run it before wiring
// the server into an agent:
//
//   ACTUAL_SERVER_URL=... ACTUAL_SYNC_ID=... ACTUAL_PASSWORD=... node scripts/smoke.mjs
//
// Requires the same env as the server (see .env.example).

import { mkdirSync } from "node:fs";
import * as api from "@actual-app/api";

const S = process.env.ACTUAL_SERVER_URL;
const P = process.env.ACTUAL_PASSWORD ?? "";
const SID = process.env.ACTUAL_SYNC_ID;
const D = process.env.ACTUAL_DATA_DIR ?? "/tmp/actual-mcp-smoke";

if (!S || !SID) {
  console.error("Set ACTUAL_SERVER_URL and ACTUAL_SYNC_ID (see .env.example).");
  process.exit(2);
}

try {
  mkdirSync(D, { recursive: true });
  await api.init({ dataDir: D, serverURL: S, password: P });
  await api.downloadBudget(SID, P ? { password: P } : undefined);

  const [accounts, categories, groups, months] = await Promise.all([
    api.getAccounts(),
    api.getCategories(),
    api.getCategoryGroups(),
    api.getBudgetMonths(),
  ]);

  console.log("✓ connected to Actual");
  console.log(`  accounts:        ${accounts.length}`);
  console.log(`  categories:      ${categories.length}`);
  console.log(`  category groups: ${groups.length}`);
  console.log(`  budget months:   ${months.length}`);
  await api.shutdown();
  console.log("✓ clean shutdown");
} catch (e) {
  console.error("✗ smoke test failed:", e.message);
  process.exit(1);
}
