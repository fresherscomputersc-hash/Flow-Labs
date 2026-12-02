import Link from 'next/link';
import { ArrowRight, ArrowUpRight } from 'lucide-react';

export const metadata = {
  title: 'Work — Production Deployments & Case Studies | The Flow Labs',
  description:
    'Live production platforms, multi-tenant booking engines, and computer vision pipelines engineered in-house by The Flow Labs.',
  alternates: {
    canonical: '/work',
  },
};

export default function WorkPage() {
  return (
    <div className="bg-[#06080D]">
      {/* ================= HEADER ================= */}
      <section className="border-b border-white/[0.08] bg-grid-architectural">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-20 sm:pt-28 pb-16 sm:pb-20 space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 border border-white/15 bg-[#090C14] font-mono text-[11px] uppercase tracking-wider text-emerald-400">
            ● Production Showroom
          </div>
          <h1 className="font-display text-4xl sm:text-6xl font-normal text-[#F4F4F0] tracking-tight leading-[1.05] max-w-4xl">
            Shipped software operating in live production environments.
          </h1>
          <p className="text-slate-400 text-base sm:text-lg leading-relaxed max-w-2xl">
            We do not showcase speculative mockups. Every system below was architected and shipped in-house to handle real users, real payments, or live edge telemetry.
          </p>
        </div>
      </section>

      {/* ================= CASE STUDY 01: DROOVEE ================= */}
      <section id="droovee" className="max-w-7xl mx-auto px-4 sm:px-6 py-20 border-b border-white/[0.08]">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b border-white/10">
          <div>
            <div className="font-mono text-xs text-cyan-400 mb-2">01 // URBAN MOBILITY PLATFORM</div>
            <h2 className="font-display text-3xl sm:text-4xl font-normal text-[#F4F4F0]">
              Droovee — Chauffeur &amp; Fleet Operations
            </h2>
          </div>
          <a
            href="https://droovee.com"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 border border-emerald-500/30 bg-emerald-500/10 text-emerald-400 px-3.5 py-1.5 font-mono text-xs hover:bg-emerald-500/20 transition-colors w-fit"
          >
            <span>● Live at droovee.com</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </a>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 pt-8 items-start">
          <div className="lg:col-span-7 space-y-6">
            <p className="text-slate-300 text-base leading-relaxed">
              Droovee replaced manual phone dispatching with an end-to-end digital mobility platform: dynamic distance pricing, monthly chauffeur subscription plans, pickup-drop attendance tracking, staff booking controls, and automated owner email &amp; WhatsApp alerts.
            </p>
            <div className="border border-white/10 divide-y divide-white/10 bg-[#090C14]/60">
              <div className="p-5 space-y-1">
                <h3 className="font-medium text-white text-sm">Dynamic Pricing &amp; Monthly Plans</h3>
                <p className="text-slate-400 text-xs sm:text-sm leading-relaxed">
                  Point-to-point distance calculation with transparent upfront pricing, monthly plans, and pickup-drop attendance logs.
                </p>
              </div>
              <div className="p-5 space-y-1">
                <h3 className="font-medium text-white text-sm">Staff Controls &amp; Instant Alerts</h3>
                <p className="text-slate-400 text-xs sm:text-sm leading-relaxed">
                  Role-isolated booking archive, newest-first dispatch queue, and automated email + WhatsApp notifications on every new booking.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 border border-white/10 bg-[#090C14] p-6 font-mono text-xs space-y-3">
            <div className="text-slate-400 pb-2 border-b border-white/10 uppercase tracking-wider text-[11px]">Production Benchmarks</div>
            <div className="flex justify-between py-1.5 border-b border-white/5">
              <span className="text-slate-400">API Latency (P95)</span>
              <span className="text-emerald-400 font-semibold">&lt; 120ms</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-white/5">
              <span className="text-slate-400">Database</span>
              <span className="text-white">PostgreSQL + RLS</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-white/5">
              <span className="text-slate-400">Notifications</span>
              <span className="text-white">Email + WhatsApp</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-slate-400">Status</span>
              <span className="text-emerald-400">100% Shipped</span>
            </div>
          </div>
        </div>
      </section>

      {/* ================= CASE STUDY 02: VALEOUS ================= */}
      <section id="valeous" className="max-w-7xl mx-auto px-4 sm:px-6 py-20 border-b border-white/[0.08]">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b border-white/10">
          <div>
            <div className="font-mono text-xs text-cyan-400 mb-2">02 // MULTI-TENANT MARKETPLACE &amp; LEDGER</div>
            <h2 className="font-display text-3xl sm:text-4xl font-normal text-[#F4F4F0]">
              Valueous — Booking Engine &amp; Creator Commerce
            </h2>
          </div>
          <a
            href="https://valueous.onrender.com/"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 border border-cyan-500/30 bg-cyan-500/10 text-cyan-400 px-3.5 py-1.5 font-mono text-xs hover:bg-cyan-500/20 transition-colors w-fit"
          >
            <span>● Staging on Render</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </a>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 pt-8 items-start">
          <div className="lg:col-span-7 space-y-6">
            <p className="text-slate-300 text-base leading-relaxed">
              A high-integrity marketplace platform built on PostgreSQL 17, Drizzle ORM, Redis, and BullMQ. Engineered with strict concurrency guarantees, double-entry accounting, and multi-org RBAC.
            </p>
            <div className="border border-white/10 divide-y divide-white/10 bg-[#090C14]/60">
              <div className="p-5 space-y-1">
                <h3 className="font-medium text-white text-sm">5-Min Reservation Hold &amp; 12-State Booking Engine</h3>
                <p className="text-slate-400 text-xs sm:text-sm leading-relaxed">
                  Atomic capacity checks prevent double-booking races; BullMQ workers expire unpaid holds automatically at TTL=300s.
                </p>
              </div>
              <div className="p-5 space-y-1">
                <h3 className="font-medium text-white text-sm">Append-Only Double-Entry Ledger &amp; QR Check-In</h3>
                <p className="text-slate-400 text-xs sm:text-sm leading-relaxed">
                  DB triggers enforce Sum(Debits) = Sum(Credits) and deny UPDATE/DELETE on ledger rows, paired with signed single-use QR passes.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-5 border border-white/10 bg-[#090C14] p-6 font-mono text-xs space-y-3">
            <div className="text-slate-400 pb-2 border-b border-white/10 uppercase tracking-wider text-[11px]">Architecture Specs</div>
            <div className="flex justify-between py-1.5 border-b border-white/5">
              <span className="text-slate-400">Database</span>
              <span className="text-white">PostgreSQL 17 + Drizzle</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-white/5">
              <span className="text-slate-400">Workers &amp; Cache</span>
              <span className="text-white">Redis + BullMQ</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-white/5">
              <span className="text-slate-400">Auth &amp; Security</span>
              <span className="text-white">Phone OTP + TOTP MFA + RBAC</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-slate-400">API Contract</span>
              <span className="text-cyan-400">OpenAPI v1</span>
            </div>
          </div>
        </div>
      </section>

      {/* ================= CASE STUDY 03: DRISHTI ================= */}
      <section id="drishti" className="max-w-7xl mx-auto px-4 sm:px-6 py-20 border-b border-white/[0.08]">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-8 border-b border-white/10">
          <div>
            <div className="font-mono text-xs text-cyan-400 mb-2">03 // COMPUTER VISION &amp; EDGE AI</div>
            <h2 className="font-display text-3xl sm:text-4xl font-normal text-[#F4F4F0]">
              Drishti — Real-Time Edge Vision Pipeline
            </h2>
          </div>
          <span className="font-mono text-xs text-slate-300 border border-white/15 px-3 py-1.5 w-fit">
            30 FPS Edge Inference
          </span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 pt-8 items-start">
          <div className="lg:col-span-7 space-y-4">
            <p className="text-slate-300 text-base leading-relaxed">
              An edge-deployed computer vision system running quantized YOLOv8 ONNX models directly on local nodes with WebRTC stream monitoring and instant webhook alerting — zero expensive cloud GPU streaming fees.
            </p>
          </div>
          <div className="lg:col-span-5 border border-white/10 bg-[#090C14] p-6 font-mono text-xs space-y-3">
            <div className="flex justify-between py-1.5 border-b border-white/5">
              <span className="text-slate-400">Model Runtime</span>
              <span className="text-white">YOLOv8 + ONNX</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-white/5">
              <span className="text-slate-400">Throughput</span>
              <span className="text-emerald-400">30 FPS Local</span>
            </div>
            <div className="flex justify-between py-1.5">
              <span className="text-slate-400">Transport</span>
              <span className="text-white">WebRTC + Alert Webhooks</span>
            </div>
          </div>
        </div>
      </section>

      {/* ================= CTA ================= */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-20">
        <div className="border border-white/15 bg-[#090C14] p-8 sm:p-12 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="font-mono text-xs text-cyan-400 uppercase">Your Build Next</div>
            <h2 className="font-display text-2xl sm:text-3xl text-white">
              Ship your product with the same engineering rigor.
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
