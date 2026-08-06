import {
  getShelfLabelPdfFilename,
  type ShelfLabelPdfSnapshot,
} from "../domain/pricing/shelf-label-pdf";

export async function downloadShelfLabelPdf(snapshot: ShelfLabelPdfSnapshot): Promise<void> {
  const [{ pdf }, { ShelfLabelPdfDocument }] = await Promise.all([
    import("@react-pdf/renderer"),
    import("./shelf-label-pdf-document"),
  ]);
  const blob = await pdf(<ShelfLabelPdfDocument snapshot={snapshot} />).toBlob();

  if (blob.size === 0) {
    throw new Error("El PDF se generó vacío.");
  }

  const url = URL.createObjectURL(blob);
  let downloadLink: HTMLAnchorElement | null = null;
  let downloadLinkAppended = false;

  try {
    const filename = getShelfLabelPdfFilename(snapshot.generatedAt);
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
