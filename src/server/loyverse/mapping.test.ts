import { describe, expect, it } from "vitest";

import { buildLoyverseItemUpdate, LoyverseMappingError } from "./mapping";
import { loyverseItemSchema } from "./schemas";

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
      variant_id: "variant-1",
      cost: 36.25,
      default_price: 72.5,
      sku: "CAFE-250",
      stores: [{ store_id: "store-1", pricing_type: "FIXED", price: 72.5 }],
    });
    expect(result.request.variants[1]).toMatchObject({
      variant_id: "variant-2",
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
      variant_id: "variant-3",
      cost: 36.25,
      default_price: 72.5,
      default_pricing_type: "FIXED",
      stores: [{ store_id: "store-1", pricing_type: "FIXED", price: 72.5 }],
    });
  });

  it("preserves composite components while omitting component-derived cost fields", () => {
    const compositeMetadata = {
      id: "00000000-0000-4000-8000-000000000101",
      item_name: "Pantry trio",
      is_composite: true,
      components: [
        { variant_id: "00000000-0000-4000-8000-000000000102", quantity: 1 },
        { variant_id: "00000000-0000-4000-8000-000000000103", quantity: 2 },
      ],
      variants: [
        {
          variant_id: "00000000-0000-4000-8000-000000000104",
          cost: 5.25,
          purchase_cost: 5,
          default_pricing_type: "FIXED",
          default_price: 8,
          stores: [{ store_id: "store-test", pricing_type: "FIXED", price: 8 }],
        },
      ],
    };

    const result = buildLoyverseItemUpdate(
      [
        {
          catalogItemId: "local-composite",
          loyverseItemId: compositeMetadata.id,
          loyverseVariantId: compositeMetadata.variants[0].variant_id,
          loyverseMetadata: {
            id: compositeMetadata.id,
            item_name: compositeMetadata.item_name,
            variants: compositeMetadata.variants,
          },
          vesCost: "190.00",
          vesPrice: "290.00",
        },
      ],
      loyverseItemSchema.parse(compositeMetadata),
    );

    expect(result.request).toMatchObject({
      id: compositeMetadata.id,
      is_composite: true,
      components: compositeMetadata.components,
      variants: [
        {
          variant_id: compositeMetadata.variants[0].variant_id,
          default_pricing_type: "FIXED",
          default_price: 290,
          stores: [{ store_id: "store-test", pricing_type: "FIXED", price: 290 }],
        },
      ],
    });
    expect(result.request.variants[0]).not.toHaveProperty("id");
    expect(result.request.variants[0]).not.toHaveProperty("cost");
    expect(result.request.variants[0]).not.toHaveProperty("purchase_cost");
  });
});
