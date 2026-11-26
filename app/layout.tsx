import type { Metadata } from 'next';
import { Sora, Manrope } from 'next/font/google';
import { Toaster } from 'sonner';
import { AuthProvider } from '@/lib/auth/auth-provider';
import '@/styles.css';

const sora = Sora({
  subsets: ['latin'],
  variable: '--font-display',
  display: 'swap',
  weight: ['500', '600', '700'],
});

const manrope = Manrope({
  subsets: ['latin'],
  variable: '--font-sans',
  display: 'swap',
  weight: ['400', '500', '600'],
});

export const metadata: Metadata = {
  title: {
    default: 'Distaura | Software Distribution for Indian Businesses',
    template: '%s | Distaura',
  },
  description:
    'Distaura connects software and service suppliers with Indian businesses. Explore solutions and request a written quote.',
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? 'https://distaura.com'),
  openGraph: {
    type: 'website',
    locale: 'en_IN',
    url: 'https://distaura.com',
    siteName: 'Distaura',
    images: [{ url: '/og.jpg', width: 1200, height: 630 }],
  },
  twitter: { card: 'summary_large_image' },
  icons: {
    icon: [{ url: '/favicon.png', type: 'image/png' }],
    apple: '/icon-180.png',
  },
  robots: { index: true, follow: true },
  // Ownership tags for Google Search Console and Meta Business. Set in the environment;
  // a DNS TXT record works too and covers every subdomain.
  verification: {
    google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION || undefined,
    other: process.env.NEXT_PUBLIC_META_DOMAIN_VERIFICATION
      ? { 'facebook-domain-verification': process.env.NEXT_PUBLIC_META_DOMAIN_VERIFICATION }
      : undefined,
  },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${sora.variable} ${manrope.variable}`}>
      <head>
        <meta name="theme-color" content="#1a1b19" />
      </head>
      <body>
        <div className="grain" aria-hidden="true" />
        <AuthProvider>
          {children}
        </AuthProvider>
        <Toaster
          theme="dark"
          position="top-center"
          toastOptions={{
            style: {
              background: 'var(--card)',
              color: 'var(--text)',
              border: '1px solid rgba(255,255,255,0.08)',
              boxShadow: 'var(--raise)',
            },
          }}
        />
      </body>
    </html>
  );
}
