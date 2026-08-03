import { z } from "zod";

export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue };

export const jsonValueSchema: z.ZodType<JsonValue> = z.lazy(() =>
  z.union([
    z.string(),
    z.number().finite(),
    z.boolean(),
    z.null(),
    z.array(jsonValueSchema),
    z.record(z.string(), jsonValueSchema),
  ]),
);

const remoteMoneySchema = z.union([
  z.number().finite().nonnegative(),
  z.string().regex(/^\d+(?:\.\d+)?$/),
]);

function normalizeVariantId(variant: unknown): unknown {
  if (variant && typeof variant === "object" && !Array.isArray(variant)) {
    const v = variant as Record<string, unknown>;

    if (v.variant_id && !v.id) {
      return { ...v, id: v.variant_id };
    }
  }

  return variant;
}

function normalizeOptionalMoney(value: unknown): unknown {
  if (value === null || value === undefined) {
    return undefined;
  }

  return value;
}

export const loyverseVariantSchema = z.preprocess(
  normalizeVariantId,
  z
    .object({
      id: z.string().trim().min(1),
      cost: z.preprocess(normalizeOptionalMoney, remoteMoneySchema.optional()),
      default_price: z.preprocess(normalizeOptionalMoney, remoteMoneySchema.optional()),
    })
    .catchall(jsonValueSchema),
);

export const loyverseItemSchema = z
  .object({
    id: z.string().trim().min(1),
    item_name: z.string().trim().min(1),
    variants: z.array(loyverseVariantSchema),
  })
  .catchall(jsonValueSchema);

export const loyverseItemsPageSchema = z
  .object({
    items: z.array(loyverseItemSchema),
    cursor: z.string().min(1).nullable().optional(),
  })
  .passthrough();

export const loyverseItemUpdateSchema = z
  .object({
    id: z.string().trim().min(1),
    item_name: z.string().trim().min(1),
    variants: z
      .array(
        z
          .object({
            id: z.string().trim().min(1),
            cost: z.number().finite().nonnegative(),
            default_price: z.number().finite().nonnegative(),
          })
          .catchall(jsonValueSchema),
      )
      .min(1),
  })
  .catchall(jsonValueSchema);

export const loyverseUpdateResponseSchema = z.union([
  z.null(),
  loyverseItemSchema,
  z.object({ item: loyverseItemSchema }).passthrough(),
  z.object({ items: z.array(loyverseItemSchema).min(1) }).passthrough(),
]);

export type LoyverseItem = z.infer<typeof loyverseItemSchema>;
export type LoyverseItemsPage = z.infer<typeof loyverseItemsPageSchema>;
export type LoyverseItemUpdate = z.infer<typeof loyverseItemUpdateSchema>;

export const loyverseCategorySchema = z
  .object({
    id: z.string().trim().min(1),
    name: z.string().trim().min(1),
  })
  .passthrough();

export const loyverseCategoriesPageSchema = z
  .object({
    categories: z.array(loyverseCategorySchema),
    cursor: z.string().min(1).nullable().optional(),
  })
  .passthrough();
