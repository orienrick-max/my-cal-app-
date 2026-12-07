import Link from 'next/link';

export default function NotFound() {
  return (
    <main className="min-h-dvh bg-[var(--bg)] text-[var(--text)] flex items-center justify-center p-6">
      <div className="min-card max-w-sm w-full p-6 text-center space-y-4">
        <h1 className="text-[22px] font-extrabold tracking-tight">Page not found</h1>
        <p className="text-[13.5px] text-[var(--text-secondary)]">
          The page you are looking for does not exist.
        </p>
        <Link
          href="/"
          className="inline-flex items-center justify-center w-full min-h-[46px] rounded-2xl bg-[var(--accent)] text-[var(--accent-fg)] font-bold text-[14px]"
        >
          Back to CalRing
        </Link>
      </div>
    </main>
  );
}
