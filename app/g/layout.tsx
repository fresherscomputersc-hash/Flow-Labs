import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'A 3D Bouquet Garden — The Flow Labs',
  description: 'A collaborative 3D WebGL bouquet crafted by friends and family on theflowlabs.online.',
};

export default function GardenLayout({ children }: { children: React.ReactNode }) {
  return children;
}
