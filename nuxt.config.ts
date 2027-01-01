import { readFileSync } from "node:fs";
import tailwind from "@tailwindcss/vite";
import { resolve } from "node:path";
import { cloudConfig, injectCsp, projectRoot, publicDir } from "./headers.mjs";
export default defineNuxtConfig({
  compatibilityDate: "2026-01-01",
  ssr: false,
  spaLoadingTemplate: "spa-loading-template.html",
  nitro: {
    preset: "static",
    output: { dir: resolve(projectRoot, ".output"), publicDir },
    hooks: {
      "prerender:generate"(route) {
        if (
          !route.error &&
          !route.skip &&
          route.fileName?.endsWith(".html") &&
          typeof route.contents === "string"
        ) {
          // Keep the real entry preload. PDF, lazy panels and inference workers
          // can load on demand; Workbox still precaches the offline shell.
          const shell = route.contents.replace(
            /<link\b[^>]*>/gi,
            (link: string) => {
              if (!/\brel="(?:modulepreload|prefetch)"/i.test(link))
                return link;
              return /\brel="prefetch"/i.test(link) ||
                /\.worker[-.]/i.test(link)
                ? ""
                : link;
            },
          );
          route.contents = injectCsp(shell);
        }
      },
    },
  },
  hooks: {
    "nitro:init"(nitro) {
      if (!nitro.options.dev) {
        console.log(
          "[static-build] preset=" +
            nitro.options.preset +
            "; publicDir=" +
            nitro.options.output.publicDir +
            "; cwd=" +
            process.cwd(),
        );
        if (
          nitro.options.preset !== "static" ||
          resolve(nitro.options.output.publicDir) !== publicDir
        ) {
          throw new Error(
            "OMO HEALTH requires the static preset and .output/public. Remove conflicting Nitro overrides.",
          );
        }
      }
    },
  },
  devtools: { enabled: false },
  telemetry: false,
  modules: ["@pinia/nuxt", "@nuxtjs/i18n", "@vite-pwa/nuxt"],
  css: ["~/assets/main.css"],
  vite: {
    define: { "import.meta.env.VITE_OMO_CLOUD": JSON.stringify(cloudConfig) },
    worker: { format: "es" },
    plugins: [tailwind()],
  },
  typescript: { strict: true },
  experimental: { appManifest: false },
  i18n: {
    defaultLocale: "zh-TW",
    locales: ["zh-TW", "en"],
    strategy: "no_prefix",
    detectBrowserLanguage: false,
  },
  app: {
    head: {
      title: "OMO HEALTH",
      style: [
        {
          innerHTML: readFileSync(
            resolve(projectRoot, "app/assets/startup.css"),
            "utf8",
          ),
        },
      ],
      viewport: "width=device-width,initial-scale=1,viewport-fit=cover",
      link: [
        { rel: "icon", href: "/icons/32.png" },
        { rel: "apple-touch-icon", href: "/icons/180.png" },
      ],
      meta: [{ name: "theme-color", content: "#355C4D" }],
    },
  },
  pwa: {
    registerType: "prompt",
    client: { installPrompt: true },
    manifest: {
      name: "OMO HEALTH",
      short_name: "OMO Health",
      id: "/",
      start_url: "/",
      scope: "/",
      display: "standalone",
      theme_color: "#355C4D",
      background_color: "#F8F7F2",
      lang: "zh-TW",
      description: "貓咪健康日誌與就醫摘要",
      icons: [
        { src: "/icons/192.png", sizes: "192x192", type: "image/png" },
        { src: "/icons/512.png", sizes: "512x512", type: "image/png" },
        {
          src: "/icons/mask.png",
          sizes: "512x512",
          type: "image/png",
          purpose: "maskable",
        },
      ],
    },
    generateSW: {
      navigateFallback: "/",
      navigateFallbackDenylist: [/^\/(api|auth)\b/],
      globIgnores: ["semantic/ocr/**"],
      globPatterns: [
        "**/*.{js,css,html,woff2,png,svg,webp}",
        "demo/*.{jpg,pdf,mp4}",
      ],
      clientsClaim: true,
    },
  },
});
