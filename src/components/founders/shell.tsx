'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  Building2, FileText, Handshake, History, LayoutDashboard, LogOut, ShieldCheck, Users,
} from 'lucide-react';
import { Mark, Wordmark } from '@/components/site/mark';
import { signOutAction } from '@/lib/founders/auth-actions';
import { cn } from '@/lib/utils';

const nav = [
  { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/leads', label: 'Leads', icon: Users },
  { href: '/documents', label: 'Documents', icon: FileText },
  { href: '/business-data', label: 'Business Data', icon: Building2 },
  { href: '/partnerships', label: 'Partnerships', icon: Handshake },
  { href: '/audit', label: 'Audit Log', icon: History },
  { href: '/security', label: 'Security', icon: ShieldCheck },
];

export function FoundersShell({ name, children }: { name: string; children: React.ReactNode }) {
  const pathname = usePathname();

  const links = nav.map(({ href, label, icon: Icon }) => {
    const active = pathname === href || pathname.startsWith(`${href}/`);
    return (
      <Link
        key={href}
        href={href}
        aria-current={active ? 'page' : undefined}
        className={cn(
          'flex shrink-0 items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium no-underline transition-colors',
          active
            ? 'bg-[var(--lime)]/15 text-[var(--lime-hi)]'
            : 'text-stone-400 hover:bg-white/5 hover:text-stone-100',
        )}
      >
        <Icon className="size-4" />
        {label}
      </Link>
    );
  });

  return (
    <div className="lg:flex">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-white/10 bg-[#121310] p-4 lg:flex">
        <Link href="/dashboard" className="group flex items-center gap-2.5 px-1 py-2 no-underline">
          <Mark className="size-9" />
          <Wordmark className="h-3" />
        </Link>
        <p className="mt-1 px-1 text-[11px] uppercase tracking-widest text-stone-500">Business Control</p>
        <nav className="mt-6 flex flex-1 flex-col gap-1">{links}</nav>
        <div className="border-t border-white/10 pt-3">
          <p className="truncate px-3 text-xs text-stone-400">{name}</p>
          <form action={signOutAction}>
            <button className="mt-1 flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm text-stone-400 hover:bg-white/5 hover:text-stone-100">
              <LogOut className="size-4" /> Sign out
            </button>
          </form>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 border-b border-white/10 bg-[#121310]/95 backdrop-blur lg:hidden">
          <div className="flex items-center justify-between px-4 py-2.5">
            <Link href="/dashboard" className="group flex items-center gap-2 no-underline">
              <Mark className="size-8" />
              <Wordmark className="h-3" />
            </Link>
            <form action={signOutAction}>
              <button aria-label="Sign out" className="rounded-xl p-2.5 text-stone-400 hover:bg-white/5 hover:text-stone-100">
                <LogOut className="size-4" />
              </button>
            </form>
          </div>
          <nav className="flex gap-1 overflow-x-auto px-3 pb-2">{links}</nav>
        </header>
        <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:py-10">{children}</main>
      </div>
    </div>
  );
}

export function PageHeader({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="font-display text-2xl font-bold sm:text-3xl">{title}</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">{description}</p>
      </div>
      {children}
    </div>
  );
}
