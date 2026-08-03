import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

const SUPABASE_URL = process.env.SUPABASE_URL ?? "http://127.0.0.1:55321";
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!SUPABASE_SERVICE_ROLE_KEY) {
  console.error("Set SUPABASE_SERVICE_ROLE_KEY environment variable.");
  process.exit(1);
}

const CSV_PATH = resolve(import.meta.dirname, "..", "ref", "export_items.csv");

function parseCsv(text) {
  const lines = text.trim().split("\n");
  const headers = lines[0].split(",");

  return lines.slice(1).map((line) => {
    // Simple CSV parser: splits by comma, handles empty values
    const values = [];
    let current = "";
    for (const char of line) {
      if (char === ",") {
        values.push(current);
        current = "";
      } else {
        current += char;
      }
    }
    values.push(current);

    const record = {};
    headers.forEach((header, i) => {
      record[header.trim()] = (values[i] ?? "").trim();
    });
    return record;
  });
}

function buildLoyverseMetadata(handle, productName, usdCost, usdPrice) {
  return {
    id: handle,
    item_name: productName,
    variants: [
      {
        id: handle,
        cost: usdCost !== null ? Number.parseFloat(usdCost) : undefined,
        default_price: usdPrice !== null ? Number.parseFloat(usdPrice) : undefined,
      },
    ],
  };
}

async function seed() {
  const csvRaw = readFileSync(CSV_PATH, "utf-8");
  const rows = parseCsv(csvRaw);

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
    db: { schema: "public" },
  });

  const inserts = rows.map((row) => {
    const handle = row["Handle"];
    const productName = row["Nombre"];
    const rawCost = row["Coste"];
    const rawPrice = row["Precio [Multitienda Providencia C.A]"];

    const usdCost = rawCost && rawCost !== "" ? rawCost : null;
    const usdPrice = rawPrice && rawPrice !== "" && rawPrice !== "variable" ? rawPrice : null;
    const metadata = buildLoyverseMetadata(handle, productName, usdCost, usdPrice);

    return {
      loyverse_item_id: handle,
      loyverse_variant_id: handle,
      product_name: productName,
      variant_name: null,
      usd_cost: usdCost,
      usd_price: usdPrice,
      loyverse_metadata: metadata,
    };
  });

  console.log(`Seeding ${inserts.length} catalog items...`);

  let inserted = 0;
  let skipped = 0;
  const BATCH_SIZE = 50;

  for (let i = 0; i < inserts.length; i += BATCH_SIZE) {
    const batch = inserts.slice(i, i + BATCH_SIZE);

    for (const row of batch) {
      const { error } = await supabase.from("catalog_items").upsert(row, {
        onConflict: "loyverse_item_id,loyverse_variant_id",
        defaultToNull: false,
      });

      if (error) {
        console.error(`  ✗ ${row.product_name}: ${error.message}`);
        skipped++;
      } else {
        inserted++;
      }
    }

    process.stdout.write(
      `\r  Progress: ${inserted} inserted, ${skipped} skipped (${Math.min(i + BATCH_SIZE, inserts.length)}/${inserts.length})`,
    );
  }

  console.log(`\nDone. ${inserted} inserted, ${skipped} skipped.`);
}

seed().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
