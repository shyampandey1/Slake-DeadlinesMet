
"use client";

import { useState, useEffect } from "react";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetFooter,
  SheetTrigger,
  SheetClose
} from "@/components/ui/sheet";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/hooks/useAuth";
import { auth } from "@/lib/firebase";
import { useRouter } from "next/navigation";
import { ScrollArea } from "./ui/scroll-area";
import { useTheme } from "@/hooks/useTheme";
import { Badge } from "./ui/badge";
import { cn } from "@/lib/utils";
import { triggerNavigationProgress } from "./PageTransitionWrapper";
import { Menu, User, BookText, ClipboardList, Calendar, Settings, Sparkles, Info, LogOut, X, Layers, Zap, StickyNote, Users2, Cloud, Palette, Bug, Sun, PieChart, Trophy, HeartPulse, BrainCircuit, Camera, Loader2 } from 'lucide-react';

const changelog = [
  {
      version: "v3.3",
      date: "Nov 29",
      features: [
        { name: "Expanded Real-Life Task Library (22 Domains)", description: "Added over a thousand real-world daily tasks and thousands of natural-language phrases covering family caregiving, health & recovery, sports, freelance ops, digital wellbeing, spiritual practice & specialized crafts.", icon: "layers" },
        { name: "Cleaner Agent DM & Task Picker UI", description: "Removed raw task count badges from Agent DM and Task Library pills for a cleaner interface, with instant search and filtering across all 22 domains.", icon: "brain-circuit" },
        { name: "Lock-Screen Timer Persistence & Rust/WASM Core", description: "Fixed active timers disappearing after phone lock/unlock and introduced dm-core-wasm for fast deterministic vector & fuzzy text matching.", icon: "zap" },
      ]
  },
  {
      version: "v3.2",
      date: "Nov 27",
      features: [
        { name: "155-Task Daily Life Catalog & Library", description: "Added 140 daily life tasks and 15 timer/agent controls across 15 domain groups (morning care, hydration, meals, chores, work, study, fitness, meditation, hobbies & wind-down) with 1-tap Start and Quick Log.", icon: "layers" },
        { name: "Upgraded Agent DM (732 Voice Phrases)", description: "Expanded Agent DM with all 732 natural-language utterances, 0.55 HUD / 0.68 AutoExec semantic thresholds, and an interactive 15-domain command directory.", icon: "brain-circuit" },
        { name: "Smart Task Autocomplete & Routine Picker", description: "Added live catalog autocomplete in Custom Task creation, a searchable 140-task template picker in Add Task & Routine Builder, and deterministic coin/category mapping.", icon: "wand-sparkles" },
      ]
  },
  {
      version: "v3.1",
      date: "Nov 27",
      features: [
        { name: "Live Cross-Device Timer & Lock-Screen Persistence", description: "Timers stay live-synced across PC and phone via Firestore active_sessions, resume seamlessly after phone lock/unlock, and pressing Back after Next Task never jumps back to a completed task.", icon: "zap" },
        { name: "Reformers Membership Protection", description: "Fixed an issue where approved Reformers users could be reverted to pending status; memberships and social sync settings are now preserved reliably.", icon: "users-2" },
        { name: "Reliable Push & Admin Redemption Alerts", description: "Hardened scheduled FCM push delivery against cron delays, added foreground alert handling, and ensured every reward redemption request notifies admins immediately.", icon: "wand-sparkles" },
        { name: "Unified Theme Across Home, Routine & Reformers", description: "Synchronized Routine and Reformers pages with the Home screen's primary amber/gold palette and semantic surfaces.", icon: "palette" },
      ]
  },
  {
      version: "v3.0",
      date: "Nov 26",
      features: [
        { name: "Hybrid Rust/WASM Semantic Engine & Web Worker AI", description: "Compiled a 49 KB Rust WebAssembly compute engine (dm-semantic-wasm) for zero-GC batch vector scoring and fuzzy matching, and offloaded EmbeddingGemma-300M into a dedicated Web Worker for 60fps UI fluidity.", icon: "zap" },
        { name: "Instant Agent DM Prewarm & Live Feedback", description: "Preloads EmbeddingGemma during idle mount with real-time warming indicators and <1ms deterministic intent fallback so voice commands and task starts respond immediately.", icon: "brain-circuit" },
        { name: "2x Faster Loading & Slimmer Bundles", description: "Tree-shook Lucide icon chunks, eliminated 1,444 SSR icon files, and pruned unused assets to cut initial route bundles by ~50%.", icon: "layers" },
        { name: "Closed-App Routine Push & Exact Resume Intervals", description: "Added background Web Push notifications for upcoming circadian tasks and timer completions, plus exact paused-interval resume support.", icon: "trophy" },
      ]
  },
  {
      version: "v2.5",
      date: "Day 12",
      features: [
        { name: "Zero-Latency WebGPU Auto-Categorization & Anti-Spam", description: "Real-time client-side EmbeddingGemma-300M keystroke classification, 0.88 cosine similarity routine de-duplication with 1-click merge, and anti-spam coin protection.", icon: "brain-circuit" },
        { name: "Smart Vector Co-Reformer Matchmaking", description: "Concatenated lifestyle vector profile ranking in VRAM paired with JEV TypeSafe synergy compatibility scoring and 1-click co-op sprint initiation.", icon: "users-2" },
        { name: "Closed-Loop Gaze Telemetry & Adaptive Pacing", description: "Rolling 2-minute distraction and blink-rate tracking with proactive JEV pauses, Agent DM voice interventions, and 20-20-20 / Box Breathing micro-resets.", icon: "camera" },
        { name: "Neural Memory Bank & Semantic RAG Search", description: "IndexedDB vector logs for completed sprints and Scribing journal entries with sub-20ms natural language search and JEV behavioral synthesis.", icon: "book-text" },
        { name: "Anti-Gaming Trust Audit for UPI Payouts", description: "Deterministic pre-redemption verification evaluating engagement telemetry, task velocities, and coin legitimacy via JEV SystemOne trust scoring.", icon: "trophy" },
      ]
  },
  {
      version: "v2.0",
      date: "Day 11",
      features: [
        { name: "Smart Productivity Coach", description: "Intelligent habit analysis, daily focus score, and personalized routine coaching to optimize your daily momentum.", icon: "brain-circuit" },
        { name: "Dynamic Insights & MOVERS Evaluation", description: "Deep behavioral analytics evaluating adherence to the MOVERS Protocol (Meditation, Oxygenation, Visualization, Exercise, Reading/Scribing) with personalized tactical coaching.", icon: "zap" },
        { name: "Serverless Resilience Guard", description: "20-second AbortController timeout protection and instant deterministic fallback to ensure non-blocking, reliable insights execution on Vercel.", icon: "layers" },
      ]
  },
  {
      version: "v1.9",
      date: "Day 10",
      features: [
        { name: "Zero-Knowledge Data Privacy (E2EE)", description: "Client-side AES-GCM 256-bit encryption for all personal tasks, calendar events, focus sessions, and direct messages. Stored ciphertexts are unreadable even to database admins and Firebase console viewers.", icon: "zap" },
        { name: "Reliable Multi-Tier Task Notifications", description: "Guaranteed notifications across all modern browsers via smart in-app scheduling, Service Worker background timers, and hourly server-side cloud push.", icon: "trophy" },
        { name: "Active Focus Session Alerts", description: "Background timer alerts reliably notify you when your focus session ends, even if you switch tabs, minimize the browser, or navigate elsewhere.", icon: "layers" },
      ]
  },
  {
      version: "v1.8",
      date: "Day 9",
      features: [
        { name: "Admin Redemption Alerts", description: "Real-time FCM push & system notifications sent to Shyam Pandey upon reward redemption.", icon: "trophy" },
        { name: "Native App UI Feel", description: "Disabled webpage-style text selection and drag callouts for a clean native app experience.", icon: "palette" },
        { name: "Timer Interface Refinement", description: "Streamlined timer screen interface and optimized control bindings.", icon: "layers" },
      ]
  },
  {
      version: "v1.7",
      date: "Day 8",
      features: [
        { name: "Off-Thread Gaze Control", description: "Hands-free navigation powered by a background Web Worker and BlazeFace camera eye-tracking.", icon: "camera" },
        { name: "Native Tactile Haptics", description: "Physical device vibrations for milestones, final 10s heartbeat, and expiration bursts.", icon: "zap" },
        { name: "Hydration & Breathing Ambient Synth", description: "Draining wave canvas backgrounds and Web Audio API synthesized liquid and meditation chimes.", icon: "brain-circuit" },
      ]
  },
  {
      version: "v1.6",
      date: "Day 7",
      features: [
        { name: "Gaming & Leisure Sync", description: "Daily routines now automatically include specialized 'Entertainment & Gaming' sessions to keep you refreshed throughout the day.", icon: "zap" },
        { name: "Clean Timer Experience", description: "Removed live status distractions from the timer screen to keep your focus sessions minimal and clean.", icon: "layers" },
      ]
  },

  {
      version: "v1.5",
      date: "Day 6",
      features: [
        { name: "Rewards & Gamification", description: "Earn Slake Credits and view your global leaderboard position in the new Achievement Center.", icon: "trophy" },
        { name: "Shareable Certificates", description: "Export high-quality achievement cards for hydration, diet, and productivity streaks directly to your phone.", icon: "palette" },
        { name: "Health & Biometrics", description: "Added BMI tracking and Google Fit bindings inside settings to contextualize your physical data.", icon: "heart-pulse" },
        { name: "JEV TypeSafe SystemOne Engine", description: "Upgraded our core AI engine to JEV TypeSafe SystemOne for faster, smarter weekly insight generation.", icon: "brain-circuit" },
      ]
  },
  {
      version: "v1.4",
      date: "Day 5",
      features: [
        { name: "Expert-Tuned Routines", description: "Completely overhauled all professional routines based on extensive research for maximum effectiveness.", icon: "clipboard-list" },
        { name: "Dashboard Redesign", description: "The Log Book dashboard now features a cleaner side-by-side layout for stats and charts.", icon: "pie-chart" },
        { name: "Brighter Days Ahead", description: "The home page header is now bigger, brighter, and sunnier on clear-weather days.", icon: "sun" },
        { name: "Final Bug Squash", description: "Implemented a definitive fix to permanently eliminate the task duplication bug.", icon: "bug" },
      ]
  },
    {
      version: "v1.3",
      date: "Day 4",
      features: [
        { name: "Modern Header Redesign", description: "The home page header now seamlessly blends with the content for a more modern, stacked appearance.", icon: "layers" },
        { name: "Enhanced Visuals", description: "Increased the visibility and animation speed of the clouds in the header for a more dynamic feel.", icon: "zap" },
        { name: "Core Stability Fix", description: "Resolved a persistent and critical bug that could cause task duplication, ensuring a stable and reliable routine.", icon: "sticky-note" },
      ]
  },
  {
      version: "v1.2",
      date: "Day 3",
      features: [
        { name: "Google Sign-In", description: "Users can now sign in using their Google accounts for a faster and more secure login experience.", icon: "users-2" },
        { name: "Cloud Sync Control", description: "Added a 'Cloud Sync' toggle in settings to give users control over their data synchronization.", icon: "cloud" },
        { name: "Mobile UX Overhaul", description: "Disabled text selection and fixed horizontal scrolling to provide a more native app-like feel on mobile devices.", icon: "palette" },
      ]
  },
  {
      version: "v1.1",
      date: "Day 2",
      features: [
        { name: "Calendar Scheduling", description: "Added an event calendar to schedule tasks for specific days, which sync with the daily routine.", icon: "calendar" },
        { name: "Bug Fixes & Stability", description: "Resolved several Firestore indexing errors and improved guest mode fallback.", icon: "sticky-note" },
      ]
  },
  {
    version: "v1.0",
    date: "Day 1",
    features: [
        { name: "Log Book", description: "Renamed 'History' to 'Log Book' and added task completion time and duration.", icon: "book-text" },
        { name: "AI Routine Generation", description: "Generate personalized task routines based on your profession.", icon: "wand-sparkles" },
        { name: "UI/UX Enhancements", description: "Improved visual feedback for AI generation and added scroll indicators.", icon: "palette" },
    ]
  },
];

const iconMap: { [key: string]: React.ElementType } = {
  "clipboard-list": ClipboardList,
  "pie-chart": PieChart,
  sun: Sun,
  bug: Bug,
  layers: Layers,
  zap: Zap,
  "sticky-note": StickyNote,
  "users-2": Users2,
  cloud: Cloud,
  palette: Palette,
  calendar: Calendar,
  "book-text": BookText,
  "wand-sparkles": Sparkles,
  "trophy": Trophy,
  "heart-pulse": HeartPulse,
  "brain-circuit": BrainCircuit,
  camera: Camera,
};


export default function HamburgerMenu({ white = false }: { white?: boolean }) {
  const { user, signOut } = useAuth();
  const router = useRouter();
  const [isChangelogOpen, setIsChangelogOpen] = useState(false);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [navigatingTo, setNavigatingTo] = useState<string | null>(null);

  useEffect(() => {
    if (isMenuOpen) {
      ['/history', '/logbook', '/routine', '/calendar', '/settings', '/reformers', '/about'].forEach((p) => {
        try {
          router.prefetch(p);
        } catch {}
      });
    } else {
      setNavigatingTo(null);
    }
  }, [isMenuOpen, router]);

  const handleLogout = async () => {
    try {
      await signOut();
      router.push('/auth');
    } catch (error) {
      console.error("Logout failed:", error);
      router.push('/auth');
    }
  };
  
  const navigateTo = (path: string) => {
    setNavigatingTo(path);
    triggerNavigationProgress();
    router.push(path);
    setTimeout(() => {
      setIsMenuOpen(false);
      setNavigatingTo(null);
    }, 120);
  }

  const openChangelog = () => {
    setIsMenuOpen(false);
    setIsChangelogOpen(true);
  }

  return (
    <>
      <Sheet open={isMenuOpen} onOpenChange={setIsMenuOpen}>
        <SheetTrigger asChild>
            <Button 
                variant="ghost" 
                size="icon" 
                className={cn(
                    "transition-colors",
                    white 
                        ? "text-white/80 hover:text-white hover:bg-white/10" 
                        : "text-foreground/80 hover:text-foreground hover:bg-accent"
                )}
            >
                <Menu className="h-6 w-6" />
                <span className="sr-only">Toggle menu</span>
            </Button>
        </SheetTrigger>
        <SheetContent side="right" className="flex flex-col">
          <SheetHeader className="flex flex-row justify-between items-center">
            <SheetTitle className="font-headline text-2xl">Menu</SheetTitle>
            <SheetClose asChild>
                <Button variant="ghost" size="icon">
                    <X className="h-6 w-6" />
                </Button>
            </SheetClose>
          </SheetHeader>
          <div className="py-4">
            {user && (
              <Button variant="outline" className="w-full justify-start gap-3 h-auto p-3 hover:border-primary/50 transition-all" onClick={() => navigateTo('/reformers')}>
                <div className="flex items-center gap-3 flex-1 min-w-0 text-left">
                  <User className="h-5 w-5 text-primary" />
                  <span className="text-sm font-bold text-foreground truncate">
                    {user.displayName || "My Profile"}
                  </span>
                </div>
                <Badge variant="secondary" className="text-[10px] bg-primary/10 text-primary border-none">REFORMER</Badge>
              </Button>
            )}
          </div>
          <ScrollArea className="flex-1 pr-4">
            <div className="space-y-4">
              {[
                { label: "Task Log Book", icon: BookText, action: () => navigateTo('/history'), path: '/history' },
                { label: "Customize Routine", icon: ClipboardList, action: () => navigateTo('/routine'), path: '/routine' },
                { label: "Event Calendar", icon: Calendar, action: () => navigateTo('/calendar'), path: '/calendar' },
                { label: "Settings", icon: Settings, action: () => navigateTo('/settings'), path: '/settings' },
                { label: "What's New", icon: Sparkles, action: openChangelog, path: '' },
                { label: "About", icon: Info, action: () => navigateTo('/about'), path: '/about' },
              ].map(({ label, icon: Icon, action, path }) => (
                <Button key={label} variant="ghost" onClick={action} className="w-full justify-start gap-2">
                  <Icon className="h-5 w-5" />
                  <span>{label}</span>
                  {path && navigatingTo === path && <Loader2 className="h-4 w-4 ml-auto animate-spin text-primary" />}
                </Button>
              ))}
            </div>
          </ScrollArea>
          <SheetFooter className="mt-auto pt-4">
            <Button onClick={handleLogout} variant="outline" className="w-full">
            <LogOut className="mr-2 h-4 w-4" />
            Logout
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
      
      <Dialog open={isChangelogOpen} onOpenChange={setIsChangelogOpen}>
        <DialogContent className="sm:max-w-[425px]">
            <DialogHeader>
              <DialogTitle className="font-headline text-2xl flex items-center gap-2">
                  <Sparkles className="text-primary"/>
                  What's New
              </DialogTitle>
              <DialogDescription>
                A timeline of all the awesome features we've added to the app.
              </DialogDescription>
            </DialogHeader>
            <ScrollArea className="max-h-[60vh] pr-4">
              <div className="space-y-6">
                {changelog.map((entry) => (
                  <div key={entry.version}>
                      <div className="flex items-center gap-3 mb-3">
                          <Badge variant="secondary">{entry.version}</Badge>
                          <p className="text-sm text-muted-foreground">{entry.date}</p>
                      </div>
                      <div className="space-y-3">
                          {entry.features.map(feature => {
                              const IconComponent = iconMap[feature.icon];
                              return (
                                <div key={feature.name} className="flex gap-4 p-3 rounded-lg border bg-card/50">
                                    {IconComponent && <IconComponent className="h-5 w-5 text-primary mt-1" />}
                                    <div>
                                        <p className="font-semibold">{feature.name}</p>
                                        <p className="text-sm text-muted-foreground">{feature.description}</p>
                                    </div>
                                </div>
                              )
                          })}
                      </div>
                  </div>
                ))}
              </div>
            </ScrollArea>
        </DialogContent>
      </Dialog>
    </>
  );
}
