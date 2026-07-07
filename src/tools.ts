// The 36 tools, defined declaratively. Each carries a risk profile (safety.ts)
// and a Zod input schema. The server wiring in index.ts turns this table into
// MCP tools, applies the confirmation gate, and shapes the response — so adding
// a tool is one entry here, never plumbing.
//
// Risk mapping mirrors the original service contract:
//   reads            → SAFE
//   create / update  → MUTATING       (changes data, no confirmation)
//   delete           → GUARDED        (changes data, needs confirmation)
//   setBudgetAmount / carryover are MUTATING (reversible numeric edits)

import { z } from "zod";
import { api } from "./actual.js";
import { SAFE, MUTATING, GUARDED, type Risk } from "./safety.js";

export type Tool = {
  name: string;
  description: string;
  risk: Risk;
  schema: z.ZodTypeAny;
  run: (args: any) => Promise<unknown>;
};

// `confirm` is accepted by every guarded tool; declared once and merged in.
const withConfirm = <T extends z.ZodRawShape>(shape: T) =>
  z.object({ ...shape, confirm: z.boolean().optional() });

export const tools: Tool[] = [
  // ── Category groups ───────────────────────────────────────────────────────
  {
    name: "list_category_groups",
    description: "List all category groups (each with its categories).",
    risk: SAFE,
    schema: z.object({}),
    run: () => api.getCategoryGroups(),
  },
  {
    name: "create_category_group",
    description: "Create a new category group.",
    risk: MUTATING,
    schema: z.object({ name: z.string() }),
    run: ({ name }) => api.createCategoryGroup({ name }),
  },
  {
    name: "update_category_group",
    description: "Rename a category group.",
    risk: MUTATING,
    schema: z.object({ id: z.string(), name: z.string() }),
    run: ({ id, name }) => api.updateCategoryGroup(id, { name }),
  },
  {
    name: "delete_category_group",
    description: "Delete a category group. Destructive — needs confirmation.",
    risk: GUARDED,
    schema: withConfirm({ id: z.string() }),
    run: ({ id }) => api.deleteCategoryGroup(id),
  },

  // ── Categories ────────────────────────────────────────────────────────────
  {
    name: "list_categories",
    description: "List all categories.",
    risk: SAFE,
    schema: z.object({}),
    run: () => api.getCategories(),
  },
  {
    name: "create_category",
    description: "Create a category inside a group.",
    risk: MUTATING,
    schema: z.object({ name: z.string(), group_id: z.string() }),
    run: ({ name, group_id }) => api.createCategory({ name, group_id }),
  },
  {
    name: "update_category",
    description: "Update a category (name, group, or hidden flag).",
    risk: MUTATING,
    schema: z.object({
      id: z.string(),
      name: z.string().optional(),
      group_id: z.string().optional(),
      hidden: z.boolean().optional(),
    }),
    run: ({ id, ...fields }) => api.updateCategory(id, fields),
  },
  {
    name: "delete_category",
    description: "Delete a category. Destructive — needs confirmation.",
    risk: GUARDED,
    schema: withConfirm({ id: z.string() }),
    run: ({ id }) => api.deleteCategory(id),
  },

  // ── Transactions ──────────────────────────────────────────────────────────
  {
    name: "list_transactions",
    description:
      "List transactions for an account, optionally filtered by date range.",
    risk: SAFE,
    schema: z.object({
      account_id: z.string(),
      start_date: z.string().optional(),
      end_date: z.string().optional(),
    }),
    run: ({ account_id, start_date, end_date }) =>
      api.getTransactions(account_id, start_date, end_date),
  },
  {
    name: "create_transaction",
    description: "Add a transaction to an account.",
    risk: MUTATING,
    schema: z.object({
      account_id: z.string(),
      date: z.string(),
      amount: z.number().int().describe("integer minor units (e.g. cents)"),
      payee_name: z.string().optional(),
      category: z.string().optional(),
      notes: z.string().optional(),
    }),
    run: ({ account_id, ...tx }) => api.addTransactions(account_id, [tx]),
  },
  {
    name: "update_transaction",
    description: "Update fields on a transaction.",
    risk: MUTATING,
    schema: z.object({
      id: z.string(),
      date: z.string().optional(),
      amount: z.number().int().optional(),
      payee_name: z.string().optional(),
      category: z.string().optional(),
      notes: z.string().optional(),
      cleared: z.boolean().optional(),
    }),
    run: ({ id, ...fields }) => api.updateTransaction(id, fields),
  },
  {
    name: "delete_transaction",
    description: "Delete a transaction. Destructive — needs confirmation.",
    risk: GUARDED,
    schema: withConfirm({ id: z.string() }),
    run: ({ id }) => api.deleteTransaction(id),
  },

  // ── Accounts ──────────────────────────────────────────────────────────────
  {
    name: "list_accounts",
    description: "List all accounts.",
    risk: SAFE,
    schema: z.object({}),
    run: () => api.getAccounts(),
  },
  {
    name: "get_account_balance",
    description: "Get the current balance of an account (integer minor units).",
    risk: SAFE,
    schema: z.object({ account_id: z.string() }),
    run: ({ account_id }) => api.getAccountBalance(account_id),
  },
  {
    name: "create_account",
    description: "Create an account (optionally off-budget).",
    risk: MUTATING,
    schema: z.object({
      name: z.string(),
      offbudget: z.boolean().optional(),
    }),
    run: ({ name, offbudget }) =>
      api.createAccount({ name, offbudget: offbudget ?? false }),
  },
  {
    name: "update_account",
    description: "Update an account (name or off-budget flag).",
    risk: MUTATING,
    schema: z.object({
      id: z.string(),
      name: z.string().optional(),
      offbudget: z.boolean().optional(),
    }),
    run: ({ id, ...fields }) => api.updateAccount(id, fields),
  },

  // ── Budget ────────────────────────────────────────────────────────────────
  {
    name: "list_budget_months",
    description: "List every month that has budget data.",
    risk: SAFE,
    schema: z.object({}),
    run: () => api.getBudgetMonths(),
  },
  {
    name: "get_budget_month",
    description: "Get the full budget for one month (YYYY-MM).",
    risk: SAFE,
    schema: z.object({ month: z.string() }),
    run: ({ month }) => api.getBudgetMonth(month),
  },
  {
    name: "set_budget_amount",
    description: "Set the budgeted amount for a category in a month.",
    risk: MUTATING,
    schema: z.object({
      month: z.string(),
      category_id: z.string(),
      amount: z.number().int().describe("integer minor units"),
    }),
    run: ({ month, category_id, amount }) =>
      api.setBudgetAmount(month, category_id, amount),
  },
  {
    name: "set_budget_carryover",
    description: "Enable or disable carryover for a category in a month.",
    risk: MUTATING,
    schema: z.object({
      month: z.string(),
      category_id: z.string(),
      enabled: z.boolean(),
    }),
    run: ({ month, category_id, enabled }) =>
      api.setBudgetCarryover(month, category_id, enabled),
  },

  // ── Schedules ─────────────────────────────────────────────────────────────
  {
    name: "list_schedules",
    description: "List all schedules.",
    risk: SAFE,
    schema: z.object({}),
    run: () => api.getSchedules(),
  },
  {
    name: "create_schedule",
    description: "Create a schedule (recurring planned transaction).",
    risk: MUTATING,
    schema: z.object({
      account_id: z.string(),
      amount: z.number().int(),
      start_date: z.string(),
      name: z.string().optional(),
      frequency: z.string().optional(),
      category_id: z.string().optional(),
      payee_name: z.string().optional(),
    }),
    run: (s) => api.createSchedule(s),
  },
  {
    name: "update_schedule",
    description: "Update a schedule.",
    risk: MUTATING,
    schema: z.object({
      id: z.string(),
      name: z.string().optional(),
      amount: z.number().int().optional(),
      frequency: z.string().optional(),
      next_date: z.string().optional(),
      category_id: z.string().optional(),
      account_id: z.string().optional(),
      payee_name: z.string().optional(),
    }),
    run: ({ id, ...fields }) => api.updateSchedule(id, fields),
  },
  {
    name: "delete_schedule",
    description: "Delete a schedule. Destructive — needs confirmation.",
    risk: GUARDED,
    schema: withConfirm({ id: z.string() }),
    run: ({ id }) => api.deleteSchedule(id),
  },

  // ── Payees ────────────────────────────────────────────────────────────────
  {
    name: "list_payees",
    description: "List all payees.",
    risk: SAFE,
    schema: z.object({}),
    run: () => api.getPayees(),
  },
  {
    name: "create_payee",
    description: "Create a payee.",
    risk: MUTATING,
    schema: z.object({ name: z.string() }),
    run: ({ name }) => api.createPayee({ name }),
  },
  {
    name: "update_payee",
    description: "Update a payee.",
    risk: MUTATING,
    schema: z.object({
      id: z.string(),
      name: z.string().optional(),
      category: z.string().optional(),
    }),
    run: ({ id, ...fields }) => api.updatePayee(id, fields),
  },
  {
    name: "delete_payee",
    description: "Delete a payee. Destructive — needs confirmation.",
    risk: GUARDED,
    schema: withConfirm({ id: z.string() }),
    run: ({ id }) => api.deletePayee(id),
  },
];
