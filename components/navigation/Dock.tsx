'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ArrowUpRight, Menu, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

const NAV_LINKS = [
  { num: '01', name: 'Services', href: '/services' },
  { num: '02', name: 'Work', href: '/work' },
  { num: '03', name: 'About', href: '/about' },
  { num: '04', name: 'Scoping', href: '/scoping' },
  { num: '05', name: 'Journal', href: '/blog' },
];

export function Dock() {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);
  const drawerRef = useRef<HTMLDivElement>(null);

  const isInternalPortal =
    pathname?.startsWith('/flow-hq') ||
    pathname?.startsWith('/client') ||
    pathname?.startsWith('/admin') ||
    pathname?.startsWith('/dashboard') ||
    pathname?.startsWith('/portal') ||
    pathname?.startsWith('/bloom') ||
    pathname?.startsWith('/s') ||
    pathname?.startsWith('/g');

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (drawerRef.current && !drawerRef.current.contains(event.target as Node)) {
        setMobileOpen(false);
      }
    };
    if (mobileOpen) {
      window.addEventListener('mousedown', handleClickOutside);
    }
    return () => window.removeEventListener('mousedown', handleClickOutside);
  }, [mobileOpen]);

  if (isInternalPortal) {
    return null;
  }

  return (
    <>
      <header className="sticky top-0 z-50 bg-[#06080D]/85 backdrop-blur-xl border-b border-white/[0.08]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          {/* Brand Mark */}
          <Link href="/" className="flex items-center gap-3 shrink-0 group">
            <span className="w-7 h-7 border border-white/20 bg-white/[0.03] flex items-center justify-center font-mono text-[11px] font-semibold text-white group-hover:border-cyan-400/60 transition-colors">
              FL
            </span>
            <span className="font-display font-medium text-sm text-[#F4F4F0] tracking-tight whitespace-nowrap">
              The Flow Labs<span className="text-cyan-400">.</span>
            </span>
          </Link>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-1">
            {NAV_LINKS.map((link) => {
              const isActive =
                link.href === '/'
                  ? pathname === '/'
                  : pathname === link.href || pathname?.startsWith(link.href + '/');

              return (
                <Link
                  key={link.name}
                  href={link.href}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono transition-colors whitespace-nowrap ${
                    isActive
                      ? 'text-white bg-white/[0.08] border border-white/15'
                      : 'text-slate-400 hover:text-white border border-transparent'
                  }`}
                >
                  <span className="text-[10px] text-cyan-400/80">{link.num}</span>
                  <span>{link.name}</span>
                </Link>
              );
            })}
          </nav>

          {/* Right Actions */}
          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              href="/client"
              className="hidden sm:inline-flex items-center px-3 py-1.5 text-xs font-mono text-slate-300 hover:text-white border border-white/10 hover:border-white/25 transition-colors whitespace-nowrap"
            >
              Client Portal
            </Link>
            <Link
              href="/scoping"
              className="inline-flex items-center gap-1.5 bg-[#F4F4F0] text-[#06080D] text-xs font-mono font-semibold px-3.5 sm:px-4 py-2 hover:bg-cyan-300 transition-colors whitespace-nowrap"
            >
              <span>Scope Build</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
            <button
              onClick={() => setMobileOpen(true)}
              className="p-2 border border-white/10 text-slate-300 hover:text-white hover:border-white/25 transition-colors md:hidden"
              aria-controls="mobile-drawer"
              aria-expanded={mobileOpen}
              aria-label="Open menu"
            >
              <Menu className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Mobile Side-Panel Drawer */}
      {mobileOpen && (
        <div
          id="mobile-drawer"
          className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-sm flex justify-end md:hidden"
          aria-modal="true"
          role="dialog"
        >
          <div
            ref={drawerRef}
            className="w-72 max-w-[85vw] h-full bg-[#090C14] border-l border-white/10 p-6 flex flex-col justify-between"
          >
            <div className="space-y-6">
              <div className="flex items-center justify-between pb-4 border-b border-white/10">
                <span className="font-mono text-xs text-white font-medium">Navigation</span>
                <button
                  onClick={() => setMobileOpen(false)}
                  className="p-1.5 border border-white/10 text-slate-400 hover:text-white"
                  aria-label="Close menu"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <nav className="space-y-1 font-mono text-xs">
                {NAV_LINKS.map((link) => {
                  const isActive = pathname === link.href || pathname?.startsWith(link.href + '/');
                  return (
                    <Link
                      key={link.name}
                      href={link.href}
                      onClick={() => setMobileOpen(false)}
                      className={`flex items-center gap-3 px-3 py-3 border-b border-white/5 transition-colors ${
                        isActive ? 'text-white bg-white/[0.06]' : 'text-slate-400 hover:text-white'
                      }`}
                    >
                      <span className="text-[10px] text-cyan-400">{link.num}</span>
                      <span>{link.name}</span>
                    </Link>
                  );
                })}
              </nav>
            </div>

            <div className="space-y-2.5 pt-4 border-t border-white/10 font-mono text-xs">
              <Link
                href="/client"
                onClick={() => setMobileOpen(false)}
                className="w-full inline-flex items-center justify-center border border-white/15 text-slate-200 py-2.5 hover:border-white/30"
              >
                Client Portal
              </Link>
              <Link
                href="/scoping"
                onClick={() => setMobileOpen(false)}
                className="w-full inline-flex items-center justify-center gap-1.5 bg-[#F4F4F0] text-[#06080D] font-semibold py-2.5 hover:bg-cyan-300"
              >
                <span>Scope Your Build</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </Link>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
