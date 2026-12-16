import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'A 3D Bloom for You — The Flow Labs',
  description: 'An interactive 3D WebGL flower crafted for you on theflowlabs.online.',
  openGraph: {
    title: 'A 3D Bloom for You — The Flow Labs',
    description: 'Tap to open an interactive 3D WebGL flower crafted just for you.',
    siteName: 'The Flow Labs',
    type: 'website',
  },
};

export default function ShareLayout({ children }: { children: React.ReactNode }) {
  return children;
}
