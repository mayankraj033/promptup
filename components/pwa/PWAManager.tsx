'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StandaloneProvider, useStandalone } from './StandaloneDetector';
import InstallPrompt from './InstallPrompt';
import InstallBanner from './InstallBanner';
import PWALaunchScreen from './PWALaunchScreen';
import { ServiceWorkerUpdate } from './ServiceWorkerUpdate';
import PWAErrorBoundary from './PWAErrorBoundary';
import { watchInstallOffer } from '@/lib/hooks/useInstallOffer';
import { injectPWAStyles } from '@/lib/pwa-styles';
import { isPWAEnabled } from '@/lib/pwa-config';

interface PWAManagerProps {
  children: React.ReactNode;
  showInstallPrompt?: boolean;
  showInstallBanner?: boolean;
  showLaunchScreen?: boolean;
  launchScreenDuration?: number;
  installPromptDelay?: number;
  bannerVariant?: 'top' | 'bottom';
}

function useDelay(enabled: boolean, delay: number) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(false);
    if (!enabled) return;
    const timer = window.setTimeout(() => setReady(true), delay);
    return () => window.clearTimeout(timer);
  }, [enabled, delay]);
  return enabled && ready;
}

function PWAControls({
  showInstallPrompt = true,
  showInstallBanner = true,
  showLaunchScreen = true,
  launchScreenDuration = 2000,
  installPromptDelay = 5000,
  bannerVariant = 'top',
}: Omit<PWAManagerProps, 'children'>) {
  const { isLoading, isStandalone } = useStandalone();
  const [launched, setLaunched] = useState(false);
  const [dismissed, setDismissed] = useState(false);
  const installed = useRef(false);
  const allowInstall = !dismissed && !isStandalone;
  const banner = useDelay(!isLoading && allowInstall && showInstallBanner, 1000);
  const prompt = useDelay(!isLoading && allowInstall && showInstallPrompt, installPromptDelay);

  useEffect(() => {
    injectPWAStyles();
  }, []);

  useEffect(() => {
    if (!allowInstall || !(showInstallPrompt || showInstallBanner)) return;
    return watchInstallOffer(() => {});
  }, [allowInstall, showInstallPrompt, showInstallBanner]);

  const dismiss = useCallback(() => setDismissed(true), []);
  const complete = useCallback(() => setLaunched(true), []);
  const handleInstall = useCallback(() => {
    if (installed.current) return;
    installed.current = true;
    dismiss();
    const analytics = window as Window & { gtag?: (...args: unknown[]) => void };
    analytics.gtag?.('event', 'pwa_install_success', {
      event_category: 'PWA',
      event_label: 'user_initiated',
    });
  }, [dismiss]);

  return (
    <>
      {!isLoading && isStandalone && showLaunchScreen && !launched && (
        <PWAErrorBoundary>
          <PWALaunchScreen duration={launchScreenDuration} onComplete={complete} />
        </PWAErrorBoundary>
      )}
      {banner && (
        <PWAErrorBoundary>
          <InstallBanner variant={bannerVariant} onInstall={handleInstall} onDismiss={dismiss} />
        </PWAErrorBoundary>
      )}
      {prompt && (
        <PWAErrorBoundary>
          <InstallPrompt onInstall={handleInstall} onDismiss={dismiss} />
        </PWAErrorBoundary>
      )}
      <PWAErrorBoundary>
        <ServiceWorkerUpdate />
      </PWAErrorBoundary>
    </>
  );
}

export function PWAManager({ children, ...settings }: PWAManagerProps) {
  if (!isPWAEnabled()) return <>{children}</>;

  // Keep the application in a stable tree while overlays mount, fail or disappear.
  return (
    <StandaloneProvider>
      {children}
      <PWAErrorBoundary>
        <PWAControls {...settings} />
      </PWAErrorBoundary>
    </StandaloneProvider>
  );
}

export default PWAManager;
