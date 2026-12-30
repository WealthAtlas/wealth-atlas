/// <reference types="vitest" />
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { configDefaults } from 'vitest/config';
import { VitePWA } from 'vite-plugin-pwa';

// Detect GitHub Pages repository name to set correct base path when building in CI.
// For user/organization pages (repo ends with .github.io), base should be '/'.
// Allow override via env (useful when publishing build to a separate orgname.github.io repo).
const repoName = process.env.GITHUB_REPOSITORY?.split('/')[1];
const derivedBase = repoName && !repoName.endsWith('.github.io') ? `/${repoName}/` : '/';
const base = process.env.VITE_BASE_OVERRIDE || derivedBase;

export default defineConfig({
  base,
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      workbox: {
        // Stock Baskets, published from its own repo: without this the worker answers with this app.
        navigateFallbackDenylist: [/^\/baskets(\/|$)/],
        globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
        runtimeCaching: [
          {
            urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts-cache',
              expiration: {
                maxEntries: 10,
                maxAgeSeconds: 60 * 60 * 24 * 365, // 1 year
              },
            },
          },
        ],
      },
      includeAssets: ['favicon.ico', 'icon.svg', 'icons/*.png'],
      manifest: {
        name: 'Wealth Atlas',
        short_name: 'WealthAtlas',
        description: 'Personal wealth management PWA',
        theme_color: '#0E1B21',
        background_color: '#0E1B21',
        display: 'standalone',
        start_url: '/',
        icons: [48, 72, 96, 128, 144, 152, 192, 256, 384, 512].map(size => ({
          src: `icons/icon-${size}x${size}.png`,
          sizes: `${size}x${size}`,
          type: 'image/png',
        })),
      },
    }),
  ],
  resolve: {
    alias: {
      '@': resolve(fileURLToPath(new URL('./', import.meta.url)), './src'),
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    // sync/ and mcp/ run their own tests, under Node.
    exclude: [...configDefaults.exclude, 'sync/**', 'mcp/**', '.claude/worktrees/**'],
  },
  server: {
    port: 3000,
    open: true,
  },
});
