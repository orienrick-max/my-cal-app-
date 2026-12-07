import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: "CalRing Pro — Rick's Weight Gain Tracker",
  description:
    "Rick's personal weight and muscle gain calorie tracker with instant AI food scanning, timely meal plans, monthly reports, and consistency tracking.",
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'CalRing',
  },
  icons: {
    icon: [
      { url: '/icon.svg', type: 'image/svg+xml' },
      { url: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
    ],
    apple: [{ url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
  },
  openGraph: {
    title: "CalRing Pro — Rick's Weight Gain Tracker",
    description:
      "Rick's personal weight and muscle gain calorie tracker with instant AI food scanning, timely meal plans, monthly reports, and consistency tracking.",
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: "CalRing Pro — Rick's Weight Gain Tracker",
    description:
      "Rick's personal weight and muscle gain calorie tracker with instant AI food scanning, timely meal plans, monthly reports, and consistency tracking.",
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#F2F2F7' },
    { media: '(prefers-color-scheme: dark)', color: '#000000' },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className="antialiased min-h-[100dvh] selection:bg-[#007AFF]/20" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
