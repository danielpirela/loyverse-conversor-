import type { CatalogPdfSnapshot } from "../domain/pricing/catalog-pdf";
import { getCatalogPdfFilename } from "../domain/pricing/catalog-pdf";

export async function downloadCatalogPdf(snapshot: CatalogPdfSnapshot): Promise<void> {
  const [{ pdf }, { CatalogPdfDocument }] = await Promise.all([
    import("@react-pdf/renderer"),
    import("./catalog-pdf-document"),
  ]);
  const blob = await pdf(<CatalogPdfDocument snapshot={snapshot} />).toBlob();

  if (blob.size === 0) {
    throw new Error("El PDF se generó vacío.");
  }

  const url = URL.createObjectURL(blob);
  const downloadLink = document.createElement("a");
  downloadLink.href = url;
  downloadLink.download = getCatalogPdfFilename(snapshot.generatedAt);
  document.body.append(downloadLink);

  try {
    downloadLink.click();
  } finally {
    downloadLink.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }
}
