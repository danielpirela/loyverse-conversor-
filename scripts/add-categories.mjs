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
    const values = [];
    let current = "";
    for (const char of line) {
      if (char === ",") { values.push(current); current = ""; }
      else { current += char; }
    }
    values.push(current);
    const record = {};
    headers.forEach((h, i) => { record[h.trim()] = (values[i] ?? "").trim(); });
    return record;
  });
}

async function main() {
  const csvRaw = readFileSync(CSV_PATH, "utf-8");
  const rows = parseCsv(csvRaw);

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // Build handle -> category map
  const catMap = new Map();
  for (const row of rows) {
    catMap.set(row["Handle"], row["Categoria"] || "Sin categoría");
  }

  // Update each item with category in metadata
  const { data: items } = await supabase.from("catalog_items").select("id,loyverse_item_id,loyverse_metadata");

  if (!items) {
    console.error("No items found");
    return;
  }

  let updated = 0;
  for (const item of items) {
    const category = catMap.get(item.loyverse_item_id) || "Sin categoría";
    const meta = item.loyverse_metadata || {};
    meta.category = category;

    const { error } = await supabase
      .from("catalog_items")
      .update({ loyverse_metadata: meta })
      .eq("id", item.id);

    if (error) {
      console.error(`  ✗ ${item.loyverse_item_id}: ${error.message}`);
    } else {
      updated++;
    }
  }

  console.log(`Updated ${updated} items with category metadata.`);
}

main().catch((err) => { console.error(err); process.exit(1); });
