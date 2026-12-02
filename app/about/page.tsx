import Link from 'next/link';
import { ArrowRight, MapPin } from 'lucide-react';

export const metadata = {
  title: 'About — Founders, Team & Studio Manifesto | The Flow Labs',
  description:
    'Meet The Flow Labs team: Smruti Ranjan, Biswash, Arpita, Piyush, and Kamal Kant Nayak. A founder-led engineering studio in Bhubaneswar capped at four builds a month.',
  alternates: {
    canonical: '/about',
  },
};

export default function AboutPage() {
  return (
    <div className="bg-[#06080D]">
      {/* ================= HEADER ================= */}
      <section className="border-b border-white/[0.08] bg-grid-architectural">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-20 sm:pt-28 pb-16 sm:pb-20 space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 border border-white/15 bg-[#090C14] font-mono text-[11px] uppercase tracking-wider text-emerald-400">
            ● Studio Manifesto &amp; Team
          </div>
          <h1 className="font-display text-4xl sm:text-6xl font-normal text-[#F4F4F0] tracking-tight leading-[1.05] max-w-4xl">
            Three founding engineers. Zero management layers.
          </h1>
          <p className="text-slate-400 text-base sm:text-lg leading-relaxed max-w-2xl">
            The Flow Labs was created to reject the agency model where senior partners sell a contract and hand the work off to offshore subcontractors. Every line of frontend, cloud, and AI code is authored directly in-house.
          </p>
        </div>
      </section>

      {/* ================= FOUNDERS ================= */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-20 border-b border-white/[0.08] space-y-10">
        <div className="space-y-2">
          <div className="font-mono text-xs text-cyan-400 uppercase tracking-wider">Engineering Leadership</div>
          <h2 className="font-display text-3xl sm:text-4xl font-normal text-[#F4F4F0]">
            The founders writing your code
          </h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 border border-white/10 divide-y lg:divide-y-0 lg:divide-x divide-white/10 bg-[#090C14]/60">
          {/* Smruti */}
          <div className="p-7 sm:p-8 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="font-mono text-xs text-cyan-400">SR // FOUNDER</div>
              <div>
                <h3 className="font-display text-2xl text-white">Smruti Ranjan</h3>
                <div className="font-mono text-xs text-slate-400 mt-1">Systems &amp; AI Architecture</div>
              </div>
              <p className="text-slate-400 text-sm leading-relaxed">
                Leads core platform architecture, normalized PostgreSQL schema design, and custom AI inference pipelines. Specializes in multi-tenant security boundaries, edge computer vision, and zero-latency backend execution.
              </p>
            </div>
            <div className="pt-4 border-t border-white/10 font-mono text-[11px] text-slate-500">
              PostgreSQL · FastAPI · LLM RAG · YOLOv8 · Docker
            </div>
          </div>

          {/* Biswash */}
          <div className="p-7 sm:p-8 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="font-mono text-xs text-cyan-400">BW // CO-FOUNDER</div>
              <div>
                <h3 className="font-display text-2xl text-white">Biswash</h3>
                <div className="font-mono text-xs text-slate-400 mt-1">Cloud Infrastructure &amp; QA</div>
              </div>
              <p className="text-slate-400 text-sm leading-relaxed">
                Oversees cloud infrastructure, automated deployment pipelines, integration testing, and operational telemetry. Ensures high-throughput platforms maintain strict uptime SLAs under real traffic.
              </p>
            </div>
            <div className="pt-4 border-t border-white/10 font-mono text-[11px] text-slate-500">
              Cloud Infra · Redis Queues · CI/CD · Playwright · SRE
            </div>
          </div>

          {/* Arpita */}
          <div className="p-7 sm:p-8 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="font-mono text-xs text-cyan-400">AP // CO-FOUNDER</div>
              <div>
                <h3 className="font-display text-2xl text-white">Arpita</h3>
                <div className="font-mono text-xs text-slate-400 mt-1">Interfaces &amp; Design Systems</div>
              </div>
              <p className="text-slate-400 text-sm leading-relaxed">
                Engineers kinetic user interfaces, Three.js spatial web experiences, and meticulous design token hierarchies. Bridges interactive WebGL aesthetics with frictionless usability and fast load times.
              </p>
            </div>
            <div className="pt-4 border-t border-white/10 font-mono text-[11px] text-slate-500">
              Next.js 15 · Three.js · Design Systems · Tailwind
            </div>
          </div>
        </div>

        {/* Operations, Security & Legal Team */}
        <div className="grid grid-cols-1 md:grid-cols-2 border border-white/10 divide-y md:divide-y-0 md:divide-x divide-white/10 bg-[#090C14]/40">
          {/* Piyush */}
          <div className="p-7 sm:p-8 flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <div className="font-mono text-xs text-cyan-400">PY // OPERATIONS &amp; SECURITY</div>
              <div>
                <h3 className="font-display text-xl text-white">Piyush</h3>
                <div className="font-mono text-xs text-slate-400 mt-1">Operations Management &amp; Cybersecurity</div>
              </div>
              <p className="text-slate-400 text-sm leading-relaxed">
                Oversees studio operations, application security hardening, vulnerability assessments, and delivery workflows across client builds.
              </p>
            </div>
            <div className="pt-4 border-t border-white/10 font-mono text-[11px] text-slate-500">
              Operations · AppSec · OWASP · Audit &amp; Governance
            </div>
          </div>

          {/* Kamal Kant Nayak */}
          <div className="p-7 sm:p-8 flex flex-col justify-between space-y-5">
            <div className="space-y-3">
              <div className="font-mono text-xs text-cyan-400">KK // LEGAL</div>
              <div>
                <h3 className="font-display text-xl text-white">Kamal Kant Nayak</h3>
                <div className="font-mono text-xs text-slate-400 mt-1">Legal Team</div>
              </div>
              <p className="text-slate-400 text-sm leading-relaxed">
                Supports studio contracts, NDA and IP assignment documentation, privacy compliance reviews, and client agreement governance.
              </p>
            </div>
            <div className="pt-4 border-t border-white/10 font-mono text-[11px] text-slate-500">
              Contracts · NDA &amp; IP · Compliance · SOW Review
            </div>
          </div>
        </div>
      </section>

      {/* ================= STUDIO PRINCIPLES ================= */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-20 border-b border-white/[0.08] space-y-10">
        <div className="space-y-2">
          <div className="font-mono text-xs text-cyan-400 uppercase tracking-wider">Operational Standards</div>
          <h2 className="font-display text-3xl sm:text-4xl font-normal text-[#F4F4F0]">
            The studio manifesto
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 border border-white/10 divide-y md:divide-y-0 md:divide-x divide-white/10 bg-[#090C14]/60">
          <div className="p-7 space-y-2 border-b border-white/10">
            <h3 className="font-display text-lg text-white">Direct founder collaboration</h3>
            <p className="text-slate-400 text-sm leading-relaxed">
              No junior project managers or communication bottlenecks. You collaborate directly with the engineers authoring your codebase.
            </p>
          </div>
          <div className="p-7 space-y-2 border-b border-white/10">
            <h3 className="font-display text-lg text-white">Four builds per month cap</h3>
            <p className="text-slate-400 text-sm leading-relaxed">
              We cap intake at four concurrent sprint builds a month so every product receives deep architectural attention.
            </p>
          </div>
          <div className="p-7 space-y-2">
            <h3 className="font-display text-lg text-white">100% in-house engineering</h3>
            <p className="text-slate-400 text-sm leading-relaxed">
              Zero subcontracting, zero outsourcing. Every interface, database schema, and ML pipeline is designed, typed, and shipped in-house.
            </p>
          </div>
          <div className="p-7 space-y-2">
            <h3 className="font-display text-lg text-white">Upfront fixed-price contracts</h3>
            <p className="text-slate-400 text-sm leading-relaxed">
              We scope thoroughly and lock pricing before any sprint kicks off. No surprise hourly overages or hidden maintenance traps.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs font-mono text-slate-400 pt-2">
          <div className="flex items-center gap-2">
            <MapPin className="w-4 h-4 text-cyan-400" />
            <span>Studio headquarters: <strong className="text-white">Bhubaneswar, Odisha, India</strong></span>
          </div>
          <div className="flex items-center gap-2">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
            <span>Capacity status: <strong className="text-emerald-400">Open for current sprint</strong></span>
          </div>
        </div>
      </section>

      {/* ================= SCOPING CALLOUT ================= */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-20">
        <div className="border border-white/15 bg-[#090C14] p-8 sm:p-12 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="font-mono text-xs text-cyan-400 uppercase">Start a Build</div>
            <h2 className="font-display text-2xl sm:text-3xl text-white">
              Lock in your project scope directly with our engineers.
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
      </section>
    </div>
  );
}
