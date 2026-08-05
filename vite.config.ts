import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    tanstackStart(),
    nitro({
      routeRules: {
        "/manifest.webmanifest": {
          headers: { "content-type": "application/manifest+json" },
        },
        "/sw.js": {
          headers: { "cache-control": "no-cache, no-store, must-revalidate" },
        },
      },
    }),
    viteReact(),
    tailwindcss(),
    VitePWA({
      outDir: ".output/public",
      injectRegister: null,
      registerType: "prompt",
      includeAssets: ["favicon.ico", "apple-touch-icon-180x180.png", "pwa-icon.svg"],
      manifest: {
        id: "/",
        name: "Loyverse Price Panel",
        short_name: "Loyverse FX",
        description: "A focused workspace for managing Loyverse prices from USD to VES.",
        lang: "es-VE",
        start_url: "/",
        scope: "/",
        display: "standalone",
        background_color: "#f4f7f9",
        theme_color: "#122033",
        categories: ["business", "finance", "productivity"],
        icons: [
          {
            src: "pwa-192x192.png",
            sizes: "192x192",
            type: "image/png",
          },
          {
            src: "pwa-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "any",
          },
          {
            src: "maskable-icon-512x512.png",
            sizes: "512x512",
            type: "image/png",
            purpose: "maskable",
          },
        ],
      },
      workbox: {
        navigateFallback: null,
        runtimeCaching: [
          {
            urlPattern: ({ request }) => request.mode === "navigate",
            handler: "NetworkOnly",
            options: {
              precacheFallback: {
                fallbackURL: "/offline.html",
              },
            },
          },
        ],
      },
    }),
  ],
  server: {
    port: 3000,
  },
});
