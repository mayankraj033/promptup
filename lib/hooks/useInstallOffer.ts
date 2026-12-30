'use client';

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { isStandalone } from '@/lib/pwa-config';

interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

type InstallWindow = Window & {
  deferredPrompt?: InstallEvent | null;
  gtag?: (command: string, event: string, data: Record<string, string>) => void;
};

const listeners = new Set<() => void>();
const read = () => (window as InstallWindow).deferredPrompt ?? null;
const serverSnapshot = () => null;

function publish(event: InstallEvent | null) {
  (window as InstallWindow).deferredPrompt = event;
  listeners.forEach(listener => listener());
}

function capture(event: Event) {
  if (isStandalone() || typeof (event as InstallEvent).prompt !== 'function') return;
  event.preventDefault();
  publish(event as InstallEvent);
}

function clearOffer() {
  publish(null);
}

// The manager subscribes before the delayed controls mount. Both controls share
// one browser event, which can only be used once and must run on a user gesture.
export function watchInstallOffer(listener: () => void) {
  if (!listeners.size) {
    window.addEventListener('beforeinstallprompt', capture);
    window.addEventListener('appinstalled', clearOffer);
  }
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (!listeners.size) {
      window.removeEventListener('beforeinstallprompt', capture);
      window.removeEventListener('appinstalled', clearOffer);
      (window as InstallWindow).deferredPrompt = null;
    }
  };
}

function dismissed(key: string, permanent = false) {
  try {
    return (permanent ? localStorage : sessionStorage).getItem(key) === 'true';
  } catch {
    return false;
  }
}

export function useInstallOffer(
  kind: 'prompt' | 'banner',
  onInstall?: () => void,
  onDismiss?: () => void,
  showOnce = true,
) {
  const offer = useSyncExternalStore(watchInstallOffer, read, serverSnapshot);
  const [visible, setVisible] = useState(false);
  const [isInstalling, setInstalling] = useState(false);
  const [hidden, setHidden] = useState(false);
  const completed = useRef(false);
  const sessionKey = kind === 'banner' ? 'pwa-banner-session-dismissed' : 'pwa-install-dismissed';

  useEffect(() => {
    setVisible(false);
    if (!offer || hidden || isStandalone() || dismissed(sessionKey)) return;
    if (kind === 'banner') {
      if (showOnce && dismissed('pwa-banner-dismissed', true)) return;
      const timer = window.setTimeout(() => setVisible(true), 2000);
      return () => window.clearTimeout(timer);
    }
    setVisible(true);
  }, [offer, kind, hidden, sessionKey, showOnce]);

  function finish() {
    if (completed.current) return;
    completed.current = true;
    setInstalling(false);
    setHidden(true);
    onInstall?.();
  }

  useEffect(() => {
    if (hidden || (!visible && !isInstalling)) return;
    const installed = () => finish();
    window.addEventListener('appinstalled', installed);
    return () => window.removeEventListener('appinstalled', installed);
  });

  async function handleInstall() {
    if (!offer || offer !== read() || isInstalling) return;
    setInstalling(true);
    clearOffer();
    try {
      await offer.prompt();
      const { outcome } = await offer.userChoice;
      if (kind === 'banner') {
        (window as InstallWindow).gtag?.('event', 'pwa_install_prompt', {
          event_category: 'PWA', event_label: outcome, custom_parameter_1: 'banner',
        });
      }
      if (outcome === 'accepted') finish();
      else handleDismiss();
    } catch (error) {
      console.error('Could not open the installation prompt', error);
    } finally {
      setInstalling(false);
    }
  }

  function handleDismiss(permanent = false) {
    setHidden(true);
    try {
      if (permanent) localStorage.setItem('pwa-banner-dismissed', 'true');
      else sessionStorage.setItem(sessionKey, 'true');
    } catch {
      // Keep this instance dismissed even if the browser blocks storage.
    }
    onDismiss?.();
  }

  return {
    isVisible: !hidden && (isInstalling || (visible && !!offer)),
    isInstalling,
    handleInstall,
    handleDismiss,
  };
}
