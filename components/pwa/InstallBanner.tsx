'use client';

import React from 'react';
import { X, Download, Smartphone, Monitor } from 'lucide-react';
import { useInstallOffer } from '@/lib/hooks/useInstallOffer';

interface InstallBannerProps {
  onInstall?: () => void;
  onDismiss?: () => void;
  className?: string;
  variant?: 'top' | 'bottom';
  showOnce?: boolean;
}

export const InstallBanner: React.FC<InstallBannerProps> = ({
  onInstall,
  onDismiss,
  className = '',
  variant = 'top',
  showOnce = true,
}) => {
  const { isVisible, isInstalling, handleInstall, handleDismiss } = useInstallOffer(
    'banner', onInstall, onDismiss, showOnce
  );
  if (!isVisible) return null;

  const getDeviceIcon = () => {
    if (typeof window === 'undefined') return Monitor;
    
    const userAgent = window.navigator.userAgent;
    const isMobile = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(userAgent);
    
    return isMobile ? Smartphone : Monitor;
  };

  const DeviceIcon = getDeviceIcon();

  const bannerClasses = variant === 'top' 
    ? 'top-0 animate-in slide-in-from-top-2' 
    : 'bottom-0 animate-in slide-in-from-bottom-2';

  return (
    <div className={`fixed left-0 right-0 z-50 ${bannerClasses} ${className}`}>
      <div className="bg-gradient-to-r from-blue-600 to-purple-600 text-white shadow-lg">
        <div className="max-w-7xl mx-auto px-4 py-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="flex-shrink-0">
                <DeviceIcon className="w-5 h-5" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium">
                  Install PromptUp for a better experience
                </p>
                <p className="text-xs text-blue-100">
                  Faster loading, offline access, and push notifications
                </p>
              </div>
            </div>
            
            <div className="flex items-center space-x-2">
              <button
                type="button"
                onClick={handleInstall}
                disabled={isInstalling}
                className="bg-white text-blue-600 hover:bg-blue-50 disabled:bg-gray-100 disabled:text-gray-400 px-3 py-1.5 rounded-md text-sm font-medium transition-colors flex items-center space-x-1"
              >
                {isInstalling ? (
                  <>
                    <div className="w-3 h-3 border border-blue-600 border-t-transparent rounded-full animate-spin" />
                    <span>Installing...</span>
                  </>
                ) : (
                  <>
                    <Download className="w-3 h-3" />
                    <span>Install</span>
                  </>
                )}
              </button>
              
              <div className="flex items-center space-x-1">
                <button
                  type="button"
                  onClick={() => handleDismiss(false)}
                  className="text-blue-100 hover:text-white text-xs px-2 py-1 rounded transition-colors"
                >
                  Later
                </button>
                <button
                  type="button"
                  onClick={() => handleDismiss(true)}
                  className="text-blue-100 hover:text-white p-1 rounded transition-colors"
                  aria-label="Dismiss permanently"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default InstallBanner;