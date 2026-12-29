/** @type {import('next').NextConfig} */

// Laravel API origin. The browser always calls same-origin /api and /sanctum paths, which are
// proxied here in development. In production Nginx routes those paths directly to Laravel.
const apiOrigin = process.env.API_PROXY_TARGET || 'http://127.0.0.1:8000';

const nextConfig = {
  output: 'standalone',
  // Lets a production build run without touching a running dev server's .next folder.
  distDir: process.env.NEXT_DIST_DIR || '.next',
  // Netlify's cache revalidates pages with conditional requests; if Next answers 304 the
  // edge stores that empty 304 as the page and serves blank pages. Never emit ETags/304s.
  generateEtags: false,
  eslint: {
    ignoreDuringBuilds: true,
  },
  images: { unoptimized: true },
  async rewrites() {
    return [
      { source: '/api/:path*', destination: `${apiOrigin}/api/:path*` },
      { source: '/sanctum/:path*', destination: `${apiOrigin}/sanctum/:path*` },
      { source: '/storage/:path*', destination: `${apiOrigin}/storage/:path*` },
    ];
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          // Microphone and location for this site only: voice input on /requirement, and the
          // optional "Use my location" in the 3D city (asked only after the visitor presses it).
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(self), geolocation=(self)' },
        ],
      },
      // 3D city characters: the page always asks for them with ?v=<content hash> (from
      // manifest.json), so a changed file gets a new URL and the old one can be cached for a year.
      // manifest.json itself is not matched and is revalidated on every visit.
      {
        source: '/models/characters/:file([a-z0-9-]+\\.glb)',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      {
        source: '/models/characters/clips/:file([a-z0-9-]+\\.glb)',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      // Decoders copied from the installed three package (Draco geometry, KTX2 textures).
      {
        source: '/vendor/:dir(draco|basis)/:file*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=604800' }],
      },
    ];
  },
};

module.exports = nextConfig;
