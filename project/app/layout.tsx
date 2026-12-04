import './globals.css';
import type { Metadata } from 'next';
import { Inter, Playfair_Display } from 'next/font/google';
import { Toaster } from '@/components/ui/toaster';
import { AuthProvider } from '@/lib/auth-context';
import { BUSINESS, publicSiteUrl } from '@/lib/business';

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
});

const playfair = Playfair_Display({
  subsets: ['latin'],
  variable: '--font-playfair',
  display: 'swap',
});

const siteUrl = publicSiteUrl();

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: `${BUSINESS.name} — Real Estate Services in Ahmedabad | Buy, Rent & Sell Property`,
    template: `%s | ${BUSINESS.name}`,
  },
  description:
    `${BUSINESS.name} — ${BUSINESS.tagline} Managed real estate services in Ahmedabad, Gujarat. Buy, rent and sell residential property with our team coordinating enquiries, visits and negotiations.`,
  keywords: [
    'Ahmedabad real estate',
    'property in Ahmedabad',
    'buy property Ahmedabad',
    'rent property Ahmedabad',
    BUSINESS.name,
    'property broker Ahmedabad',
    'managed real estate services Ahmedabad',
  ],
  openGraph: {
    title: `${BUSINESS.name} — Real Estate Services in Ahmedabad`,
    description:
      `${BUSINESS.tagline} Managed real estate services for buying, renting and selling residential properties in Ahmedabad.`,
    type: 'website',
    locale: 'en_IN',
    siteName: BUSINESS.name,
    images: [{ url: '/images/brand/aapnu-homes-logo.webp', alt: 'AAPNU HOMES — Your Property. Your Place.' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: BUSINESS.name,
    description:
      `${BUSINESS.tagline} Managed real estate services in Ahmedabad.`,
    images: ['/images/brand/aapnu-homes-logo.webp'],
  },
  icons: {
    icon: [
      { url: '/favicon.ico', type: 'image/x-icon', sizes: '16x16 32x32 48x48' },
      { url: '/icon-192.png', type: 'image/png', sizes: '192x192' },
    ],
    apple: [{ url: '/apple-touch-icon.png', type: 'image/png', sizes: '180x180' }],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${inter.variable} ${playfair.variable}`}>
      <body className="font-sans antialiased">
        <AuthProvider>
          {children}
          <Toaster />
        </AuthProvider>
      </body>
    </html>
  );
}
