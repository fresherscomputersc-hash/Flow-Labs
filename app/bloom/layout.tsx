import type { Metadata } from 'next';
import './studio.css';

export const metadata: Metadata = {
  title: { absolute: 'Bloom (Beta) — Interactive 3D flowers & private letters' },
  description: 'Send a 3D flower or wrapped bouquet, weave a message in 12 languages, and end with a crisp pixel, Braille, or eye close-up print. Free in Public Beta, no account required.',
  openGraph: {
    title: 'Bloom (Beta) — A 3D flower, a letter, a private moment.',
    description: 'Interactive 3D bouquets, 12-language message flowers, and crisp Braille eye prints. Free in Public Beta.',
    type: 'website',
    url: 'https://www.theflowlabs.online/bloom',
    images: [{ url: '/bloom/og-beta.jpg', width: 1200, height: 630, alt: 'Bloom Public Beta — A 3D flower, a letter, a private moment.' }],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Bloom (Beta) — A 3D flower, a letter, a private moment.',
    description: 'Interactive 3D bouquets, 12-language message flowers, and crisp Braille eye prints. Free in Public Beta.',
    images: ['/bloom/og-beta.jpg'],
  },
};

export default function BloomLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
