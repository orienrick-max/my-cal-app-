import type { Metadata, Viewport } from 'next';
import { Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-jakarta',
  display: 'swap',
});

export const metadata: Metadata = {
  title: "CalRing Pro — Rick's Weight Gain Tracker",
  description:
    "Rick's personal weight and muscle gain calorie tracker with instant AI food scanning, timely meal plans, monthly reports, and consistency tracking.",
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'CalRing Pro',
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
    <html lang="en" className={plusJakarta.variable} suppressHydrationWarning>
      <body className="antialiased min-h-[100dvh] selection:bg-[#007AFF]/20" suppressHydrationWarning>
        {children}
      </body>
    </html>
  );
}
