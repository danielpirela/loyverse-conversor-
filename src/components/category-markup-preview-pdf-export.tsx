import type { CategoryMarkupPreviewPdfSnapshot } from "../domain/pricing/category-markup-preview-pdf";
import { getCategoryMarkupPreviewPdfFilename } from "../domain/pricing/category-markup-preview-pdf";

export async function downloadCategoryMarkupPreviewPdf(
  snapshot: CategoryMarkupPreviewPdfSnapshot,
): Promise<void> {
  const [{ pdf }, { CategoryMarkupPreviewPdfDocument }] = await Promise.all([
    import("@react-pdf/renderer"),
    import("./category-markup-preview-pdf-document"),
  ]);
  const blob = await pdf(<CategoryMarkupPreviewPdfDocument snapshot={snapshot} />).toBlob();

  if (blob.size === 0) {
    throw new Error("El PDF se generó vacío.");
  }

  const url = URL.createObjectURL(blob);
  let downloadLink: HTMLAnchorElement | null = null;
  let downloadLinkAppended = false;

  try {
    const filename = getCategoryMarkupPreviewPdfFilename(snapshot.category, snapshot.generatedAt);
    downloadLink = document.createElement("a");
    downloadLink.href = url;
    downloadLink.download = filename;
    downloadLink.hidden = true;
    document.body.append(downloadLink);
    downloadLinkAppended = true;
    downloadLink.click();
  } finally {
    try {
      if (downloadLinkAppended) {
        downloadLink?.remove();
      }
    } finally {
      try {
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      } catch {
        URL.revokeObjectURL(url);
      }
    }
  }
}
