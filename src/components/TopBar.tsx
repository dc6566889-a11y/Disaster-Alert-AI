import React from 'react';
import { LogOut, Youtube } from 'lucide-react';
import { GoogleSignInButton } from './GoogleSignInButton';

interface TopBarProps {
  onOpenEmergencyModal: () => void;
  onOpenProtocolsModal: () => void;
  youtubeConnected: boolean;
  accountLabel: string | null;
  isSigningIn: boolean;
  onGoogleSignIn: () => void;
  onGoogleSignOut: () => void;
}

export function TopBar({
  onOpenEmergencyModal,
  onOpenProtocolsModal,
  youtubeConnected,
  accountLabel,
  isSigningIn,
  onGoogleSignIn,
  onGoogleSignOut,
}: TopBarProps) {
  return (
    <header className="border-b border-cyan-400/20 bg-[#040B18]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-4 py-4 sm:px-6 lg:px-8">
        <a
          href="#assistant"
          className="flex shrink-0 items-baseline gap-2.5 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-400"
        >
          <span className="font-display text-lg font-bold tracking-wider text-cyan-300">
            Iconic AI
          </span>
          <span className="hidden text-xs font-medium text-slate-400 sm:inline">
            by Akarshit Dixit
          </span>
        </a>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-6 text-sm font-medium text-slate-300 md:flex"
        >
          <a
            href="#weather"
            className="shrink-0 whitespace-nowrap transition-colors hover:text-cyan-300 hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-400"
          >
            Weather
          </a>
          <a
            href="#assistant"
            className="shrink-0 whitespace-nowrap transition-colors hover:text-cyan-300 hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-400"
          >
            Assistant
          </a>
          <button
            type="button"
            onClick={onOpenProtocolsModal}
            className="shrink-0 cursor-pointer whitespace-nowrap transition-colors hover:text-cyan-300 hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-400"
          >
            Protocols
          </button>
          <a
            href="#helplines"
            className="shrink-0 whitespace-nowrap transition-colors hover:text-cyan-300 hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-400"
          >
            Helplines
          </a>
          <a
            href="#data-notice"
            className="shrink-0 whitespace-nowrap transition-colors hover:text-cyan-300 hover:underline hover:underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-400"
          >
            Data Notice
          </a>
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          {youtubeConnected ? (
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/30 bg-cyan-950/35 px-2 py-1.5 text-xs text-cyan-100 sm:px-2.5">
              <Youtube className="h-3.5 w-3.5 shrink-0 text-red-400" aria-hidden="true" />
              <span className="hidden max-w-[140px] truncate font-medium sm:inline">
                {accountLabel || 'YouTube Connected'}
              </span>
              <span className="font-medium sm:hidden">YT On</span>
              <button
                type="button"
                onClick={onGoogleSignOut}
                title="Disconnect Google / YouTube account"
                aria-label="Sign out of Google account"
                className="ml-0.5 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded text-slate-300 transition-colors hover:bg-cyan-900/50 hover:text-white"
              >
                <LogOut className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <GoogleSignInButton
              onClick={onGoogleSignIn}
              disabled={isSigningIn}
              label={isSigningIn ? 'Connecting...' : 'Sign in with Google'}
              mobileLabel={isSigningIn ? '...' : 'Connect YT'}
              compact
            />
          )}

          <button
            type="button"
            onClick={onOpenEmergencyModal}
            className="min-h-[38px] shrink-0 cursor-pointer whitespace-nowrap rounded-lg bg-cyan-400 px-3.5 py-1.5 text-sm font-bold text-slate-950 shadow-[0_0_18px_rgba(34,211,238,0.28)] transition-all duration-150 hover:bg-cyan-300 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-cyan-300"
          >
            Helpline 112
          </button>
        </div>
      </div>
    </header>
  );
}
