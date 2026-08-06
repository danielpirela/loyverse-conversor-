import { describe, expect, it } from "vitest";

import type { LoyverseGateway } from "./client";
import { importExistingLoyverseCatalog, selectChangedCatalogRecords } from "./importer";
import { loyverseItemsPageSchema } from "./schemas";

const IDS = {
  flourItem: "00000000-0000-4000-8000-000000000001",
  flourVariant: "00000000-0000-4000-8000-000000000002",
  riceItem: "00000000-0000-4000-8000-000000000003",
  riceVariant: "00000000-0000-4000-8000-000000000004",
  sugarItem: "00000000-0000-4000-8000-000000000005",
  sugarVariant: "00000000-0000-4000-8000-000000000006",
  pantryItem: "00000000-0000-4000-8000-000000000007",
  pantryVariant: "00000000-0000-4000-8000-000000000008",
  paperItem: "00000000-0000-4000-8000-000000000009",
  paperVariant: "00000000-0000-4000-8000-000000000010",
  sheetsItem: "00000000-0000-4000-8000-000000000011",
  sheetsVariant: "00000000-0000-4000-8000-000000000012",
} as const;

function createGateway(): LoyverseGateway {
  const page = loyverseItemsPageSchema.parse({
    items: [
      {
        id: IDS.flourItem,
        item_name: "Flour",
        variants: [{ variant_id: IDS.flourVariant, cost: "1.25", default_price: "1.80" }],
      },
      {
        id: IDS.riceItem,
        item_name: "Rice",
        variants: [{ variant_id: IDS.riceVariant, cost: 2, default_price: 3 }],
      },
      {
        id: IDS.sugarItem,
        item_name: "Sugar",
        variants: [
          {
            variant_id: IDS.sugarVariant,
            cost: null,
            purchase_cost: "0.50",
            default_price: "0.75",
          },
        ],
      },
      {
        id: IDS.pantryItem,
        item_name: "Pantry trio",
        is_composite: true,
        components: [
          { variant_id: IDS.flourVariant, quantity: 1 },
          { variant_id: IDS.riceVariant, quantity: 2 },
          { variant_id: IDS.sugarVariant, quantity: 0.5 },
        ],
        variants: [
          {
            variant_id: IDS.pantryVariant,
            cost: 999,
            default_pricing_type: "FIXED",
            default_price: "9.50",
          },
        ],
      },
      {
        id: IDS.paperItem,
        item_name: "Paper sheet",
        variants: [{ variant_id: IDS.paperVariant, cost: "0.10", default_price: "0.20" }],
      },
      {
        id: IDS.sheetsItem,
        item_name: "White sheets x10",
        is_composite: true,
        components: [{ variant_id: IDS.paperVariant, quantity: 10 }],
        variants: [
          {
            variant_id: IDS.sheetsVariant,
            default_pricing_type: "VARIABLE",
            default_price: null,
            stores: [{ store_id: "store-test", pricing_type: "FIXED", price: "2.00" }],
          },
        ],
      },
    ],
  });

  return {
    listItemsPage: async () => page,
    getItem: async () => page.items[0],
    updateItem: async () => undefined,
    listAllCategories: async () => new Map(),
  };
}

describe("importExistingLoyverseCatalog", () => {
  it("imports composite cost from components and price from valid variant sources", async () => {
    const result = await importExistingLoyverseCatalog(createGateway());
    const pantry = result.records.find((record) => record.loyverseItemId === IDS.pantryItem);
    const sheets = result.records.find((record) => record.loyverseItemId === IDS.sheetsItem);

    expect(pantry).toMatchObject({
      loyverseVariantId: IDS.pantryVariant,
      usdCost: "5.50",
      usdPrice: "9.50",
    });
    expect(pantry?.loyverseMetadata).toMatchObject({
      is_composite: true,
      components: [
        { variant_id: IDS.flourVariant, quantity: 1 },
        { variant_id: IDS.riceVariant, quantity: 2 },
        { variant_id: IDS.sugarVariant, quantity: 0.5 },
      ],
    });
    expect(sheets).toMatchObject({
      loyverseVariantId: IDS.sheetsVariant,
      usdCost: "1.00",
      usdPrice: "2.00",
    });
  });
});

describe("selectChangedCatalogRecords", () => {
  const importedRecord = {
    loyverseItemId: IDS.flourItem,
    loyverseVariantId: IDS.flourVariant,
    productName: "Flour",
    variantName: null,
    loyverseMetadata: { item_name: "Flour", nested: { b: 2, a: 1 } },
    usdCost: "1.25",
    usdPrice: "1.80",
  };

  it("selects every fetched record on the first import", () => {
    expect(selectChangedCatalogRecords([importedRecord], [])).toEqual([importedRecord]);
  });

  it("selects only new, remotely changed, or incompletely imported records", () => {
    const unchangedExisting = {
      ...importedRecord,
      loyverseMetadata: { nested: { a: 1, b: 2 }, item_name: "Flour" },
      usdCost: "1.25",
      usdPrice: "1.80",
    };
    const changed = { ...importedRecord, productName: "Whole wheat flour" };

    expect(selectChangedCatalogRecords([importedRecord], [unchangedExisting])).toEqual([]);
    expect(selectChangedCatalogRecords([changed], [unchangedExisting])).toEqual([changed]);
    expect(
      selectChangedCatalogRecords(
        [importedRecord],
        [{ ...unchangedExisting, usdCost: null, usdPrice: null }],
      ),
    ).toEqual([importedRecord]);
    expect(
      selectChangedCatalogRecords(
        [{ ...importedRecord, usdCost: "7.00", usdPrice: "8.00" }],
        [unchangedExisting],
      ),
    ).toEqual([]);
  });
});
