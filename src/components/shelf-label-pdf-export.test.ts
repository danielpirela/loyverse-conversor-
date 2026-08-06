import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { ShelfLabelPdfSnapshot } from "../domain/pricing/shelf-label-pdf";
import { downloadShelfLabelPdf } from "./shelf-label-pdf-export";

const rendererMocks = vi.hoisted(() => ({
  pdf: vi.fn(),
  toBlob: vi.fn(),
}));

vi.mock("@react-pdf/renderer", () => ({
  pdf: rendererMocks.pdf,
}));

vi.mock("./shelf-label-pdf-document", () => ({
  ShelfLabelPdfDocument: () => null,
}));

function snapshot(): ShelfLabelPdfSnapshot {
  return {
    generatedAt: new Date(2026, 7, 6, 14, 5).toISOString(),
    includesUnsavedLocalChanges: false,
    labelCount: 1,
    pages: [
      [
        {
          id: "item-1",
          productName: "Galletas",
          variantName: null,
          usdPrice: "2.00",
        },
      ],
    ],
  };
}

describe("downloadShelfLabelPdf", () => {
  const append = vi.fn();
  const click = vi.fn();
  const remove = vi.fn();
  const revokeObjectURL = vi.fn();
  const createObjectURL = vi.fn(() => "blob:shelf-labels");
  const setTimeoutMock = vi.fn((callback: () => void) => {
    callback();
    return 1;
  });
  const anchor = {
    href: "",
    download: "",
    hidden: false,
    click,
    remove,
  };

  beforeEach(() => {
    rendererMocks.pdf.mockReturnValue({ toBlob: rendererMocks.toBlob });
    rendererMocks.toBlob.mockResolvedValue(new Blob(["pdf"]));
    vi.stubGlobal("document", {
      createElement: vi.fn(() => anchor),
      body: { append },
    });
    vi.stubGlobal("window", { setTimeout: setTimeoutMock });
    vi.spyOn(URL, "createObjectURL").mockImplementation(createObjectURL);
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(revokeObjectURL);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
    anchor.href = "";
    anchor.download = "";
    anchor.hidden = false;
  });

  it("downloads through a hidden anchor and cleans up after a successful click", async () => {
    await downloadShelfLabelPdf(snapshot());

    expect(anchor).toMatchObject({
      href: "blob:shelf-labels",
      download: "etiquetas-precios-2026-08-06.pdf",
      hidden: true,
    });
    expect(append).toHaveBeenCalledWith(anchor);
    expect(click).toHaveBeenCalledOnce();
    expect(remove).toHaveBeenCalledOnce();
    expect(setTimeoutMock).toHaveBeenCalledWith(expect.any(Function), 60_000);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:shelf-labels");
  });

  it("still removes the anchor and schedules URL cleanup when clicking fails", async () => {
    click.mockImplementationOnce(() => {
      throw new Error("download blocked");
    });

    await expect(downloadShelfLabelPdf(snapshot())).rejects.toThrow("download blocked");
    expect(remove).toHaveBeenCalledOnce();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:shelf-labels");
  });

  it("cleans up the URL without removing a detached anchor when append fails", async () => {
    append.mockImplementationOnce(() => {
      throw new Error("append blocked");
    });

    await expect(downloadShelfLabelPdf(snapshot())).rejects.toThrow("append blocked");
    expect(remove).not.toHaveBeenCalled();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:shelf-labels");
  });

  it("cleans up the URL when filename setup fails", async () => {
    const invalidSnapshot = { ...snapshot(), generatedAt: "not-a-date" };

    await expect(downloadShelfLabelPdf(invalidSnapshot)).rejects.toThrow(
      "La fecha de generación del PDF no es válida.",
    );
    expect(createObjectURL).toHaveBeenCalledOnce();
    expect(append).not.toHaveBeenCalled();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:shelf-labels");
  });

  it("rejects an empty blob before creating browser download state", async () => {
    rendererMocks.toBlob.mockResolvedValueOnce(new Blob([]));

    await expect(downloadShelfLabelPdf(snapshot())).rejects.toThrow("El PDF se generó vacío.");
    expect(createObjectURL).not.toHaveBeenCalled();
    expect(append).not.toHaveBeenCalled();
  });
});
