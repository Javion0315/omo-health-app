import tailwind from "@tailwindcss/vite";
export default defineNuxtConfig({
  compatibilityDate: "2026-01-01",
  ssr: false,
  devtools: { enabled: false },
  telemetry: false,
  modules: ["@pinia/nuxt", "@nuxtjs/i18n", "@vite-pwa/nuxt"],
  css: ["~/assets/main.css"],
  vite: { plugins: [tailwind()] },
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
      globPatterns: [
        "**/*.{js,css,html,woff2,png,svg,webp}",
        "demo/*.{jpg,pdf,mp4}",
      ],
      clientsClaim: true,
    },
  },
});
