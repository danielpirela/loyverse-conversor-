import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { CategoryMarkupPreviewPdfSnapshot } from "../domain/pricing/category-markup-preview-pdf";
import { downloadCategoryMarkupPreviewPdf } from "./category-markup-preview-pdf-export";

const rendererMocks = vi.hoisted(() => ({
  pdf: vi.fn(),
  toBlob: vi.fn(),
}));

vi.mock("@react-pdf/renderer", () => ({
  pdf: rendererMocks.pdf,
}));

vi.mock("./category-markup-preview-pdf-document", () => ({
  CategoryMarkupPreviewPdfDocument: () => null,
}));

function snapshot(): CategoryMarkupPreviewPdfSnapshot {
  return {
    category: "Chucherías",
    marginPercent: 50,
    affectedCount: 1,
    protectedCount: 0,
    missingCostCount: 0,
    generatedAt: new Date(2026, 7, 3, 14, 5),
    rows: [
      {
        id: "item-1",
        productName: "Galletas",
        variantName: null,
        currentPrice: "1.00",
        newPrice: "2.00",
        direction: "higher",
      },
    ],
  };
}

describe("downloadCategoryMarkupPreviewPdf", () => {
  const append = vi.fn();
  const click = vi.fn();
  const remove = vi.fn();
  const revokeObjectURL = vi.fn();
  const createObjectURL = vi.fn(() => "blob:category-preview");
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

  it("downloads through a hidden anchor and cleans it up when the click succeeds", async () => {
    await downloadCategoryMarkupPreviewPdf(snapshot());

    expect(anchor).toMatchObject({
      href: "blob:category-preview",
      download: "vista-previa-margen-chucherias-2026-08-03.pdf",
      hidden: true,
    });
    expect(append).toHaveBeenCalledWith(anchor);
    expect(click).toHaveBeenCalledOnce();
    expect(remove).toHaveBeenCalledOnce();
    expect(setTimeoutMock).toHaveBeenCalledWith(expect.any(Function), 60_000);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:category-preview");
  });

  it("still removes the anchor and schedules URL cleanup when the click fails", async () => {
    click.mockImplementationOnce(() => {
      throw new Error("download blocked");
    });

    await expect(downloadCategoryMarkupPreviewPdf(snapshot())).rejects.toThrow("download blocked");
    expect(remove).toHaveBeenCalledOnce();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:category-preview");
  });

  it("cleans up the URL without removing a detached anchor when append fails", async () => {
    append.mockImplementationOnce(() => {
      throw new Error("append blocked");
    });

    await expect(downloadCategoryMarkupPreviewPdf(snapshot())).rejects.toThrow("append blocked");
    expect(remove).not.toHaveBeenCalled();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:category-preview");
  });

  it("cleans up the URL when filename setup fails before anchor creation", async () => {
    const invalidSnapshot = snapshot();
    invalidSnapshot.generatedAt = new Date(Number.NaN);

    await expect(downloadCategoryMarkupPreviewPdf(invalidSnapshot)).rejects.toThrow(
      "La fecha de generación del PDF no es válida.",
    );
    expect(createObjectURL).toHaveBeenCalledOnce();
    expect(append).not.toHaveBeenCalled();
    expect(remove).not.toHaveBeenCalled();
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:category-preview");
  });

  it("rejects an empty blob before creating a browser download", async () => {
    rendererMocks.toBlob.mockResolvedValueOnce(new Blob([]));

    await expect(downloadCategoryMarkupPreviewPdf(snapshot())).rejects.toThrow(
      "El PDF se generó vacío.",
    );
    expect(createObjectURL).not.toHaveBeenCalled();
    expect(append).not.toHaveBeenCalled();
  });
});
