import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';
import { startupScreens } from './scripts/icon-sizes.mjs';

export default defineConfig({
  base: process.env.BASE_PATH || '/',
  plugins: [
    {
      name: 'apple-startup-images',
      transformIndexHtml: {
        order: 'pre',
        handler: () => startupScreens.map(({ width, height, scale }) => ({
          tag: 'link',
          attrs: {
            rel: 'apple-touch-startup-image',
            href: `%BASE_URL%icons/splash-${width}x${height}.png`,
            media: `(device-width: ${width / scale}px) and (device-height: ${height / scale}px) and (-webkit-device-pixel-ratio: ${scale}) and (orientation: portrait)`,
          },
        })),
      },
    },
    VitePWA({
      injectRegister: false,
      registerType: 'prompt',
      manifestFilename: 'manifest.json',
      includeAssets: ['icons/logo-mj.svg', 'icons/apple-touch-icon.png', 'offline.html'],
      manifest: {
        id: './', name: 'MJ Serviços · Orçamentos e Contratos', short_name: 'MJ Orçamentos',
        lang: 'pt-BR', description: 'Orçamentos, contratos, clientes e parcelas.',
        theme_color: '#24272a', background_color: '#f7f5f0',
        scope: './', start_url: './', display: 'standalone', orientation: 'portrait-primary',
        icons: [
          { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ],
        shortcuts: [{ name: 'Novo orçamento', url: './#/orcamento/novo', icons: [{ src: 'icons/icon-192.png', sizes: '192x192' }] }],
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,json}', 'assets/*.png', 'icons/icon-*.png', 'icons/apple-touch-icon.png'],
        cleanupOutdatedCaches: true,
        runtimeCaching: [{
          urlPattern: /^https:\/\/viacep\.com\.br\/ws\/\d{8}\/json\/$/,
          handler: 'NetworkFirst',
          options: { cacheName: 'mj-viacep', networkTimeoutSeconds: 4, expiration: { maxEntries: 50, maxAgeSeconds: 2592000 }, cacheableResponse: { statuses: [200] } },
        }],
      },
    }),
  ],
});
