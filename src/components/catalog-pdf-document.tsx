import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";

import {
  CATALOG_PDF_ROWS_PER_PAGE,
  type CatalogPdfRow,
  type CatalogPdfSnapshot,
  formatCatalogPdfMarkup,
  formatCatalogPdfTimestamp,
  formatCatalogPdfUsdPrice,
  formatCatalogPdfVesPrice,
  paginateCatalogPdfRows,
} from "../domain/pricing/catalog-pdf";

interface CatalogPdfDocumentProps {
  snapshot: CatalogPdfSnapshot;
}

const styles = StyleSheet.create({
  page: {
    paddingTop: 24,
    paddingRight: 30,
    paddingBottom: 36,
    paddingLeft: 30,
    color: "#122033",
    fontFamily: "Helvetica",
    fontSize: 8,
  },
  documentHeader: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    borderBottomWidth: 2,
    borderBottomColor: "#122033",
    paddingBottom: 8,
  },
  companyName: {
    fontSize: 10,
    letterSpacing: 0.2,
    textAlign: "left",
  },
  title: {
    marginTop: 2,
    color: "#122033",
    fontFamily: "Helvetica-Bold",
    fontSize: 15,
  },
  subtitle: {
    marginTop: 3,
    color: "#526072",
    fontSize: 7,
  },
  rateSummary: {
    color: "#17458f",
    fontFamily: "Helvetica-Bold",
    fontSize: 8,
    textAlign: "right",
  },
  rateDate: {
    marginTop: 3,
    color: "#526072",
    fontSize: 7,
    textAlign: "right",
  },
  snapshot: {
    flexDirection: "row",
    marginTop: 10,
    borderWidth: 1,
    borderColor: "#a9c4ed",
    backgroundColor: "#edf4ff",
  },
  snapshotBlock: {
    width: "33.333%",
    paddingTop: 6,
    paddingRight: 8,
    paddingBottom: 6,
    paddingLeft: 8,
  },
  snapshotBlockMiddle: {
    borderRightWidth: 1,
    borderLeftWidth: 1,
    borderColor: "#a9c4ed",
  },
  snapshotLabel: {
    color: "#3f5270",
    fontFamily: "Helvetica-Bold",
    fontSize: 6.5,
    letterSpacing: 0.55,
  },
  snapshotValue: {
    marginTop: 3,
    color: "#122033",
    fontSize: 7.5,
  },
  tableHeader: {
    flexDirection: "row",
    marginTop: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#122033",
    backgroundColor: "#122033",
    color: "#ffffff",
  },
  tableHeaderCell: {
    paddingTop: 6,
    paddingRight: 5,
    paddingBottom: 6,
    paddingLeft: 5,
    color: "#ffffff",
    fontFamily: "Helvetica-Bold",
    fontSize: 6.5,
    letterSpacing: 0.35,
  },
  row: {
    flexDirection: "row",
    minHeight: 30,
    borderBottomWidth: 1,
    borderBottomColor: "#d7dee6",
    backgroundColor: "#ffffff",
  },
  alternateRow: {
    backgroundColor: "#f8fafb",
  },
  cell: {
    paddingTop: 6,
    paddingRight: 5,
    paddingBottom: 6,
    paddingLeft: 5,
    fontSize: 7.5,
  },
  serialCell: {
    width: "5%",
    color: "#526072",
  },
  productCell: {
    width: "35%",
  },
  usdCostCell: {
    width: "13%",
  },
  usdCell: {
    width: "13%",
    textAlign: "right",
  },
  vesCell: {
    width: "18%",
    color: "#17458f",
    textAlign: "right",
  },
  markupCell: {
    width: "16%",
    textAlign: "right",
  },
  productName: {
    color: "#122033",
    fontFamily: "Helvetica-Bold",
    fontSize: 8,
  },
  productDetail: {
    marginTop: 2,
    color: "#526072",
    fontSize: 6.5,
    lineHeight: 1.3,
  },
  footer: {
    position: "absolute",
    right: 30,
    bottom: 16,
    left: 30,
    borderTopWidth: 1,
    borderTopColor: "#d7dee6",
    paddingTop: 5,
    color: "#526072",
    fontSize: 6.5,
    textAlign: "center",
  },
});

function productDetail(row: CatalogPdfRow): string | null {
  const details = [row.variantName, row.category].filter(
    (detail): detail is string => detail !== null && detail.length > 0,
  );

  return details.length > 0 ? details.join(" | ") : null;
}

function CatalogPdfTableHeader(): React.ReactElement {
  return (
    <View style={styles.tableHeader}>
      <Text style={[styles.tableHeaderCell, styles.serialCell]}>#</Text>
      <Text style={[styles.tableHeaderCell, styles.productCell]}>PRODUCTO / DETALLE</Text>
      <Text style={[styles.tableHeaderCell, styles.usdCostCell]}>COSTO USD</Text>
      <Text style={[styles.tableHeaderCell, styles.usdCell]}>PRECIO USD</Text>
      <Text style={[styles.tableHeaderCell, styles.vesCell]}>PRECIO VES</Text>
      <Text style={[styles.tableHeaderCell, styles.markupCell]}>MARGEN</Text>
    </View>
  );
}

function CatalogPdfTableRow({
  row,
  rowNumber,
}: {
  row: CatalogPdfRow;
  rowNumber: number;
}): React.ReactElement {
  const detail = productDetail(row);

  return (
    <View style={rowNumber % 2 === 0 ? [styles.row, styles.alternateRow] : styles.row} wrap={false}>
      <Text style={[styles.cell, styles.serialCell]}>{rowNumber}</Text>
      <View style={[styles.cell, styles.productCell]}>
        <Text style={styles.productName}>{row.productName}</Text>
        {detail ? <Text style={styles.productDetail}>{detail}</Text> : null}
      </View>
      <Text style={[styles.cell, styles.usdCostCell]}>{formatCatalogPdfUsdPrice(row.usdCost)}</Text>
      <Text style={[styles.cell, styles.usdCell]}>{formatCatalogPdfUsdPrice(row.usdPrice)}</Text>
      <Text style={[styles.cell, styles.vesCell]}>{formatCatalogPdfVesPrice(row.vesPrice)}</Text>
      <Text style={[styles.cell, styles.markupCell]}>
        {formatCatalogPdfMarkup(row.markupPercent)}
      </Text>
    </View>
  );
}

export function CatalogPdfDocument({ snapshot }: CatalogPdfDocumentProps): React.ReactElement {
  const pages = paginateCatalogPdfRows(snapshot.rows);
  const documentPages = pages.length > 0 ? pages : [[]];
  const localChangeStatus = snapshot.includesUnsavedLocalChanges
    ? "Incluye cambios locales aún no guardados."
    : "Valores guardados al momento de exportar.";

  return (
    <Document author="Loyverse Conversor" title="Catálogo de precios USD/VES">
      {documentPages.map((rows, pageIndex) => (
        <Page
          key={`catalog-page-${rows[0]?.id ?? "empty"}`}
          orientation="landscape"
          size="A4"
          style={styles.page}
          wrap
        >
          <View style={styles.documentHeader}>
            <View>
              <Text style={[styles.rateSummary, styles.companyName]}>
                Multitienda Providencia C.A.
              </Text>
              <Text style={styles.title}>Catálogo de precios USD/VES</Text>
              <Text style={styles.subtitle}>
                Vista previa de conversión para el catálogo completo
              </Text>
            </View>
            <View>
              <Text style={styles.rateSummary}>
                Tasa aplicada: 1 USD = Bs. {snapshot.exchangeRate}
              </Text>
              <Text style={styles.rateDate}>Fecha de tasa: {snapshot.rateDate}</Text>
            </View>
          </View>

          <View style={styles.snapshot}>
            <View style={styles.snapshotBlock}>
              <Text style={styles.snapshotLabel}>REGISTROS DEL CATÁLOGO</Text>
              <Text style={styles.snapshotValue}>{snapshot.rows.length} producto(s)</Text>
            </View>
            <View style={[styles.snapshotBlock, styles.snapshotBlockMiddle]}>
              <Text style={styles.snapshotLabel}>GENERADO</Text>
              <Text style={styles.snapshotValue}>
                {formatCatalogPdfTimestamp(snapshot.generatedAt)}
              </Text>
            </View>
            <View style={styles.snapshotBlock}>
              <Text style={styles.snapshotLabel}>ESTADO DEL SNAPSHOT</Text>
              <Text style={styles.snapshotValue}>{localChangeStatus}</Text>
            </View>
          </View>

          <CatalogPdfTableHeader />
          {rows.map((row, rowIndex) => (
            <CatalogPdfTableRow
              key={row.id}
              row={row}
              rowNumber={pageIndex * CATALOG_PDF_ROWS_PER_PAGE + rowIndex + 1}
            />
          ))}

          <Text
            fixed
            render={({ pageNumber, totalPages }) => `Página ${pageNumber} de ${totalPages}`}
            style={styles.footer}
          />
        </Page>
      ))}
    </Document>
  );
}
