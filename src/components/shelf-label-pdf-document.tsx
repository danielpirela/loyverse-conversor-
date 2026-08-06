import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";

import {
  formatShelfLabelUsdPrice,
  getShelfLabelPriceFontSize,
  type ShelfLabelPdfLabel,
  type ShelfLabelPdfSnapshot,
} from "../domain/pricing/shelf-label-pdf";

interface ShelfLabelPdfDocumentProps {
  snapshot: ShelfLabelPdfSnapshot;
}

const POINTS_PER_MM = 72 / 25.4;
const A4_WIDTH_POINTS = 210 * POINTS_PER_MM;
const A4_HEIGHT_POINTS = 297 * POINTS_PER_MM;
const PAGE_MARGIN_POINTS = 6 * POINTS_PER_MM;
const LABEL_WIDTH_POINTS = (A4_WIDTH_POINTS - PAGE_MARGIN_POINTS * 2) / 4;
const LABEL_HEIGHT_POINTS = (A4_HEIGHT_POINTS - PAGE_MARGIN_POINTS * 2) / 10;

const styles = StyleSheet.create({
  page: {
    padding: PAGE_MARGIN_POINTS,
    color: "#111111",
    fontFamily: "Helvetica",
    backgroundColor: "#ffffff",
  },
  grid: {
    width: A4_WIDTH_POINTS - PAGE_MARGIN_POINTS * 2,
    height: A4_HEIGHT_POINTS - PAGE_MARGIN_POINTS * 2,
    flexDirection: "row",
    flexWrap: "wrap",
    alignContent: "flex-start",
  },
  label: {
    width: LABEL_WIDTH_POINTS,
    height: LABEL_HEIGHT_POINTS,
    padding: 6,
    borderTopWidth: 0.45,
    borderLeftWidth: 0.45,
    borderColor: "#6b7280",
    justifyContent: "space-between",
    backgroundColor: "#ffffff",
  },
  labelRightEdge: {
    borderRightWidth: 0.45,
  },
  labelBottomEdge: {
    borderBottomWidth: 0.45,
  },
  identity: {
    minHeight: 0,
  },
  productName: {
    fontFamily: "Helvetica-Bold",
    fontSize: 8.75,
    lineHeight: 1.08,
    maxLines: 3,
    textOverflow: "ellipsis",
  },
  variantName: {
    marginTop: 2,
    color: "#374151",
    fontSize: 6.75,
    lineHeight: 1.12,
    maxLines: 1,
    textOverflow: "ellipsis",
  },
  priceBlock: {
    marginTop: 2,
  },
  legend: {
    color: "#374151",
    fontSize: 7,
    lineHeight: 1.1,
  },
  price: {
    marginTop: 1,
    fontFamily: "Helvetica-Bold",
    fontSize: 16,
    lineHeight: 1,
  },
});

function ShelfLabel({
  label,
  index,
  pageLabelCount,
}: {
  label: ShelfLabelPdfLabel;
  index: number;
  pageLabelCount: number;
}): React.ReactElement {
  const column = index % 4;
  const row = Math.floor(index / 4);
  const lastOccupiedRow = Math.floor((pageLabelCount - 1) / 4);
  const isRightEdge = column === 3 || index === pageLabelCount - 1;
  const isBottomEdge = row === lastOccupiedRow;
  const displayPrice = formatShelfLabelUsdPrice(label.usdPrice);

  return (
    <View
      id={`shelf-label-${label.id}`}
      style={[
        styles.label,
        isRightEdge ? styles.labelRightEdge : {},
        isBottomEdge ? styles.labelBottomEdge : {},
      ]}
      wrap={false}
    >
      <View style={styles.identity}>
        <Text style={styles.productName}>{label.productName}</Text>
        {label.variantName ? <Text style={styles.variantName}>{label.variantName}</Text> : null}
      </View>
      <View style={styles.priceBlock}>
        <Text style={styles.legend}>Precio $ REF</Text>
        <Text
          id={`shelf-label-price-${label.id}`}
          style={[styles.price, { fontSize: getShelfLabelPriceFontSize(displayPrice) }]}
        >
          {displayPrice}
        </Text>
      </View>
    </View>
  );
}

export function ShelfLabelPdfDocument({
  snapshot,
}: ShelfLabelPdfDocumentProps): React.ReactElement {
  return (
    <Document author="Loyverse Conversor" title="Etiquetas de precios de referencia">
      {snapshot.pages.map((labels) => (
        <Page
          key={`shelf-label-page-${labels[0]?.id ?? "empty"}`}
          orientation="portrait"
          size="A4"
          style={styles.page}
          wrap={false}
        >
          <View style={styles.grid} wrap={false}>
            {labels.map((label, index) => (
              <ShelfLabel
                key={label.id}
                label={label}
                index={index}
                pageLabelCount={labels.length}
              />
            ))}
          </View>
        </Page>
      ))}
    </Document>
  );
}
