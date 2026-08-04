import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";

import {
  type CategoryMarkupPreviewPdfRow,
  type CategoryMarkupPreviewPdfSnapshot,
  formatCategoryMarkupPreviewPdfDirection,
  formatCategoryMarkupPreviewPdfMargin,
  formatCategoryMarkupPreviewPdfTimestamp,
  formatCategoryMarkupPreviewPdfUsd,
} from "../domain/pricing/category-markup-preview-pdf";

interface CategoryMarkupPreviewPdfDocumentProps {
  snapshot: CategoryMarkupPreviewPdfSnapshot;
}

const styles = StyleSheet.create({
  page: {
    paddingTop: 20,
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
    paddingBottom: 7,
  },
  companyName: {
    color: "#1457d9",
    fontFamily: "Helvetica-Bold",
    fontSize: 9,
  },
  title: {
    marginTop: 2,
    fontFamily: "Helvetica-Bold",
    fontSize: 14,
  },
  subtitle: {
    marginTop: 3,
    color: "#526072",
    fontSize: 7,
  },
  notApplied: {
    maxWidth: 190,
    paddingTop: 5,
    paddingRight: 7,
    paddingBottom: 5,
    paddingLeft: 7,
    borderWidth: 1,
    borderColor: "#d6a85f",
    backgroundColor: "#fff8ea",
    color: "#7a4b00",
    fontFamily: "Helvetica-Bold",
    fontSize: 7,
    lineHeight: 1.3,
    textAlign: "right",
  },
  summary: {
    flexDirection: "row",
    marginTop: 7,
    borderWidth: 1,
    borderColor: "#a9c4ed",
    backgroundColor: "#edf4ff",
  },
  counts: {
    flexDirection: "row",
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderLeftWidth: 1,
    borderColor: "#d7dee6",
    backgroundColor: "#ffffff",
  },
  summaryBlock: {
    width: "33.333%",
    paddingTop: 5,
    paddingRight: 7,
    paddingBottom: 5,
    paddingLeft: 7,
  },
  summaryBlockMiddle: {
    borderRightWidth: 1,
    borderLeftWidth: 1,
    borderColor: "#a9c4ed",
  },
  countBlockMiddle: {
    borderRightWidth: 1,
    borderLeftWidth: 1,
    borderColor: "#d7dee6",
  },
  summaryLabel: {
    color: "#526072",
    fontFamily: "Helvetica-Bold",
    fontSize: 6.2,
    letterSpacing: 0.45,
  },
  summaryValue: {
    marginTop: 2,
    fontSize: 7.5,
    lineHeight: 1.25,
  },
  tableHeader: {
    flexDirection: "row",
    marginTop: 7,
    backgroundColor: "#122033",
  },
  tableHeaderCell: {
    paddingTop: 5,
    paddingRight: 5,
    paddingBottom: 5,
    paddingLeft: 5,
    color: "#ffffff",
    fontFamily: "Helvetica-Bold",
    fontSize: 6.3,
    letterSpacing: 0.3,
  },
  row: {
    flexDirection: "row",
    minHeight: 28,
    borderBottomWidth: 1,
    borderBottomColor: "#d7dee6",
    backgroundColor: "#ffffff",
  },
  alternateRow: {
    backgroundColor: "#f8fafb",
  },
  cell: {
    paddingTop: 5,
    paddingRight: 5,
    paddingBottom: 5,
    paddingLeft: 5,
    fontSize: 7.3,
  },
  productCell: {
    width: "40%",
  },
  currentPriceCell: {
    width: "20%",
    textAlign: "right",
  },
  newPriceCell: {
    width: "20%",
    backgroundColor: "#edf4ff",
    color: "#1457d9",
    fontFamily: "Helvetica-Bold",
    textAlign: "right",
  },
  directionCell: {
    width: "20%",
    textAlign: "right",
  },
  productName: {
    fontFamily: "Helvetica-Bold",
    fontSize: 7.8,
  },
  variantName: {
    marginTop: 2,
    color: "#526072",
    fontSize: 6.4,
    lineHeight: 1.25,
  },
  footer: {
    position: "absolute",
    right: 30,
    bottom: 15,
    left: 30,
    borderTopWidth: 1,
    borderTopColor: "#d7dee6",
    paddingTop: 5,
    color: "#526072",
    fontSize: 6.4,
    textAlign: "center",
  },
});

function CategoryMarkupPreviewPdfHeader({
  snapshot,
}: CategoryMarkupPreviewPdfDocumentProps): React.ReactElement {
  return (
    <View id="category-markup-preview-pdf-header" fixed>
      <View style={styles.documentHeader}>
        <View>
          <Text style={styles.companyName}>Multitienda Providencia C.A.</Text>
          <Text style={styles.title}>Vista previa no aplicada de margen por categoría</Text>
          <Text style={styles.subtitle}>Documento de revisión previo a la confirmación</Text>
        </View>
        <Text style={styles.notApplied}>
          Nada fue aplicado. Este PDF no modifica precios ni guarda cambios.
        </Text>
      </View>

      <View style={styles.summary}>
        <View style={styles.summaryBlock}>
          <Text style={styles.summaryLabel}>CATEGORÍA</Text>
          <Text style={styles.summaryValue}>{snapshot.category}</Text>
        </View>
        <View style={[styles.summaryBlock, styles.summaryBlockMiddle]}>
          <Text style={styles.summaryLabel}>MARGEN ELEGIDO</Text>
          <Text style={styles.summaryValue}>
            {formatCategoryMarkupPreviewPdfMargin(snapshot.marginPercent)}
          </Text>
        </View>
        <View style={styles.summaryBlock}>
          <Text style={styles.summaryLabel}>GENERADO</Text>
          <Text style={styles.summaryValue}>
            {formatCategoryMarkupPreviewPdfTimestamp(snapshot.generatedAt)}
          </Text>
        </View>
      </View>

      <View style={styles.counts}>
        <View style={styles.summaryBlock}>
          <Text style={styles.summaryLabel}>AFECTADAS</Text>
          <Text style={styles.summaryValue}>{snapshot.affectedCount}</Text>
        </View>
        <View style={[styles.summaryBlock, styles.countBlockMiddle]}>
          <Text style={styles.summaryLabel}>PROTEGIDAS</Text>
          <Text style={styles.summaryValue}>{snapshot.protectedCount}</Text>
        </View>
        <View style={styles.summaryBlock}>
          <Text style={styles.summaryLabel}>SIN COSTO USD VÁLIDO</Text>
          <Text style={styles.summaryValue}>{snapshot.missingCostCount}</Text>
        </View>
      </View>
      <CategoryMarkupPreviewPdfTableHeader />
    </View>
  );
}

function CategoryMarkupPreviewPdfTableHeader(): React.ReactElement {
  return (
    <View style={styles.tableHeader}>
      <Text style={[styles.tableHeaderCell, styles.productCell]}>PRODUCTO / VARIANTE</Text>
      <Text style={[styles.tableHeaderCell, styles.currentPriceCell]}>PRECIO ACTUAL USD</Text>
      <Text style={[styles.tableHeaderCell, styles.newPriceCell]}>PRECIO NUEVO USD</Text>
      <Text style={[styles.tableHeaderCell, styles.directionCell]}>DIRECCIÓN</Text>
    </View>
  );
}

function CategoryMarkupPreviewPdfTableRow({
  row,
  rowNumber,
}: {
  row: CategoryMarkupPreviewPdfRow;
  rowNumber: number;
}): React.ReactElement {
  return (
    <View
      id={`category-markup-preview-pdf-row-${row.id}`}
      minPresenceAhead={28}
      style={rowNumber % 2 === 0 ? [styles.row, styles.alternateRow] : styles.row}
    >
      <View style={[styles.cell, styles.productCell]}>
        <Text orphans={2} style={styles.productName} widows={2}>
          {row.productName}
        </Text>
        {row.variantName ? (
          <Text orphans={2} style={styles.variantName} widows={2}>
            {row.variantName}
          </Text>
        ) : null}
      </View>
      <Text style={[styles.cell, styles.currentPriceCell]}>
        {formatCategoryMarkupPreviewPdfUsd(row.currentPrice)}
      </Text>
      <Text style={[styles.cell, styles.newPriceCell]}>
        {formatCategoryMarkupPreviewPdfUsd(row.newPrice)}
      </Text>
      <Text style={[styles.cell, styles.directionCell]}>
        {formatCategoryMarkupPreviewPdfDirection(row.direction)}
      </Text>
    </View>
  );
}

export function CategoryMarkupPreviewPdfDocument({
  snapshot,
}: CategoryMarkupPreviewPdfDocumentProps): React.ReactElement {
  return (
    <Document
      author="Multitienda Providencia C.A."
      subject="Vista previa no aplicada de margen por categoría"
      title={`Vista previa de margen - ${snapshot.category}`}
    >
      <Page orientation="landscape" size="A4" style={styles.page} wrap>
        <CategoryMarkupPreviewPdfHeader snapshot={snapshot} />
        {snapshot.rows.map((row, rowIndex) => (
          <CategoryMarkupPreviewPdfTableRow key={row.id} row={row} rowNumber={rowIndex + 1} />
        ))}
        <Text
          fixed
          render={({ pageNumber, totalPages }) =>
            `Vista previa no aplicada · Página ${pageNumber} de ${totalPages}`
          }
          style={styles.footer}
        />
      </Page>
    </Document>
  );
}
