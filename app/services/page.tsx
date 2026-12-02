import Link from 'next/link';
import { ArrowRight } from 'lucide-react';

export const metadata = {
  title: 'Services — Product Interfaces, Cloud Systems & Applied AI | The Flow Labs',
  description:
    'Three core engineering disciplines built in-house: Product Interfaces, Cloud Platforms & Ledgers, and Applied AI & Automation. Fixed-price sprint delivery.',
  alternates: {
    canonical: '/services',
  },
};

export default function ServicesPage() {
  return (
    <div className="bg-[#06080D]">
      {/* ================= HEADER ================= */}
      <section className="border-b border-white/[0.08] bg-grid-architectural">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-20 sm:pt-28 pb-16 sm:pb-20 space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 border border-white/15 bg-[#090C14] font-mono text-[11px] uppercase tracking-wider text-cyan-400">
            Engineering Disciplines
          </div>
          <h1 className="font-display text-4xl sm:text-6xl font-normal text-[#F4F4F0] tracking-tight leading-[1.05] max-w-4xl">
            Three engineering disciplines, built end to end by one in-house team.
          </h1>
          <p className="text-slate-400 text-base sm:text-lg leading-relaxed max-w-2xl">
            Every interface, database schema, payment ledger, and AI workflow is scoped with fixed pricing and written directly by our studio engineers — zero subcontracting.
          </p>
        </div>
      </section>

      {/* ================= LAYER 01: INTERFACES ================= */}
      <section id="frontend" className="max-w-7xl mx-auto px-4 sm:px-6 py-20 border-b border-white/[0.08]">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-5 space-y-4">
            <div className="font-mono text-xs text-cyan-400">LAYER 01 // INTERFACES</div>
            <h2 className="font-display text-3xl sm:text-4xl font-normal text-[#F4F4F0]">
              Product Interfaces &amp; Design Systems
            </h2>
            <p className="text-slate-400 text-sm sm:text-base leading-relaxed">
              We build bespoke web and mobile applications that feel immediate, physical, and trustworthy. No bloated template themes or sluggish layout shifts.
            </p>
            <div className="pt-3 border-t border-white/10 font-mono text-xs space-y-1.5 text-slate-400">
              <div>Sprint Cycle: <span className="text-white">2–3 Weeks</span></div>
              <div>Stack: <span className="text-white">Next.js 15 · React 19 · Three.js · Tailwind</span></div>
              <div>Deliverable: <span className="text-white">Production responsive codebase + tokens</span></div>
            </div>
          </div>

          <div className="lg:col-span-7 border border-white/10 divide-y divide-white/10 bg-[#090C14]/60">
            <div className="p-6 space-y-1.5">
              <h3 className="font-display text-lg text-white">Interactive WebGL &amp; Spatial Motion</h3>
              <p className="text-slate-400 text-sm leading-relaxed">
                GPU-accelerated 3D canvases and crisp micro-interactions running smoothly without blocking main-thread responsiveness.
              </p>
            </div>
            <div className="p-6 space-y-1.5">
              <h3 className="font-display text-lg text-white">Scalable Design Token Systems</h3>
              <p className="text-slate-400 text-sm leading-relaxed">
                Strict typography, contrast, and spacing hierarchies engineered so new features ship fast without visual drift.
              </p>
            </div>
            <div className="p-6 grid grid-cols-3 gap-4 font-mono text-xs">
              <div>
                <div className="text-slate-500 text-[10px]">FCP BUDGET</div>
                <div className="text-emerald-400 font-semibold mt-1">&lt; 0.6s</div>
              </div>
              <div>
                <div className="text-slate-500 text-[10px]">INP LATENCY</div>
                <div className="text-emerald-400 font-semibold mt-1">&lt; 40ms</div>
              </div>
              <div>
                <div className="text-slate-500 text-[10px]">LAYOUT SHIFT</div>
                <div className="text-emerald-400 font-semibold mt-1">0.000 CLS</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ================= LAYER 02: CLOUD & LEDGERS ================= */}
      <section id="backend" className="max-w-7xl mx-auto px-4 sm:px-6 py-20 border-b border-white/[0.08]">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-5 space-y-4">
            <div className="font-mono text-xs text-cyan-400">LAYER 02 // CLOUD &amp; LEDGERS</div>
            <h2 className="font-display text-3xl sm:text-4xl font-normal text-[#F4F4F0]">
              Cloud Platforms, Schemas &amp; Financial Engines
            </h2>
            <p className="text-slate-400 text-sm sm:text-base leading-relaxed">
              Backends engineered for multi-tenant isolation, zero race conditions on bookings/inventory, and auditable double-entry money movement.
            </p>
            <div className="pt-3 border-t border-white/10 font-mono text-xs space-y-1.5 text-slate-400">
              <div>Sprint Cycle: <span className="text-white">3–4 Weeks</span></div>
              <div>Stack: <span className="text-white">PostgreSQL 17 · Drizzle · Supabase RLS · BullMQ</span></div>
              <div>Payments: <span className="text-white">Razorpay · UPI · Cashfree · GST Invoicing</span></div>
            </div>
          </div>

          <div className="lg:col-span-7 border border-white/10 divide-y divide-white/10 bg-[#090C14]/60">
            <div className="p-6 space-y-1.5">
              <h3 className="font-display text-lg text-white">Database-Enforced Security (RLS &amp; RBAC)</h3>
              <p className="text-slate-400 text-sm leading-relaxed">
                Multi-tenant boundaries enforced at the PostgreSQL engine level, paired with OTP, TOTP MFA, and role-based access control.
              </p>
            </div>
            <div className="p-6 space-y-1.5">
              <h3 className="font-display text-lg text-white">Double-Entry Ledgers &amp; Idempotent Webhooks</h3>
              <p className="text-slate-400 text-sm leading-relaxed">
                Append-only financial tables, automated commission splits, refund reversals, and signed payment webhook verification.
              </p>
            </div>
            <div className="p-6 space-y-1.5">
              <h3 className="font-display text-lg text-white">Redis Queues &amp; Background Workers</h3>
              <p className="text-slate-400 text-sm leading-relaxed">
                BullMQ workers for 5-minute reservation hold expirations, scheduled jobs, and reliable async notifications.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ================= LAYER 03: APPLIED AI ================= */}
      <section id="ai" className="max-w-7xl mx-auto px-4 sm:px-6 py-20 border-b border-white/[0.08]">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
          <div className="lg:col-span-5 space-y-4">
            <div className="font-mono text-xs text-cyan-400">LAYER 03 // APPLIED INTELLIGENCE</div>
            <h2 className="font-display text-3xl sm:text-4xl font-normal text-[#F4F4F0]">
              Applied AI, RAG &amp; Operational Automation
            </h2>
            <p className="text-slate-400 text-sm sm:text-base leading-relaxed">
              Practical AI systems tied directly into your business data — never bolted-on chatbots that hallucinate or break workflows.
            </p>
            <div className="pt-3 border-t border-white/10 font-mono text-xs space-y-1.5 text-slate-400">
              <div>Stack: <span className="text-white">pgvector · LLM Pipelines · YOLOv8 · WhatsApp Cloud</span></div>
              <div>Guardrails: <span className="text-white">Strict schema validation &amp; human handoff</span></div>
            </div>
          </div>

          <div className="lg:col-span-7 border border-white/10 divide-y divide-white/10 bg-[#090C14]/60">
            <div className="p-6 space-y-1.5">
              <h3 className="font-display text-lg text-white">Contextual RAG &amp; Document Intelligence</h3>
              <p className="text-slate-400 text-sm leading-relaxed">
                Vector indexing in PostgreSQL (`pgvector`) with citation-backed answers and tenant-isolated retrieval.
              </p>
            </div>
            <div className="p-6 space-y-1.5">
              <h3 className="font-display text-lg text-white">Edge Computer Vision</h3>
              <p className="text-slate-400 text-sm leading-relaxed">
                Real-time ONNX/YOLOv8 inference pipelines streaming detections and alerts with low-latency webhooks.
              </p>
            </div>
            <div className="p-6 space-y-1.5">
              <h3 className="font-display text-lg text-white">WhatsApp &amp; Transactional Automation</h3>
              <p className="text-slate-400 text-sm leading-relaxed">
                Automated booking alerts, invoice dispatch, and SLA escalation over WhatsApp, email, and push notifications.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ================= CTA ================= */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-20">
        <div className="border border-white/15 bg-[#090C14] p-8 sm:p-12 flex flex-col sm:flex-row sm:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="font-mono text-xs text-cyan-400 uppercase">Ready to build?</div>
            <h2 className="font-display text-2xl sm:text-3xl text-white">
              Configure your modules and get a fixed-price quote.
            </h2>
          </div>
          <Link
            href="/scoping"
            className="inline-flex items-center gap-2 bg-[#F4F4F0] text-[#06080D] font-mono font-semibold text-xs sm:text-sm px-6 py-3.5 hover:bg-cyan-300 transition-colors shrink-0 w-fit"
          >
            <span>Open Scoping Cockpit</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </section>
    </div>
  );
}
