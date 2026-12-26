import { Mark, Wordmark } from '@/components/site/mark';

export default function FoundersAuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden px-4 py-10">
      <div className="pointer-events-none absolute -top-32 left-1/2 size-[520px] -translate-x-1/2 rounded-full bg-[var(--lime)]/10 blur-[140px]" />
      <div className="relative w-full max-w-md">
        <div className="mb-8 flex flex-col items-center gap-3">
          <Mark className="size-16" />
          <Wordmark className="h-4" />
        </div>
        <div className="rounded-3xl border border-white/10 bg-[#171815]/95 p-6 shadow-[0_25px_60px_rgba(0,0,0,0.7)] sm:p-8">
          {children}
        </div>
        <p className="mt-6 text-center text-xs text-stone-500">Authorised Distaura founders only.</p>
      </div>
    </main>
  );
}
