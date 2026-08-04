import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const componentSources = [
  "pricing-dashboard.tsx",
  "rate-panel.tsx",
  "catalog-table.tsx",
  "category-markup-modal.tsx",
  "sync-dialog.tsx",
  "workflow-tutorial-entry.tsx",
]
  .map((fileName) => readFileSync(fileURLToPath(new URL(fileName, import.meta.url)), "utf8"))
  .join("\n");

describe("workflow tutorial anchors", () => {
  it.each([
    "open-guide",
    "workflow-overview",
    "daily-rate",
    "save-rate",
    "catalog",
    "catalog-import",
    "catalog-filter-toggle",
    "catalog-filters",
    "catalog-search",
    "catalog-state-filter",
    "catalog-first-visible-row",
    "individual-markup",
    "category-lock",
    "save-usd",
    "category-markup-open",
    "category-markup-preview",
    "category-markup-pdf",
    "catalog-pdf",
    "readiness-review",
    "sync-open",
    "sync-progress",
    "stale-sync-warning",
  ])("keeps the %s stable locator", (anchor) => {
    expect(componentSources).toContain(`"${anchor}"`);
  });
});
