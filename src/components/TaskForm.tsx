"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useRouter } from "next/navigation";
import { Play, Users, Plus, Clock, FolderSearch, Search, Sparkles, CheckCircle2, BookMarked, Coins, ChevronDown, ChevronUp, BrainCircuit, X } from 'lucide-react';
import React, { useState, useRef, useEffect, useCallback, useMemo } from "react";
import type { UseEmblaCarouselType } from 'embla-carousel-react';
type CarouselApi = any; 
import { format, isToday, parseISO } from "date-fns";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Separator } from "./ui/separator";
import { useTasks, useCalendarEvents } from "@/hooks/useFirestore";
import { useRoutineStore } from "@/hooks/useRoutineStore";
import AddTaskDialog from "./AddTaskDialog";
import type { UserPresetTask, Preset } from "@/types";
import { cn } from "@/lib/utils";
import { categoryConfig } from "@/lib/routines";
import { getLocalDateString, getCachedDailyCoins, setCachedDailyCoins } from "@/lib/dailyCoins";
import { getTaskIcon } from "@/lib/iconMap";
import {
  DAILY_LIFE_TASKS,
  DAILY_LIFE_TASK_DOMAIN_GROUPS,
  DailyLifeDomainGroup,
  DailyLifeTaskSpec,
  searchDailyLifeCatalog,
  findCatalogTaskByTitleOrUtterance,
} from "@/config/dailyLifeCatalog";
import { useToast } from "@/hooks/use-toast";
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from "./ui/carousel";
import { Slider } from "./ui/slider";
import { Badge } from "./ui/badge";
import { ScrollArea } from "./ui/scroll-area";
import { useProfile } from "@/hooks/useProfile";
import { useAuth } from "@/hooks/useAuth";
import { useCoOpSession } from "@/hooks/useCoOpSession";
import { Skeleton } from "./ui/skeleton";
import TaskDeletion from "./TaskDeletion";
import { useActiveTimer } from "@/hooks/useActiveTimer";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@/components/ui/context-menu"
import VoiceInput from "./VoiceInput";
import { db } from "@/lib/firebase";
import { collection, query, where, onSnapshot, limit } from "firebase/firestore";

const formSchema = z.object({
  taskName: z.string().min(1, {
    message: "Task name cannot be empty.",
  }),
  duration: z.coerce.number().min(1, {
    message: "Duration must be at least 1 minute.",
  }),
  category: z.string().optional(),
});

function formatDuration(minutes: number): string {
  if (isNaN(minutes) || minutes <= 0) return "0m";
  const totalSec = Math.round(minutes * 60);
  if (totalSec < 60) return `${totalSec}s`;
  const totalMins = Math.floor(totalSec / 60);
  const extraSec = totalSec % 60;
  if (totalMins >= 60) {
    const hours = Math.floor(totalMins / 60);
    const remainingMinutes = totalMins % 60;
    return remainingMinutes === 0 ? `${hours}h` : `${hours}h ${remainingMinutes}m`;
  }
  return extraSec > 0 ? `${totalMins}m ${extraSec}s` : `${totalMins}m`;
}

export default function TaskForm() {
  const router = useRouter();
  const { tasks: loggedTasks, addTask } = useTasks();
  const { presetTasks, loading, addPresetTask, updatePresetTask, deletePresetTask, categoryTimeRanges, activeCategory, isDefaultTask } = useRoutineStore();
  const { events } = useCalendarEvents();
  const { profile } = useProfile();
  const { toast } = useToast();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [taskToEdit, setTaskToEdit] = useState<(UserPresetTask & { category: string }) | undefined>(undefined);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [libraryQuery, setLibraryQuery] = useState("");
  const [libraryDomain, setLibraryDomain] = useState<DailyLifeDomainGroup | "ALL">("ALL");
  const libraryRef = useRef<HTMLDivElement>(null);
  const customTaskFormRef = useRef<HTMLDivElement>(null);
  const [carouselApi, setCarouselApi] = useState<CarouselApi | undefined>()
  const [selectedIndex, setSelectedIndex] = useState(0)
  const [scrollSnaps, setScrollSnaps] = useState<number[]>([])
  const { user } = useAuth();
  const { profileData } = useProfile();
  const { createSession, joinSession } = useCoOpSession();
  const [incomingSession, setIncomingSession] = useState<any>(null);
  const { activeTimer, clearTimer } = useActiveTimer();
  const [showActiveTimerAlert, setShowActiveTimerAlert] = useState(false);
  const [pendingStartParams, setPendingStartParams] = useState<{
    task: string;
    duration: string;
    category?: string;
    color?: string;
    coOpSessionId?: string;
    joinSessionId?: string;
  } | null>(null);

  const triggerTaskStart = (params: {
    task: string;
    duration: string;
    category?: string;
    color?: string;
    coOpSessionId?: string;
    joinSessionId?: string;
  }) => {
    if (activeTimer) {
      setPendingStartParams(params);
      setShowActiveTimerAlert(true);
    } else {
      executeTaskStart(params);
    }
  };

  const executeTaskStart = async (params: {
    task: string;
    duration: string;
    category?: string;
    color?: string;
    coOpSessionId?: string;
    joinSessionId?: string;
  }) => {
    if (params.joinSessionId) {
      try {
        await joinSession(params.joinSessionId);
      } catch (e) {
        console.error("Failed to join session:", e);
      }
    }

    const urlParams = new URLSearchParams({
      task: params.task,
      duration: params.duration,
      forceRestart: "true",
      autoStart: "true",
    });
    if (params.category) urlParams.append("category", params.category);
    if (params.color) urlParams.append("color", params.color);
    if (params.coOpSessionId) urlParams.append("coOpSessionId", params.coOpSessionId);
    if (params.joinSessionId && !params.coOpSessionId) urlParams.append("coOpSessionId", params.joinSessionId);

    router.push(`/timer?${urlParams.toString()}`);
  };

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      taskName: "",
      duration: 25,
    },
  });

  const mergedTasks = useMemo(() => {
    const newPresetTasks: Preset = JSON.parse(JSON.stringify(presetTasks || {}));
    const todaysEvents = events.filter(e => e.date && typeof e.date === 'string' && isToday(parseISO(e.date)));

    if (todaysEvents.length > 0) {
      const eventCategory = "Today's Events";
      if (!newPresetTasks[eventCategory]) {
        newPresetTasks[eventCategory] = { color: 'bg-amber-800 text-amber-100', tasks: [] };
      }

      todaysEvents.forEach(event => {
        const eventDate = parseISO(event.date);
        const eventAsTask: UserPresetTask = {
          id: event.id,
          name: event.name,
          duration: event.duration,
          icon: event.icon,
          isEvent: true,
          category: eventCategory,
          order: eventDate.getHours() * 100 + eventDate.getMinutes(), // Sort by time
        };
        const existingIndex = newPresetTasks[eventCategory].tasks.findIndex(t => t.id === event.id);
        if (existingIndex > -1) {
          newPresetTasks[eventCategory].tasks[existingIndex] = eventAsTask;
        } else {
          newPresetTasks[eventCategory].tasks.push(eventAsTask);
        }
      });
    }

    const todayStr = getLocalDateString();
    const completedCounts: Record<string, number> = {};
    loggedTasks.forEach(t => {
      if (t.completed && t.createdAt) {
        const taskDateStr = typeof t.createdAt === 'string'
          ? getLocalDateString(new Date(t.createdAt))
          : '';
        if (taskDateStr === todayStr || (typeof t.createdAt === 'string' && t.createdAt.startsWith(todayStr))) {
          completedCounts[t.name] = (completedCounts[t.name] || 0) + 1;
        }
      }
    });

    const sortedCategoryNames = Object.keys(newPresetTasks).sort((a, b) => {
      if (a === "Today's Events") return -1;
      if (b === "Today's Events") return 1;
      
      const timeA = categoryTimeRanges[a]?.start.getTime() || 0;
      const timeB = categoryTimeRanges[b]?.start.getTime() || 0;
      
      if (timeA !== timeB) {
        return timeA - timeB;
      }
      
      // Secondary sort by order if times are equal or both 0
      const orderA = categoryConfig[a]?.order ?? 99;
      const orderB = categoryConfig[b]?.order ?? 99;
      return orderA - orderB;
    });

    const sortedPreset: Preset = {};
    sortedCategoryNames.forEach(categoryName => {
      sortedPreset[categoryName] = newPresetTasks[categoryName];
      sortedPreset[categoryName].tasks.sort((a, b) => (a.order || 0) - (b.order || 0));

      sortedPreset[categoryName].tasks.forEach((task: any) => {
        const count = completedCounts[task.name] || 0;
        if (count > 0) {
          task.isCompleted = true;
          completedCounts[task.name] = count - 1;
        } else {
          task.isCompleted = false;
        }
      });
    });

    return sortedPreset;
  }, [presetTasks, events, categoryTimeRanges, loggedTasks]);

  const scrollTo = useCallback(
    (index: number) => carouselApi && carouselApi.scrollTo(index),
    [carouselApi]
  )

  const onSelect = useCallback(() => {
    if (!carouselApi) return
    setSelectedIndex(carouselApi.selectedScrollSnap())
  }, [carouselApi, setSelectedIndex])

  useEffect(() => {
    if (!carouselApi) return
    onSelect()
    setScrollSnaps(carouselApi.scrollSnapList())
    carouselApi.on('select', onSelect)
    carouselApi.on('reInit', () => {
      onSelect();
      setScrollSnaps(carouselApi.scrollSnapList());
    });
    return () => {
      if (carouselApi) {
        carouselApi.off('select', onSelect)
        carouselApi.off('reInit', onSelect)
      }
    }
  }, [carouselApi, setScrollSnaps, onSelect]);

  useEffect(() => {
    if (carouselApi) {
      carouselApi.reInit();
    }
  }, [mergedTasks, carouselApi]);

  useEffect(() => {
    if (!carouselApi || Object.keys(mergedTasks).length === 0) return;

    const categoryKeys = Object.keys(mergedTasks);
    const activeKey = categoryKeys.includes("Today's Events") ? "Today's Events" : activeCategory;

    if (activeKey) {
      let targetIndex = categoryKeys.findIndex(category => category === activeKey);
      if (targetIndex !== -1) {
        const activeBlockTasks = mergedTasks[activeKey]?.tasks || [];
        const allActiveCompleted =
          activeBlockTasks.length > 0 && activeBlockTasks.every((t: any) => t.isCompleted);

        if (allActiveCompleted) {
          // Advance to the next time block that still has incomplete tasks
          for (let offset = 1; offset < categoryKeys.length; offset++) {
            const candidateIdx = (targetIndex + offset) % categoryKeys.length;
            const candidateKey = categoryKeys[candidateIdx];
            const candidateTasks = mergedTasks[candidateKey]?.tasks || [];
            if (candidateTasks.some((t: any) => !t.isCompleted)) {
              targetIndex = candidateIdx;
              break;
            }
          }
        }
        scrollTo(targetIndex);
      }
    } else {
      scrollTo(0);
    }
  }, [carouselApi, mergedTasks, activeCategory, scrollTo]);
 
  // Listen for incoming Co-op Sessions
  useEffect(() => {
    if (!user?.uid || !profileData?.coWorkerId) {
      setIncomingSession(null);
      return;
    }
    
    const q = query(
      collection(db, "coop_sessions"),
      where("participants", "array-contains", user.uid)
    );

    const unsub = onSnapshot(q, (snap: any) => {
      if (!snap.empty) {
        const now = Date.now();
        const TWO_HOURS_MS = 2 * 60 * 60 * 1000;
        const activeDocs = snap.docs
          .map((d: any) => ({ id: d.id, ...d.data() }))
          .filter((d: any) => {
            if (d.status === "finished" || d.createdBy === user.uid) return false;
            if (d.status === "running" && d.expectedEndTime && d.expectedEndTime <= now) return false;
            const idParts = String(d.id || "").split("_");
            const createdTs = d.startTime || (idParts.length > 1 ? parseInt(idParts[idParts.length - 1], 10) : 0);
            if (createdTs && !isNaN(createdTs) && (now - createdTs > TWO_HOURS_MS)) return false;
            return true;
          })
          .sort((a: any, b: any) => {
            const tsA = a.startTime || parseInt(String(a.id || "").split("_").pop() || "0", 10) || 0;
            const tsB = b.startTime || parseInt(String(b.id || "").split("_").pop() || "0", 10) || 0;
            return tsA - tsB;
          });
        
        if (activeDocs.length > 0) {
          setIncomingSession(activeDocs[activeDocs.length - 1]);
        } else {
          setIncomingSession(null);
        }
      } else {
        setIncomingSession(null);
      }
    }, (error) => {
      console.warn("Co-op session listener failed:", error);
    });

    return () => unsub();
  }, [user?.uid, profileData?.coWorkerId]);

  const handleOpenDialog = (task?: UserPresetTask, category?: string) => {
    const initialTask = task && category ? { ...task, category } : category ? { category } as any : undefined;
    setTaskToEdit(initialTask);
    setIsDialogOpen(true);
  };

  const handleSaveTask = async (
    taskData: Omit<UserPresetTask, 'id' | 'order'> & { category: string },
    taskId?: string
  ) => {
    if (taskId) {
      await updatePresetTask(taskId, taskData);
    } else {
      await addPresetTask(taskData, profile);
    }
  };

  const handleDeleteTask = async (taskId: string) => {
    await deletePresetTask(taskId);
    setIsDialogOpen(false);
  };

  const createCoOpSessionIfPaired = useCallback(
    async (taskName: string, durationMinutes: number) => {
      if (!profileData?.coWorkerId || !user?.uid) return undefined;
      try {
        const sessionId = await createSession({
          taskName,
          initialDuration: durationMinutes,
          participants: [user.uid, profileData.coWorkerId],
          createdBy: user.uid,
          status: "running",
          isPaused: false,
          expectedEndTime: Date.now() + durationMinutes * 60 * 1000,
        });
        return sessionId || undefined;
      } catch (e) {
        console.error("Co-op session creation failed:", e);
        return undefined;
      }
    },
    [profileData?.coWorkerId, user?.uid, createSession]
  );

  async function onSubmit(values: z.infer<typeof formSchema>) {
    const coOpSessionId = await createCoOpSessionIfPaired(values.taskName, values.duration);

    let color = undefined;
    const resolvedCategory =
      values.category || findCatalogTaskByTitleOrUtterance(values.taskName)?.category;
    if (resolvedCategory) {
      const categoryData = mergedTasks[resolvedCategory];
      if (categoryData && categoryData.color) {
        const colorClassMatch = categoryData.color.match(/bg-[a-z]+-\d+/);
        if (colorClassMatch && colorClassMatch[0]) {
          color = colorClassMatch[0];
        }
      }
    }

    triggerTaskStart({
      task: values.taskName,
      duration: values.duration.toString(),
      category: resolvedCategory,
      color,
      coOpSessionId,
    });
  }

  const categoriesWithColors = Object.entries(mergedTasks).map(([name, { color }]) => ({ name, color }));

  const selectQuickStartTask = (task: UserPresetTask, category: string) => {
    form.setValue("taskName", task.name);
    form.setValue("duration", task.duration);
    form.setValue("category", category);
    if (customTaskFormRef.current) {
      customTaskFormRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }

  const watchedCustomTaskName = form.watch("taskName");

  const filteredLibraryTasks = useMemo(() => {
    return searchDailyLifeCatalog(libraryQuery, {
      domainGroup: libraryDomain,
      tasksOnly: true,
    });
  }, [libraryQuery, libraryDomain]);

  const customTaskSuggestions = useMemo(() => {
    const q = (watchedCustomTaskName || "").trim();
    if (q.length < 2) return [];
    return searchDailyLifeCatalog(q, { tasksOnly: true, limit: 5 });
  }, [watchedCustomTaskName]);

  const handleStartCatalogTask = async (spec: DailyLifeTaskSpec) => {
    const mins = Math.max(1, spec.durationMinutes || 5);
    const coOpSessionId = await createCoOpSessionIfPaired(spec.taskTitle, mins);
    triggerTaskStart({
      task: spec.taskTitle,
      duration: mins.toString(),
      category: spec.category,
      coOpSessionId,
    });
  };

  const handleQuickLogCatalogTask = async (spec: DailyLifeTaskSpec) => {
    const earnedCoins = spec.coinsAwarded || 15;
    if (!user?.uid) {
      toast({
        title: "Sign in to Log Habit",
        description: `Sign in to save "${spec.taskTitle}" and earn +${earnedCoins} Slake Coins.`,
      });
      return;
    }

    await addTask({
      name: spec.taskTitle,
      duration: spec.durationMinutes || 0,
      initialDuration: spec.durationMinutes || 0,
      completed: true,
      category: spec.category,
      earnedCoins,
      isVerifiedForCoins: true,
    });

    try {
      const todayStr = getLocalDateString();
      const { amount } = getCachedDailyCoins();
      setCachedDailyCoins(amount + earnedCoins, todayStr);
    } catch {}

    toast({
      title: "Habit Conquered! ✨",
      description: `+${earnedCoins} Slake Coins earned for ${spec.taskTitle}!`,
    });
  };

  const handlePrefillCatalogTask = (spec: DailyLifeTaskSpec) => {
    form.setValue("taskName", spec.taskTitle);
    form.setValue("duration", Math.max(1, spec.durationMinutes || 5));
    form.setValue("category", spec.category);
    if (customTaskFormRef.current) {
      customTaskFormRef.current.scrollIntoView({ behavior: "smooth" });
    }
  };

  const hasTasks = useMemo(() =>
    Object.keys(mergedTasks).length > 0 && Object.values(mergedTasks).some(cat => cat.tasks.length > 0),
    [mergedTasks]
  );

  const renderSkeleton = () => (
    <div className="p-1">
      <Card className="flex flex-col rounded-2xl h-[310px] sm:h-[320px]">
        <CardHeader className="p-4 flex flex-row items-center justify-between">
          <div className="w-1/2 space-y-2">
            <Skeleton className="h-5 w-3/4" />
            <Skeleton className="h-3 w-1/2" />
          </div>
          <Skeleton className="h-6 w-20" />
        </CardHeader>
        <CardContent className="p-3 pt-3 flex-grow overflow-hidden space-y-2">
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </CardContent>
        <CardFooter className="p-3 pt-0 mt-auto">
          <Skeleton className="h-10 w-full" />
        </CardFooter>
      </Card>
    </div>
  );

  return (
    <>
      <div className="space-y-4 sm:space-y-6">
        {incomingSession && (
          <div className="bg-primary text-primary-foreground p-4 rounded-2xl shadow-xl flex flex-col gap-3 animate-in slide-in-from-top-4 duration-500 border-2 border-white/20">
            <div className="flex items-center gap-3">
              <Users className="w-5 h-5" />
              <div className="flex-1">
                <p className="text-[10px] font-black uppercase tracking-widest opacity-70 leading-none mb-1">Incoming Co-op Task</p>
                <p className="text-sm font-black leading-tight">{incomingSession.taskName}</p>
              </div>
              <Badge variant="outline" className="border-black/20 text-primary-foreground font-bold">
                {incomingSession.status === "running" ? "LIVE" : "READY"}
              </Badge>
            </div>
            <div className="flex gap-2">
              <Button 
                onClick={() => {
                  triggerTaskStart({
                    task: incomingSession.taskName,
                    duration: incomingSession.initialDuration.toString(),
                    joinSessionId: incomingSession.id
                  });
                }}
                className="flex-1 bg-background text-primary hover:bg-background/90 font-black h-10"
              >
                JOIN & START TOGETHER
              </Button>
            </div>
          </div>
        )}
        <div className="px-2 flex justify-between items-center gap-2">
          <div className="min-w-0">
            <h2 className="font-headline text-2xl sm:text-3xl text-white drop-shadow-md">Quick Start Tasks</h2>
            <p className="text-white/70 text-sm sm:text-base font-medium">Select a preset task, browse 140 daily tasks, or add your own.</p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setLibraryOpen((prev) => !prev);
                setTimeout(() => {
                  libraryRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
                }, 80);
              }}
              className="h-10 px-3 rounded-full bg-primary/15 hover:bg-primary/25 text-primary border-primary/30 backdrop-blur-md text-xs font-bold gap-1.5"
              title="Browse 140 Daily Life Tasks"
            >
              <BookMarked className="w-4 h-4" />
              <span className="hidden sm:inline">Library ({DAILY_LIFE_TASKS.length})</span>
              <span className="sm:hidden">{DAILY_LIFE_TASKS.length}</span>
            </Button>
            <VoiceInput />
          </div>
        </div>

        {loading ? renderSkeleton() : hasTasks ? (
          <Carousel
            setApi={setCarouselApi}
            opts={{
              align: "start",
            }}
            className="w-full"
          >
            <CarouselContent>
              {Object.entries(mergedTasks).map(([category, { tasks, color }]) => {
                const timeRange = categoryTimeRanges[category];
                const isCurrent = category === activeCategory;
                return (
                  <CarouselItem key={category} className="basis-full">
                    <div className="p-1">
                      <Card className={cn("overflow-hidden flex flex-col rounded-2xl h-[310px] sm:h-[320px] border-border/70", isCurrent && "shadow-lg")}>
                        <CardHeader className={cn("p-4 flex flex-row items-center justify-between gap-3 min-w-0", color)}>
                          <div className="min-w-0 flex-1">
                            <CardTitle className="font-headline text-lg truncate">{category}</CardTitle>
                            {timeRange && (
                              <CardDescription className="text-xs text-inherit opacity-80 truncate">
                                {format(timeRange.start, 'p')} - {format(timeRange.end, 'p')}
                              </CardDescription>
                            )}
                          </div>
                          <Badge variant="secondary" className="shrink-0 whitespace-nowrap flex items-center gap-1.5 font-semibold text-xs px-2.5 py-1 rounded-full">
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                            <span className="whitespace-nowrap">{formatDuration(tasks.reduce((acc, task) => acc + task.duration, 0))}</span>
                          </Badge>
                        </CardHeader>
                        <CardContent className="p-3 pt-3 flex-grow overflow-hidden">
                          <ScrollArea className="h-full w-full">
                            <div className="space-y-2 pr-2.5">
                              {tasks.map((task: any, index: number) => {
                                const Icon = getTaskIcon(task.icon as string, BrainCircuit);
                                const isEventTask = task.isEvent;
                                const isCompleted = task.isCompleted;
                                return (
                                  <div key={task.id || `${task.name}-${index}`} className="w-full min-w-0 flex items-center gap-2">
                                    <Button
                                      key={task.id || `${task.name}-${index}`}
                                      variant="outline"
                                      title={task.name}
                                      aria-label={`Select task: ${task.name}, duration ${formatDuration(task.duration)}`}
                                      className={cn("min-w-0 flex-1 justify-between items-center gap-2.5 min-h-[44px] h-auto py-2 px-3 sm:px-3.5 rounded-2xl border-border/70 hover:border-primary/50 bg-card/60 transition-all text-left",
                                        {
                                          "bg-primary/20 hover:bg-primary/30 border-primary/50": isEventTask,
                                          "opacity-50 grayscale": isCompleted
                                        })}
                                      onClick={() => selectQuickStartTask(task, category)}
                                      onDoubleClick={() => task.id && !isEventTask && !isDefaultTask(task) && handleOpenDialog(task, category)}
                                    >
                                      <div className="flex items-center gap-2.5 min-w-0 flex-1 py-0.5">
                                        <Icon className="w-4 h-4 shrink-0 text-muted-foreground" />
                                        <span className={cn("text-left text-xs sm:text-sm font-medium text-foreground line-clamp-2 break-words leading-tight sm:leading-snug", isCompleted && "line-through text-muted-foreground")}>
                                          {task.name}
                                        </span>
                                      </div>
                                      <span className="text-xs font-semibold text-muted-foreground whitespace-nowrap shrink-0 ml-2 self-center">{formatDuration(task.duration)}</span>
                                    </Button>
                                    {!isCompleted && (
                                      <Button 
                                        size="icon" 
                                        variant="secondary"
                                        title={`Start ${task.name}`}
                                        aria-label={`Start task: ${task.name}`}
                                        className="shrink-0 h-10 w-10 sm:h-11 sm:w-11 min-w-[40px] sm:min-w-[44px] rounded-2xl bg-primary/10 hover:bg-primary text-primary hover:text-primary-foreground border border-primary/20 transition-all duration-200 active:scale-95 shadow-sm flex items-center justify-center self-center"
                                         onClick={async () => {
                                           let colorVal = undefined;
                                           const categoryData = mergedTasks[category];
                                           if (categoryData && categoryData.color) {
                                             const colorClassMatch = categoryData.color.match(/bg-[a-z]+-\d+/);
                                             if (colorClassMatch && colorClassMatch[0]) {
                                               colorVal = colorClassMatch[0];
                                             }
                                           }

                                           const coOpSessionId = await createCoOpSessionIfPaired(task.name, task.duration);

                                           triggerTaskStart({
                                             task: task.name,
                                             duration: task.duration.toString(),
                                             category: category,
                                             color: colorVal,
                                             coOpSessionId
                                           });
                                         }}
                                      >
                                        <Play className="w-4 h-4 fill-current ml-0.5" />
                                      </Button>
                                    )}
                                  </div>
                                );
                              })}

                            </div>
                          </ScrollArea>
                        </CardContent>
                        {category !== "Today's Events" && (
                          <CardFooter className="p-3 pt-0 mt-auto">
                            <Button variant="ghost" className="w-full border-dashed border-2 rounded-2xl h-10 hover:border-primary/50 text-xs font-medium" onClick={() => handleOpenDialog(undefined, category)}>
                              <Plus className="w-4 h-4 mr-2" /> Add Task
                            </Button>
                          </CardFooter>
                        )}
                      </Card>
                    </div>
                  </CarouselItem>
                )
              })}
            </CarouselContent>
            <CarouselPrevious />
            <CarouselNext />
          </Carousel>
        ) : (
          <div className="bg-card border border-border shadow-sm rounded-2xl flex flex-col items-center justify-center h-[300px] p-8 text-center">
            <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mb-4">
              <FolderSearch className="h-8 w-8 text-primary opacity-80" />
            </div>
            <h3 className="text-xl font-bold text-foreground mb-2">No Tasks Found</h3>
            <p className="text-muted-foreground text-sm max-w-sm mb-6 leading-relaxed">
              This routine is currently empty. Start by adding tasks in the routine section to organize your day.
            </p>
            <Button variant="default" size="lg" className="px-8 shadow-lg shadow-primary/20" asChild>
              <Link href="/routine">Customize Routine</Link>
            </Button>
          </div>
        )}

        {hasTasks && (
          <div className="flex justify-center gap-2 mt-4">
            {scrollSnaps.map((_, index) => (
              <button
                key={index}
                onClick={() => scrollTo(index)}
                className={cn(
                  "h-2 w-2 rounded-full transition-all duration-300",
                  index === selectedIndex ? "w-4 bg-primary" : "bg-muted"
                )}
                aria-label={`Go to slide ${index + 1}`}
              />
            ))}
          </div>
        )}

        <div className="my-2" />
        <Separator />
        <div className="my-2" />

        {/* Searchable Daily Life Task Library (DL-001 through DL-140) */}
        <div ref={libraryRef} className="scroll-mt-24">
          <Card className="rounded-2xl border-border/70 overflow-hidden">
            <button
              type="button"
              onClick={() => setLibraryOpen((v) => !v)}
              className="w-full px-4 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-muted/40 transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="h-9 w-9 rounded-xl bg-primary/15 border border-primary/25 flex items-center justify-center shrink-0">
                  <BookMarked className="w-4 h-4 text-primary" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-headline text-base sm:text-lg font-bold truncate">
                      Daily Life Task Library
                    </span>
                    <Badge variant="secondary" className="text-[10px] font-mono shrink-0">
                      {DAILY_LIFE_TASKS.length} Tasks
                    </Badge>
                  </div>
                  <p className="text-xs text-muted-foreground truncate">
                    14 domain groups • Instant start timers &amp; 1-tap quick habit logs
                  </p>
                </div>
              </div>
              {libraryOpen ? (
                <ChevronUp className="w-4 h-4 text-muted-foreground shrink-0" />
              ) : (
                <ChevronDown className="w-4 h-4 text-muted-foreground shrink-0" />
              )}
            </button>

            {libraryOpen && (
              <CardContent className="pt-0 pb-4 px-4 space-y-3 border-t border-border/50">
                <div className="flex items-center gap-2 pt-3">
                  <div className="relative flex-1">
                    <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                    <Input
                      value={libraryQuery}
                      onChange={(e) => setLibraryQuery(e.target.value)}
                      placeholder="Search tasks or phrases (e.g. chai, wash dishes, leetcode, yoga, vitamins)..."
                      className="pl-9 h-9 rounded-xl text-xs sm:text-sm"
                    />
                  </div>
                  {libraryQuery && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => setLibraryQuery("")}
                      className="h-9 w-9 rounded-xl shrink-0"
                      title="Clear search"
                    >
                      <X className="w-4 h-4" />
                    </Button>
                  )}
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-hide">
                  <button
                    type="button"
                    onClick={() => setLibraryDomain("ALL")}
                    className={cn(
                      "px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap border transition-colors",
                      libraryDomain === "ALL"
                        ? "bg-primary text-primary-foreground border-primary font-bold"
                        : "bg-card text-muted-foreground border-border hover:border-primary/40"
                    )}
                  >
                    All ({DAILY_LIFE_TASKS.length})
                  </button>
                  {DAILY_LIFE_TASK_DOMAIN_GROUPS.map((group) => (
                    <button
                      key={group}
                      type="button"
                      onClick={() => setLibraryDomain(group)}
                      className={cn(
                        "px-2.5 py-1 rounded-full text-[11px] font-medium whitespace-nowrap border transition-colors",
                        libraryDomain === group
                          ? "bg-primary text-primary-foreground border-primary font-bold"
                          : "bg-card text-muted-foreground border-border hover:border-primary/40"
                      )}
                    >
                      {group}
                    </button>
                  ))}
                </div>

                <ScrollArea className="h-[290px] w-full pr-1">
                  <div className="space-y-2 pr-2.5">
                    {filteredLibraryTasks.length === 0 ? (
                      <p className="text-xs text-muted-foreground text-center py-8">
                        No matching tasks for "{libraryQuery}". You can start it below as a custom task.
                      </p>
                    ) : (
                      filteredLibraryTasks.map((spec) => {
                        const SpecIcon = getTaskIcon(spec.icon, Sparkles);
                        const isQuickLog = spec.intent === "TASK_LOG_QUICK";
                        return (
                          <div
                            key={spec.taskId}
                            className="w-full min-w-0 flex items-center gap-2"
                          >
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => handlePrefillCatalogTask(spec)}
                              title={`Prefill ${spec.taskTitle} (${spec.utterances.join(", ")})`}
                              className="min-w-0 flex-1 justify-between items-center gap-2.5 min-h-[46px] h-auto py-2 px-3 rounded-2xl border-border/70 hover:border-primary/50 bg-card/60 text-left"
                            >
                              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                <SpecIcon className="w-4 h-4 shrink-0 text-primary" />
                                <div className="min-w-0 flex-1">
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <span className="text-[10px] font-mono text-muted-foreground shrink-0">
                                      {spec.taskId}
                                    </span>
                                    <span className="text-xs sm:text-sm font-medium text-foreground truncate">
                                      {spec.taskTitle}
                                    </span>
                                  </div>
                                  <p className="text-[10px] text-muted-foreground truncate">
                                    {spec.domainGroup} • {spec.category}
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0 ml-2">
                                <span className="text-[10px] font-mono text-amber-500 flex items-center gap-0.5">
                                  <Coins className="w-3 h-3" />+{spec.coinsAwarded}
                                </span>
                                <span className="text-xs font-semibold text-muted-foreground whitespace-nowrap">
                                  {isQuickLog ? "Quick" : formatDuration(spec.durationMinutes)}
                                </span>
                              </div>
                            </Button>

                            {isQuickLog ? (
                              <Button
                                type="button"
                                size="icon"
                                variant="secondary"
                                title={`Quick Log ${spec.taskTitle} (+${spec.coinsAwarded} SC)`}
                                aria-label={`Quick Log ${spec.taskTitle}`}
                                onClick={() => handleQuickLogCatalogTask(spec)}
                                className="shrink-0 h-10 w-10 sm:h-11 sm:w-11 min-w-[40px] sm:min-w-[44px] rounded-2xl bg-emerald-500/15 hover:bg-emerald-500 text-emerald-400 hover:text-white border border-emerald-500/30 transition-all duration-200 active:scale-95 shadow-sm flex items-center justify-center"
                              >
                                <CheckCircle2 className="w-4 h-4" />
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                size="icon"
                                variant="secondary"
                                title={`Start ${spec.taskTitle}`}
                                aria-label={`Start ${spec.taskTitle}`}
                                onClick={() => handleStartCatalogTask(spec)}
                                className="shrink-0 h-10 w-10 sm:h-11 sm:w-11 min-w-[40px] sm:min-w-[44px] rounded-2xl bg-primary/10 hover:bg-primary text-primary hover:text-primary-foreground border border-primary/20 transition-all duration-200 active:scale-95 shadow-sm flex items-center justify-center"
                              >
                                <Play className="w-4 h-4 fill-current ml-0.5" />
                              </Button>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </ScrollArea>
              </CardContent>
            )}
          </Card>
        </div>

        <div ref={customTaskFormRef} className="mt-4">
          <h3 className="font-headline text-2xl mb-2">Or Create a Custom Task</h3>
          <p className="text-muted-foreground mb-4">Set a name and duration for a one-off task.</p>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <Card className="rounded-2xl border-border/70">
                <CardContent className="pt-6 grid gap-6">
                  <FormField
                    control={form.control}
                    name="taskName"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>Task Name</FormLabel>
                        <FormControl>
                          <Input placeholder="e.g., Design the main page, Make Chai, Deep Work..." className="rounded-xl" {...field} />
                        </FormControl>
                        {customTaskSuggestions.length > 0 && (
                          <div className="pt-1.5 flex flex-wrap gap-1.5">
                            {customTaskSuggestions.map((spec) => (
                              <button
                                key={spec.taskId}
                                type="button"
                                onClick={() => handlePrefillCatalogTask(spec)}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] bg-primary/10 hover:bg-primary/20 text-primary border border-primary/25 transition-colors"
                              >
                                <Sparkles className="w-3 h-3 shrink-0" />
                                <span className="font-medium">{spec.taskTitle}</span>
                                <span className="text-[10px] opacity-80">
                                  ({spec.intent === "TASK_LOG_QUICK" ? "Quick" : `${spec.durationMinutes}m`})
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="duration"
                    render={({ field }) => (
                      <FormItem>
                        <div className="flex justify-between items-center mb-2">
                          <FormLabel>Duration (min)</FormLabel>
                          <Input
                            type="number"
                            min={1}
                            max={180}
                            className="w-20 text-center font-bold rounded-xl"
                            value={field.value}
                            onChange={(e) => {
                              const value = e.target.value === '' ? 1 : parseInt(e.target.value, 10);
                              field.onChange(value);
                            }}
                          />
                        </div>
                        <FormControl>
                          <Slider
                            value={[field.value]}
                            onValueChange={(value) => field.onChange(value[0])}
                            min={1}
                            max={180}
                            step={1}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </CardContent>
              </Card>

              <Button type="submit" size="lg" className="w-full rounded-2xl h-12 font-bold shadow-lg shadow-primary/20">
                Start
              </Button>
            </form>
          </Form>
        </div>
      </div>
      <AddTaskDialog
        isOpen={isDialogOpen}
        onClose={() => setIsDialogOpen(false)}
        onSaveTask={handleSaveTask}
        onDeleteTask={handleDeleteTask}
        initialTask={taskToEdit}
        categories={categoriesWithColors}
      />

      <AlertDialog open={showActiveTimerAlert} onOpenChange={setShowActiveTimerAlert}>
        <AlertDialogContent className="bg-card text-foreground border border-border shadow-2xl rounded-2xl p-6 max-w-[90vw] sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-xl font-bold text-foreground flex items-center gap-2">
              <Clock className="w-5 h-5 text-amber-500 animate-pulse" />
              Active Session in Progress
            </AlertDialogTitle>
            <AlertDialogDescription className="text-muted-foreground text-sm mt-2 leading-relaxed">
              You are currently focusing on <strong className="text-foreground font-bold">{activeTimer?.taskName}</strong>. Starting a new task will end this session. Do you want to proceed?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 mt-6">
            <AlertDialogCancel 
              className="bg-transparent border border-border hover:bg-muted text-foreground rounded-xl h-11"
              onClick={() => {
                setShowActiveTimerAlert(false);
                setPendingStartParams(null);
              }}
            >
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction 
              className="bg-red-600 hover:bg-red-700 text-white rounded-xl h-11 font-bold shadow-lg shadow-red-600/20"
              onClick={() => {
                if (pendingStartParams) {
                  executeTaskStart(pendingStartParams);
                }
                setShowActiveTimerAlert(false);
                setPendingStartParams(null);
              }}
            >
              Start New Session
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
