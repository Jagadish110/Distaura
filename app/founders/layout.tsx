import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: { default: "Founders' Private Portal", template: '%s | Business Control' },
  description: 'Distaura Business Control.',
  robots: { index: false, follow: false },
};

export default function FoundersLayout({ children }: { children: React.ReactNode }) {
  return <div className="founders-ui min-h-dvh bg-[#0d0e0c] text-stone-100">{children}</div>;
}
