'use client';

import { ReactNode, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';

export function triggerNavigationProgress() {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('slake-route-loading', { detail: true }));
  }
}

export default function PageTransitionWrapper({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [isNavigating, setIsNavigating] = useState(false);

  useEffect(() => {
    setIsNavigating(false);
  }, [pathname]);

  useEffect(() => {
    let fallbackTimer: ReturnType<typeof setTimeout> | null = null;
    const handleLoading = (e: Event) => {
      const active = Boolean((e as CustomEvent).detail);
      setIsNavigating(active);
      if (fallbackTimer) clearTimeout(fallbackTimer);
      if (active) {
        fallbackTimer = setTimeout(() => setIsNavigating(false), 6000);
      }
    };

    window.addEventListener('slake-route-loading', handleLoading);
    return () => {
      window.removeEventListener('slake-route-loading', handleLoading);
      if (fallbackTimer) clearTimeout(fallbackTimer);
    };
  }, []);

  return (
    <div className="w-full min-h-screen bg-background transition-opacity duration-200">
      {isNavigating && (
        <div
          aria-hidden="true"
          className="fixed top-0 left-0 right-0 z-[10000] h-1 bg-primary/20 overflow-hidden pointer-events-none"
        >
          <div className="h-full w-1/2 bg-gradient-to-r from-primary via-amber-300 to-primary animate-[pulse_0.8s_ease-in-out_infinite] rounded-r-full shadow-[0_0_12px_rgba(245,197,66,0.8)]" />
        </div>
      )}
      {children}
    </div>
  );
}
