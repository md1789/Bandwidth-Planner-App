import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  server: {
    proxy: {
      '/api': 'http://127.0.0.1:8787',
    },
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['bandwidth-mark.svg'],
      manifest: {
        name: 'Bandwidth',
        short_name: 'Bandwidth',
        description: 'A calm, local-first personal capacity planner.',
        theme_color: '#edefeb',
        background_color: '#edefeb',
        display: 'standalone',
        start_url: '/',
        icons: [
          {
            src: '/bandwidth-mark.svg',
            sizes: 'any',
            type: 'image/svg+xml',
            purpose: 'any maskable',
          },
        ],
      },
      workbox: {
        navigateFallback: '/index.html',
        globPatterns: ['**/*.{js,css,html,svg,woff2}'],
      },
      devOptions: { enabled: false },
    }),
  ],
});
