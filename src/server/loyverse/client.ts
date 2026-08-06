import type { z } from "zod";

import { ServerError } from "../errors";
import {
  type LoyverseItem,
  type LoyverseItemsPage,
  type LoyverseItemUpdate,
  loyverseCategoriesPageSchema,
  loyverseItemSchema,
  loyverseItemsPageSchema,
  loyverseUpdateResponseSchema,
} from "./schemas";

const LOYVERSE_BASE_URL = "https://api.loyverse.com/v1.0";

export interface LoyverseGateway {
  listItemsPage(input: { cursor?: string; limit?: number }): Promise<LoyverseItemsPage>;
  getItem(itemId: string): Promise<LoyverseItem>;
  updateItem(item: LoyverseItemUpdate): Promise<void>;
  listAllCategories(): Promise<Map<string, string>>;
}

export class LoyverseApiError extends ServerError {
  readonly status: number | null;
  readonly unknownRemoteState: boolean;

  constructor(input: {
    message: string;
    status?: number | null;
    retryable: boolean;
    unknownRemoteState?: boolean;
  }) {
    super("loyverse_error", input.message, input.retryable);
    this.name = "LoyverseApiError";
    this.status = input.status ?? null;
    this.unknownRemoteState = input.unknownRemoteState ?? false;
  }
}

function readLoyverseToken(): string {
  const token = process.env.LOYVERSE_API_TOKEN?.trim();

  if (!token) {
    throw new ServerError(
      "configuration_error",
      "Configure LOYVERSE_API_TOKEN en el archivo .env.local del servidor.",
    );
  }

  return token;
}

async function readJsonBody(response: Response, tolerateInvalid = false): Promise<unknown | null> {
  const body = await response.text();

  if (body.trim().length === 0) {
    return null;
  }

  try {
    return JSON.parse(body) as unknown;
  } catch {
    if (tolerateInvalid) {
      return null;
    }

    throw new LoyverseApiError({
      message: "Loyverse devolvió un formato de respuesta no compatible.",
      retryable: false,
    });
  }
}

function getLoyverseValidationMessage(payload: unknown): string | null {
  if (payload === null || typeof payload !== "object" || Array.isArray(payload)) {
    return null;
  }

  const errors = (payload as Record<string, unknown>).errors;
  if (!Array.isArray(errors) || errors.length === 0) {
    return null;
  }

  const first = errors[0];
  if (first === null || typeof first !== "object" || Array.isArray(first)) {
    return null;
  }

  const error = first as Record<string, unknown>;
  const details =
    typeof error.details === "string"
      ? Array.from(error.details, (character) => {
          const code = character.charCodeAt(0);
          return code < 32 || code === 127 ? " " : character;
        })
          .join("")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 240)
      : "";
  const field =
    typeof error.field === "string" &&
    error.field.length <= 80 &&
    /^[A-Za-z0-9_.[\]-]+$/.test(error.field)
      ? error.field
      : "";

  if (details.length === 0) {
    return null;
  }

  return `Loyverse rechazó la actualización del producto: ${details}${field ? ` (${field})` : ""}.`;
}

export class HttpLoyverseGateway implements LoyverseGateway {
  constructor(private readonly fetchImpl: typeof fetch = fetch) {}

  async getItem(itemId: string): Promise<LoyverseItem> {
    const url = new URL(`${LOYVERSE_BASE_URL}/items/${itemId}`);
    return this.request(url.toString(), { method: "GET" }, loyverseItemSchema);
  }

  async listItemsPage(input: { cursor?: string; limit?: number }): Promise<LoyverseItemsPage> {
    const limit = Math.min(Math.max(input.limit ?? 250, 1), 250);
    const url = new URL(`${LOYVERSE_BASE_URL}/items`);
    url.searchParams.set("limit", String(limit));

    if (input.cursor) {
      url.searchParams.set("cursor", input.cursor);
    }

    return this.request(url.toString(), { method: "GET" }, loyverseItemsPageSchema);
  }

  async updateItem(item: LoyverseItemUpdate): Promise<void> {
    await this.request(
      `${LOYVERSE_BASE_URL}/items`,
      {
        method: "POST",
        headers: {
          "content-type": "application/json",
        },
        body: JSON.stringify(item),
      },
      loyverseUpdateResponseSchema,
    );
  }

  async listAllCategories(): Promise<Map<string, string>> {
    const map = new Map<string, string>();
    let cursor: string | undefined;

    do {
      const url = new URL(`${LOYVERSE_BASE_URL}/categories`);
      url.searchParams.set("limit", "250");
      if (cursor) url.searchParams.set("cursor", cursor);

      const page = await this.request(
        url.toString(),
        { method: "GET" },
        loyverseCategoriesPageSchema,
      );
      for (const category of page.categories) {
        map.set(category.id, category.name);
      }
      cursor = page.cursor ?? undefined;
    } while (cursor);

    return map;
  }

  private async request<T>(url: string, init: RequestInit, schema: z.ZodType<T>): Promise<T> {
    const token = readLoyverseToken();
    let response: Response;

    try {
      response = await this.fetchImpl(url, {
        ...init,
        headers: {
          accept: "application/json",
          authorization: `Bearer ${token}`,
          ...init.headers,
        },
      });
    } catch {
      throw new LoyverseApiError({
        message:
          "No se pudo confirmar la respuesta de Loyverse. Revise el producto antes de volver a intentarlo.",
        retryable: true,
        unknownRemoteState: init.method !== "GET",
      });
    }

    const payload = await readJsonBody(response, !response.ok);

    if (!response.ok) {
      throw new LoyverseApiError({
        message:
          response.status === 429
            ? "Loyverse aplicó un límite temporal de solicitudes. Espere antes de volver a intentarlo."
            : (getLoyverseValidationMessage(payload) ??
              "Loyverse rechazó la actualización del producto."),
        status: response.status,
        retryable: response.status === 429 || response.status >= 500,
        unknownRemoteState: init.method !== "GET" && response.status >= 500,
      });
    }

    const parsed = schema.safeParse(payload);

    if (!parsed.success) {
      throw new LoyverseApiError({
        message: "Loyverse devolvió un formato de respuesta no compatible.",
        status: response.status,
        retryable: false,
        unknownRemoteState: init.method !== "GET",
      });
    }

    return parsed.data;
  }
}

export function createLoyverseGateway(): LoyverseGateway {
  return new HttpLoyverseGateway();
}
