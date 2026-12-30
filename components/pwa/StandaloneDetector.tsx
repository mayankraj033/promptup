'use client';

import React, { useState, useEffect, createContext, useContext } from 'react';
import { isStandalone, getInstallSource, type PWAWindow } from '@/lib/pwa-config';

interface StandaloneContextType {
  isStandalone: boolean;
  installSource: string;
  isLoading: boolean;
}

const StandaloneContext = createContext<StandaloneContextType | null>(null);

export const useStandalone = () => {
  const context = useContext(StandaloneContext);
  if (!context) {
    throw new Error('useStandalone must be used within a StandaloneProvider');
  }
  return context;
};

interface StandaloneProviderProps {
  children: React.ReactNode;
}

export const StandaloneProvider: React.FC<StandaloneProviderProps> = ({ children }) => {
  const [isStandaloneMode, setIsStandaloneMode] = useState(false);
  const [installSource, setInstallSource] = useState('unknown');
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const checkStandaloneMode = () => {
      const standalone = isStandalone();
      const source = getInstallSource();
      
      setIsStandaloneMode(standalone);
      setInstallSource(source);
      setIsLoading(false);

      document.body.classList.toggle('pwa-standalone', standalone);
      document.documentElement.classList.toggle('pwa-standalone', standalone);

      // Track PWA usage
      if (typeof window !== 'undefined' && (window as PWAWindow).gtag) {
        (window as PWAWindow).gtag?.('event', 'pwa_mode_detected', {
          event_category: 'PWA',
          event_label: standalone ? 'standalone' : 'browser',
          custom_parameter_1: source,
        });
      }
    };

    checkStandaloneMode();

    const media = window.matchMedia?.('(display-mode: standalone)');
    if (media?.addEventListener) media.addEventListener('change', checkStandaloneMode);
    else media?.addListener?.(checkStandaloneMode);
    window.addEventListener('appinstalled', checkStandaloneMode);

    return () => {
      if (media?.removeEventListener) media.removeEventListener('change', checkStandaloneMode);
      else media?.removeListener?.(checkStandaloneMode);
      window.removeEventListener('appinstalled', checkStandaloneMode);
      document.body.classList.remove('pwa-standalone');
      document.documentElement.classList.remove('pwa-standalone');
    };
  }, []);

  const value = {
    isStandalone: isStandaloneMode,
    installSource,
    isLoading,
  };

  return (
    <StandaloneContext.Provider value={value}>
      {children}
    </StandaloneContext.Provider>
  );
};

interface StandaloneUIProps {
  children: React.ReactNode;
  standaloneClassName?: string;
  browserClassName?: string;
}

export const StandaloneUI: React.FC<StandaloneUIProps> = ({
  children,
  standaloneClassName = '',
  browserClassName = '',
}) => {
  const { isStandalone: standalone, isLoading } = useStandalone();

  if (isLoading) {
    return <div className="standalone-loading">{children}</div>;
  }

  return (
    <div className={standalone ? standaloneClassName : browserClassName}>
      {children}
    </div>
  );
};

export default StandaloneProvider;