import type { MetadataRoute } from 'next'

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'TaiSync — Taiwan Travel Planner',
    short_name: 'TaiSync',
    description: 'Your premium Taiwan trip companion.',
    start_url: '/dashboard',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#f0f4f8',
    theme_color: '#207a94',
    categories: ['travel', 'lifestyle', 'utilities'],
    lang: 'en',
    dir: 'ltr',
    icons: [
      {
        src: '/icon-192.png',
        sizes: '192x192',
        type: 'image/png',
        purpose: 'maskable',
      },
      {
        src: '/icon-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    screenshots: [],
    prefer_related_applications: false,
  }
}
