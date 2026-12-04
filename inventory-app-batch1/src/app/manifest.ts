import type { MetadataRoute } from 'next';

// Lets phones offer "Add to Home Screen" / "Install app".
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Inventory',
    short_name: 'Inventory',
    description: 'Weekly inventory and supplier orders',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#F3F5F9',
    theme_color: '#1F3864',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
