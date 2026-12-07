'use client';

import React from 'react';
import { motion } from 'motion/react';
import {
  AlertCircle,
  Camera,
  Cloud,
  Flame,
  Loader2,
  LogIn,
  Moon,
  RotateCcw,
  Sun,
} from 'lucide-react';
import PWAInstallButton from './PWAInstallButton';

interface AuthGateProps {
  darkMode: boolean;
  signingIn: boolean;
  authError: string | null;
  onToggleTheme: () => void;
  onSignInWithGoogle: () => void;
}

export function AuthGate({
  darkMode,
  signingIn,
  authError,
  onToggleTheme,
  onSignInWithGoogle,
}: AuthGateProps) {
  return (
    <div className="min-h-dvh bg-[var(--bg)] text-[var(--text)] flex flex-col justify-between px-5 py-6 sm:px-8">
      {/* Top Minimal Header */}
      <header className="w-full max-w-5xl mx-auto flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <span className="w-9 h-9 rounded-full bg-[var(--accent)] text-[var(--accent-fg)] flex items-center justify-center">
            <Flame className="w-4 h-4 fill-current" />
          </span>
          <span className="text-[17px] font-extrabold tracking-tight whitespace-nowrap">
            CalRing
          </span>
        </div>

        <div className="flex items-center gap-2">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={darkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
            className="apple-glass-btn w-[42px] h-[42px] rounded-full flex items-center justify-center cursor-pointer"
          >
            {darkMode ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
          </button>
        </div>
      </header>

      {/* Center Minimalist Card */}
      <main className="w-full max-w-md mx-auto my-auto py-8">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="min-card p-6 sm:p-8 space-y-6"
        >
          <div className="space-y-2.5">
            <h1 className="text-[30px] sm:text-[34px] font-extrabold tracking-tight leading-[1.12] [text-wrap:balance]">
              Start fresh from Day 1.
            </h1>
            <p className="text-[14.5px] leading-relaxed text-[var(--text-secondary)]">
              Sign in with Google to set up your personal calorie and weight targets, scan meals
              instantly, and save every day automatically in the cloud.
            </p>
          </div>

          {/* 3 Clean Feature Rows (Zero pill clutter) */}
          <div className="space-y-3 pt-1">
            <div className="min-subcard px-4 py-3 flex items-center gap-3.5">
              <span className="w-9 h-9 rounded-full bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center shrink-0">
                <Camera className="w-4 h-4 text-[var(--text)]" />
              </span>
              <div className="min-w-0">
                <p className="text-[13.5px] font-bold leading-snug">Live camera food scanner</p>
                <p className="text-[12px] text-[var(--text-secondary)]">
                  Instant calories, macros, and ingredient breakdown
                </p>
              </div>
            </div>

            <div className="min-subcard px-4 py-3 flex items-center gap-3.5">
              <span className="w-9 h-9 rounded-full bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center shrink-0">
                <Flame className="w-4 h-4 text-[var(--flame-strong)] fill-[var(--flame)]" />
              </span>
              <div className="min-w-0">
                <p className="text-[13.5px] font-bold leading-snug">Real Day-1 fire streak</p>
                <p className="text-[12px] text-[var(--text-secondary)]">
                  Starts at 0 and builds up with every consistent day
                </p>
              </div>
            </div>

            <div className="min-subcard px-4 py-3 flex items-center gap-3.5">
              <span className="w-9 h-9 rounded-full bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center shrink-0">
                <Cloud className="w-4 h-4 text-[var(--text)]" />
              </span>
              <div className="min-w-0">
                <p className="text-[13.5px] font-bold leading-snug">Automatic cloud backup</p>
                <p className="text-[12px] text-[var(--text-secondary)]">
                  Your meals, weigh-ins, and monthly reports stay synced
                </p>
              </div>
            </div>
          </div>

          {/* Error Feedback */}
          {authError && (
            <div
              role="alert"
              className="rounded-2xl border border-[var(--danger)]/35 bg-[var(--danger)]/10 px-4 py-3 flex items-start gap-2.5 text-[12.5px] text-[var(--danger)] font-medium"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          {/* Primary Google Sign-In CTA */}
          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              disabled={signingIn}
              onClick={onSignInWithGoogle}
              className="w-full min-h-[52px] px-5 rounded-2xl bg-[var(--accent)] text-[var(--accent-fg)] font-bold text-[15px] flex items-center justify-center gap-2.5 active:scale-[0.98] transition-transform disabled:opacity-65 cursor-pointer shadow-sm"
            >
              {signingIn ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Signing in...</span>
                </>
              ) : (
                <>
                  <LogIn className="w-4 h-4" />
                  <span>Continue with Google</span>
                </>
              )}
            </button>
            <p className="text-[11.5px] text-center text-[var(--text-tertiary)]">
              Private account · Your data is visible only to you
            </p>
          </div>
        </motion.div>
      </main>

      <footer className="w-full max-w-5xl mx-auto text-center text-[11.5px] text-[var(--text-tertiary)]">
        Personal calorie &amp; weight tracker
      </footer>
    </div>
  );
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'Something went wrong syncing your data.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh bg-[var(--bg)] text-[var(--text)] flex items-center justify-center p-5">
          <div className="min-card max-w-md w-full p-6 space-y-4 text-center">
            <div className="w-12 h-12 rounded-full bg-[var(--surface-2)] flex items-center justify-center mx-auto">
              <AlertCircle className="w-6 h-6 text-[var(--danger)]" />
            </div>
            <div className="space-y-1">
              <h2 className="text-[19px] font-extrabold">Unable to load tracker</h2>
              <p className="text-[13px] text-[var(--text-secondary)]">
                Please check your internet connection or try reloading your session.
              </p>
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[46px] rounded-2xl bg-[var(--accent)] text-[var(--accent-fg)] font-bold text-[14px] flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              Reload App
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
