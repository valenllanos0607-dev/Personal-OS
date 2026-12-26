import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: '/Personal-OS/',
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['icon-192.png', 'icon-512.png'],
      workbox: {
        importScripts: ['share-target-sw.js'],
      },
      manifest: {
        name: 'Personal OS',
        short_name: 'Personal OS',
        description: 'Personal OS All-in-One',
        display: 'standalone',
        theme_color: '#000000',
        background_color: '#000000',
        scope: '/Personal-OS/',
        start_url: '/Personal-OS/',
        icons: [
          {
            src: 'icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any',
          },
          {
            src: 'icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'maskable',
          },
        ],
        share_target: {
          action: '/Personal-OS/share-target',
          method: 'POST',
          enctype: 'multipart/form-data',
          params: {
            title: 'title',
            text: 'text',
            url: 'url',
            files: [
              {
                name: 'file',
                accept: [
                  'text/csv',
                  'text/comma-separated-values',
                  'application/csv',
                  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                  'application/vnd.ms-excel',
                  '.csv',
                  '.xlsx',
                  '.xls',
                  'image/png',
                  'image/jpeg',
                  'image/webp',
                ],
              },
            ],
          },
        },
      },
    }),
  ],
});
