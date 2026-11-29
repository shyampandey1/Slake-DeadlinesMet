"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { useRouter } from "next/navigation";
import { Play, Users, Plus, Clock, FolderSearch, BrainCircuit, Loader2 } from 'lucide-react';
import React, { useState, useRef, useEffect, useCallback, useMemo } from "react";
import { format, isToday, parseISO } from "date-fns";
import Link from "next/link";

import { Button } from "@/components/ui/button";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from "@/components/ui/card";
import { Separator } from "./ui/separator";
import { useTasks, useCalendarEvents } from "@/hooks/useFirestore";
import { useRoutineStore } from "@/hooks/useRoutineStore";
import AddTaskDialog from "./AddTaskDialog";
import type { UserPresetTask, Preset } from "@/types";
import { cn, formatDuration } from "@/lib/utils";
import { categoryConfig } from "@/lib/routines";
import { getLocalDateString } from "@/lib/dailyCoins";
import { getTaskIcon } from "@/lib/iconMap";
import { findCatalogTaskByTitleOrUtterance } from "@/config/dailyLifeCatalog";
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from "./ui/carousel";
import { Slider } from "./ui/slider";
import { Badge } from "./ui/badge";
import { ScrollArea } from "./ui/scroll-area";
import { useProfile } from "@/hooks/useProfile";
import { useAuth } from "@/hooks/useAuth";
import { useCoOpSession } from "@/hooks/useCoOpSession";
import { Skeleton } from "./ui/skeleton";
import { useActiveTimer } from "@/hooks/useActiveTimer";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import VoiceInput from "./VoiceInput";
import { db } from "@/lib/firebase";
import { collection, query, where, onSnapshot } from "firebase/firestore";

const formSchema = z.object({
  taskName: z.string().min(1, { message: "Task name cannot be empty." }),
  duration: z.coerce.number().min(1, { message: "Duration must be at least 1 minute." }),
  category: z.string().optional(),
});

type StartParams = {
  task: string;
  duration: string;
  category?: string;
  color?: string;
  coOpSessionId?: string;
  joinSessionId?: string;
};

export default function TaskForm() {
  const router = useRouter();
  const { tasks: loggedTasks } = useTasks();
  const { presetTasks, loading, addPresetTask, updatePresetTask, deletePresetTask, categoryTimeRanges, activeCategory, isDefaultTask } = useRoutineStore();
  const { events } = useCalendarEvents();
  const { profile, profileData } = useProfile();
  const { user } = useAuth();
  const { createSession, joinSession } = useCoOpSession();
  const { activeTimer } = useActiveTimer();

  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [taskToEdit, setTaskToEdit] = useState<(UserPresetTask & { category: string }) | undefined>(undefined);
  const customTaskFormRef = useRef<HTMLDivElement>(null);
  const [carouselApi, setCarouselApi] = useState<any>();
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [scrollSnaps, setScrollSnaps] = useState<number[]>([]);
  const [incomingSession, setIncomingSession] = useState<any>(null);
  const [showActiveTimerAlert, setShowActiveTimerAlert] = useState(false);
  const [startingTaskKey, setStartingTaskKey] = useState<string | null>(null);
  const [pendingStartParams, setPendingStartParams] = useState<StartParams | null>(null);

  useEffect(() => { try { router.prefetch('/timer'); } catch {} }, [router]);

  const executeTaskStart = (params: StartParams) => {
    if (params.joinSessionId) {
      joinSession(params.joinSessionId).catch((e) => console.error("Failed to join session:", e));
    }
    const urlParams = new URLSearchParams({
      task: params.task,
      duration: params.duration,
      forceRestart: "true",
      autoStart: "true",
    });
    if (params.category) urlParams.append("category", params.category);
    if (params.color) urlParams.append("color", params.color);
    const coOpId = params.coOpSessionId || params.joinSessionId;
    if (coOpId) urlParams.append("coOpSessionId", coOpId);

    const targetUrl = `/timer?${urlParams.toString()}`;
    setStartingTaskKey(`${params.task}-${params.category || ''}`);
    router.push(targetUrl);

    if (typeof window !== 'undefined') {
      const originPath = window.location.pathname;
      setTimeout(() => { if (window.location.pathname === originPath) window.location.assign(targetUrl); }, 1800);
    }
  };

  const triggerTaskStart = (params: StartParams) => {
    if (activeTimer) {
      setPendingStartParams(params);
      setShowActiveTimerAlert(true);
    } else {
      executeTaskStart(params);
    }
  };

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: { taskName: "", duration: 25 },
  });

  const mergedTasks = useMemo(() => {
    const next: Preset = JSON.parse(JSON.stringify(presetTasks || {}));
    const todaysEvents = events.filter(e => e.date && typeof e.date === 'string' && isToday(parseISO(e.date)));
    if (todaysEvents.length > 0) {
      const eventCat = "Today's Events";
      if (!next[eventCat]) next[eventCat] = { color: 'bg-amber-800 text-amber-100', tasks: [] };
      todaysEvents.forEach(event => {
        const d = parseISO(event.date);
        const asTask: UserPresetTask = { id: event.id, name: event.name, duration: event.duration, icon: event.icon, isEvent: true, category: eventCat, order: d.getHours() * 100 + d.getMinutes() };
        const idx = next[eventCat].tasks.findIndex(t => t.id === event.id);
        if (idx > -1) next[eventCat].tasks[idx] = asTask;
        else next[eventCat].tasks.push(asTask);
      });
    }

    const todayStr = getLocalDateString();
    const completedCounts: Record<string, number> = {};
    loggedTasks.forEach(t => {
      if (!t.completed || !t.createdAt) return;
      const dateStr = typeof t.createdAt === 'string' ? getLocalDateString(new Date(t.createdAt)) : '';
      if (dateStr === todayStr || (typeof t.createdAt === 'string' && t.createdAt.startsWith(todayStr))) {
        completedCounts[t.name] = (completedCounts[t.name] || 0) + 1;
      }
    });

    const sortedPreset: Preset = {};
    Object.keys(next)
      .sort((a, b) => {
        if (a === "Today's Events") return -1;
        if (b === "Today's Events") return 1;
        const tA = categoryTimeRanges[a]?.start.getTime() || 0;
        const tB = categoryTimeRanges[b]?.start.getTime() || 0;
        return tA !== tB ? tA - tB : (categoryConfig[a]?.order ?? 99) - (categoryConfig[b]?.order ?? 99);
      })
      .forEach(cat => {
        sortedPreset[cat] = next[cat];
        sortedPreset[cat].tasks.sort((a, b) => (a.order || 0) - (b.order || 0));
        sortedPreset[cat].tasks.forEach((task: any) => {
          const count = completedCounts[task.name] || 0;
          task.isCompleted = count > 0;
          if (count > 0) completedCounts[task.name] = count - 1;
        });
      });

    return sortedPreset;
  }, [presetTasks, events, categoryTimeRanges, loggedTasks]);

  const scrollTo = useCallback((index: number) => carouselApi?.scrollTo(index), [carouselApi]);
  const onSelect = useCallback(() => { if (carouselApi) setSelectedIndex(carouselApi.selectedScrollSnap()); }, [carouselApi]);

  useEffect(() => {
    if (!carouselApi) return;
    const onReInit = () => { onSelect(); setScrollSnaps(carouselApi.scrollSnapList()); };
    onReInit();
    carouselApi.on('select', onSelect);
    carouselApi.on('reInit', onReInit);
    return () => {
      carouselApi.off('select', onSelect);
      carouselApi.off('reInit', onReInit);
    };
  }, [carouselApi, onSelect]);

  useEffect(() => { carouselApi?.reInit(); }, [mergedTasks, carouselApi]);

  useEffect(() => {
    const keys = Object.keys(mergedTasks);
    if (!carouselApi || keys.length === 0) return;
    const activeKey = keys.includes("Today's Events") ? "Today's Events" : activeCategory;
    if (!activeKey) { scrollTo(0); return; }

    let targetIdx = keys.findIndex(c => c === activeKey);
    if (targetIdx === -1) return;
    const activeTasks = mergedTasks[activeKey]?.tasks || [];
    if (activeTasks.length > 0 && activeTasks.every((t: any) => t.isCompleted)) {
      for (let off = 1; off < keys.length; off++) {
        const idx = (targetIdx + off) % keys.length;
        if ((mergedTasks[keys[idx]]?.tasks || []).some((t: any) => !t.isCompleted)) { targetIdx = idx; break; }
      }
    }
    scrollTo(targetIdx);
  }, [carouselApi, mergedTasks, activeCategory, scrollTo]);

  useEffect(() => {
    if (!user?.uid || !profileData?.coWorkerId) { setIncomingSession(null); return; }
    const q = query(collection(db, "coop_sessions"), where("participants", "array-contains", user.uid));
    return onSnapshot(q, (snap: any) => {
      if (snap.empty) { setIncomingSession(null); return; }
      const now = Date.now();
      const getTs = (d: any) => d.startTime || parseInt(String(d.id || "").split("_").pop() || "0", 10) || 0;
      const activeDocs = snap.docs
        .map((d: any) => ({ id: d.id, ...d.data() }))
        .filter((d: any) => {
          if (d.status === "finished" || d.createdBy === user.uid) return false;
          if (d.status === "running" && d.expectedEndTime && d.expectedEndTime <= now) return false;
          const ts = getTs(d);
          return !ts || now - ts <= 7200000;
        })
        .sort((a: any, b: any) => getTs(a) - getTs(b));
      setIncomingSession(activeDocs.length > 0 ? activeDocs[activeDocs.length - 1] : null);
    }, (error) => console.warn("Co-op session listener failed:", error));
  }, [user?.uid, profileData?.coWorkerId]);

  const handleOpenDialog = (task?: UserPresetTask, category?: string) => {
    setTaskToEdit(task && category ? { ...task, category } : category ? ({ category } as any) : undefined);
    setIsDialogOpen(true);
  };

  const handleSaveTask = async (taskData: Omit<UserPresetTask, 'id' | 'order'> & { category: string }, taskId?: string) => {
    if (taskId) await updatePresetTask(taskId, taskData);
    else await addPresetTask(taskData, profile);
  };

  const createCoOpSessionIfPaired = useCallback((taskName: string, durationMinutes: number) => {
    if (!profileData?.coWorkerId || !user?.uid) return undefined;
    const id = `${user.uid}_${Date.now()}`;
    createSession({
      id,
      taskName,
      initialDuration: durationMinutes,
      participants: [user.uid, profileData.coWorkerId],
      createdBy: user.uid,
      status: "running",
      isPaused: false,
      expectedEndTime: Date.now() + durationMinutes * 60000,
    }).catch((e) => console.error("Co-op session creation failed:", e));
    return id;
  }, [profileData?.coWorkerId, user?.uid, createSession]);

  const getCategoryBgColor = (cat?: string) =>
    cat ? mergedTasks[cat]?.color?.match(/bg-[a-z]+-\d+/)?.[0] : undefined;

  function onSubmit(values: z.infer<typeof formSchema>) {
    const resolvedCategory = values.category || findCatalogTaskByTitleOrUtterance(values.taskName)?.category;
    triggerTaskStart({
      task: values.taskName,
      duration: values.duration.toString(),
      category: resolvedCategory,
      color: getCategoryBgColor(resolvedCategory),
      coOpSessionId: createCoOpSessionIfPaired(values.taskName, values.duration),
    });
  }

  const categoriesWithColors = Object.entries(mergedTasks).map(([name, { color }]) => ({ name, color }));
  const hasTasks = useMemo(
    () => Object.keys(mergedTasks).length > 0 && Object.values(mergedTasks).some(cat => cat.tasks.length > 0),
    [mergedTasks]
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
              <Badge variant="outline" className="border-black/20 text-primary-foreground font-bold">{incomingSession.status === "running" ? "LIVE" : "READY"}</Badge>
            </div>
            <div className="flex gap-2">
              <Button onClick={() => triggerTaskStart({ task: incomingSession.taskName, duration: incomingSession.initialDuration.toString(), joinSessionId: incomingSession.id })} className="flex-1 bg-background text-primary hover:bg-background/90 font-black h-10">
                JOIN &amp; START TOGETHER
              </Button>
            </div>
          </div>
        )}

        <div className="px-2 flex justify-between items-center">
          <div>
            <h2 className="font-headline text-2xl sm:text-3xl text-white drop-shadow-md">Quick Start Tasks</h2>
            <p className="text-white/70 text-sm sm:text-base font-medium">Select a preset task or add your own.</p>
          </div>
          <VoiceInput />
        </div>

        {loading ? (
          <div className="p-1">
            <Card className="flex flex-col rounded-2xl h-[310px] sm:h-[320px]">
              <CardHeader className="p-4 flex flex-row items-center justify-between">
                <div className="w-1/2 space-y-2"><Skeleton className="h-5 w-3/4" /><Skeleton className="h-3 w-1/2" /></div>
                <Skeleton className="h-6 w-20" />
              </CardHeader>
              <CardContent className="p-3 pt-3 flex-grow overflow-hidden space-y-2">
                <Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" /><Skeleton className="h-10 w-full" />
              </CardContent>
              <CardFooter className="p-3 pt-0 mt-auto"><Skeleton className="h-10 w-full" /></CardFooter>
            </Card>
          </div>
        ) : hasTasks ? (
          <Carousel setApi={setCarouselApi} opts={{ align: "start" }} className="w-full">
            <CarouselContent>
              {Object.entries(mergedTasks).map(([category, { tasks, color }]) => {
                const timeRange = categoryTimeRanges[category];
                return (
                  <CarouselItem key={category} className="basis-full">
                    <div className="p-1">
                      <Card className={cn("overflow-hidden flex flex-col rounded-2xl h-[310px] sm:h-[320px] border-border/70", category === activeCategory && "shadow-lg")}>
                        <CardHeader className={cn("p-4 flex flex-row items-center justify-between gap-3 min-w-0", color)}>
                          <div className="min-w-0 flex-1">
                            <CardTitle className="font-headline text-lg truncate">{category}</CardTitle>
                            {timeRange && <CardDescription className="text-xs text-inherit opacity-80 truncate">{format(timeRange.start, 'p')} - {format(timeRange.end, 'p')}</CardDescription>}
                          </div>
                          <Badge variant="secondary" className="shrink-0 whitespace-nowrap flex items-center gap-1.5 font-semibold text-xs px-2.5 py-1 rounded-full">
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                            <span className="whitespace-nowrap">{formatDuration(tasks.reduce((acc, t) => acc + t.duration, 0))}</span>
                          </Badge>
                        </CardHeader>
                        <CardContent className="p-3 pt-3 flex-grow overflow-hidden">
                          <ScrollArea className="h-full w-full">
                            <div className="space-y-2 pr-2.5">
                              {tasks.map((task: any, index: number) => {
                                const Icon = getTaskIcon(task.icon as string, BrainCircuit);
                                const key = `${task.name}-${category}`;
                                return (
                                  <div key={task.id || `${task.name}-${index}`} className="w-full min-w-0 flex items-center gap-2">
                                    <Button
                                      variant="outline"
                                      title={task.name}
                                      aria-label={`Select task: ${task.name}, duration ${formatDuration(task.duration)}`}
                                      className={cn("min-w-0 flex-1 justify-between items-center gap-2.5 min-h-[44px] h-auto py-2 px-3 sm:px-3.5 rounded-2xl border-border/70 hover:border-primary/50 bg-card/60 transition-all text-left", {
                                        "bg-primary/20 hover:bg-primary/30 border-primary/50": task.isEvent,
                                        "opacity-50 grayscale": task.isCompleted,
                                      })}
                                      onClick={() => {
                                        form.setValue("taskName", task.name);
                                        form.setValue("duration", task.duration);
                                        form.setValue("category", category);
                                        customTaskFormRef.current?.scrollIntoView({ behavior: 'smooth' });
                                      }}
                                      onDoubleClick={() => task.id && !task.isEvent && !isDefaultTask(task) && handleOpenDialog(task, category)}
                                    >
                                      <div className="flex items-center gap-2.5 min-w-0 flex-1 py-0.5">
                                        <Icon className="w-4 h-4 shrink-0 text-muted-foreground" />
                                        <span className={cn("text-left text-xs sm:text-sm font-medium text-foreground line-clamp-2 break-words leading-tight sm:leading-snug", task.isCompleted && "line-through text-muted-foreground")}>{task.name}</span>
                                      </div>
                                      <span className="text-xs font-semibold text-muted-foreground whitespace-nowrap shrink-0 ml-2 self-center">{formatDuration(task.duration)}</span>
                                    </Button>
                                    {!task.isCompleted && (
                                      <Button
                                        size="icon"
                                        variant="secondary"
                                        title={`Start ${task.name}`}
                                        aria-label={`Start task: ${task.name}`}
                                        disabled={startingTaskKey === key}
                                        className="shrink-0 h-10 w-10 sm:h-11 sm:w-11 min-w-[40px] sm:min-w-[44px] rounded-2xl bg-primary/10 hover:bg-primary text-primary hover:text-primary-foreground border border-primary/20 transition-all duration-200 active:scale-95 shadow-sm flex items-center justify-center self-center"
                                        onClick={() => triggerTaskStart({
                                          task: task.name,
                                          duration: task.duration.toString(),
                                          category,
                                          color: getCategoryBgColor(category),
                                          coOpSessionId: createCoOpSessionIfPaired(task.name, task.duration),
                                        })}
                                      >
                                        {startingTaskKey === key ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-current ml-0.5" />}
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
                );
              })}
            </CarouselContent>
            <CarouselPrevious /><CarouselNext />
          </Carousel>
        ) : (
          <div className="bg-card border border-border shadow-sm rounded-2xl flex flex-col items-center justify-center h-[300px] p-8 text-center">
            <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mb-4"><FolderSearch className="h-8 w-8 text-primary opacity-80" /></div>
            <h3 className="text-xl font-bold text-foreground mb-2">No Tasks Found</h3>
            <p className="text-muted-foreground text-sm max-w-sm mb-6 leading-relaxed">This routine is currently empty. Start by adding tasks in the routine section to organize your day.</p>
            <Button variant="default" size="lg" className="px-8 shadow-lg shadow-primary/20" asChild><Link href="/routine">Customize Routine</Link></Button>
          </div>
        )}

        {hasTasks && (
          <div className="flex justify-center gap-2 mt-4">
            {scrollSnaps.map((_, index) => (
              <button key={index} onClick={() => scrollTo(index)} className={cn("h-2 w-2 rounded-full transition-all duration-300", index === selectedIndex ? "w-4 bg-primary" : "bg-muted")} aria-label={`Go to slide ${index + 1}`} />
            ))}
          </div>
        )}

        <div className="my-2" /><Separator /><div className="my-2" />

        <div ref={customTaskFormRef} className="mt-4">
          <h3 className="font-headline text-2xl mb-2">Or Create a Custom Task</h3>
          <p className="text-muted-foreground mb-4">Set a name and duration for a one-off task.</p>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <Card className="rounded-2xl border-border/70">
                <CardContent className="pt-6 grid gap-6">
                  <FormField control={form.control} name="taskName" render={({ field }) => (
                    <FormItem>
                      <FormLabel>Task Name</FormLabel>
                      <FormControl><Input placeholder="e.g., Design the main page" className="rounded-xl" {...field} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                  <FormField control={form.control} name="duration" render={({ field }) => (
                    <FormItem>
                      <div className="flex justify-between items-center mb-2">
                        <FormLabel>Duration (min)</FormLabel>
                        <Input type="number" min={1} max={180} className="w-20 text-center font-bold rounded-xl" value={field.value} onChange={(e) => field.onChange(e.target.value === '' ? 1 : parseInt(e.target.value, 10))} />
                      </div>
                      <FormControl><Slider value={[field.value]} onValueChange={(value) => field.onChange(value[0])} min={1} max={180} step={1} /></FormControl>
                      <FormMessage />
                    </FormItem>
                  )} />
                </CardContent>
              </Card>
              <Button type="submit" size="lg" className="w-full rounded-2xl h-12 font-bold shadow-lg shadow-primary/20">Start</Button>
            </form>
          </Form>
        </div>
      </div>

      <AddTaskDialog
        isOpen={isDialogOpen}
        onClose={() => setIsDialogOpen(false)}
        onSaveTask={handleSaveTask}
        onDeleteTask={async (id) => { await deletePresetTask(id); setIsDialogOpen(false); }}
        initialTask={taskToEdit}
        categories={categoriesWithColors}
      />

      <AlertDialog open={showActiveTimerAlert} onOpenChange={setShowActiveTimerAlert}>
        <AlertDialogContent className="bg-card text-foreground border border-border shadow-2xl rounded-2xl p-6 max-w-[90vw] sm:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle className="text-xl font-bold text-foreground flex items-center gap-2"><Clock className="w-5 h-5 text-amber-500 animate-pulse" /> Active Session in Progress</AlertDialogTitle>
            <AlertDialogDescription className="text-muted-foreground text-sm mt-2 leading-relaxed">
              You are currently focusing on <strong className="text-foreground font-bold">{activeTimer?.taskName}</strong>. Starting a new task will end this session. Do you want to proceed?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 mt-6">
            <AlertDialogCancel className="bg-transparent border border-border hover:bg-muted text-foreground rounded-xl h-11" onClick={() => { setShowActiveTimerAlert(false); setPendingStartParams(null); }}>Cancel</AlertDialogCancel>
            <AlertDialogAction className="bg-red-600 hover:bg-red-700 text-white rounded-xl h-11 font-bold shadow-lg shadow-red-600/20" onClick={() => { if (pendingStartParams) executeTaskStart(pendingStartParams); setShowActiveTimerAlert(false); setPendingStartParams(null); }}>
              Start New Session
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
