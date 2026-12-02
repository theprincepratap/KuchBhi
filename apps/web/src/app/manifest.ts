import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'KuchBhi: Watch Anything',
    short_name: 'KuchBhi',
    description: 'Movies, serials, web series, cricket, anime and more.',
    start_url: '/browse',
    display: 'standalone',
    background_color: '#0f0d0c',
    theme_color: '#0f0d0c',
    id: '/',
    scope: '/',
    orientation: 'any',
    categories: ['entertainment'],
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      { src: '/icon.svg', sizes: 'any', type: 'image/svg+xml' },
    ],
    shortcuts: [
      { name: 'Search', url: '/search' },
      { name: 'My List', url: '/my-list' },
    ],
  };
}
