import Decimal from "decimal.js";

import { parseUsdAmount } from "../../domain/pricing/money";
import type { Json } from "../supabase/database.types";
import type { CatalogImportRecord, CatalogItemRecord } from "../supabase/repositories";
import { createLoyverseGateway, type LoyverseGateway } from "./client";
import {
  jsonValueSchema,
  type LoyverseItem,
  type LoyverseItem as ParsedLoyverseItem,
} from "./schemas";

const MAX_IMPORT_PAGES = 10_000;

export interface ImportedCatalogBatch {
  records: CatalogImportRecord[];
  pagesRead: number;
  skippedItemsWithoutVariants: number;
}

function getVariantName(item: LoyverseItem["variants"][number]): string | null {
  const optionValues = [item["option1_value"], item["option2_value"], item["option3_value"]].filter(
    (value): value is string => typeof value === "string" && value.trim().length > 0,
  );

  return optionValues.length > 0 ? optionValues.join(" / ") : null;
}

function toStoredJson(item: ParsedLoyverseItem): Json {
  const stripped = JSON.parse(JSON.stringify(item)) as unknown;
  return jsonValueSchema.parse(stripped) as Json;
}

function normalizeRemoteUsdAmount(value: unknown): string | null {
  if (
    (typeof value !== "string" && typeof value !== "number") ||
    (typeof value === "number" && !Number.isFinite(value))
  ) {
    return null;
  }

  try {
    const decimal = new Decimal(value);
    if (!decimal.isFinite() || decimal.isNegative()) {
      return null;
    }

    return parseUsdAmount(decimal.toDecimalPlaces(2, Decimal.ROUND_HALF_UP).toFixed(2)).value;
  } catch {
    return null;
  }
}

function getVariantCost(variant: LoyverseItem["variants"][number]): string | null {
  return normalizeRemoteUsdAmount(variant.cost) ?? normalizeRemoteUsdAmount(variant.purchase_cost);
}

function getVariantPrice(variant: LoyverseItem["variants"][number]): string | null {
  if (variant.default_pricing_type !== "VARIABLE") {
    const defaultPrice = normalizeRemoteUsdAmount(variant.default_price);
    if (defaultPrice !== null) {
      return defaultPrice;
    }
  }

  const stores = Array.isArray(variant.stores) ? variant.stores : [];
  for (const store of stores) {
    const candidate = store as Record<string, unknown>;
    if (candidate.pricing_type !== "FIXED") {
      continue;
    }

    const price = normalizeRemoteUsdAmount(candidate.price);
    if (price !== null) {
      return price;
    }
  }

  return null;
}

function buildVariantCostMap(items: readonly LoyverseItem[]): Map<string, string | null> {
  const variants = new Map<
    string,
    { item: LoyverseItem; variant: LoyverseItem["variants"][number] }
  >();
  for (const item of items) {
    for (const variant of item.variants) {
      variants.set(variant.id, { item, variant });
    }
  }

  const costs = new Map<string, string | null>();
  const resolveCost = (variantId: string, ancestors: ReadonlySet<string>): string | null => {
    if (costs.has(variantId)) {
      return costs.get(variantId) ?? null;
    }

    const entry = variants.get(variantId);
    if (!entry || ancestors.has(variantId)) {
      return null;
    }

    if (entry.item.is_composite !== true) {
      const cost = getVariantCost(entry.variant);
      costs.set(variantId, cost);
      return cost;
    }

    if (!entry.item.components || entry.item.components.length === 0) {
      costs.set(variantId, null);
      return null;
    }

    const nextAncestors = new Set(ancestors).add(variantId);
    let total = new Decimal(0);
    for (const component of entry.item.components) {
      const componentCost = resolveCost(component.variant_id, nextAncestors);
      if (componentCost === null) {
        costs.set(variantId, null);
        return null;
      }

      total = total.add(new Decimal(componentCost).mul(component.quantity));
    }

    const cost = normalizeRemoteUsdAmount(total.toString());
    costs.set(variantId, cost);
    return cost;
  };

  for (const variantId of variants.keys()) {
    resolveCost(variantId, new Set());
  }

  return costs;
}

function normalizeItem(
  item: LoyverseItem,
  variantCosts: ReadonlyMap<string, string | null>,
  categoryName?: string,
): CatalogImportRecord[] {
  const metadata = toStoredJson(item) as Record<string, unknown>;
  if (categoryName) {
    metadata.category = categoryName;
  }

  return item.variants.map((variant) => ({
    loyverseItemId: item.id,
    loyverseVariantId: variant.id,
    productName: item.item_name,
    variantName: getVariantName(variant),
    loyverseMetadata: metadata as Json,
    usdCost: variantCosts.get(variant.id) ?? null,
    usdPrice: getVariantPrice(variant),
  }));
}

type ExistingCatalogImportRecord = Pick<
  CatalogItemRecord,
  | "loyverseItemId"
  | "loyverseVariantId"
  | "productName"
  | "variantName"
  | "loyverseMetadata"
  | "usdCost"
  | "usdPrice"
>;

function catalogRecordKey(record: { loyverseItemId: string; loyverseVariantId: string }): string {
  return `${record.loyverseItemId}\u0000${record.loyverseVariantId}`;
}

function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(canonicalJson).join(",")}]`;
  }

  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value)
      .filter(([, entry]) => entry !== undefined)
      .sort(([left], [right]) => left.localeCompare(right));
    return `{${entries.map(([key, entry]) => `${JSON.stringify(key)}:${canonicalJson(entry)}`).join(",")}}`;
  }

  return JSON.stringify(value);
}

export function selectChangedCatalogRecords(
  imported: readonly CatalogImportRecord[],
  existing: readonly ExistingCatalogImportRecord[],
): CatalogImportRecord[] {
  const existingByKey = new Map(existing.map((record) => [catalogRecordKey(record), record]));

  return imported.filter((record) => {
    const current = existingByKey.get(catalogRecordKey(record));
    if (!current) {
      return true;
    }

    return (
      current.productName !== record.productName ||
      current.variantName !== record.variantName ||
      canonicalJson(current.loyverseMetadata) !== canonicalJson(record.loyverseMetadata) ||
      (current.usdCost === null && record.usdCost != null) ||
      (current.usdPrice === null && record.usdPrice != null)
    );
  });
}

export async function importExistingLoyverseCatalog(
  gateway: LoyverseGateway = createLoyverseGateway(),
): Promise<ImportedCatalogBatch> {
  const records: CatalogImportRecord[] = [];
  const items: { item: LoyverseItem; categoryName?: string }[] = [];
  const seenCursors = new Set<string>();
  let cursor: string | undefined;
  let pagesRead = 0;
  let skippedItemsWithoutVariants = 0;

  let categories: Map<string, string> = new Map();
  try {
    categories = await gateway.listAllCategories();
  } catch {
    // proceed without categories if the API call fails
  }

  do {
    if (pagesRead >= MAX_IMPORT_PAGES) {
      throw new Error("The catalog import page limit was reached.");
    }

    const page = await gateway.listItemsPage({ cursor, limit: 250 });
    pagesRead += 1;

    for (const item of page.items) {
      if (item.variants.length === 0) {
        skippedItemsWithoutVariants += 1;
        continue;
      }

      const categoryName =
        typeof item.category_id === "string" ? categories.get(item.category_id) : undefined;

      items.push({ item, categoryName });
    }

    const nextCursor = page.cursor ?? undefined;
    if (nextCursor && seenCursors.has(nextCursor)) {
      throw new Error("Loyverse repeated a pagination cursor.");
    }

    if (nextCursor) {
      seenCursors.add(nextCursor);
    }

    cursor = nextCursor;
  } while (cursor);

  const variantCosts = buildVariantCostMap(items.map(({ item }) => item));
  for (const entry of items) {
    records.push(...normalizeItem(entry.item, variantCosts, entry.categoryName));
  }

  return {
    records,
    pagesRead,
    skippedItemsWithoutVariants,
  };
}
