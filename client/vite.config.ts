import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

// GitHub Pages project site. Repo name is not final yet — if the repo ends up
// named something other than "anime-tracker", change BASE here (one place)
// and the favicon href in index.html.
const BASE = '/anime-tracker/';

export default defineConfig({
  base: BASE,
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: false,
      includeAssets: ['favicon.svg', 'icons/*.png'],
      manifest: {
        name: "Dave's Anime Tracker",
        short_name: 'Anime Tracker',
        description: 'Track anime lists, progress, and scores. No account, no backend — your data stays in your browser.',
        theme_color: '#14101f',
        background_color: '#14101f',
        display: 'standalone',
        scope: BASE,
        start_url: BASE,
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,ico}'],
        skipWaiting: true,
        clientsClaim: true,
        cleanupOutdatedCaches: true,
        navigateFallback: BASE + 'index.html',
        // Cross-origin GTM iframe navigations must not get the SPA shell.
        navigateFallbackDenylist: [/^\/ns\.html/, /^\/gtm\.js/, /^\/gtag\//],
        runtimeCaching: [
          {
            // Cover art: cache-first so lists render offline.
            urlPattern: /^https:\/\/s4\.anilist\.co\/.*/i,
            handler: 'CacheFirst',
            options: { cacheName: 'anilist-covers', expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 30 } },
          },
          {
            // Tag Manager / GA4 must always hit the network, never the SW cache.
            urlPattern: /^https:\/\/([a-z0-9-]+\.)*(googletagmanager\.com|google-analytics\.com|analytics\.google\.com)\//i,
            handler: 'NetworkOnly',
          },
          {
            urlPattern: /^https:\/\/([a-z0-9-]+\.)*(googletagmanager\.com|google-analytics\.com|analytics\.google\.com)\//i,
            handler: 'NetworkOnly',
            method: 'POST',
          },
        ],
      },
    }),
  ],
});
