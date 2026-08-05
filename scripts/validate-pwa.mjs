import { access, readFile } from "node:fs/promises";
import { resolve } from "node:path";

const outputDirectory = resolve(".output/public");
const requiredFiles = [
  "manifest.webmanifest",
  "sw.js",
  "offline.html",
  "favicon.ico",
  "apple-touch-icon-180x180.png",
  "pwa-192x192.png",
  "pwa-512x512.png",
  "maskable-icon-512x512.png",
];

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

async function assertPngDimensions(filename, expectedSize) {
  const image = await readFile(resolve(outputDirectory, filename));
  const pngSignature = "89504e470d0a1a0a";

  assert(image.subarray(0, 8).toString("hex") === pngSignature, `${filename} is not a PNG.`);
  assert(
    image.readUInt32BE(16) === expectedSize && image.readUInt32BE(20) === expectedSize,
    `${filename} must be ${expectedSize}x${expectedSize}.`,
  );
}

await Promise.all(requiredFiles.map((filename) => access(resolve(outputDirectory, filename))));

const manifest = JSON.parse(
  await readFile(resolve(outputDirectory, "manifest.webmanifest"), "utf8"),
);

assert(manifest.name === "Loyverse Price Panel", "Manifest name is not stable.");
assert(manifest.short_name === "Loyverse FX", "Manifest short name is not stable.");
assert(manifest.display === "standalone", "Manifest must use standalone display mode.");
assert(manifest.start_url === "/" && manifest.scope === "/", "Manifest must start at root.");
assert(manifest.theme_color === "#122033", "Manifest theme color does not match the app.");
assert(
  manifest.background_color === "#f4f7f9",
  "Manifest background color does not match the app.",
);
assert(
  Array.isArray(manifest.icons) && manifest.icons.length >= 3,
  "Manifest icons are incomplete.",
);

await Promise.all(
  manifest.icons.map(async (icon) => {
    assert(
      typeof icon.src === "string" && !icon.src.includes(".."),
      "Manifest icon path is unsafe.",
    );
    await access(resolve(outputDirectory, icon.src));
  }),
);

await Promise.all([
  assertPngDimensions("apple-touch-icon-180x180.png", 180),
  assertPngDimensions("pwa-192x192.png", 192),
  assertPngDimensions("pwa-512x512.png", 512),
  assertPngDimensions("maskable-icon-512x512.png", 512),
]);

const serviceWorker = await readFile(resolve(outputDirectory, "sw.js"), "utf8");

assert(serviceWorker.includes("NetworkOnly"), "Navigations must remain network-only.");
assert(serviceWorker.includes("PrecacheFallbackPlugin"), "Offline fallback is not configured.");
assert(serviceWorker.includes('fallbackURL:"/offline.html"'), "Offline fallback URL is missing.");

for (const forbiddenStrategy of ["CacheFirst", "NetworkFirst", "StaleWhileRevalidate"]) {
  assert(
    !serviceWorker.includes(forbiddenStrategy),
    `Service worker unexpectedly uses ${forbiddenStrategy}.`,
  );
}

console.log(
  `PWA validation passed: ${requiredFiles.length} assets and ${manifest.icons.length} icons.`,
);
