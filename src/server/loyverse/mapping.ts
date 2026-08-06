import { parseVesAmount } from "../../domain/pricing/money";
import { ServerError } from "../errors";
import {
  type LoyverseItem,
  type LoyverseItemUpdate,
  loyverseItemSchema,
  loyverseItemUpdateSchema,
} from "./schemas";

export interface SyncableCatalogItem {
  catalogItemId: string;
  loyverseItemId: string;
  loyverseVariantId: string;
  loyverseMetadata: unknown;
  vesCost: string;
  vesPrice: string;
}

export interface PreparedLoyverseItemUpdate {
  request: LoyverseItemUpdate;
  requestFingerprint: string;
}

export class LoyverseMappingError extends ServerError {
  constructor(message: string) {
    super("sync_error", message);
    this.name = "LoyverseMappingError";
  }
}

function toLoyverseMoney(value: string): number {
  const parsed = parseVesAmount(value);
  const numeric = Number(parsed.value);

  if (!Number.isFinite(numeric) || numeric.toFixed(2) !== parsed.value) {
    throw new LoyverseMappingError(
      "El importe en VES no se puede representar de forma segura para Loyverse.",
    );
  }

  return numeric;
}

export function buildLoyverseItemUpdate(
  records: SyncableCatalogItem[],
  currentLoyverseItem?: LoyverseItem,
): PreparedLoyverseItemUpdate {
  if (records.length === 0) {
    throw new LoyverseMappingError("No hay variantes para actualizar.");
  }

  const item =
    currentLoyverseItem ??
    ((): LoyverseItem => {
      const parsed = loyverseItemSchema.safeParse(records[0].loyverseMetadata);
      if (!parsed.success) {
        throw new LoyverseMappingError(
          "Los metadatos importados no permiten actualizar este producto de forma segura.",
        );
      }
      return parsed.data;
    })();
  const isComposite = item.is_composite === true;
  const variantsToUpdate = new Map<string, SyncableCatalogItem>();

  for (const record of records) {
    if (record.loyverseItemId !== item.id) {
      throw new LoyverseMappingError(
        "El registro de auditoría no coincide con los metadatos del producto.",
      );
    }

    if (variantsToUpdate.has(record.loyverseVariantId)) {
      throw new LoyverseMappingError("La variante está duplicada en el registro de auditoría.");
    }

    variantsToUpdate.set(record.loyverseVariantId, record);
  }

  const foundVariantIds = new Set<string>();
  const variants = item.variants.map((variant: LoyverseItem["variants"][number]) => {
    const { id, ...variantWithoutInternalId } = variant;
    const variantId =
      typeof variant.variant_id === "string" && variant.variant_id.length > 0
        ? variant.variant_id
        : id;
    const requestVariant = isComposite
      ? (({ cost: _cost, purchase_cost: _purchaseCost, ...rest }) => rest)(variantWithoutInternalId)
      : variantWithoutInternalId;
    const update = variantsToUpdate.get(variant.id);
    if (!update) {
      return { ...requestVariant, variant_id: variantId };
    }

    foundVariantIds.add(variant.id);

    const vesCost = toLoyverseMoney(update.vesCost);
    const vesPrice = toLoyverseMoney(update.vesPrice);

    const pricingType =
      typeof variant.default_pricing_type === "string" ? variant.default_pricing_type : "VARIABLE";

    const stores = Array.isArray(variant.stores) ? [...variant.stores] : [];

    const updatedStores = stores.map((store, index) => {
      const s = store as Record<string, unknown>;

      if (index === 0 && pricingType === "VARIABLE") {
        return { ...s, pricing_type: "FIXED", price: vesPrice };
      }

      if (index === 0 && pricingType === "FIXED") {
        return { ...s, price: vesPrice };
      }

      return s;
    });

    if (stores.length === 0) {
      updatedStores.push({
        store_id: "",
        pricing_type: "FIXED",
        price: vesPrice,
        available_for_sale: true,
        optimal_stock: null,
        low_stock: null,
      });
    }

    return {
      ...requestVariant,
      variant_id: variantId,
      default_pricing_type: "FIXED",
      ...(isComposite ? {} : { cost: vesCost }),
      default_price: vesPrice,
      stores: updatedStores,
    };
  });

  if (foundVariantIds.size !== variantsToUpdate.size) {
    throw new LoyverseMappingError(
      "La variante ya no existe en los metadatos importados. Vuelva a importar el catálogo.",
    );
  }

  const request = loyverseItemUpdateSchema.safeParse({
    ...item,
    variants,
  });

  if (!request.success) {
    throw new LoyverseMappingError("No se pudo construir una actualización segura para Loyverse.");
  }

  const requestFingerprint = [...variantsToUpdate.values()]
    .sort((left, right) => left.loyverseVariantId.localeCompare(right.loyverseVariantId))
    .map(
      (record) =>
        `${record.catalogItemId}:${record.loyverseVariantId}:${record.vesCost}:${record.vesPrice}`,
    )
    .join("|");

  return {
    request: request.data,
    requestFingerprint,
  };
}
