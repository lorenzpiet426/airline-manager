import { configDefaults, defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

// Test files that simulate months or years of the world (38 s to 10 min each on GitHub's machine, 2026-12-07).
const LONG_TESTS = [
  'src/engine/jobs.test.ts',
  'src/engine/gates.test.ts',
  'src/engine/facilities.test.ts',
  'src/engine/airportWorks.test.ts',
  'src/engine/crisis.test.ts',
  'src/engine/specialDays.test.ts',
  'src/engine/quarterReport.test.ts',
  'src/engine/outlook.test.ts',
  'src/engine/revenueMgmt.test.ts',
  'src/engine/charterSales.test.ts',
  'src/engine/cargoMgmt.test.ts',
  'src/engine/hubMgmt.test.ts',
  'src/engine/scenarios.test.ts',
  'src/engine/winter.test.ts',
  'src/engine/groundings.test.ts',
  'src/engine/incentives.test.ts',
  'src/engine/askManagers.test.ts',
  'src/engine/fleetPlanning.test.ts',
  'src/engine/cargo.test.ts',
  'src/engine/freighters.test.ts',
  'src/engine/cargoContracts.test.ts',
  'src/engine/era.test.ts',
  'src/engine/takeover.test.ts',
  'src/engine/managers.test.ts',
  'src/engine/ai.test.ts',
  'src/engine/startups.test.ts',
  'src/engine/delays.test.ts',
  'src/engine/crews.test.ts',
  'src/engine/group.test.ts',
  'src/engine/board.test.ts',
  'src/engine/realism.test.ts',
  'src/engine/hedging.test.ts',
  'src/engine/debt.test.ts',
  'src/engine/investments.test.ts',
  'src/engine/networkPlanning.test.ts',
  'src/engine/unions.test.ts',
  'src/engine/schedule.test.ts',
  'src/engine/businessModel.test.ts',
  'src/engine/bookings.test.ts',
  'src/engine/shares.test.ts',
  'src/engine/alliances.test.ts',
  'src/engine/seasonPlan.test.ts',
  'src/engine/us.test.ts',
  'src/engine/worldCalibration.test.ts',
];

// BASE_PATH is set by the GitHub Pages workflow (e.g. "/airline-manager/").
// Locally the game is served from the root "/".
const base = process.env.BASE_PATH ?? '/';

export default defineConfig({
  // node_modules is a link to node_modules.nosync (iCloud skips .nosync folders, 2026-12-13): keep the linked paths so
  // Vite still treats the libraries as libraries.
  resolve: { preserveSymlinks: true },
  base,
  define: {
    __APP_BUILD__: JSON.stringify(String(Date.now())),
    __APP_VERSION__: JSON.stringify(process.env.npm_package_version ?? 'dev'),
  },
  plugins: [
    react(),
    {
      // Dev server only: React's developer build compares every component's props for the browser's profiler, and with the
      // whole game as a prop one click on My fleet took a minute (2026-12-22; 0.2 s in the built game). It checks for
      // console.timeStamp once at the start, so taking that away switches it off.
      name: 'no-react-dev-profiling',
      apply: 'serve',
      transformIndexHtml: () => [{ tag: 'script', children: 'console.timeStamp = undefined;', injectTo: 'head-prepend' }],
    },
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icons/icon.svg', 'icons/apple-touch-icon.png'],
      manifest: {
        name: 'Airline Manager',
        short_name: 'Airline Mgr',
        description: 'A realistic airline management game.',
        lang: 'en',
        theme_color: '#0b1220',
        background_color: '#0b1220',
        display: 'standalone',
        orientation: 'any',
        start_url: '.',
        scope: '.',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
      },
      workbox: {
        globPatterns: ['**/*.{js,mjs,css,html,svg,png,woff2,json}'],
        // The biggest data file (networks.json) is ~5.3 MB; allow precaching it so the game works offline.
        maximumFileSizeToCacheInBytes: 8 * 1024 * 1024,
        // The real airport layouts (2027-01-01) are fetched when an airport is first opened, then kept.
        globIgnores: ['**/assets/[A-Z][A-Z][A-Z][A-Z]-*.json'],
        runtimeCaching: [
          {
            urlPattern: /\/assets\/[A-Z]{4}-[^/]+\.json$/,
            handler: 'CacheFirst',
            options: { cacheName: 'airport-layouts', expiration: { maxEntries: 120 } },
          },
          {
            // Map label fonts from OpenFreeMap: keep them once downloaded.
            urlPattern: /^https:\/\/tiles\.openfreemap\.org\/fonts\//,
            handler: 'CacheFirst',
            options: {
              cacheName: 'map-fonts',
              expiration: { maxEntries: 50, maxAgeSeconds: 60 * 60 * 24 * 365 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      },
    }),
  ],
  // ES-module workers can load parts of themselves on demand (the engine loads airport data that way).
  worker: { format: 'es' },
  test: {
    setupFiles: ['src/testing/setup.ts'],
    // TESTS=quick: everything but the long simulations (run before every deploy); TESTS=long: only those (a separate check
    // after the deploy); unset: all of them.
    include: process.env.TESTS === 'long' ? LONG_TESTS : ['src/**/*.test.ts'],
    exclude: process.env.TESTS === 'quick' ? [...configDefaults.exclude, ...LONG_TESTS] : configDefaults.exclude,
    // GitHub's build machine is several times slower than a laptop (see src/testing/slow.ts).
    testTimeout: process.env.CI ? 60_000 : 5_000,
    // Each test file loads the whole world (≈ 1.3 GB): more at once than this makes a laptop swap and crawl.
    maxWorkers: 4,
  },
});
