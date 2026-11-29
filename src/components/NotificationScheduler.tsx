"use client";

import { useEffect, useRef, useState } from "react";
import { useCalendarEvents, useTasks } from "@/hooks/useFirestore";
import { useAuth } from "@/hooks/useAuth";
import { useActiveTimer } from "@/hooks/useActiveTimer";
import { useRoutineStore } from "@/hooks/useRoutineStore";
import { isToday, parseISO, isAfter } from "date-fns";
import { decryptText } from "@/lib/crypto";

function getLocalDateKey(d = new Date()): string {
  try {
    return new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
  } catch {
    return d.toISOString().split("T")[0];
  }
}

function postSwMessage(payload: Record<string, unknown>) {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker.ready.then((reg) => reg.active?.postMessage(payload)).catch(() => {});
}

function playNotificationChime() {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(587.33, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.12);
    gain.gain.setValueAtTime(0.2, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.01, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.35);
  } catch {}
}

function resolveRoutineTaskMs(
  task: { startTime?: string; duration?: number },
  pointer: { current: Date },
  baseDateMs: number
): number {
  const duration = task.duration || 15;
  if (typeof task.startTime === "string" && task.startTime.includes(":")) {
    const [h, m] = task.startTime.split(":").map((v) => parseInt(v, 10));
    const d = new Date(baseDateMs);
    d.setHours(h || 0, m || 0, 0, 0);
    return d.getTime();
  }
  const t = pointer.current.getTime();
  pointer.current = new Date(t + duration * 60000);
  return t;
}

export default function NotificationScheduler() {
  const { events } = useCalendarEvents();
  const { user } = useAuth();
  const { activeTimer } = useActiveTimer();
  const { presetTasks, categoryTimeRanges } = useRoutineStore();
  const { tasks: loggedTasks } = useTasks();
  const notifiedIdsRef = useRef<Set<string>>(new Set());

  const [hasPermission, setHasPermission] = useState<boolean>(() => {
    return typeof window !== "undefined" && "Notification" in window && Notification.permission === "granted";
  });

  useEffect(() => {
    if (typeof window === "undefined" || !("Notification" in window)) return;
    const check = () => setHasPermission(Notification.permission === "granted");
    check();
    const interval = setInterval(check, 1500);
    return () => clearInterval(interval);
  }, []);

  const triggerNotification = async (
    title: string,
    body: string,
    tag: string,
    data: Record<string, unknown>,
    vibrate = [200, 100, 200]
  ) => {
    if (typeof window === "undefined" || !("Notification" in window) || Notification.permission !== "granted") {
      return;
    }
    playNotificationChime();
    const options: NotificationOptions = {
      body,
      icon: "/icon-192.png",
      badge: "/badge-72.png",
      tag,
      ...({ vibrate } as any),
      data,
      requireInteraction: true,
    };

    try {
      if ("serviceWorker" in navigator) {
        const reg = await navigator.serviceWorker.ready;
        if (reg?.showNotification) {
          await reg.showNotification(title, options);
          return;
        }
      }
    } catch (e) {
      console.warn("ServiceWorker notification failed, falling back to Notification API", e);
    }

    try {
      new Notification(title, options);
    } catch (fallbackErr) {
      console.warn("Notification constructor fallback failed", fallbackErr);
    }
  };

  // 1. SCHEDULE UPCOMING CALENDAR TASKS
  useEffect(() => {
    if (!hasPermission) return;

    const timeouts: NodeJS.Timeout[] = [];
    const now = new Date();
    const todayStr = getLocalDateKey(now);

    const fireCalendarNotification = async (eventId: string, encryptedName: string, duration: number, dedupeKey: string) => {
      if (sessionStorage.getItem(dedupeKey) === "true") return;
      notifiedIdsRef.current.add(dedupeKey);
      sessionStorage.setItem(dedupeKey, "true");
      const plainName = await decryptText(encryptedName, user?.uid || "");
      await triggerNotification(
        `Upcoming Task: ${plainName}`,
        `Your scheduled task "${plainName}" (${duration} min) starts now!`,
        `event-${eventId}`,
        { url: "/calendar?from_notification=true", type: "CALENDAR" }
      );
    };

    const scheduleTasks = async () => {
      for (const event of events) {
        if (!event.date) continue;
        let eventDate: Date;
        try { eventDate = parseISO(event.date); } catch { continue; }

        const eventTime = eventDate.getTime();
        const dedupeKey = `notified_task_${event.id}_${todayStr}`;
        if (notifiedIdsRef.current.has(dedupeKey) || sessionStorage.getItem(dedupeKey) === "true") continue;

        if (isToday(eventDate) && isAfter(eventDate, now)) {
          const plainName = await decryptText(event.name, user?.uid || "");
          const duration = event.duration || 25;
          postSwMessage({ type: "SCHEDULE_TASK", id: event.id, name: plainName, time: eventTime, duration });
          timeouts.push(
            setTimeout(() => fireCalendarNotification(event.id, event.name, duration, dedupeKey), eventTime - now.getTime())
          );
        }
      }
    };

    scheduleTasks();

    const interval = setInterval(() => {
      const currentNow = Date.now();
      for (const event of events) {
        if (!event.date) continue;
        const eventTime = new Date(event.date).getTime();
        if (isNaN(eventTime)) continue;
        const diff = eventTime - currentNow;
        const dedupeKey = `notified_task_${event.id}_${todayStr}`;
        if (diff <= 60000 && diff >= -10 * 60000 && !notifiedIdsRef.current.has(dedupeKey)) {
          fireCalendarNotification(event.id, event.name, event.duration || 25, dedupeKey);
        }
      }
    }, 30000);

    return () => {
      timeouts.forEach(clearTimeout);
      clearInterval(interval);
    };
  }, [events, user, hasPermission]);

  // 2. SCHEDULE ROUTINE TASKS ACCORDING TO USER'S CIRCADIAN SCHEDULE
  useEffect(() => {
    if (!hasPermission || !presetTasks || Object.keys(presetTasks).length === 0) return;

    const timeouts: NodeJS.Timeout[] = [];
    const now = new Date();
    const todayStr = getLocalDateKey(now);

    const completedToday = new Set<string>();
    loggedTasks.forEach((t) => {
      if (t.completed && t.createdAt && isToday(new Date(t.createdAt))) {
        completedToday.add(t.name.toLowerCase().trim());
      }
    });

    const fireRoutineNotification = async (taskName: string, taskDuration: number, category: string, dedupeKey: string) => {
      if (sessionStorage.getItem(dedupeKey) === "true") return;
      if (activeTimer && !activeTimer.isPaused) return;
      if (completedToday.has(taskName.toLowerCase().trim())) return;

      notifiedIdsRef.current.add(dedupeKey);
      sessionStorage.setItem(dedupeKey, "true");
      const launchUrl = `/timer?task=${encodeURIComponent(taskName)}&duration=${taskDuration}&category=${encodeURIComponent(category)}&autoStart=true`;
      await triggerNotification(
        `⏰ Scheduled Task: ${taskName}`,
        `Ready for "${taskName}" (${taskDuration} min)? Tap to launch your timer and start now!`,
        `routine-${taskName.toLowerCase().replace(/[^a-z0-9]/g, "-")}`,
        { url: launchUrl, type: "ROUTINE_TASK", taskName, category }
      );
    };

    Object.entries(presetTasks).forEach(([category, { tasks }]) => {
      const range = categoryTimeRanges[category];
      const pointer = { current: range?.start ? new Date(range.start) : new Date(now) };

      (tasks || []).forEach((task) => {
        const taskName = task.name;
        const taskDuration = task.duration || 15;
        const scheduledTime = resolveRoutineTaskMs(task, pointer, now.getTime());
        const diffMs = scheduledTime - now.getTime();
        const dedupeKey = `notified_routine_${task.id || taskName}_${todayStr}`;

        if (notifiedIdsRef.current.has(dedupeKey) || sessionStorage.getItem(dedupeKey) === "true") return;
        if (completedToday.has(taskName.toLowerCase().trim())) return;

        if (diffMs > 0) {
          postSwMessage({
            type: "SCHEDULE_ROUTINE_TASK",
            id: task.id || taskName,
            name: taskName,
            time: scheduledTime,
            duration: taskDuration,
            category,
          });
        }

        if (diffMs > 0 && diffMs <= 24 * 60 * 60 * 1000) {
          timeouts.push(setTimeout(() => fireRoutineNotification(taskName, taskDuration, category, dedupeKey), diffMs));
        } else if (diffMs <= 60000 && diffMs >= -10 * 60000) {
          fireRoutineNotification(taskName, taskDuration, category, dedupeKey).catch(() => {});
        }
      });
    });

    const interval = setInterval(() => {
      const currentNow = Date.now();
      if (activeTimer && !activeTimer.isPaused) return;

      Object.entries(presetTasks).forEach(([category, { tasks }]) => {
        const range = categoryTimeRanges[category];
        const pointer = { current: range?.start ? new Date(range.start) : new Date(currentNow) };

        (tasks || []).forEach((task) => {
          const scheduledTime = resolveRoutineTaskMs(task, pointer, currentNow);
          const diff = scheduledTime - currentNow;
          const dedupeKey = `notified_routine_${task.id || task.name}_${todayStr}`;
          if (diff <= 60000 && diff >= -10 * 60000 && !notifiedIdsRef.current.has(dedupeKey)) {
            fireRoutineNotification(task.name, task.duration || 15, category, dedupeKey).catch(() => {});
          }
        });
      });
    }, 30000);

    return () => {
      timeouts.forEach(clearTimeout);
      clearInterval(interval);
    };
  }, [presetTasks, categoryTimeRanges, loggedTasks, activeTimer, hasPermission]);

  // 3. ACTIVE FOCUS TIMER NOTIFICATION WATCHER
  useEffect(() => {
    if (!activeTimer || activeTimer.isPaused || !activeTimer.expectedEndTime) return;
    if (typeof window === "undefined" || !("Notification" in window) || Notification.permission !== "granted") return;

    const remainingMs = activeTimer.expectedEndTime - Date.now();
    const timerDedupeKey = `notified_timer_${activeTimer.expectedEndTime}`;

    decryptText(activeTimer.taskName, user?.uid || "").then((plainName) => {
      postSwMessage({ type: "SCHEDULE_TIMER", taskName: plainName, endTime: activeTimer.expectedEndTime });
    });

    if (remainingMs > 0) {
      const timer = setTimeout(async () => {
        if (sessionStorage.getItem(timerDedupeKey) === "true") return;
        sessionStorage.setItem(timerDedupeKey, "true");
        const plainName = await decryptText(activeTimer.taskName, user?.uid || "");
        await triggerNotification(
          "Session Complete!",
          `Time's up! You've finished: ${plainName}`,
          "timer-done",
          { url: "/timer?from_notification=true", type: "TIMER" },
          [300, 100, 300]
        );
      }, remainingMs);
      return () => clearTimeout(timer);
    }
  }, [activeTimer, user]);

  return null;
}
