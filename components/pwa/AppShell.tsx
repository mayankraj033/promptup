'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { isStandalone } from '@/lib/pwa-config';
import LaunchScreen from '@/components/ui/LaunchScreen';
import Loading from '@/components/ui/Loading';

interface AppShellProps {
  children: React.ReactNode;
  showLaunchScreen?: boolean;
  launchScreenDuration?: number;
  className?: string;
}

export const AppShell: React.FC<AppShellProps> = ({
  children,
  showLaunchScreen = true,
  launchScreenDuration = 1500,
  className = '',
}) => {
  // Use the same fallback on the server and on the first client render.
  const [standalone, setStandalone] = useState<boolean | null>(null);
  const [launched, setLaunched] = useState(false);
  const showingLaunch = standalone === true && showLaunchScreen && !launched && launchScreenDuration > 0;

  useEffect(() => {
    setStandalone(isStandalone());
  }, []);

  useEffect(() => {
    if (!showingLaunch) return;
    const timer = window.setTimeout(() => setLaunched(true), launchScreenDuration);
    return () => window.clearTimeout(timer);
  }, [showingLaunch, launchScreenDuration]);

  if (standalone === null) return <Loading backgroundClass="bg-zinc-950" />;
  if (showingLaunch) return <LaunchScreen isPWA />;

  return (
    <div className={`app-shell min-h-screen ${standalone ? 'standalone-mode' : 'browser-mode'} ${className}`}>
      {/* App Shell Header - Critical above-the-fold content */}
      <div className="app-shell-header">
        {/* This will be populated by the actual header component */}
      </div>

      {/* Main Content Area */}
      <main className="app-shell-main flex-1">
        <Suspense fallback={<Loading backgroundClass="bg-zinc-950" />}>
          {children}
        </Suspense>
      </main>

      {/* App Shell Footer - Non-critical content */}
      <div className="app-shell-footer">
        {/* This will be populated by the actual footer component */}
      </div>

      {/* PWA-specific styles */}
      <style jsx>{`
        .app-shell {
          display: flex;
          flex-direction: column;
        }
        
        .standalone-mode {
          /* Adjust for standalone PWA mode */
          padding-top: env(safe-area-inset-top);
          padding-bottom: env(safe-area-inset-bottom);
          padding-left: env(safe-area-inset-left);
          padding-right: env(safe-area-inset-right);
        }
        
        .app-shell-main {
          flex: 1;
          display: flex;
          flex-direction: column;
        }
        
        /* Optimize for PWA performance */
        .app-shell * {
          box-sizing: border-box;
        }
        
        /* Prevent overscroll in standalone mode */
        .standalone-mode {
          overscroll-behavior: none;
        }
        
        /* Handle notch and safe areas */
        @supports (padding: max(0px)) {
          .standalone-mode {
            padding-top: max(env(safe-area-inset-top), 0px);
            padding-bottom: max(env(safe-area-inset-bottom), 0px);
            padding-left: max(env(safe-area-inset-left), 0px);
            padding-right: max(env(safe-area-inset-right), 0px);
          }
        }
      `}</style>
    </div>
  );
};

export default AppShell;