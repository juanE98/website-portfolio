import type { Metadata } from 'next';
import { Work_Sans, JetBrains_Mono } from 'next/font/google';
import { SWRProvider } from '@/components/SWRProvider';
import Background from '@/components/Background/Background';
import { weatherApiOrigin } from '@/lib/padelWeather';
import './globals.scss';

const workSans = Work_Sans({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-work-sans',
});

const jetBrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-jetbrains-mono',
});

export const metadata: Metadata = {
  title: 'Juan Espares - Portfolio',
  description: 'Personal portfolio website of Juan Espares - Software Developer',
};

// The padel weather page reads a public API from the browser; its origin is the only extra
// connect-src entry, and only when NEXT_PUBLIC_WEATHER_API_URL is set at build time.
const weatherOrigin = weatherApiOrigin();

const contentSecurityPolicy = [
  "default-src 'self'",
  // React's development build uses eval() for debugging; production builds never do.
  `script-src 'self' 'unsafe-inline'${process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : ''}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: https://cdn.simpleicons.org",
  "font-src 'self'",
  `connect-src 'self'${weatherOrigin ? ` ${weatherOrigin}` : ''}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
].join('; ');

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={`${workSans.variable} ${jetBrainsMono.variable}`}>
      <head>
        <meta httpEquiv="Content-Security-Policy" content={contentSecurityPolicy} />
        <meta name="referrer" content="strict-origin-when-cross-origin" />
      </head>
      <body>
        <Background />
        <SWRProvider>{children}</SWRProvider>
      </body>
    </html>
  );
}
