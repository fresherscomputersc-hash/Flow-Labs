import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'A Bloom Bouquet — The Flow Labs',
  description: 'A bouquet of flowers and notes from people who care.',
  robots: { index: false, follow: false, noarchive: true },
  referrer: 'no-referrer',
  alternates: { canonical: '/g' },
  openGraph: {
    title: 'A Bloom Bouquet — The Flow Labs',
    description: 'A bouquet of flowers and notes made with Bloom.',
    siteName: 'The Flow Labs',
    type: 'website',
  },
};

export default function GardenLayout({ children }: { children: React.ReactNode }) {
  return children;
}
