import type { MetadataRoute } from 'next';
import { BUSINESS } from '@/lib/business';

/** Lets the site be added to the home screen — required for web notifications on iPhone/iPad. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: BUSINESS.name,
    short_name: 'AAPNU',
    description: BUSINESS.tagline,
    start_url: '/',
    display: 'standalone',
    background_color: '#F7F6F1',
    theme_color: '#07563B',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
