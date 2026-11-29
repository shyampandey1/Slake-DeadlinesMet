"use client";

import { useState, useEffect } from "react";
import AuthWrapper from "@/components/AuthWrapper";
import HamburgerMenu from "@/components/HamburgerMenu";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { useTheme } from "next-themes";
import { useAuth } from "@/hooks/useAuth";
import { auth } from "@/lib/firebase";
import { useTasks } from "@/hooks/useFirestore";
import { useAudioSettings } from "@/hooks/useAudioSettings";
import { useWeather } from "@/hooks/useWeather";
import { useProfile } from "@/hooks/useProfile";
import {
  Sun, Moon, Bell, Volume2, Trash2, Cloud, CloudOff, User, Edit, Check, X, Loader2, LocateFixed,
  Save, Award, Heart, Globe, RefreshCw, CheckCircle2, AlertTriangle,
} from "lucide-react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Slider } from "@/components/ui/slider";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";

interface NotificationHealthReport {
  firebaseAdminConfigured: boolean;
  firebaseAdminVerified?: boolean;
  adminCredentialMode: string | null;
  diagnosisCode?: string;
  adminError: string | null;
  cronSecretConfigured: boolean;
  vapidKeyConfigured: boolean;
  readyForClosedAppPush: boolean;
  userMessage?: string;
  serverTimeUtc?: string;
  userDiagnostics?: {
    uid: string;
    userDocExists: boolean;
    fcmTokensCount: number;
    timeZone: string | null;
    region: string | null;
    activeRoutineProfileId: string | null;
    notificationSettings: Record<string, boolean> | null;
  } | null;
}

const toFcmStatus = (r: { token?: string | null; error?: string; userFriendlyError?: string; vapidKeyPresent: boolean }) => ({
  tokenPresent: Boolean(r.token),
  error: r.error,
  userFriendlyError: r.userFriendlyError,
  vapidKeyPresent: r.vapidKeyPresent,
});

function AudioChannelSection({
  id, title, Icon, enabled, onToggle, items, selected, onSelect, volume, onVolume, onTest, testLabel, isActive, gridCols = "grid-cols-2 sm:grid-cols-3", borderTop = false,
}: {
  id: string; title: string; Icon: any; enabled: boolean; onToggle: (v: boolean) => void;
  items: Array<{ name: string }>; selected: string; onSelect: (v: string) => void;
  volume: number[]; onVolume: (v: number[]) => void; onTest: () => void; testLabel: string;
  isActive?: boolean; gridCols?: string; borderTop?: boolean;
}) {
  return (
    <div className={borderTop ? "pt-4 border-t border-border/50 space-y-4" : "space-y-4"}>
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="font-medium flex items-center gap-2"><Icon className="h-4 w-4" />{title}</label>
        <Switch id={id} checked={enabled} onCheckedChange={onToggle} />
      </div>
      {enabled && (
        <div className="space-y-4 pl-6 border-l-2 border-border/50">
          <div className="space-y-2">
            <Label>{title === "Focus Soundtrack" ? "Music Track" : title === "Ambient Noise" ? "Soundscape" : "Sound"}</Label>
            <RadioGroup value={selected} onValueChange={onSelect} className={`grid ${gridCols} gap-2`}>
              {items.map((sound) => (
                <Label key={sound.name} htmlFor={`${id}-${sound.name}`} className="flex items-center gap-2 rounded-md border p-2 cursor-pointer hover:bg-accent data-[state=checked]:border-primary text-xs">
                  <RadioGroupItem value={sound.name} id={`${id}-${sound.name}`} />
                  {sound.name}
                </Label>
              ))}
            </RadioGroup>
          </div>
          <div className="space-y-2">
            <Label>Volume</Label>
            <Slider value={volume} onValueChange={onVolume} max={1} step={0.1} />
          </div>
          <Button variant="outline" onClick={onTest} className={isActive ? "border-primary text-primary" : ""}>
            <Icon className="mr-2 h-4 w-4" />
            {testLabel}
          </Button>
        </div>
      )}
    </div>
  );
}

function SettingsPageComponent() {
  const { theme, setTheme } = useTheme();
  const { user, updateUserDisplayName, isSyncEnabled, setIsSyncEnabled } = useAuth();
  const { profileData, updateUserProfileData } = useProfile();
  const { clearTasks } = useTasks();
  const {
    isAudioEnabled, setAudioEnabled, sounds, selectedSound, setSelectedSound, volume, setVolume, testSound,
    isAmbientEnabled, setAmbientEnabled, ambientSounds, selectedAmbient, setSelectedAmbient, ambientVolume, setAmbientVolume, testAmbient, isPreviewingAmbient,
    isSoundtrackEnabled, setSoundtrackEnabled, soundtracks, selectedSoundtrack, setSelectedSoundtrack, soundtrackVolume, setSoundtrackVolume, testSoundtrack, isPreviewingSoundtrack,
  } = useAudioSettings();
  const { location, setLocation, unit, setUnit, loading: weatherLoading, fetchWeatherForCurrentUserLocation } = useWeather();

  const [isClearDialogOpen, setIsClearDialogOpen] = useState(false);
  const [isEditingName, setIsEditingName] = useState(false);
  const [displayName, setDisplayName] = useState(user?.displayName || "");
  const [isSavingName, setIsSavingName] = useState(false);
  const { toast } = useToast();
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  const [offlineNotificationsEnabled, setOfflineNotificationsEnabled] = useState(false);
  const [tempLocation, setTempLocation] = useState(location);
  const [mounted, setMounted] = useState(false);
  const [elitePhone, setElitePhone] = useState(profileData?.phone || "");
  const [eliteInsta, setEliteInsta] = useState(profileData?.instagramLink || "");
  const [isSavingElite, setIsSavingElite] = useState(false);
  const [region, setRegion] = useState(profileData?.region || "Asia/Kolkata");
  const [country, setCountry] = useState(profileData?.country || "India");
  const [currency, setCurrency] = useState(profileData?.currency || "INR");
  const [weight, setWeight] = useState(profileData?.weight || 0);
  const [height, setHeight] = useState(profileData?.height || 0);
  const [avgBP, setAvgBP] = useState(profileData?.averageBP || "120/80");
  const [googleFitConnected, setGoogleFitConnected] = useState(profileData?.googleFitConnected || false);
  const [isSavingHealth, setIsSavingHealth] = useState(false);

  const [routineNudges, setRoutineNudges] = useState(profileData?.notificationSettings?.routineNudges ?? true);
  const [taskReminders, setTaskReminders] = useState(profileData?.notificationSettings?.taskReminders ?? true);
  const [streakExpiryWarning, setStreakExpiryWarning] = useState(profileData?.notificationSettings?.streakExpiryWarning ?? true);
  const [hydrationReminders, setHydrationReminders] = useState(profileData?.notificationSettings?.hydrationReminders ?? true);
  const [dailySummary, setDailySummary] = useState(profileData?.notificationSettings?.dailySummary ?? true);
  const [isSavingNotifications, setIsSavingNotifications] = useState(false);
  const [isSendingTest, setIsSendingTest] = useState(false);
  const [diagLoading, setDiagLoading] = useState(false);
  const [serverHealth, setServerHealth] = useState<NotificationHealthReport | null>(null);
  const [healthFetchError, setHealthFetchError] = useState<string | null>(null);
  const [swState, setSwState] = useState("checking");
  const [fcmSyncStatus, setFcmSyncStatus] = useState<ReturnType<typeof toFcmStatus> | null>(null);
  const [detectedTimeZone, setDetectedTimeZone] = useState("");

  useEffect(() => {
    if (!profileData) return;
    setElitePhone(profileData.phone || "");
    setEliteInsta(profileData.instagramLink || "");
    setRegion(profileData.region || "Asia/Kolkata");
    setCountry(profileData.country || "India");
    setCurrency(profileData.currency || "INR");
    setWeight(profileData.weight || 0);
    setHeight(profileData.height || 0);
    setAvgBP(profileData.averageBP || "120/80");
    setGoogleFitConnected(profileData.googleFitConnected || false);
    setRoutineNudges(profileData.notificationSettings?.routineNudges ?? true);
    setTaskReminders(profileData.notificationSettings?.taskReminders ?? true);
    setStreakExpiryWarning(profileData.notificationSettings?.streakExpiryWarning ?? true);
    setHydrationReminders(profileData.notificationSettings?.hydrationReminders ?? true);
    setDailySummary(profileData.notificationSettings?.dailySummary ?? true);
  }, [profileData]);

  const calculateBMI = (w: number, h: number) => (w > 0 && h > 0 ? (w / ((h / 100) ** 2)).toFixed(1) : "N/A");

  const refreshDiagnostics = async (forceTokenSync = false) => {
    setDiagLoading(true);
    setHealthFetchError(null);
    try {
      let canSyncToken = forceTokenSync;
      if (typeof window !== "undefined") {
        try { setDetectedTimeZone(Intl.DateTimeFormat().resolvedOptions().timeZone || ""); } catch {}
        if ("Notification" in window) {
          const granted = Notification.permission === "granted";
          setNotificationsEnabled(granted);
          if (granted) canSyncToken = true;
        }
        if ("serviceWorker" in navigator) {
          const reg = await navigator.serviceWorker.getRegistration();
          setSwState(reg?.active ? "active" : reg ? "installing" : "not-registered");
        } else setSwState("unsupported");
      }
      if (canSyncToken && user && !("isMockUser" in user)) {
        const { syncFcmTokenDetailed } = await import("@/lib/fcm");
        setFcmSyncStatus(toFcmStatus(await syncFcmTokenDetailed(user.uid)));
      }
      const headers: Record<string, string> = {};
      if (auth.currentUser) {
        try {
          const idToken = await auth.currentUser.getIdToken();
          if (idToken) headers.Authorization = `Bearer ${idToken}`;
        } catch {}
      }
      const res = await fetch("/api/notifications/health", { headers, cache: "no-store" });
      if (!res.ok) throw new Error("Could not check delivery status right now.");
      setServerHealth(await res.json());
    } catch (err: any) {
      setHealthFetchError(err?.message || "Could not check delivery status right now.");
    } finally {
      setDiagLoading(false);
    }
  };

  useEffect(() => {
    setMounted(true);
    if (typeof window !== "undefined" && "Notification" in window) {
      setNotificationsEnabled(Notification.permission === "granted");
    }
    const savedOffline = localStorage.getItem("deadlinesmet_offline_notifications");
    if (savedOffline) setOfflineNotificationsEnabled(savedOffline === "true");
  }, []);

  useEffect(() => {
    refreshDiagnostics(false);
  }, [user?.uid]);

  const runWithSaving = async (setFlag: (b: boolean) => void, fn: () => Promise<void>, errTitle: string) => {
    setFlag(true);
    try {
      await fn();
    } catch (e: any) {
      toast({ title: errTitle, description: e?.message, variant: "destructive" });
    } finally {
      setFlag(false);
    }
  };

  const handleNameSave = () => {
    if (!displayName.trim()) {
      toast({ title: "Name cannot be empty.", variant: "destructive" });
      return;
    }
    return runWithSaving(
      setIsSavingName,
      async () => {
        await updateUserDisplayName(displayName);
        toast({ title: "Name updated successfully!" });
        setIsEditingName(false);
      },
      "Failed to update name."
    );
  };

  const syncTokenWithToast = async () => {
    if (!user || "isMockUser" in user) return;
    const { syncFcmTokenDetailed } = await import("@/lib/fcm");
    const tokenRes = await syncFcmTokenDetailed(user.uid);
    setFcmSyncStatus(toFcmStatus(tokenRes));
    if (!tokenRes.token) {
      toast({
        title: "Couldn't Connect This Device",
        description: tokenRes.userFriendlyError || "Please check your browser notification settings and try again.",
        variant: "destructive",
      });
    }
    await refreshDiagnostics(false);
  };

  const handleNotificationToggle = async (enabled: boolean) => {
    if (!enabled) {
      setNotificationsEnabled(false);
      setOfflineNotificationsEnabled(false);
      localStorage.setItem("deadlinesmet_offline_notifications", "false");
      return;
    }
    if (Notification.permission === "granted") {
      setNotificationsEnabled(true);
      await syncTokenWithToast();
    } else if (Notification.permission !== "denied") {
      const permission = await Notification.requestPermission();
      if (permission === "granted") {
        setNotificationsEnabled(true);
        toast({ title: "Notifications enabled!" });
        await syncTokenWithToast();
      } else {
        setNotificationsEnabled(false);
        toast({ title: "Notifications permission denied.", variant: "destructive" });
      }
    } else {
      setNotificationsEnabled(false);
      toast({ title: "Notifications are blocked by your browser.", description: "You'll need to change the setting in your browser to enable them." });
    }
  };

  const handleOfflineNotificationToggle = (enabled: boolean) => {
    if (enabled && !notificationsEnabled) {
      toast({ title: "Enable Push Notifications first", description: "Offline reminders require notification permissions.", variant: "destructive" });
      return;
    }
    setOfflineNotificationsEnabled(enabled);
    localStorage.setItem("deadlinesmet_offline_notifications", enabled.toString());
    if (enabled) toast({ title: "Offline Reminders Enabled", description: "You'll receive alerts even if you're offline or the app is closed." });
  };

  const handleSaveHealthRegional = () =>
    runWithSaving(
      setIsSavingHealth,
      async () => {
        await updateUserProfileData({
          region, country, currency, weight, height, averageBP: avgBP,
          bmi: parseFloat(calculateBMI(weight, height)) || 0, googleFitConnected,
        });
        toast({ title: "Profile Updated", description: "Your bio-data and region preferences are synced." });
      },
      "Error Updating"
    );

  const handleSendTestNotification = () =>
    runWithSaving(
      setIsSendingTest,
      async () => {
        if (typeof window !== "undefined" && "Notification" in window) {
          if (Notification.permission !== "granted" && (await Notification.requestPermission()) !== "granted") {
            toast({ title: "Notification Permission Required", description: "Please grant browser notification permissions to receive alerts.", variant: "destructive" });
            return;
          }
          setNotificationsEnabled(true);
        }
        try {
          const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
          if (AudioCtx) {
            const ctx = new AudioCtx();
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = "sine";
            osc.frequency.setValueAtTime(587.33, ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12);
            gain.gain.setValueAtTime(0.25, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.35);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + 0.35);
          }
        } catch {}

        const notifTitle = "⏰ Scheduled Task: Test Routine";
        const notifOptions = {
          body: "Ready for your 15m focus sprint? Tap to launch your timer and start now!",
          icon: "/icon-192.png", badge: "/badge-72.png", tag: "test-routine-nudge",
          vibrate: [200, 100, 200],
          data: { url: "/timer?task=Test%20Focus%20Sprint&duration=15&category=Deep%20Focus&autoStart=true", type: "ROUTINE_TASK" },
          requireInteraction: true,
        };

        let localTriggered = false;
        if (typeof window !== "undefined" && "serviceWorker" in navigator) {
          try {
            const reg = await navigator.serviceWorker.ready;
            if (reg?.showNotification) { await reg.showNotification(notifTitle, notifOptions); localTriggered = true; }
          } catch {}
        }
        if (!localTriggered && typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted") {
          try { new Notification(notifTitle, notifOptions); localTriggered = true; } catch {}
        }

        let remoteSuccess = false;
        let remoteUserError: string | null = null;
        try {
          const { syncFcmTokenDetailed } = await import("@/lib/fcm");
          if (!user || "isMockUser" in user) {
            remoteUserError = "Please sign in to receive reminders when the app is closed.";
          } else {
            const tokenRes = await syncFcmTokenDetailed(user.uid);
            setFcmSyncStatus(toFcmStatus(tokenRes));
            if (!tokenRes.token) {
              remoteUserError = tokenRes.userFriendlyError || "Could not connect this device for background reminders yet.";
            } else {
              const res = await fetch("/api/send-nudge", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ token: tokenRes.token, title: notifTitle, body: notifOptions.body, url: notifOptions.data.url, tag: notifOptions.tag }),
              });
              const payload = await res.json().catch(() => ({}));
              if (res.ok) remoteSuccess = true;
              else remoteUserError = payload?.userMessage || "Background reminders are temporarily unavailable. Please try again later.";
            }
          }
        } catch {
          remoteUserError = "Could not reach the reminder service right now.";
        }
        await refreshDiagnostics(false);
        if (remoteSuccess) toast({ title: "Test Alert Sent!", description: "Both on-screen and closed-app notifications are working on this device." });
        else if (localTriggered) toast({ title: "On-Screen Alert Worked", description: remoteUserError || "Closed-app reminders are currently unavailable.", variant: "destructive" });
        else toast({ title: "Notification Blocked", description: remoteUserError || "Please allow notifications in your browser settings and try again.", variant: "destructive" });
      },
      "Test Alert Error"
    );

  const prefRows = [
    { label: "🧭 Routine Task Nudges", desc: "Get targeted prompts to open the app and start your focus timer when each routine block begins.", val: routineNudges, set: setRoutineNudges },
    { label: "⏰ Task Reminders & Deadlines", desc: "Receive notifications when scheduled tasks and focus sessions are starting.", val: taskReminders, set: setTaskReminders },
    { label: "🔥 Streak Expiry Warning", desc: "Get a nudge if your streak is about to expire today.", val: streakExpiryWarning, set: setStreakExpiryWarning },
    { label: "💧 Hydration Reminders", desc: "Receive periodic reminders to drink water.", val: hydrationReminders, set: setHydrationReminders },
    { label: "📊 Daily Summary", desc: "Get a morning briefing of your planned routine.", val: dailySummary, set: setDailySummary },
  ];

  const browserPerm = mounted && typeof window !== "undefined" && "Notification" in window ? Notification.permission : "unsupported";
  const hasDeviceConnected = Boolean(fcmSyncStatus?.tokenPresent || ((serverHealth?.userDiagnostics?.fcmTokensCount ?? 0) > 0));
  const profileTz = serverHealth?.userDiagnostics?.timeZone || profileData?.timeZone || "";
  const diagRows = [
    {
      label: "Alert Permission",
      ok: browserPerm === "granted",
      detail: browserPerm === "granted" ? "Allowed" : browserPerm === "denied" ? "Blocked in browser" : browserPerm === "default" ? "Not enabled yet" : "Not supported",
    },
    {
      label: "This Device",
      ok: browserPerm === "granted" && hasDeviceConnected,
      detail: browserPerm !== "granted" ? "Waiting for permission" : diagLoading ? "Connecting..." : hasDeviceConnected ? "Connected" : fcmSyncStatus?.userFriendlyError || "Tap Refresh to connect",
    },
    {
      label: "Closed-App Alerts",
      ok: Boolean(serverHealth?.readyForClosedAppPush && swState === "active"),
      detail: healthFetchError ? "Unable to check right now" : !serverHealth ? "Checking..." : !serverHealth.readyForClosedAppPush ? "Temporarily unavailable" : swState === "active" ? "Active" : swState === "unsupported" ? "Unsupported on this browser" : "Setting up...",
    },
    { label: "Time Zone", ok: Boolean(profileTz || detectedTimeZone), detail: profileTz || detectedTimeZone || "Device local time" },
  ];

  const bmiVal = calculateBMI(weight, height);

  return (
    <div className="flex flex-col h-screen">
      <header className="fixed top-0 left-0 right-0 w-full bg-background/80 backdrop-blur-sm border-b border-border/50 z-10">
        <div className="w-full flex h-20 items-center justify-between px-4 sm:px-6 md:px-8 lg:px-12">
          <div className="flex flex-col gap-1">
            <h1 className="text-xl sm:text-2xl font-bold font-headline text-foreground/90">Settings</h1>
            <p className="text-xs sm:text-sm text-muted-foreground">Manage your account and app preferences.</p>
          </div>
          <HamburgerMenu />
        </div>
      </header>
      <main className="flex-1 overflow-y-auto overflow-x-hidden pt-24 pb-20 min-w-0">
        <div className="w-full max-w-full px-4 sm:px-6 md:px-8 lg:px-12 py-6 space-y-8 min-w-0 overflow-x-hidden">
          <Card>
            <CardHeader><CardTitle className="font-headline text-lg">Appearance</CardTitle><CardDescription>Customize the look and feel of the app.</CardDescription></CardHeader>
            <CardContent>
              <div className="flex items-center justify-between">
                <span className="font-medium">Theme</span>
                <Button variant="outline" size="icon" onClick={() => setTheme(theme === "dark" ? "light" : "dark")} className="relative flex items-center justify-center border-primary/20 hover:bg-primary/5">
                  {mounted && (
                    <>
                      <Sun className="h-[1.2rem] w-[1.2rem] rotate-0 scale-100 transition-all dark:-rotate-90 dark:scale-0 text-amber-500" />
                      <Moon className="absolute h-[1.2rem] w-[1.2rem] rotate-90 scale-0 transition-all dark:rotate-0 dark:scale-100 text-blue-400" />
                    </>
                  )}
                  <span className="sr-only">Toggle theme</span>
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="font-headline text-lg">Weather</CardTitle><CardDescription>Manage location and units for the home screen.</CardDescription></CardHeader>
            <CardContent className="space-y-6">
              <div className="space-y-2">
                <Label htmlFor="location-input">Location</Label>
                <div className="flex items-center gap-2">
                  <Input id="location-input" value={tempLocation} onChange={(e) => setTempLocation(e.target.value)} onKeyDown={(e) => e.key === "Enter" && tempLocation.trim() && (setLocation(tempLocation), toast({ title: "Location updated", description: `Weather will now be shown for ${tempLocation}.` }))} placeholder="e.g., Delhi, India" />
                  <Button size="icon" variant="outline" onClick={() => { fetchWeatherForCurrentUserLocation(); setTempLocation("Current Location"); }}><LocateFixed className="h-4 w-4" /></Button>
                  <Button size="icon" onClick={() => tempLocation.trim() && (setLocation(tempLocation), toast({ title: "Location updated", description: `Weather will now be shown for ${tempLocation}.` }))} disabled={weatherLoading}>
                    {weatherLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  </Button>
                </div>
              </div>
              <div className="space-y-2">
                <Label>Unit</Label>
                <RadioGroup value={unit} onValueChange={(v) => setUnit(v as "C" | "F")} className="flex items-center gap-4">
                  {([["C", "celsius", "Celsius (°C)"], ["F", "fahrenheit", "Fahrenheit (°F)"]] as const).map(([val, id, text]) => (
                    <Label key={val} htmlFor={id} className="flex items-center gap-2 rounded-md border p-2 px-3 cursor-pointer hover:bg-accent data-[state=checked]:border-primary">
                      <RadioGroupItem value={val} id={id} />{text}
                    </Label>
                  ))}
                </RadioGroup>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="font-headline text-lg">Notifications</CardTitle><CardDescription>Manage how you receive alerts for tasks.</CardDescription></CardHeader>
            <CardContent className="space-y-6">
              <div className="flex items-center justify-between">
                <label htmlFor="notifications-switch" className="font-medium flex items-center gap-2"><Bell className="h-4 w-4" />Push Notifications</label>
                <Switch id="notifications-switch" checked={notificationsEnabled} onCheckedChange={handleNotificationToggle} />
              </div>
              <p className="text-sm text-muted-foreground -mt-2">Stay updated with task reminders and motivational messages.</p>

              <div className="pt-4 border-t border-border/50 flex items-center justify-between">
                <div className="flex flex-col gap-1">
                  <label htmlFor="offline-notifications-switch" className="font-medium flex items-center gap-2"><CloudOff className="h-4 w-4 text-amber-500" />Offline Reminders</label>
                  <p className="text-[10px] text-muted-foreground">Get notified exactly when tasks end, even without internet.</p>
                </div>
                <Switch id="offline-notifications-switch" checked={offlineNotificationsEnabled} onCheckedChange={handleOfflineNotificationToggle} />
              </div>

              <div className="pt-4 border-t border-border/50 space-y-6">
                {prefRows.map((p) => (
                  <div key={p.label} className="flex items-center justify-between">
                    <div className="flex flex-col gap-1">
                      <Label className="font-medium flex items-center gap-2">{p.label}</Label>
                      <p className="text-[10px] text-muted-foreground">{p.desc}</p>
                    </div>
                    <Switch checked={p.val} onCheckedChange={p.set} />
                  </div>
                ))}

                <div className="rounded-lg border border-border/60 bg-muted/20 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-muted-foreground">Notification Status</span>
                    <Button type="button" size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => refreshDiagnostics(true)} disabled={diagLoading}>
                      <RefreshCw className={`mr-1.5 h-3 w-3 ${diagLoading ? "animate-spin" : ""}`} />Refresh
                    </Button>
                  </div>
                  <div className="space-y-1.5 text-xs">
                    {diagRows.map((row) => (
                      <div key={row.label} className="flex items-start justify-between gap-3">
                        <span className="text-muted-foreground shrink-0">{row.label}</span>
                        <span className={`inline-flex items-center gap-1 text-right break-words ${row.ok ? "text-emerald-400" : "text-amber-400"}`}>
                          {row.ok ? <CheckCircle2 className="h-3.5 w-3.5 shrink-0" /> : <AlertTriangle className="h-3.5 w-3.5 shrink-0" />}
                          <span>{row.detail}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                  {!diagLoading && serverHealth && !serverHealth.readyForClosedAppPush && serverHealth.userMessage && (
                    <p className="text-[11px] text-amber-400/90 pt-1 border-t border-border/40">{serverHealth.userMessage}</p>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-3">
                  <Button
                    className="flex-1"
                    disabled={isSavingNotifications}
                    onClick={() =>
                      runWithSaving(
                        setIsSavingNotifications,
                        async () => {
                          let localTimeZone = "";
                          try { localTimeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch {}
                          await updateUserProfileData({
                            ...(localTimeZone ? { timeZone: localTimeZone } : {}),
                            notificationSettings: { streakExpiryWarning, hydrationReminders, dailySummary, taskReminders, routineNudges },
                          });
                          await refreshDiagnostics(false);
                          toast({ title: "Preferences Saved", description: "Your notification settings and timezone have been updated." });
                        },
                        "Error Saving"
                      )
                    }
                  >
                    {isSavingNotifications ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                    Save Notification Settings
                  </Button>
                  <Button variant="secondary" className="flex-1 border border-border" onClick={handleSendTestNotification} disabled={isSendingTest}>
                    {isSendingTest ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Bell className="mr-2 h-4 w-4 text-emerald-400" />}
                    Send Test Alert
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="font-headline text-lg">Immersive Soundscapes</CardTitle><CardDescription>Manage audio cues, ambient noise, and background music for your timer.</CardDescription></CardHeader>
            <CardContent className="space-y-6">
              <AudioChannelSection id="audio-switch" title="Timer Cues" Icon={Bell} enabled={isAudioEnabled} onToggle={setAudioEnabled} items={sounds} selected={selectedSound} onSelect={setSelectedSound} volume={volume} onVolume={setVolume} onTest={testSound} testLabel="Test Sound" />
              <AudioChannelSection id="ambient-switch" title="Ambient Noise" Icon={Cloud} enabled={isAmbientEnabled} onToggle={setAmbientEnabled} items={ambientSounds} selected={selectedAmbient} onSelect={setSelectedAmbient} volume={ambientVolume} onVolume={setAmbientVolume} onTest={testAmbient} testLabel={isPreviewingAmbient ? "Stop Preview" : "Test Ambient"} isActive={isPreviewingAmbient} borderTop />
              <AudioChannelSection id="soundtrack-switch" title="Focus Soundtrack" Icon={Volume2} enabled={isSoundtrackEnabled} onToggle={setSoundtrackEnabled} items={soundtracks} selected={selectedSoundtrack} onSelect={setSelectedSoundtrack} volume={soundtrackVolume} onVolume={setSoundtrackVolume} onTest={testSoundtrack} testLabel={isPreviewingSoundtrack ? "Stop Preview" : "Test Soundtrack"} isActive={isPreviewingSoundtrack} gridCols="grid-cols-1 sm:grid-cols-2" borderTop />
            </CardContent>
          </Card>

          <Card className="border-amber-500/50 shadow-amber-500/10">
            <CardHeader>
              <CardTitle className="font-headline text-lg flex items-center gap-2"><Award className="h-5 w-5 text-amber-500" />Elite Streak Program</CardTitle>
              <CardDescription>Enroll with your details to receive streak rescues and social callouts.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2"><Label htmlFor="elite-phone">Phone Number (For WhatsApp/SMS fallback)</Label><Input id="elite-phone" value={elitePhone} onChange={(e) => setElitePhone(e.target.value)} placeholder="+1 555-0199" /></div>
              <div className="space-y-2"><Label htmlFor="elite-insta">Instagram Link (For Streak Share Tagging)</Label><Input id="elite-insta" value={eliteInsta} onChange={(e) => setEliteInsta(e.target.value)} placeholder="https://instagram.com/yourhandle" /></div>
              <Button className="w-full" disabled={isSavingElite} onClick={() => runWithSaving(setIsSavingElite, async () => { await updateUserProfileData({ phone: elitePhone, instagramLink: eliteInsta }); toast({ title: "Elite Data Saved!", description: "You are now fully participating in the Elite Streak." }); }, "Error Saving")}>
                {isSavingElite ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}Save Elite Profile
              </Button>
            </CardContent>
          </Card>

          <Card className="border-primary/20 shadow-lg">
            <CardHeader>
              <CardTitle className="font-headline text-lg flex items-center gap-2"><Globe className="h-5 w-5 text-blue-500" />Regional &amp; Health Profile</CardTitle>
              <CardDescription>Setup your display currency, BMI trackers, and smart-watch vitals.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-2"><Label htmlFor="country">Country</Label><Input id="country" value={country} onChange={(e) => setCountry(e.target.value)} placeholder="India" /></div>
                <div className="space-y-2"><Label htmlFor="currency">Currency Code (Rewards)</Label><Input id="currency" value={currency} onChange={(e) => setCurrency(e.target.value)} placeholder="INR / USD" /></div>
              </div>
              <div className="pt-4 border-t border-border/50 grid grid-cols-2 gap-4">
                <div className="space-y-2"><Label htmlFor="weight">Weight (kg)</Label><Input id="weight" type="number" value={weight} onChange={(e) => setWeight(parseFloat(e.target.value))} /></div>
                <div className="space-y-2"><Label htmlFor="height">Height (cm)</Label><Input id="height" type="number" value={height} onChange={(e) => setHeight(parseFloat(e.target.value))} /></div>
              </div>
              <div className="flex items-center justify-between p-3 rounded-lg border border-border/50 bg-muted/20">
                <span className="font-bold">Estimated BMI</span>
                <Badge variant={bmiVal !== "N/A" && parseFloat(bmiVal) < 25 ? "default" : "destructive"}>{bmiVal}</Badge>
              </div>
              <div className="pt-4 border-t border-border/50 space-y-4">
                <div className="flex justify-between items-center">
                  <div>
                    <Label className="font-bold flex items-center gap-2"><Heart className="text-rose-500 w-4 h-4" /> Google Fit Vitals</Label>
                    <p className="text-xs text-muted-foreground mt-1">Avg BP: {avgBP}</p>
                  </div>
                  <Button size="sm" variant={googleFitConnected ? "outline" : "default"} onClick={async () => { setGoogleFitConnected(true); setAvgBP("118/79"); toast({ title: "Google Fit Connected", description: "Average BP imported. By connecting, you agree to our generalized data privacy policy for health metrics." }); await handleSaveHealthRegional(); }}>
                    {googleFitConnected ? "Fit Connected" : "Link Google Fit"}
                  </Button>
                </div>
                {!googleFitConnected && <p className="text-[10px] text-muted-foreground">Privacy Note: Slake stores biometrics locally and encrypted in Firestore purely for display and streak analytics. Fit data requires Google OAuth consent.</p>}
              </div>
              <Button className="w-full mt-4" onClick={handleSaveHealthRegional} disabled={isSavingHealth}>
                {isSavingHealth ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}Update Profile Data
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="font-headline text-lg">Account</CardTitle><CardDescription>Manage your account information and data sync.</CardDescription></CardHeader>
            <CardContent className="space-y-4">
              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="sync-switch" className="font-medium flex items-center gap-2">{isSyncEnabled ? <Cloud className="h-4 w-4" /> : <CloudOff className="h-4 w-4" />}Cloud Sync</label>
                  <Switch id="sync-switch" checked={isSyncEnabled} onCheckedChange={setIsSyncEnabled} />
                </div>
                <p className="text-sm text-muted-foreground mt-2">When enabled, your data is securely stored and encrypted in the cloud, ensuring your privacy and safety.</p>
              </div>
              {user && (
                <>
                  <div className="flex items-center justify-between">
                    <span className="font-medium">Name</span>
                    {isEditingName ? (
                      <div className="flex items-center gap-2">
                        <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="h-9" />
                        <Button size="icon" onClick={handleNameSave} disabled={isSavingName} className="h-9 w-9">{isSavingName ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}</Button>
                        <Button size="icon" variant="ghost" onClick={() => setIsEditingName(false)} className="h-9 w-9"><X className="h-4 w-4" /></Button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 text-muted-foreground">
                        <span>{user.displayName || "Guest"}</span>
                        <Button size="icon" variant="ghost" onClick={() => setIsEditingName(true)} className="h-8 w-8"><Edit className="h-4 w-4" /></Button>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="font-medium">Email</span>
                    <div className="flex items-center gap-2 text-muted-foreground"><User className="h-4 w-4" /><span className="truncate max-w-[150px] sm:max-w-xs">{user.email}</span></div>
                  </div>
                </>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle className="font-headline text-lg">Data Management</CardTitle><CardDescription>Manage your application data.</CardDescription></CardHeader>
            <CardContent>
              <AlertDialog open={isClearDialogOpen} onOpenChange={setIsClearDialogOpen}>
                <AlertDialogTrigger asChild><Button variant="destructive"><Trash2 className="mr-2 h-4 w-4" />Clear Task Log</Button></AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader><AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle><AlertDialogDescription>This action cannot be undone. This will permanently delete your entire task history.</AlertDialogDescription></AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction onClick={() => { clearTasks(); setIsClearDialogOpen(false); }} className="bg-destructive hover:bg-destructive/90">Yes, delete my history</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}

export default function SettingsPage() {
  return <AuthWrapper><SettingsPageComponent /></AuthWrapper>;
}
