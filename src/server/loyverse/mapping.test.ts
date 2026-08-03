import { describe, expect, it } from "vitest";

import { buildLoyverseItemUpdate, LoyverseMappingError } from "./mapping";

const importedMetadata = {
  id: "item-1",
  item_name: "Origin coffee",
  track_stock: true,
  variants: [
    {
      id: "variant-1",
      sku: "CAFE-250",
      cost: 1,
      default_price: 2,
      stores: [{ store_id: "store-1", pricing_type: "FIXED", price: 2 }],
    },
    {
      id: "variant-2",
      sku: "CAFE-500",
      cost: 2,
      default_price: 4,
    },
  ],
};

describe("buildLoyverseItemUpdate", () => {
  it("preserves imported item metadata while changing only selected variant amounts", () => {
    const result = buildLoyverseItemUpdate([
      {
        catalogItemId: "local-1",
        loyverseItemId: "item-1",
        loyverseVariantId: "variant-1",
        loyverseMetadata: importedMetadata,
        vesCost: "36.25",
        vesPrice: "72.50",
      },
    ]);

    expect(result.request.id).toBe("item-1");
    expect(result.request.track_stock).toBe(true);
    expect(result.request.variants[0]).toMatchObject({
      id: "variant-1",
      cost: 36.25,
      default_price: 72.5,
      sku: "CAFE-250",
      stores: [{ store_id: "store-1", pricing_type: "FIXED", price: 72.5 }],
    });
    expect(result.request.variants[1]).toMatchObject({
      id: "variant-2",
      cost: 2,
      default_price: 4,
    });
  });

  it("rejects a requested variant missing from imported metadata", () => {
    expect(() =>
      buildLoyverseItemUpdate([
        {
          catalogItemId: "local-3",
          loyverseItemId: "item-1",
          loyverseVariantId: "missing-variant",
          loyverseMetadata: importedMetadata,
          vesCost: "36.25",
          vesPrice: "72.50",
        },
      ]),
    ).toThrow(LoyverseMappingError);
  });

  it("converts VARIABLE pricing to FIXED and sets price in stores", () => {
    const variableMetadata = {
      id: "item-2",
      item_name: "Yesquero",
      variants: [
        {
          id: "variant-3",
          cost: 0.21,
          default_price: null,
          default_pricing_type: "VARIABLE",
          stores: [
            {
              store_id: "store-1",
              pricing_type: "VARIABLE",
              price: null,
              available_for_sale: true,
            },
          ],
        },
      ],
    };

    const result = buildLoyverseItemUpdate([
      {
        catalogItemId: "local-4",
        loyverseItemId: "item-2",
        loyverseVariantId: "variant-3",
        loyverseMetadata: variableMetadata,
        vesCost: "36.25",
        vesPrice: "72.50",
      },
    ]);

    expect(result.request.variants[0]).toMatchObject({
      id: "variant-3",
      cost: 36.25,
      default_price: 72.5,
      default_pricing_type: "FIXED",
      stores: [{ store_id: "store-1", pricing_type: "FIXED", price: 72.5 }],
    });
  });
});
