import type { Metadata } from 'next';
import './studio.css';

export const metadata: Metadata = {
  title: { absolute: 'Bloom — Send a flower that opens into a letter' },
  description: 'Choose a flower, write a note, and share a small digital gift that opens petal by petal.',
  openGraph: { title: 'Bloom — A flower, a letter, a moment', description: 'Make a flower for someone. Add a note in your own words and send it when the moment is right.', type: 'website', images: ['/bloom/card-preview.svg'] },
  twitter: { card: 'summary_large_image', title: 'Bloom — A flower, a letter, a moment', images: ['/bloom/card-preview.svg'] },
};

export default function BloomLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return children;
}
