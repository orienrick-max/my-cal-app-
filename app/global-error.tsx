'use client';

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="min-h-dvh bg-[#F2F2F7] dark:bg-black text-[#1C1C1E] dark:text-white flex items-center justify-center p-6 antialiased">
        <div className="max-w-sm w-full rounded-[24px] bg-white dark:bg-[#1C1C1E] border border-black/10 dark:border-white/10 p-6 text-center space-y-4 shadow-sm">
          <h1 className="text-[20px] font-extrabold tracking-tight">Something went wrong</h1>
          <p className="text-[13.5px] text-[#6E6E73] dark:text-[#98989D]">
            CalRing ran into an unexpected error. Reload to continue right where you left off.
          </p>
          <button
            type="button"
            onClick={() => reset()}
            className="w-full min-h-[46px] rounded-2xl bg-[#1C1C1E] dark:bg-white text-white dark:text-black font-bold text-[14px] cursor-pointer"
          >
            Reload App
          </button>
        </div>
      </body>
    </html>
  );
}
