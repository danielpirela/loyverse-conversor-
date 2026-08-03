import { afterEach, describe, expect, it, vi } from "vitest";

import { HttpLoyverseGateway } from "./client";

const originalToken = process.env.LOYVERSE_API_TOKEN;

afterEach(() => {
  if (originalToken === undefined) {
    delete process.env.LOYVERSE_API_TOKEN;
    return;
  }

  process.env.LOYVERSE_API_TOKEN = originalToken;
});

describe("HttpLoyverseGateway", () => {
  it("reports a missing token before attempting a request", async () => {
    delete process.env.LOYVERSE_API_TOKEN;
    const fetchImpl = vi.fn();
    const gateway = new HttpLoyverseGateway(fetchImpl as unknown as typeof fetch);

    await expect(gateway.listItemsPage({})).rejects.toMatchObject({
      code: "configuration_error",
      message: "Configure LOYVERSE_API_TOKEN en el archivo .env.local del servidor.",
    });
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
