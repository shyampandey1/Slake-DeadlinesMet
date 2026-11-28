"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Download, Bell, X, MapPin } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useNotifications } from "@/hooks/useNotifications";
import { subscribeForegroundMessages } from "@/lib/fcm";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { useWeather } from "@/hooks/useWeather";

export default function ServiceWorkerRegistrar() {
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [showInstall, setShowInstall] = useState(false);
  const [permissionState, setPermissionState] = useState<NotificationPermission>("default");
  const [geoPermissionState, setGeoPermissionState] = useState<string>("prompt");
  const [isVisible, setIsVisible] = useState(true);
  const { user } = useAuth();
  const router = useRouter();
  const { requestPermissionAndToken, forceSyncToken } = useNotifications();
  const { toast } = useToast();
  const { fetchWeatherForCurrentUserLocation } = useWeather();

  useEffect(() => {
    const coreRoutes = [
      "/",
      "/timer",
      "/routine",
      "/calendar",
      "/history",
      "/logbook",
      "/rewards",
      "/reformers",
      "/settings",
    ];

    // 1. Register Unified Service Worker & warm-cache app routes + loaded static chunks on first visit
    if ("serviceWorker" in navigator) {
      const hadController = Boolean(navigator.serviceWorker.controller);
      let reloadingForSw = false;
      const onControllerChange = () => {
        if (!hadController || reloadingForSw) return;
        if (typeof navigator !== "undefined" && !navigator.onLine) return;
        try {
          if (sessionStorage.getItem("slake_sw_reloaded") === "1") return;
          sessionStorage.setItem("slake_sw_reloaded", "1");
        } catch {}
        reloadingForSw = true;
        window.location.reload();
      };
      navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);

      navigator.serviceWorker
        .register("/sw.js", { updateViaCache: "none" })
        .then((reg) => {
          reg.update().catch(() => {});
          return navigator.serviceWorker.ready;
        })
        .then((reg) => {
          if (typeof navigator !== "undefined" && navigator.onLine && reg?.active) {
            const loadedAssets: string[] = [];
            try {
              document.querySelectorAll('script[src], link[rel="stylesheet"][href]').forEach((el) => {
                const raw = el.getAttribute("src") || el.getAttribute("href");
                if (raw && raw.startsWith("/")) loadedAssets.push(raw);
              });
            } catch {}
            reg.active.postMessage({
              type: "PRECACHE_URLS",
              urls: Array.from(new Set([...coreRoutes, ...loadedAssets])),
            });
          }
        })
        .catch(console.error);
    }

    // Prefetch all Next.js client routes after initial hydration so offline navigation never misses RSC/JS chunks
    if (typeof navigator === "undefined" || navigator.onLine) {
      const prefetchTimer = setTimeout(() => {
        coreRoutes.forEach((route) => {
          try {
            router.prefetch(route);
          } catch {}
        });
      }, 800);
      // Also clear timer on unmount below
      (window as any).__slakePrefetchTimer = prefetchTimer;
    }

    try {
      if ("Notification" in window) {
        setPermissionState(Notification.permission);
      }
      if ("permissions" in navigator && navigator.permissions?.query) {
        navigator.permissions.query({ name: "geolocation" as PermissionName }).then((res) => {
          setGeoPermissionState(res.state);
          res.onchange = () => setGeoPermissionState(res.state);
        }).catch(() => {});
      }
      if (sessionStorage.getItem("slake_sw_banner_dismissed") === "true") {
        setIsVisible(false);
      }
    } catch {
      console.warn("Permissions API check not supported in this PWA context");
    }

    // 2. Capture native install prompt
    const handleBeforeInstallPrompt = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setShowInstall(true);
      setIsVisible(true);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
    return () => window.removeEventListener("beforeinstallprompt", handleBeforeInstallPrompt);
  }, []);

  // Sync FCM token once user finishes logging in if permission is already granted
  useEffect(() => {
    if (!user || "isMockUser" in user) return;
    if (typeof window !== "undefined" && "Notification" in window) {
      setPermissionState(Notification.permission);
      if (Notification.permission === "granted") {
        forceSyncToken().catch(() => {});
      }
    }
  }, [user, forceSyncToken]);

  // Listen for foreground FCM messages so active tabs always surface alerts
  useEffect(() => {
    if (!user || "isMockUser" in user) return;
    const unsubscribe = subscribeForegroundMessages((payload) => {
      const title = payload?.notification?.title || payload?.data?.title || "DeadlinesMet Alert";
      const body = payload?.notification?.body || payload?.data?.body || "";
      toast({
        title,
        description: body,
      });
      if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted" && "serviceWorker" in navigator) {
        navigator.serviceWorker.ready
          .then((reg) => {
            reg.showNotification(title, {
              body,
              icon: "/icon-192.png",
              badge: "/badge-72.png",
              tag: payload?.data?.tag || "foreground-fcm",
              data: payload?.data || {},
            });
          })
          .catch(() => {});
      }
    });
    return () => unsubscribe();
  }, [user, toast]);

  const dismissBanner = () => {
    setIsVisible(false);
    try {
      sessionStorage.setItem("slake_sw_banner_dismissed", "true");
    } catch {}
  };

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      setShowInstall(false);
    }
    setDeferredPrompt(null);
  };

  const attemptToRequestNotifications = async () => {
    try {
      await requestPermissionAndToken();
      if ("Notification" in window) {
        setPermissionState(Notification.permission);
      }
      if (typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
        const res = await forceSyncToken();
        if (res?.token) {
          toast({
            title: "Background Alerts Enabled!",
            description: "You'll receive reminders for scheduled tasks even when the app is closed.",
          });
        } else {
          toast({
            title: "Alerts Partially Enabled",
            description:
              res?.userFriendlyError ||
              "We couldn't connect this device for closed-app reminders yet. Try opening Settings to refresh.",
            variant: "destructive",
          });
        }
      } else {
        toast({
          title: "Notifications Not Enabled",
          description: "Allow notifications in your browser settings to receive closed-app alerts.",
          variant: "destructive",
        });
      }
    } catch (e) {
      console.warn("Notification request failed in this PWA environment", e);
    }
  };

  const attemptToRequestLocation = () => {
    try {
      fetchWeatherForCurrentUserLocation();
      toast({
        title: "Detecting Location",
        description: "Please allow location access to sync local weather & circadian time.",
      });
      // Check permission state shortly after prompt
      setTimeout(() => {
        if ("permissions" in navigator && navigator.permissions?.query) {
          navigator.permissions.query({ name: "geolocation" as PermissionName }).then((res) => {
            setGeoPermissionState(res.state);
          }).catch(() => {});
        }
      }, 3000);
    } catch (e) {
      console.warn("Location request failed:", e);
    }
  };

  const needsNotificationPrompt =
    Boolean(user) && permissionState !== "granted" && permissionState !== "denied";

  const needsLocationPrompt =
    Boolean(user) && geoPermissionState === "prompt";

  if (!showInstall && !needsNotificationPrompt && !needsLocationPrompt) return null;

  return (
    <div className="fixed bottom-24 left-0 right-0 z-[100] mx-4 pointer-events-none flex justify-center">
      <AnimatePresence>
        {isVisible && (
          <motion.div
            initial={{ opacity: 0, y: 50, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 0.9, filter: "blur(4px)" }}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.7}
            onDragEnd={(e, { offset, velocity }) => {
              if (Math.abs(offset.x) > 50 || Math.abs(velocity.x) > 500) {
                dismissBanner();
              }
            }}
            className="relative mx-auto flex w-full max-w-sm flex-col gap-3 rounded-2xl border border-white/10 bg-black/90 p-4 pr-8 shadow-2xl backdrop-blur-xl pointer-events-auto cursor-grab active:cursor-grabbing"
          >
            <button
              type="button"
              onClick={dismissBanner}
              aria-label="Dismiss notification prompt"
              className="absolute right-2.5 top-2.5 rounded-full p-1 text-zinc-400 hover:bg-white/10 hover:text-white transition-colors"
            >
              <X className="h-3.5 w-3.5" />
            </button>

            {/* Install Prompt Panel */}
            {showInstall && (
              <div className="flex items-center justify-between pb-2 border-b border-white/5 gap-2">
                <div className="flex flex-col">
                  <span className="font-headline font-semibold text-white">Install DeadlinesMet</span>
                  <span className="text-xs text-zinc-400">Launch cleanly from your home screen</span>
                </div>
                <Button onClick={handleInstallClick} size="sm" className="rounded-full bg-primary hover:bg-primary/90 text-white font-semibold shadow-lg shrink-0">
                  <Download className="mr-2 h-4 w-4" /> Install
                </Button>
              </div>
            )}

            {/* Notifications Prompt Panel if ungranted */}
            {needsNotificationPrompt && (
              <div className="flex items-center justify-between pt-1 gap-2">
                <div className="flex flex-col">
                  <span className="font-headline font-semibold text-white text-sm">Enable Task & Routine Alerts</span>
                  <span className="text-[11px] text-zinc-400 leading-tight mt-1">
                    Get reminders to launch your scheduled tasks even when the app is closed.
                  </span>
                </div>
                <Button onClick={attemptToRequestNotifications} size="sm" variant="secondary" className="rounded-full bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 font-semibold border border-emerald-500/30 shadow-sm shrink-0">
                  <Bell className="mr-1.5 h-4 w-4 text-emerald-400" /> Enable
                </Button>
              </div>
            )}

            {/* Location Prompt Panel if ungranted */}
            {!needsNotificationPrompt && needsLocationPrompt && (
              <div className="flex items-center justify-between pt-1 gap-2">
                <div className="flex flex-col">
                  <span className="font-headline font-semibold text-white text-sm">Enable Local Weather & Time</span>
                  <span className="text-[11px] text-zinc-400 leading-tight mt-1">
                    Allow location to accurately track your local circadian rhythm and weather.
                  </span>
                </div>
                <Button onClick={attemptToRequestLocation} size="sm" variant="secondary" className="rounded-full bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 font-semibold border border-sky-500/30 shadow-sm shrink-0">
                  <MapPin className="mr-1.5 h-4 w-4 text-sky-400" /> Enable
                </Button>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
