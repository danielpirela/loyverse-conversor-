import type { Json } from "../supabase/database.types";
import type { CatalogImportRecord } from "../supabase/repositories";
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

function getVariantPrice(variant: LoyverseItem["variants"][number]): number | null {
  if (typeof variant.default_price === "number") {
    return variant.default_price;
  }

  const stores = Array.isArray(variant.stores) ? variant.stores : [];
  for (const store of stores) {
    if (typeof (store as Record<string, unknown>).price === "number") {
      return (store as Record<string, unknown>).price as number;
    }
  }

  return null;
}

function normalizeItem(item: LoyverseItem, categoryName?: string): CatalogImportRecord[] {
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
    usdCost: typeof variant.cost === "number" ? String(variant.cost) : null,
    usdPrice: getVariantPrice(variant) !== null ? String(getVariantPrice(variant)) : null,
  }));
}

export async function importExistingLoyverseCatalog(
  gateway: LoyverseGateway = createLoyverseGateway(),
): Promise<ImportedCatalogBatch> {
  const records: CatalogImportRecord[] = [];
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

      records.push(...normalizeItem(item, categoryName));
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

  return {
    records,
    pagesRead,
    skippedItemsWithoutVariants,
  };
}
