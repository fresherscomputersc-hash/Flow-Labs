import Link from 'next/link';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { HeroFlowBackground } from '@/components/3d/HeroFlowBackground';

export default function HomePage() {
  return (
    <div className="relative">
      {/* ================= 1. ASYMMETRIC ARCHITECTURAL HERO ================= */}
      <section className="relative overflow-hidden border-b border-white/[0.08] bg-grid-architectural">
        <HeroFlowBackground />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-20 sm:pt-28 pb-20 sm:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-end">
            {/* Left: Primary Narrative */}
            <div className="lg:col-span-7 space-y-7">
              <div className="animate-reveal inline-flex items-center gap-2.5 px-3 py-1.5 border border-white/15 bg-[#06080D]/80 backdrop-blur-md font-mono text-[11px] uppercase tracking-wider text-slate-300">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
                <span>Bhubaneswar · 4 Builds / Month Cap · 100% In-House</span>
              </div>

              <h1 className="animate-reveal-delay-1 font-display text-4xl sm:text-6xl lg:text-[64px] font-normal tracking-tight text-[#F4F4F0] leading-[1.03]">
                We build the software your business actually runs on.
              </h1>

              <p className="animate-reveal-delay-2 text-slate-300/90 text-base sm:text-lg max-w-2xl leading-relaxed">
                A founder-led product engineering studio. No account managers, no outsourced junior code, and no opaque hourly billing — just senior engineers shipping your web platform, cloud backend, or AI system with a live Client Portal to track every milestone.
              </p>

              <div className="animate-reveal-delay-3 flex flex-wrap items-center gap-3 pt-2">
                <Link
                  href="/scoping"
                  className="inline-flex items-center gap-2 bg-[#F4F4F0] text-[#06080D] font-mono font-semibold text-xs sm:text-sm px-6 py-3.5 hover:bg-cyan-300 transition-colors"
                >
                  <span>Scope your project</span>
                  <ArrowRight className="w-4 h-4" />
                </Link>
                <Link
                  href="/work"
                  className="inline-flex items-center gap-2 border border-white/20 bg-[#06080D]/70 hover:border-white/40 text-[#F4F4F0] font-mono text-xs sm:text-sm px-6 py-3.5 transition-colors"
                >
                  <span>Inspect shipped work</span>
                  <ArrowUpRight className="w-4 h-4 text-cyan-400" />
                </Link>
              </div>
            </div>

            {/* Right: Studio Telemetry & Risk-Reversal Spec Panel */}
            <div className="lg:col-span-5 animate-reveal-delay-2">
              <div className="border border-white/15 bg-[#090C14]/90 backdrop-blur-xl">
                <div className="px-5 py-3 border-b border-white/10 flex items-center justify-between font-mono text-[11px] text-slate-400">
                  <span>STUDIO TELEMETRY // SLA</span>
                  <span className="text-emerald-400">● ACCEPTING Q4 BUILDS</span>
                </div>
                <div className="grid grid-cols-2 divide-x divide-y divide-white/10">
                  <div className="p-5 space-y-1">
                    <div className="font-display text-2xl sm:text-3xl text-white tabular-nums">0%</div>
                    <div className="font-mono text-[11px] text-slate-400">Outsourced code</div>
                  </div>
                  <div className="p-5 space-y-1">
                    <div className="font-display text-2xl sm:text-3xl text-white tabular-nums">4 / mo</div>
                    <div className="font-mono text-[11px] text-slate-400">Active build ceiling</div>
                  </div>
                  <div className="p-5 space-y-1">
                    <div className="font-display text-2xl sm:text-3xl text-cyan-400 tabular-nums">48h</div>
                    <div className="font-mono text-[11px] text-slate-400">Architecture &amp; quote SLA</div>
                  </div>
                  <div className="p-5 space-y-1">
                    <div className="font-display text-2xl sm:text-3xl text-white tabular-nums">100%</div>
                    <div className="font-mono text-[11px] text-slate-400">Fixed-price sprints</div>
                  </div>
                </div>
                <div className="px-5 py-3.5 border-t border-white/10 flex items-center justify-between text-xs font-mono">
                  <span className="text-slate-400">Already a client?</span>
                  <Link href="/client" className="text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1">
                    <span>Open Client Portal</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================= 2. LIVE PRODUCTION TICKER ================= */}
      <div className="border-b border-white/[0.08] bg-[#090C14] overflow-hidden py-3">
        <div className="animate-marquee font-mono text-[11px] tracking-wider text-slate-400 uppercase">
          {[0, 1].map((dup) => (
            <div key={dup} className="flex items-center gap-8 pr-8 shrink-0">
              <span>DROOVEE.COM <span className="text-emerald-400">● LIVE CHAUFFEUR PLATFORM</span></span>
              <span className="text-white/20">/</span>
              <span>VALEOUS <span className="text-cyan-400">● DOUBLE-ENTRY LEDGER &amp; BOOKING ENGINE</span></span>
              <span className="text-white/20">/</span>
              <span>DRISHTI <span className="text-emerald-400">● YOLOV8 EDGE VISION AI</span></span>
              <span className="text-white/20">/</span>
              <span>FLOW HQ <span className="text-cyan-400">● CLIENT TELEMETRY &amp; STUDIO OS</span></span>
              <span className="text-white/20">/</span>
            </div>
          ))}
        </div>
      </div>

      {/* ================= 3. CUSTOMER PSYCHOLOGY: WHY CLIENTS CHOOSE US ================= */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-20 sm:py-24 border-b border-white/[0.08]">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
          <div className="space-y-2 max-w-2xl">
            <div className="font-mono text-xs text-cyan-400 uppercase tracking-wider">Why founders &amp; operators work with us</div>
            <h2 className="font-display text-3xl sm:text-4xl font-normal text-[#F4F4F0]">
              Built to eliminate the three risks of hiring a software agency.
            </h2>
          </div>
          <Link href="/about" className="font-mono text-xs text-slate-300 hover:text-white inline-flex items-center gap-1.5 shrink-0">
            <span>Read our studio manifesto</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 border border-white/10 divide-y md:divide-y-0 md:divide-x divide-white/10 bg-[#090C14]/60">
          <div className="p-7 sm:p-8 space-y-3">
            <div className="font-mono text-xs text-cyan-400">01 / ZERO DELEGATION</div>
            <h3 className="font-display text-xl text-white">You talk directly to the engineers</h3>
            <p className="text-slate-400 text-sm leading-relaxed">
              Senior partners never sell your project and hand it to junior freelancers. The founders who scope your architecture are the exact people writing your frontend, database schemas, and APIs.
            </p>
          </div>
          <div className="p-7 sm:p-8 space-y-3">
            <div className="font-mono text-xs text-cyan-400">02 / LIVE TRANSPARENCY</div>
            <h3 className="font-display text-xl text-white">Your own Client Telemetry Portal</h3>
            <p className="text-slate-400 text-sm leading-relaxed">
              Never chase an agency for a status update. Log into your dedicated portal anytime to see real-time completion %, sprint changelogs, GST invoices, deliverables, and request new add-ons in one click.
            </p>
          </div>
          <div className="p-7 sm:p-8 space-y-3">
            <div className="font-mono text-xs text-cyan-400">03 / FIXED INVESTMENT</div>
            <h3 className="font-display text-xl text-white">Upfront fixed-price sprints</h3>
            <p className="text-slate-400 text-sm leading-relaxed">
              We cap intake at 4 builds a month so every product gets deep architectural focus. You know the exact deliverables, timeline, and INR investment before a single line of code is written.
            </p>
          </div>
        </div>
      </section>

      {/* ================= 4. ENGINEERING DISCIPLINES ================= */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-20 sm:py-24 border-b border-white/[0.08]">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-5 space-y-5 lg:sticky lg:top-24">
            <div className="font-mono text-xs text-cyan-400 uppercase tracking-wider">Full-Stack Execution</div>
            <h2 className="font-display text-3xl sm:text-4xl font-normal text-[#F4F4F0] leading-tight">
              One cohesive stack. Zero broken handoffs.
            </h2>
            <p className="text-slate-400 text-sm sm:text-base leading-relaxed">
              Products stall when UI designers, backend contractors, and AI vendors work in silos. We engineer all three layers under one roof so your interface, ledger, and automation evolve together.
            </p>
            <div className="pt-2">
              <Link
                href="/services"
                className="inline-flex items-center gap-2 font-mono text-xs text-white border border-white/15 px-4 py-2.5 hover:border-cyan-400/60 transition-colors"
              >
                <span>Explore architecture specs</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-7 border border-white/10 divide-y divide-white/10">
            <div className="p-6 sm:p-8 space-y-3 hover:bg-white/[0.02] transition-colors">
              <div className="flex items-center justify-between gap-4">
                <span className="font-mono text-xs text-slate-500">LAYER 01</span>
                <span className="font-mono text-xs text-cyan-400">Next.js 15 · Three.js · Tailwind</span>
              </div>
              <h3 className="font-display text-xl text-white">Interfaces &amp; Design Systems</h3>
              <p className="text-slate-400 text-sm leading-relaxed">
                Fast, tactile web and mobile interfaces engineered with custom design tokens, WCAG 2.2 accessibility, interactive WebGL, and sub-second first paint.
              </p>
            </div>

            <div className="p-6 sm:p-8 space-y-3 hover:bg-white/[0.02] transition-colors">
              <div className="flex items-center justify-between gap-4">
                <span className="font-mono text-xs text-slate-500">LAYER 02</span>
                <span className="font-mono text-xs text-cyan-400">PostgreSQL 17 · RLS · BullMQ · Razorpay</span>
              </div>
              <h3 className="font-display text-xl text-white">Cloud Platforms, Ledgers &amp; APIs</h3>
              <p className="text-slate-400 text-sm leading-relaxed">
                Normalized PostgreSQL schemas, row-level security isolation, double-entry financial ledgers, idempotent payment webhooks, and automated GST invoicing.
              </p>
            </div>

            <div className="p-6 sm:p-8 space-y-3 hover:bg-white/[0.02] transition-colors">
              <div className="flex items-center justify-between gap-4">
                <span className="font-mono text-xs text-slate-500">LAYER 03</span>
                <span className="font-mono text-xs text-cyan-400">RAG · pgvector · YOLOv8 · WhatsApp API</span>
              </div>
              <h3 className="font-display text-xl text-white">Applied Intelligence &amp; Automation</h3>
              <p className="text-slate-400 text-sm leading-relaxed">
                Production LLM workflows, vector search, edge computer vision pipelines, and automated WhatsApp/email operational alerts that remove manual overhead.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ================= 5. SHIPPED PRODUCTION SYSTEMS ================= */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-20 sm:py-24 border-b border-white/[0.08]">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-12">
          <div className="space-y-2">
            <div className="font-mono text-xs text-cyan-400 uppercase tracking-wider">Production Proof</div>
            <h2 className="font-display text-3xl sm:text-4xl font-normal text-[#F4F4F0]">
              Real software handling live users &amp; transactions.
            </h2>
          </div>
          <Link href="/work" className="font-mono text-xs text-slate-300 hover:text-white inline-flex items-center gap-1.5">
            <span>View all case studies</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Droovee */}
          <div className="border border-white/10 bg-[#090C14]/70 p-7 sm:p-8 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between font-mono text-xs">
                <span className="text-slate-400">01 / URBAN MOBILITY</span>
                <span className="text-emerald-400">● LIVE · DROOVEE.COM</span>
              </div>
              <h3 className="font-display text-2xl text-white">
                Droovee — Chauffeur &amp; Fleet Operations Platform
              </h3>
              <p className="text-slate-400 text-sm leading-relaxed">
                End-to-end transportation operating system with dynamic distance pricing, monthly subscription plans, pickup-drop attendance, staff booking controls, and automated email &amp; WhatsApp owner alerts.
              </p>
            </div>
            <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 font-mono text-xs">
              <span className="text-slate-400">&lt; 120ms P95 · PostgreSQL RLS · Next.js</span>
              <a
                href="https://droovee.com"
                target="_blank"
                rel="noopener noreferrer"
                className="text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1"
              >
                <span>Visit droovee.com</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>

          {/* Valueous */}
          <div className="border border-white/10 bg-[#090C14]/70 p-7 sm:p-8 flex flex-col justify-between space-y-6">
            <div className="space-y-4">
              <div className="flex items-center justify-between font-mono text-xs">
                <span className="text-slate-400">02 / MULTI-TENANT MARKETPLACE</span>
                <span className="text-cyan-400">● ACTIVE SPRINT · RENDER</span>
              </div>
              <h3 className="font-display text-2xl text-white">
                Valueous — Booking Engine, Double-Entry Ledger &amp; Creator Commerce
              </h3>
              <p className="text-slate-400 text-sm leading-relaxed">
                Enterprise PostgreSQL 17 + Drizzle architecture featuring 5-minute Redis/BullMQ reservation holds, a 12-state booking machine, append-only double-entry ledger, OTP/TOTP MFA, and single-use QR check-ins.
              </p>
            </div>
            <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3 font-mono text-xs">
              <span className="text-slate-400">PG17 · Redis · BullMQ · OpenAPI v1</span>
              <a
                href="https://valueous.onrender.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="text-cyan-400 hover:text-cyan-300 inline-flex items-center gap-1"
              >
                <span>Open staging</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        </div>
      </section>

      {/* ================= 6. TEAM & LEADERSHIP ================= */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-20 sm:py-24 border-b border-white/[0.08]">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div className="space-y-2">
            <div className="font-mono text-xs text-cyan-400 uppercase tracking-wider">The Studio Team</div>
            <h2 className="font-display text-3xl sm:text-4xl font-normal text-[#F4F4F0]">
              Founder-led engineering, operations, and legal clarity.
            </h2>
          </div>
          <Link href="/about" className="font-mono text-xs text-slate-300 hover:text-white inline-flex items-center gap-1.5">
            <span>Meet the full team</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 border border-white/10 divide-y sm:divide-y-0 sm:divide-x divide-white/10">
          {[
            { init: 'SR', name: 'Smruti Ranjan', role: 'Founder · Systems & AI' },
            { init: 'BW', name: 'Biswash', role: 'Co-founder · Cloud & QA' },
            { init: 'AP', name: 'Arpita', role: 'Co-founder · Design & UI' },
            { init: 'PY', name: 'Piyush', role: 'Ops & Cybersecurity' },
            { init: 'KK', name: 'Kamal Kant Nayak', role: 'Legal Team' },
          ].map((m) => (
            <div key={m.name} className="p-6 space-y-3 bg-[#090C14]/40">
              <div className="font-mono text-xs text-cyan-400">{m.init}</div>
              <div>
                <div className="font-display text-base text-white font-medium">{m.name}</div>
                <div className="font-mono text-[11px] text-slate-400 mt-1">{m.role}</div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ================= 7. FINAL SCOPING CTA ================= */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-20 sm:py-28">
        <div className="border border-white/15 bg-[#090C14] p-8 sm:p-14 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
          <div className="space-y-3 max-w-2xl">
            <div className="font-mono text-xs text-cyan-400 uppercase tracking-wider">Fixed-Price Scoping Cockpit</div>
            <h2 className="font-display text-3xl sm:text-4xl font-normal text-[#F4F4F0]">
              Know your exact build cost and sprint timeline in 60 seconds.
            </h2>
            <p className="text-slate-400 text-sm sm:text-base leading-relaxed">
              Select the modules you need, get an instant architecture estimate, and lock a direct technical review with our founders within 48 hours.
            </p>
          </div>
          <Link
            href="/scoping"
            className="inline-flex items-center justify-center gap-2 bg-[#F4F4F0] text-[#06080D] font-mono font-semibold text-sm px-7 py-4 hover:bg-cyan-300 transition-colors shrink-0"
          >
            <span>Launch Scoping Cockpit</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}
