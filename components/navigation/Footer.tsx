'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

export function Footer() {
  const [time, setTime] = useState<string>('--:--:--');
  const pathname = usePathname();

  useEffect(() => {
    function updateClock() {
      const now = new Date();
      const utc = now.getTime() + now.getTimezoneOffset() * 60000;
      const istTime = new Date(utc + 3600000 * 5.5);
      const hours = String(istTime.getHours()).padStart(2, '0');
      const mins = String(istTime.getMinutes()).padStart(2, '0');
      const secs = String(istTime.getSeconds()).padStart(2, '0');
      setTime(`${hours}:${mins}:${secs}`);
    }
    updateClock();
    const interval = setInterval(updateClock, 1000);
    return () => clearInterval(interval);
  }, []);

  const isInternalPortal =
    pathname?.startsWith('/flow-hq') ||
    pathname?.startsWith('/client') ||
    pathname?.startsWith('/admin') ||
    pathname?.startsWith('/dashboard') ||
    pathname?.startsWith('/portal') ||
    pathname?.startsWith('/bloom') ||
    pathname?.startsWith('/s') ||
    pathname?.startsWith('/g');

  if (isInternalPortal) {
    return null;
  }

  return (
    <footer className="border-t border-white/10 bg-[#06080D] relative z-10 text-sm text-slate-400">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-14 grid grid-cols-1 md:grid-cols-12 gap-10">
        {/* Brand Info */}
        <div className="md:col-span-5 space-y-4">
          <div className="font-display font-medium text-lg text-[#F4F4F0]">
            The Flow Labs<span className="text-cyan-400">.</span>
          </div>
          <p className="text-slate-400 text-xs leading-relaxed max-w-sm">
            A founder-led product engineering studio in Bhubaneswar. We design, architect, and ship production web platforms, mobile apps, and applied AI systems — 100% in-house, capped at 4 builds a month.
          </p>
          <div className="inline-flex items-center gap-2 border border-white/10 bg-white/[0.02] px-3 py-1.5 text-xs font-mono text-slate-300">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400"></span>
            <span>Studio IST: <strong className="text-white">{time}</strong></span>
          </div>
        </div>

        {/* Architecture */}
        <div className="md:col-span-2 space-y-3">
          <div className="font-mono text-[11px] uppercase tracking-wider text-slate-500">Capabilities</div>
          <ul className="space-y-2 text-xs">
            <li><Link href="/services#frontend" className="hover:text-white transition-colors">Product Interfaces</Link></li>
            <li><Link href="/services#backend" className="hover:text-white transition-colors">Cloud &amp; Ledgers</Link></li>
            <li><Link href="/services#ai" className="hover:text-white transition-colors">Applied AI</Link></li>
            <li><Link href="/work#droovee" className="hover:text-white transition-colors">Droovee Case Study</Link></li>
            <li><Link href="/work#valeous" className="hover:text-white transition-colors">Valueous Platform</Link></li>
          </ul>
        </div>

        {/* Studio */}
        <div className="md:col-span-3 space-y-3">
          <div className="font-mono text-[11px] uppercase tracking-wider text-slate-500">Portals &amp; Studio</div>
          <ul className="space-y-2 text-xs">
            <li><Link href="/scoping" className="hover:text-white transition-colors">Fixed-Price Scoping Cockpit</Link></li>
            <li><Link href="/client" className="hover:text-white transition-colors">Client Telemetry Portal</Link></li>
            <li><Link href="/flow-hq" className="hover:text-white transition-colors">Flow HQ Studio OS</Link></li>
            <li><Link href="/about" className="hover:text-white transition-colors">Leadership &amp; Team</Link></li>
            <li><Link href="/bhubaneswar" className="hover:text-white transition-colors">Bhubaneswar Studio</Link></li>
          </ul>
        </div>

        {/* Legal & Journal */}
        <div className="md:col-span-2 space-y-3">
          <div className="font-mono text-[11px] uppercase tracking-wider text-slate-500">Resources</div>
          <ul className="space-y-2 text-xs">
            <li><Link href="/blog" className="hover:text-white transition-colors">Engineering Journal</Link></li>
            <li><Link href="/privacy-policy" className="hover:text-white transition-colors">Privacy Policy</Link></li>
            <li><Link href="/terms" className="hover:text-white transition-colors">Terms of Service</Link></li>
            <li><a href="https://github.com/fresherscomputersc-hash/Flow-Labs" target="_blank" rel="noopener noreferrer" className="hover:text-white transition-colors">GitHub</a></li>
          </ul>
        </div>
      </div>

      <div className="border-t border-white/[0.06] py-5 px-4 sm:px-6 max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-mono text-slate-500">
        <div>&copy; {new Date().getFullYear()} The Flow Labs. Infocity, Bhubaneswar, India.</div>
        <div className="flex items-center gap-4">
          <span>Fixed-Scope Sprints</span>
          <span className="text-emerald-400">● Accepting 2 Builds</span>
        </div>
      </div>
    </footer>
  );
}
