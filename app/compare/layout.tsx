import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Compare AI models',
  description: 'Start a multi-turn conversation with up to five models side by side.',
};

export default function CompareLayout({ children }: { children: React.ReactNode }) {
  return children;
}
