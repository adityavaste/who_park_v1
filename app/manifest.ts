// app/manifest.ts
import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'WHO PARK — Private Vehicle QR Alerts',
    short_name: 'WHO PARK',
    description: 'Scan vehicle QR stickers to alert owners privately without sharing phone numbers.',
    start_url: '/dashboard',
    display: 'standalone',
    background_color: '#FACC15',
    theme_color: '#FACC15',
    icons: [
      {
        src: '/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
      },
      {
        src: '/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'any',
      },
      {
        src: '/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
  };
}