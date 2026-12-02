import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { LiveBlogFeed } from '@/components/blog/LiveBlogFeed';

export const metadata = {
  title: 'Journal — Engineering Perspectives & Code | The Flow Labs',
  description:
    'Practical articles on AI automation, software architecture, websites, and custom engineering. Written by the Flow Labs engineering team.',
  alternates: {
    canonical: '/blog',
  },
};

export default function BlogPage() {
  return (
    <div className="bg-[#06080D]">
      <section className="border-b border-white/[0.08] bg-grid-architectural">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-20 sm:pt-28 pb-16 sm:pb-20 space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 border border-white/15 bg-[#090C14] font-mono text-[11px] uppercase tracking-wider text-cyan-400">
            Engineering Journal
          </div>
          <h1 className="font-display text-4xl sm:text-6xl font-normal text-[#F4F4F0] tracking-tight leading-[1.05] max-w-4xl">
            Practical engineering perspectives straight from production.
          </h1>
          <p className="text-slate-400 text-base sm:text-lg leading-relaxed max-w-2xl">
            Zero generic marketing copy. Architecture notes, performance benchmarks, and practical system design written by our studio engineers.
          </p>
        </div>
      </section>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-20 space-y-20">
        <LiveBlogFeed />

        <div className="border border-white/15 bg-[#090C14] p-8 sm:p-12 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="font-mono text-xs text-cyan-400 uppercase">Need an architecture review?</div>
            <h2 className="font-display text-2xl sm:text-3xl text-white">
              Scope your build directly with our engineers.
            </h2>
          </div>
          <Link
            href="/scoping"
            className="inline-flex items-center gap-2 bg-[#F4F4F0] text-[#06080D] font-mono font-semibold text-xs sm:text-sm px-6 py-3.5 hover:bg-cyan-300 transition-colors shrink-0 w-fit"
          >
            <span>Launch Scoping Cockpit</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}
