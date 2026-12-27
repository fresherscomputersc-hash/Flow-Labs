import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'A Bloom for You — The Flow Labs',
  description: 'A personal flower and note made with Bloom.',
  robots: { index: false, follow: false, noarchive: true },
  referrer: 'no-referrer',
  alternates: { canonical: '/s' },
  openGraph: {
    title: 'A Bloom for You — The Flow Labs',
    description: 'Open a flower and a note made for you.',
    siteName: 'The Flow Labs',
    type: 'website',
  },
};

export default function ShareLayout({ children }: { children: React.ReactNode }) {
  return children;
}
