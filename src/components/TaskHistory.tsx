
"use client";

import { useState, useMemo, useRef, useEffect } from "react";
import { BookText, CheckCircle, Clock, Download, Droplets, FileDown, ImageDown, Play, ThumbsUp, X, Calendar as CalendarIcon, Wand2, Loader2, Sparkles, TrendingUp, Lightbulb, Target as TargetIcon, Dumbbell, BrainCircuit, ShowerHead, Palette, Laptop } from "lucide-react";
import { format, isToday, isYesterday, parse, compareDesc, subDays, startOfMonth, endOfMonth, subMonths, startOfYear, endOfYear, isWithinInterval, startOfDay, endOfDay, subYears, differenceInDays } from "date-fns";
import { useTasks } from "@/hooks/useFirestore";
import { useRouter } from "next/navigation";
import { useActiveTimer } from "@/hooks/useActiveTimer";
import { DateRange } from "react-day-picker";
import { Pie, PieChart as RechartsPieChart, ResponsiveContainer, Cell, Label as RechartsLabel } from 'recharts';
import { useProfile } from "@/hooks/useProfile";
import { getTaskCategoryDetails, categoryColors } from "@/lib/categorization";
import html2canvas from 'html2canvas';

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "./ui/skeleton";
import AuthWrapper from "./AuthWrapper";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { Task, ProfileType } from "@/types";
import { cn } from "@/lib/utils";
import { Badge } from "./ui/badge";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "./ui/chart";
import { Separator } from "./ui/separator";
import { getProductivityInsights, type ProductivityInsightsOutput } from "@/ai/flows/get-productivity-insights";
import type { InsightsPayload } from "@/app/api/analytics/insights/route";
import { Input } from "./ui/input";
import { backfillLogEmbeddings, searchLogsSemantic, type SearchResultLogRecord } from "@/lib/logVectorStore";
import { useAgentAudio } from "@/hooks/useAgentAudio";
import type { RagQueryResponse } from "@/app/api/analytics/rag-query/route";
import { Search, Brain, Zap, Volume2 } from "lucide-react";

function formatDuration(minutes: number): string {
    if (isNaN(minutes) || minutes <= 0) return "0m";
    const totalSec = Math.round(minutes * 60);
    if (totalSec < 60) {
        return `${totalSec}s`;
    }
    const totalMins = Math.floor(totalSec / 60);
    const extraSec = totalSec % 60;
    if (totalMins >= 60) {
        const hours = Math.floor(totalMins / 60);
        const remMins = totalMins % 60;
        return remMins > 0 ? `${hours}h ${remMins}m` : `${hours}h`;
    }
    return extraSec > 0 ? `${totalMins}m ${extraSec}s` : `${totalMins}m`;
}

function formatTaskProgress(task: Task): string {
    const totalSec = Math.max(60, Math.round((task.initialDuration || 0) * 60));
    const remSec = task.timeLeftWhenPaused ?? task.remainingSeconds;
    
    if (remSec !== undefined && remSec >= 0) {
        const elapsedSec = Math.max(0, totalSec - remSec);
        if (elapsedSec < 60) {
            return `${elapsedSec}s`;
        }
        const elapsedMin = Math.floor(elapsedSec / 60);
        const extraSec = elapsedSec % 60;
        return extraSec > 0 ? `${elapsedMin}m ${extraSec}s` : `${elapsedMin}m`;
    }
    
    return formatDuration(task.duration);
}

const getCategoryIcon = (category?: string) => {
    const cat = category || 'Default';
    switch (cat) {
        case 'Hydration': return <Droplets className="h-5 w-5 text-blue-400" />;
        case 'Fitness': return <Dumbbell className="h-5 w-5 text-red-400" />;
        case 'Meditation': return <BrainCircuit className="h-5 w-5 text-emerald-400" />;
        case 'Hygiene': return <ShowerHead className="h-5 w-5 text-cyan-400" />;
        case 'Creativity': return <Palette className="h-5 w-5 text-pink-400" />;
        case 'Productivity': return <Laptop className="h-5 w-5 text-purple-400" />;
        default: return <BookText className="h-5 w-5 text-slate-400" />;
    }
};

const allCategories = Object.keys(categoryColors);

function TaskLogBookContent() {
    const { tasks, loading: tasksLoading } = useTasks();
    const { profile, profileData, loading: profileLoading } = useProfile();
    const router = useRouter();
    const { activeTimer } = useActiveTimer();
    const [filter, setFilter] = useState("today");
    const [date, setDate] = useState<Date | undefined>(new Date());
    const [isCalendarOpen, setIsCalendarOpen] = useState(false);
    const reportRef = useRef<HTMLDivElement>(null);
    const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
    const [insights, setInsights] = useState<ProductivityInsightsOutput | null>(null);
    const [insightsLoading, setInsightsLoading] = useState(false);

    // Subsystem 4: Semantic RAG Search & Correlation Engine
    const agentAudio = useAgentAudio();
    const [searchQuery, setSearchQuery] = useState("");
    const [searchResults, setSearchResults] = useState<SearchResultLogRecord[]>([]);
    const [isSearching, setIsSearching] = useState(false);
    const [ragExecutiveInsight, setRagExecutiveInsight] = useState<RagQueryResponse | null>(null);
    const [isSynthesizingRag, setIsSynthesizingRag] = useState(false);
    const searchDebounceRef = useRef<NodeJS.Timeout | null>(null);

    // Backfill embeddings for last 50 tasks into IndexedDB on mount
    useEffect(() => {
        if (tasks && tasks.length > 0) {
            backfillLogEmbeddings(tasks);
        }
    }, [tasks]);

    // Load cached JEV insights on mount
    useEffect(() => {
        if (typeof window !== 'undefined') {
            try {
                const cached = localStorage.getItem('deadlinesmet_cached_insights');
                if (cached) {
                    setInsights(JSON.parse(cached));
                }
            } catch (e) {}
        }
    }, []);

    // Instant Semantic Search (<20ms)
    useEffect(() => {
        if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
        const trimmed = searchQuery.trim();
        if (!trimmed) {
            setSearchResults([]);
            setIsSearching(false);
            return;
        }

        setIsSearching(true);
        searchDebounceRef.current = setTimeout(async () => {
            try {
                const results = await searchLogsSemantic(trimmed, 10);
                setSearchResults(results);
            } catch (err) {
                console.error("Semantic search error:", err);
            } finally {
                setIsSearching(false);
            }
        }, 30);

        return () => {
            if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);
        };
    }, [searchQuery]);

    const handleAskAgentDM = async () => {
        if (!searchQuery.trim()) return;
        setIsSynthesizingRag(true);
        try {
            const results = searchResults.length > 0 ? searchResults : await searchLogsSemantic(searchQuery.trim(), 10);
            if (typeof navigator !== 'undefined' && !navigator.onLine) {
                const topTitles = results.slice(0, 3).map((r) => r.title).join(', ');
                const totalMins = results.reduce((sum, r) => sum + (r.duration || 0), 0);
                const summary = results.length > 0
                    ? `Found ${results.length} matching offline log${results.length === 1 ? '' : 's'} (${totalMins} min total): ${topTitles}.`
                    : `No cached local logs matched "${searchQuery.trim()}".`;
                setRagExecutiveInsight({
                    directAnswer: summary,
                    behavioralCorrelation: results.length > 0
                        ? `Matched across ${results.length} locally indexed task record${results.length === 1 ? '' : 's'}.`
                        : 'Offline local semantic search active.',
                    actionableAdjustment: results.length > 0
                        ? 'Reconnect to generate deeper JEV cross-session coaching.'
                        : 'Try searching another task name or category.',
                    speechSummary: summary,
                });
                return;
            }
            const res = await fetch('/api/analytics/rag-query', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    query: searchQuery.trim(),
                    retrievedLogs: results,
                    userProfile: {
                        displayName: profileData?.displayName || 'Reformer',
                        profile: profileData?.profile || 'General',
                    }
                })
            });

            if (res.ok) {
                const data: RagQueryResponse = await res.json();
                setRagExecutiveInsight(data);
                if (data.speechSummary) {
                    agentAudio.speak(data.speechSummary);
                }
            }
        } catch (err) {
            console.error("RAG synthesis error:", err);
        } finally {
            setIsSynthesizingRag(false);
        }
    };

    const loading = tasksLoading || profileLoading;

    const handleTaskClick = (task: Task) => {
        if (!task.completed) {
            if (activeTimer && activeTimer.taskName.toLowerCase() === task.name.toLowerCase()) {
                const params = new URLSearchParams({
                    task: activeTimer.taskName,
                    duration: activeTimer.initialDuration.toString(),
                    initialDuration: activeTimer.initialDuration.toString(),
                    autoStart: "true",
                });
                if (task.id) params.set("taskId", task.id);
                else if (activeTimer.taskId) params.set("taskId", activeTimer.taskId);
                if (activeTimer.category) params.set("category", activeTimer.category);
                if (activeTimer.color) params.set("color", activeTimer.color);
                if (activeTimer.coOpSessionId) params.set("coOpSessionId", activeTimer.coOpSessionId);
                if (activeTimer.isPaused && activeTimer.timeLeftWhenPaused !== undefined) {
                    params.set("seconds", activeTimer.timeLeftWhenPaused.toString());
                } else if (!activeTimer.isPaused && activeTimer.expectedEndTime) {
                    const remSec = Math.max(1, Math.round((activeTimer.expectedEndTime - Date.now()) / 1000));
                    params.set("seconds", remSec.toString());
                    params.set("expectedEndTime", activeTimer.expectedEndTime.toString());
                }
                router.push(`/timer?${params.toString()}`);
                return;
            }

            const initialPlannedDur = task.initialDuration || 15;
            const totalPlannedSec = Math.max(60, Math.round(initialPlannedDur * 60));
            const spentSec = Math.round((task.duration || 0) * 60);

            let remSec = task.timeLeftWhenPaused ?? task.remainingSeconds;
            if (remSec === undefined || remSec <= 0) {
                remSec = Math.max(0, totalPlannedSec - spentSec);
            }

            // If user spent their full planned time but task is still in progress (e.g. 1m of 1m),
            // provide a fresh 5-minute continuation sprint so it doesn't immediately finish or start from 0
            if (remSec <= 0) {
                remSec = 5 * 60;
            }

            const params = new URLSearchParams({
                task: task.name,
                taskId: task.id,
                initialDuration: initialPlannedDur.toString(),
                duration: (Math.max(1, Math.round(remSec / 60))).toString(),
                seconds: remSec.toString(),
                autoStart: "true",
            });

            if (task.category) {
                params.set("category", task.category);
            }
            router.push(`/timer?${params.toString()}`);
        }
    };

    const { filteredTasksByDate, dateFilterRange, dateFilterLabel } = useMemo(() => {
        const now = new Date();
        let startDate: Date;
        let endDate: Date = now;
        let label: string = 'Today';

        switch (filter) {
            case "today":
                startDate = startOfDay(now);
                endDate = endOfDay(now);
                label = "Today";
                break;
            case "last7":
                startDate = startOfDay(subDays(now, 6));
                label = "Last 7 Days";
                break;
            case "last30":
                startDate = startOfDay(subDays(now, 29));
                label = "Last 30 Days";
                break;
            case "prevMonth":
                const prevMonthDate = subMonths(now, 1);
                startDate = startOfMonth(prevMonthDate);
                endDate = endOfMonth(prevMonthDate);
                label = format(prevMonthDate, 'MMMM yyyy');
                break;
            case "thisYear":
                startDate = startOfYear(now);
                label = "This Year";
                break;
            case "lastYear":
                const prevYearDate = subYears(now, 1);
                startDate = startOfYear(prevYearDate);
                endDate = endOfYear(prevYearDate);
                label = format(prevYearDate, 'yyyy');
                break;
            case "custom":
                if (date) {
                    startDate = startOfDay(date);
                    endDate = endOfDay(date);
                    label = format(date, "PPP");
                } else {
                    return { filteredTasksByDate: [], dateFilterRange: { start: now, end: now }, dateFilterLabel: "Select Range" };
                }
                break;
            default: // all
                startDate = new Date(0);
                label = "All Time";
                return { filteredTasksByDate: tasks, dateFilterRange: { start: startDate, end: now }, dateFilterLabel: label };
        }

        const tasksInRange = tasks.filter(task => {
            if (!task.createdAt || isNaN(new Date(task.createdAt).getTime())) {
                return false;
            }
            const taskDate = new Date(task.createdAt);
            return isWithinInterval(taskDate, { start: startDate, end: endDate });
        });

        return { filteredTasksByDate: tasksInRange, dateFilterRange: { start: startDate, end: endDate }, dateFilterLabel: label };
    }, [tasks, filter, date]);

    const filteredTasks = useMemo(() => {
        if (!selectedCategory) {
            return filteredTasksByDate;
        }
        return filteredTasksByDate.filter(task => getTaskCategoryDetails(task.name, profile as ProfileType).mainCategory === selectedCategory);
    }, [filteredTasksByDate, selectedCategory, profile]);

    const activeElapsedMinutes = useMemo(() => {
        if (!activeTimer) return 0;
        const initialSec = activeTimer.initialDuration * 60;
        if (activeTimer.isPaused && activeTimer.timeLeftWhenPaused !== undefined) {
            return Math.max(0, Math.floor((initialSec - activeTimer.timeLeftWhenPaused) / 60));
        }
        if (activeTimer.expectedEndTime) {
            const remainingSec = Math.max(0, (activeTimer.expectedEndTime - Date.now()) / 1000);
            return Math.max(0, Math.floor((initialSec - remainingSec) / 60));
        }
        return 0;
    }, [activeTimer]);

    const activeProgressLabel = useMemo(() => {
        if (!activeTimer) return "0m";
        const initialSec = (activeTimer.initialDuration || 0) * 60;
        let elapsedSec = 0;
        if (activeTimer.isPaused && activeTimer.timeLeftWhenPaused !== undefined) {
            elapsedSec = Math.max(0, initialSec - activeTimer.timeLeftWhenPaused);
        } else if (activeTimer.expectedEndTime) {
            const remainingSec = Math.max(0, (activeTimer.expectedEndTime - Date.now()) / 1000);
            elapsedSec = Math.max(0, initialSec - remainingSec);
        }
        if (elapsedSec < 60) {
            return `${Math.round(elapsedSec)}s`;
        }
        const min = Math.floor(elapsedSec / 60);
        const sec = Math.round(elapsedSec % 60);
        return sec > 0 ? `${min}m ${sec}s` : `${min}m`;
    }, [activeTimer]);

    const categoryData = useMemo(() => {
        const data: { [key: string]: number } = {};
        filteredTasksByDate.forEach(task => {
            const categoryDetails = getTaskCategoryDetails(task.name, profile as ProfileType);
            const category = categoryDetails.mainCategory || 'Uncategorized';
            data[category] = (data[category] || 0) + task.duration;
        });

        if (activeTimer && activeTimer.taskName && activeElapsedMinutes > 0) {
            const today = new Date();
            const isTodayInFilter = isWithinInterval(today, { start: dateFilterRange.start, end: dateFilterRange.end });
            if (isTodayInFilter) {
                const activeCat = (activeTimer.category && allCategories.includes(activeTimer.category))
                    ? activeTimer.category
                    : getTaskCategoryDetails(activeTimer.taskName, profile as ProfileType).mainCategory;
                const found = filteredTasksByDate.find(t => t.id === activeTimer.taskId || t.name.toLowerCase() === activeTimer.taskName.toLowerCase());
                if (!found) {
                    data[activeCat] = (data[activeCat] || 0) + activeElapsedMinutes;
                } else if (found.duration < activeElapsedMinutes) {
                    data[activeCat] = (data[activeCat] || 0) + (activeElapsedMinutes - found.duration);
                }
            }
        }

        const totalDuration = Object.values(data).reduce((sum, duration) => sum + duration, 0);
        if (totalDuration === 0) return [];

        return allCategories.map((name) => ({
            name,
            value: data[name] || 0,
            percentage: totalDuration > 0 ? Math.round(((data[name] || 0) / totalDuration) * 100) : 0,
            color: categoryColors[name as keyof typeof categoryColors] || categoryColors.Default
        })).sort((a, b) => b.value - a.value);
    }, [filteredTasksByDate, profile, activeTimer, activeElapsedMinutes, dateFilterRange]);

    const categoryStats = useMemo(() => {
        const statsObj: { [key: string]: { duration: number; coins: number; taskCount: number } } = {
            'Productivity': { duration: 0, coins: 0, taskCount: 0 },
            'Hydration': { duration: 0, coins: 0, taskCount: 0 },
            'Fitness': { duration: 0, coins: 0, taskCount: 0 },
            'Meditation': { duration: 0, coins: 0, taskCount: 0 },
            'Hygiene': { duration: 0, coins: 0, taskCount: 0 },
            'Creativity': { duration: 0, coins: 0, taskCount: 0 }
        };
        
        filteredTasksByDate.forEach(task => {
            const cat = getTaskCategoryDetails(task.name, profile as ProfileType).mainCategory;
            if (statsObj[cat]) {
                statsObj[cat].duration += task.duration;
                statsObj[cat].coins += task.earnedCoins || 0;
                if (task.completed) {
                    statsObj[cat].taskCount += 1;
                }
            }
        });

        if (activeTimer && activeTimer.taskName && activeElapsedMinutes > 0) {
            const today = new Date();
            const isTodayInFilter = isWithinInterval(today, { start: dateFilterRange.start, end: dateFilterRange.end });
            if (isTodayInFilter) {
                const activeCat = (activeTimer.category && statsObj[activeTimer.category])
                    ? activeTimer.category
                    : getTaskCategoryDetails(activeTimer.taskName, profile as ProfileType).mainCategory;
                if (statsObj[activeCat]) {
                    const found = filteredTasksByDate.find(t => t.id === activeTimer.taskId || t.name.toLowerCase() === activeTimer.taskName.toLowerCase());
                    if (!found) {
                        statsObj[activeCat].duration += activeElapsedMinutes;
                    } else if (found.duration < activeElapsedMinutes) {
                        statsObj[activeCat].duration += (activeElapsedMinutes - found.duration);
                    }
                }
            }
        }
        
        return statsObj;
    }, [filteredTasksByDate, profile, activeTimer, activeElapsedMinutes, dateFilterRange]);

    const stats = useMemo(() => {
        const sourceTasks = selectedCategory ? filteredTasks : filteredTasksByDate;
        const hasActiveTimer = Boolean(activeTimer && activeTimer.taskName);
        const today = new Date();
        const isTodayInFilter = isWithinInterval(today, { start: dateFilterRange.start, end: dateFilterRange.end });
        
        const activeCat = hasActiveTimer
            ? ((activeTimer?.category && allCategories.includes(activeTimer.category))
                ? activeTimer.category
                : getTaskCategoryDetails(activeTimer!.taskName, profile as ProfileType).mainCategory)
            : null;
        const isActiveInSelectedCat = !selectedCategory || selectedCategory === activeCat;
        const shouldIncludeActiveTimer = hasActiveTimer && isTodayInFilter && isActiveInSelectedCat;

        const matchingTask = shouldIncludeActiveTimer
            ? sourceTasks.find(t => t.id === activeTimer?.taskId || t.name.toLowerCase() === activeTimer?.taskName.toLowerCase())
            : null;

        if (loading || (sourceTasks.length === 0 && !shouldIncludeActiveTimer)) {
            return { totalTasks: 0, completedTasks: 0, totalTime: 0, completionRate: 0, hydrationProgress: 0, hydrationGoal: 8, glassesDrunk: 0 };
        }

        const completedTasks = sourceTasks.filter(t => t.completed).length;
        let totalTime = sourceTasks.reduce((acc, t) => acc + t.duration, 0);
        let totalTasks = sourceTasks.length;

        if (shouldIncludeActiveTimer) {
            if (!matchingTask) {
                totalTasks += 1;
                totalTime += activeElapsedMinutes;
            } else if (matchingTask.duration < activeElapsedMinutes) {
                totalTime += (activeElapsedMinutes - matchingTask.duration);
            }
        }

        const completionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

        const glassesDrunk = filteredTasksByDate.filter(t => {
            const rawName = (t.name || '').toLowerCase();
            const isHydration = getTaskCategoryDetails(t.name, profile as ProfileType).mainCategory === 'Hydration';
            return t.completed && (isHydration || rawName.includes('water') || rawName.includes('hydration') || rawName.includes('drink'));
        }).length;

        const daysInFilter = differenceInDays(dateFilterRange.end, dateFilterRange.start) + 1;
        const hydrationGoal = daysInFilter * 8;
        const hydrationProgress = hydrationGoal > 0 ? Math.min(100, Math.round((glassesDrunk / hydrationGoal) * 100)) : 0;

        return {
            totalTasks,
            completedTasks,
            totalTime,
            completionRate,
            hydrationProgress,
            hydrationGoal,
            glassesDrunk
        };
    }, [filteredTasks, filteredTasksByDate, selectedCategory, loading, profile, dateFilterRange, activeTimer, activeElapsedMinutes]);

    const groupedTasks = useMemo(() => {
        const groups: { [key: string]: Task[] } = {};
        filteredTasks.forEach(task => {
            if (task.createdAt && !isNaN(new Date(task.createdAt).getTime())) {
                const taskDate = new Date(task.createdAt);
                let dayKey: string;

                if (isToday(taskDate)) {
                    dayKey = "Today";
                } else if (isYesterday(taskDate)) {
                    dayKey = "Yesterday";
                } else {
                    dayKey = format(taskDate, 'PPP');
                }

                if (!groups[dayKey]) {
                    groups[dayKey] = [];
                }
                groups[dayKey].push(task);
            }
        });
        return groups;
    }, [filteredTasks]);

    const isSameDay = (d1: Date, d2: Date) => {
        return d1.getFullYear() === d2.getFullYear() &&
            d1.getMonth() === d2.getMonth() &&
            d1.getDate() === d2.getDate();
    };

    const sortedGroupKeys = useMemo(() => {
        return Object.keys(groupedTasks).sort((a, b) => {
            if (a === "Today") return -1;
            if (b === "Today") return 1;
            if (a === "Yesterday") return -1;
            if (b === "Yesterday") return 1;

            try {
                const dateA = parse(a, 'PPP', new Date());
                const dateB = parse(b, 'PPP', new Date());
                if (!isNaN(dateA.getTime()) && !isNaN(dateB.getTime())) {
                    return compareDesc(dateA, dateB);
                }
            } catch (e) {
                return 0;
            }
            return 0;
        });
    }, [groupedTasks]);

    const handleFilterChange = (value: string) => {
        if (value === "custom") {
            setIsCalendarOpen(true);
        } else {
            setDate(new Date());
            setFilter(value);
        }
    };

    const handleDateSelect = (selectedDate: Date | undefined) => {
        if (selectedDate) {
            setDate(selectedDate);
            setFilter("custom");
            setIsCalendarOpen(false);
        }
    };

    const generateInsights = async () => {
        if (filteredTasksByDate.length === 0) return;
        setInsightsLoading(true);
        try {
            // 7-day completion histories calculation
            const sevenDaysAgo = subDays(new Date(), 7);
            const past7DaysTasks = tasks.filter(t => {
                try {
                    if (!t.createdAt) return false;
                    return new Date(t.createdAt) >= sevenDaysAgo;
                } catch {
                    return false;
                }
            });
            const analysisTasks = past7DaysTasks.length > 0 ? past7DaysTasks : filteredTasksByDate;
            const periodDays = 7;
            const completedTasks = analysisTasks.filter(t => t.completed);
            const completedTasksCount = completedTasks.length;

            const categoryDistribution = {
                Productivity: 0,
                Hydration: 0,
                Fitness: 0,
                Meditation: 0,
                Hygiene: 0,
                Creativity: 0,
            };

            analysisTasks.forEach(t => {
                const cat = getTaskCategoryDetails(t.name, profile as ProfileType).mainCategory;
                if (cat in categoryDistribution) {
                    categoryDistribution[cat as keyof typeof categoryDistribution]++;
                } else {
                    categoryDistribution.Productivity++;
                }
            });

            const hourCounts: { [key: number]: number } = {};
            completedTasks.forEach((t) => {
                try {
                    if (t.createdAt) {
                        const hour = new Date(t.createdAt).getHours();
                        hourCounts[hour] = (hourCounts[hour] || 0) + 1;
                    }
                } catch {}
            });
            let mostProductiveHour = 'None';
            let maxHourCount = 0;
            Object.keys(hourCounts).forEach((h) => {
                const hourNum = parseInt(h, 10);
                if (hourCounts[hourNum] > maxHourCount) {
                    maxHourCount = hourCounts[hourNum];
                    const ampm = hourNum >= 12 ? 'PM' : 'AM';
                    const displayHour = hourNum % 12 === 0 ? 12 : hourNum % 12;
                    mostProductiveHour = `${displayHour} ${ampm}`;
                }
            });

            const payload: InsightsPayload = {
                userId: profileData?.userId || 'anonymous',
                periodDays,
                completedTasksCount,
                categoryDistribution,
                streakCount: profileData?.streak?.currentStreak || 0,
                mostProductiveHour,
                totalCoinsEarned: Math.max(
                    Number(profileData?.slakeCoins) || 0,
                    Number(profileData?.slakeCredits) || 0,
                    Number(profileData?.coins) || 0,
                    Number(profileData?.slakeBalance) || 0,
                    (completedTasksCount * 10)
                ),
            };

            const response = await fetch('/api/analytics/insights', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({
                    ...payload,
                    tasks: filteredTasksByDate.map(t => ({
                        name: t.name,
                        duration: t.duration,
                        completed: t.completed,
                        category: getTaskCategoryDetails(t.name, profile as ProfileType).mainCategory,
                        createdAt: t.createdAt
                    })),
                    profile,
                    streak: profileData?.streak || {}
                })
            });
            if (!response.ok) throw new Error('Failed to fetch insights');
            const result = await response.json();
            setInsights(result);
            if (typeof window !== 'undefined') {
                try {
                    localStorage.setItem('deadlinesmet_cached_insights', JSON.stringify(result));
                } catch (e) {}
            }
        } catch (e) {
            console.error("Failed to generate insights:", e);
        } finally {
            setInsightsLoading(false);
        }
    };

    const downloadCSV = () => {
        const headers = ['Date', 'Task Name', 'Category', 'Time Spent (min)', 'Initial Duration (min)', 'Completed'];
        const rows = filteredTasksByDate.map(task => [
            format(new Date(task.createdAt), 'yyyy-MM-dd HH:mm'),
            `"${task.name.replace(/"/g, '""')}"`,
            getTaskCategoryDetails(task.name, profile as ProfileType).mainCategory,
            task.duration,
            task.initialDuration,
            task.completed ? 'Yes' : 'No'
        ].join(','));

        const csvContent = "data:text/csv;charset=utf-8," + [headers.join(','), ...rows].join('\n');
        const encodedUri = encodeURI(csvContent);
        const link = document.createElement("a");
        link.setAttribute("href", encodedUri);
        link.setAttribute("download", "DeadlinesMet-logbook.csv");
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const downloadImage = () => {
        if (reportRef.current) {
            html2canvas(reportRef.current, {
                useCORS: true,
                backgroundColor: getComputedStyle(document.body).backgroundColor,
                scale: 3,
            }).then(canvas => {
                const link = document.createElement('a');
                link.download = "DeadlinesMet-logbook.png";
                link.href = canvas.toDataURL('image/png');
                link.click();
            });
        }
    };

    const renderSkeleton = () => (
        <div className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
            </div>
            <Skeleton className="h-[500px] w-full" />
        </div>
    );

    return (
        <div className="space-y-6 bg-background p-1">
            {/* Subsystem 4: Instant Semantic Search Bar & Behavioral Correlation Engine */}
            <div className="p-4 sm:p-5 rounded-2xl bg-gradient-to-r from-purple-950/20 via-background to-blue-950/20 border border-purple-500/20 shadow-lg space-y-4">
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
                    <div className="relative flex-1">
                        <Search className="w-4 h-4 text-purple-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <Input
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter') handleAskAgentDM();
                            }}
                            placeholder="Search logs by concept or ask Agent DM... (e.g. 'when did I work on backend APIs')"
                            className="pl-10 h-11 bg-card/60 border-border text-foreground text-xs sm:text-sm placeholder:text-muted-foreground focus-visible:ring-purple-500 rounded-xl"
                        />
                        {isSearching && (
                            <Loader2 className="w-4 h-4 animate-spin text-purple-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                        )}
                    </div>
                    <Button
                        type="button"
                        onClick={handleAskAgentDM}
                        disabled={!searchQuery.trim() || isSynthesizingRag}
                        className="h-11 px-5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-bold text-xs rounded-xl shadow-md flex items-center justify-center gap-2 shrink-0"
                    >
                        {isSynthesizingRag ? <Loader2 className="w-4 h-4 animate-spin" /> : <Brain className="w-4 h-4 text-purple-200" />}
                        Ask Agent DM
                    </Button>
                </div>

                {/* Instant Semantic Search Results (< 20ms) */}
                {searchQuery.trim() && searchResults.length > 0 && (
                    <div className="space-y-2 pt-1 border-t border-purple-500/10">
                        <div className="flex items-center justify-between text-xs text-muted-foreground">
                            <span className="font-bold uppercase tracking-wider text-[10px] text-purple-400 flex items-center gap-1">
                                <Sparkles className="w-3 h-3" />
                                Neural Semantic Matches ({searchResults.length})
                            </span>
                            <span className="text-[10px]">Ranked in &lt;20ms via WebGPU</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto no-scrollbar pr-1">
                            {searchResults.map((res) => (
                                <div
                                    key={res.id}
                                    className="p-2.5 rounded-xl bg-card/60 border border-border/60 hover:border-purple-500/30 text-left flex items-center justify-between text-xs transition-colors"
                                >
                                    <div className="min-w-0 pr-2">
                                        <p className="font-semibold text-foreground truncate">{res.title}</p>
                                        <p className="text-[10px] text-muted-foreground">
                                            {res.category} • {formatDuration(res.duration)} • {res.timestamp ? new Date(res.timestamp).toLocaleDateString() : ''}
                                        </p>
                                    </div>
                                    <Badge className="bg-purple-500/15 text-purple-400 border-purple-500/30 text-[10px] font-mono shrink-0">
                                        {Math.round(res.similarity * 100)}% Match
                                    </Badge>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* JEV Behavioral Correlation Synthesis Executive Insight Card */}
                {ragExecutiveInsight && (
                    <div className="p-4 rounded-xl bg-gradient-to-br from-purple-950/40 via-card to-indigo-950/40 border border-purple-500/30 space-y-3 animate-in fade-in zoom-in-95">
                        <div className="flex items-center justify-between">
                            <span className="text-xs font-black uppercase tracking-wider text-purple-300 flex items-center gap-1.5">
                                <Zap className="w-3.5 h-3.5 text-purple-400" />
                                Executive Behavioral Synthesis
                            </span>
                            <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => agentAudio.speak(ragExecutiveInsight.speechSummary)}
                                className="h-7 px-2 text-purple-300 hover:text-purple-100 hover:bg-purple-500/20 text-xs gap-1 rounded-lg"
                            >
                                <Volume2 className="w-3.5 h-3.5" />
                                Speak
                            </Button>
                        </div>

                        <div className="space-y-2 text-xs">
                            <div className="p-2.5 rounded-lg bg-card/70 border border-border/40">
                                <span className="text-[10px] uppercase font-bold text-muted-foreground">Direct Answer</span>
                                <p className="font-medium text-foreground mt-0.5 leading-relaxed">{ragExecutiveInsight.directAnswer}</p>
                            </div>
                            <div className="p-2.5 rounded-lg bg-card/70 border border-border/40">
                                <span className="text-[10px] uppercase font-bold text-muted-foreground">Behavioral Correlation</span>
                                <p className="font-medium text-foreground mt-0.5 leading-relaxed">{ragExecutiveInsight.behavioralCorrelation}</p>
                            </div>
                            <div className="p-2.5 rounded-lg bg-purple-500/10 border border-purple-500/30 text-purple-200">
                                <span className="text-[10px] uppercase font-bold text-purple-300">Actionable Adjustment</span>
                                <p className="font-semibold mt-0.5 leading-relaxed">{ragExecutiveInsight.actionableAdjustment}</p>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-2xl font-bold font-headline text-foreground">Statistics</h2>
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
                    <Popover open={isCalendarOpen} onOpenChange={setIsCalendarOpen}>
                        <div className="flex items-center gap-2 w-full flex-1">
                            <Select value={filter} onValueChange={handleFilterChange}>
                                <SelectTrigger className="flex-1 sm:w-[180px] bg-card border-border shadow-sm text-foreground">
                                    <SelectValue placeholder="Select a range" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="today">Today</SelectItem>
                                    <SelectItem value="last7">Last 7 days</SelectItem>
                                    <SelectItem value="last30">Last 30 days</SelectItem>
                                    <SelectItem value="prevMonth">Previous Month</SelectItem>
                                    <SelectItem value="thisYear">This Year</SelectItem>
                                    <SelectItem value="lastYear">Last Year</SelectItem>
                                    <SelectItem value="all">All Time</SelectItem>
                                </SelectContent>
                            </Select>
                            <PopoverTrigger asChild>
                                <Button
                                    id="date"
                                    variant={"outline"}
                                    className={cn("flex-1 justify-start text-left font-normal bg-card border-border shadow-sm", !date && "text-muted-foreground")}
                                    onClick={() => { setFilter('custom'); setIsCalendarOpen(true); }}
                                >
                                    <CalendarIcon className="mr-2 h-4 w-4" />
                                    {date && filter === 'custom' ? format(date, "PPP") : (
                                        <span>Custom</span>
                                    )}
                                </Button>
                            </PopoverTrigger>
                        </div>
                        <PopoverContent className="w-auto p-0" align="end">
                            <Calendar
                                initialFocus
                                mode="single"
                                selected={date}
                                onSelect={handleDateSelect}
                                disabled={(date) => date > new Date() || date < new Date("1900-01-01")}
                                toMonth={new Date()}
                            />
                        </PopoverContent>
                    </Popover>
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="outline" className="w-full sm:w-auto bg-card border-border shadow-sm">
                                <Download className="mr-2 h-4 w-4" />
                                Download
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent>
                            <DropdownMenuItem onClick={downloadCSV}>
                                <FileDown className="mr-2 h-4 w-4" />
                                Download as CSV
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={downloadImage}>
                                <ImageDown className="mr-2 h-4 w-4" />
                                Download as Image
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </div>

            {loading ? renderSkeleton() : (
                <>
                    <div ref={reportRef}>
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                            <Card className="bg-card border-border shadow-sm rounded-2xl hover:border-border/80 transition-all duration-300 hover:scale-[1.02]">
                                <CardHeader className="flex flex-row items-center justify-between space-y-0 p-4 pb-2">
                                    <CardTitle className="text-xs sm:text-sm font-medium truncate">Tasks Logged</CardTitle>
                                    <BookText className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                                </CardHeader>
                                <CardContent className="p-4 pt-0">
                                    <div className="text-xl sm:text-2xl font-bold">{stats.totalTasks}</div>
                                    <p className="text-[10px] sm:text-xs text-muted-foreground truncate">{stats.completedTasks} completed</p>
                                </CardContent>
                            </Card>
                            <Card className="bg-card border-border shadow-sm rounded-2xl hover:border-border/80 transition-all duration-300 hover:scale-[1.02]">
                                <CardHeader className="flex flex-row items-center justify-between space-y-0 p-4 pb-2">
                                    <CardTitle className="text-xs sm:text-sm font-medium truncate">Completion Rate</CardTitle>
                                    <CheckCircle className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                                </CardHeader>
                                <CardContent className="p-4 pt-0">
                                    <div className="text-xl sm:text-2xl font-bold">{stats.completionRate}%</div>
                                    <p className="text-[10px] sm:text-xs text-muted-foreground truncate">of logged tasks</p>
                                </CardContent>
                            </Card>
                            <Card className="bg-card border-border shadow-sm rounded-2xl hover:border-border/80 transition-all duration-300 hover:scale-[1.02]">
                                <CardHeader className="flex flex-row items-center justify-between space-y-0 p-4 pb-2">
                                    <CardTitle className="text-xs sm:text-sm font-medium truncate">Time Focused</CardTitle>
                                    <Clock className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                                </CardHeader>
                                <CardContent className="p-4 pt-0">
                                    <div className="text-xl sm:text-2xl font-bold truncate">{formatDuration(stats.totalTime)}</div>
                                    <p className="text-[10px] sm:text-xs text-muted-foreground truncate">all sessions</p>
                                </CardContent>
                            </Card>
                            <Card className="bg-card border-border shadow-sm rounded-2xl hover:border-border/80 transition-all duration-300 hover:scale-[1.02]">
                                <CardHeader className="flex flex-row items-center justify-between space-y-0 p-4 pb-2">
                                    <CardTitle className="text-xs sm:text-sm font-medium truncate">Hydration Goal</CardTitle>
                                    <Droplets className="h-4 w-4 text-muted-foreground flex-shrink-0" />
                                </CardHeader>
                                <CardContent className="p-4 pt-0">
                                    <div className="text-xl sm:text-2xl font-bold">{stats.hydrationProgress}%</div>
                                    <p className="text-[10px] sm:text-xs text-muted-foreground truncate">{stats.glassesDrunk}/{stats.hydrationGoal} glasses</p>
                                </CardContent>
                            </Card>
                        </div>

                        <div className="mt-4">
                            {!insights && !insightsLoading ? (
                                <Button
                                    onClick={generateInsights}
                                    disabled={filteredTasksByDate.length === 0}
                                    className="w-full h-16 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white shadow-md border-none flex items-center justify-center gap-2 group transition-all duration-300 active:scale-[0.98]"
                                >
                                    <BrainCircuit className="w-5 h-5 text-blue-200 group-hover:scale-110 transition-transform" />
                                    <span className="font-headline text-lg font-bold tracking-tight">Generate Productivity Insights</span>
                                </Button>
                            ) : (
                                <Card className="border-blue-500/30 bg-blue-500/5 dark:bg-blue-900/10 overflow-hidden shadow-sm">
                                    <CardHeader className="flex flex-row items-center justify-between pb-2 bg-blue-500/5">
                                        <div>
                                            <CardTitle className="text-lg font-headline flex items-center gap-2 flex-wrap">
                                                <BrainCircuit className="w-5 h-5 text-blue-400" />
                                                Smart Productivity Coach
                                                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-blue-500/10 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 border border-blue-500/30">
                                                    Personalized Insights
                                                </span>
                                            </CardTitle>
                                            <CardDescription>Habit patterns, focus momentum & daily routine balance ({dateFilterLabel})</CardDescription>
                                        </div>
                                        <Button variant="ghost" size="sm" onClick={() => setInsights(null)} disabled={insightsLoading}>
                                            <X className="w-4 h-4" />
                                        </Button>
                                    </CardHeader>
                                    <CardContent className="pt-4 space-y-4">
                                        {insightsLoading ? (
                                            <div className="space-y-4 py-3 animate-pulse">
                                                <div className="flex items-center gap-3">
                                                    <Loader2 className="w-5 h-5 animate-spin text-blue-500" />
                                                    <span className="text-sm font-medium text-muted-foreground italic">
                                                        JEV Engine synthesizing 7-day completion histories & MOVERS alignment...
                                                    </span>
                                                </div>
                                                <div className="grid gap-4 md:grid-cols-3">
                                                    <div className="md:col-span-2 space-y-3">
                                                        <Skeleton className="h-16 w-full rounded-xl bg-muted/60" />
                                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                            <Skeleton className="h-28 w-full rounded-xl bg-muted/60" />
                                                            <Skeleton className="h-28 w-full rounded-xl bg-muted/60" />
                                                        </div>
                                                    </div>
                                                    <Skeleton className="h-44 w-full rounded-xl bg-muted/60" />
                                                    <Skeleton className="h-28 col-span-full w-full rounded-xl bg-muted/60" />
                                                </div>
                                            </div>
                                        ) : insights ? (
                                            <div className="grid gap-4 md:grid-cols-3">
                                                <div className="md:col-span-2 space-y-4">
                                                    {/* Headline Diagnosis */}
                                                    <div className="bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950/30 dark:to-indigo-950/30 p-4 rounded-xl border border-blue-200 dark:border-blue-900/50 shadow-sm">
                                                        <div className="flex items-center gap-2 mb-1">
                                                            <Sparkles className="w-4 h-4 text-blue-500" />
                                                            <span className="text-xs font-black uppercase tracking-wider text-blue-600 dark:text-blue-400">Diagnosis Headline</span>
                                                        </div>
                                                        <p className="text-sm leading-relaxed font-semibold text-blue-950 dark:text-blue-200">
                                                            "{(insights as any).headline || insights.summary}"
                                                        </p>
                                                    </div>

                                                    {/* Tactical Recommendations & Strengths */}
                                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                                        <div className="space-y-2">
                                                            <h4 className="text-xs font-bold uppercase tracking-wider text-blue-700 dark:text-blue-400 flex items-center gap-1.5">
                                                                <TrendingUp className="w-3.5 h-3.5" />
                                                                Demonstrated Strengths
                                                            </h4>
                                                            <ul className="space-y-1.5">
                                                                {insights.strengths.map((s, i) => (
                                                                    <li key={i} className="text-xs sm:text-sm flex items-start gap-2 text-foreground/80">
                                                                        <div className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-1.5 flex-shrink-0" />
                                                                        {s}
                                                                    </li>
                                                                ))}
                                                            </ul>
                                                        </div>
                                                        <div className="space-y-2">
                                                            <h4 className="text-xs font-bold uppercase tracking-wider text-purple-700 dark:text-purple-400 flex items-center gap-1.5">
                                                                <Lightbulb className="w-3.5 h-3.5" />
                                                                Tactical Recommendations
                                                            </h4>
                                                            <ul className="space-y-1.5">
                                                                {((insights as any).tacticalRecommendations || insights.suggestions).map((s: string, i: number) => (
                                                                    <li key={i} className="text-xs sm:text-sm flex items-start gap-2 text-foreground/80">
                                                                        <div className="w-1.5 h-1.5 rounded-full bg-purple-500 mt-1.5 flex-shrink-0" />
                                                                        {s}
                                                                    </li>
                                                                ))}
                                                            </ul>
                                                        </div>
                                                    </div>

                                                    {/* Category Breakdown Analysis if present */}
                                                    {(insights as any).categoryBreakdownAnalysis && (
                                                        <div className="space-y-2 pt-2 border-t border-border/40">
                                                            <h4 className="text-xs font-bold uppercase tracking-wider text-foreground/70">
                                                                Category Breakdown Diagnostic
                                                            </h4>
                                                            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                                                                {((insights as any).categoryBreakdownAnalysis as any[]).map((catItem: any, idx: number) => (
                                                                    <div key={idx} className="p-2.5 rounded-lg border border-border/50 bg-background/50 flex flex-col gap-1 text-xs">
                                                                        <div className="flex items-center justify-between">
                                                                            <span className="font-bold text-foreground">{catItem.category}</span>
                                                                            <span className={cn(
                                                                                "px-1.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider",
                                                                                catItem.status === 'optimal' ? "bg-emerald-500/20 text-emerald-500 border border-emerald-500/30" :
                                                                                catItem.status === 'balanced' ? "bg-blue-500/20 text-blue-500 border border-blue-500/30" :
                                                                                "bg-amber-500/20 text-amber-500 border border-amber-500/30"
                                                                            )}>
                                                                                {catItem.status.replace('_', ' ')}
                                                                            </span>
                                                                        </div>
                                                                        <p className="text-[11px] text-muted-foreground leading-snug">{catItem.insight}</p>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                                <div className="flex flex-col items-center justify-center p-6 bg-gradient-to-b from-blue-500/5 to-purple-500/5 rounded-xl border border-border">
                                                    <div className="relative w-24 h-24 mb-3">
                                                        <svg className="w-full h-full" viewBox="0 0 100 100">
                                                            <circle className="text-muted/60 dark:text-white/10 stroke-current" strokeWidth="8" fill="transparent" r="40" cx="50" cy="50" />
                                                            <circle
                                                                className="text-blue-500 stroke-current"
                                                                strokeWidth="8"
                                                                strokeDasharray={251.2}
                                                                strokeDashoffset={251.2 - (251.2 * ((insights as any).productivityScore ?? insights.focusScore)) / 100}
                                                                strokeLinecap="round"
                                                                fill="transparent"
                                                                r="40"
                                                                cx="50"
                                                                cy="50"
                                                                transform="rotate(-90 50 50)"
                                                            />
                                                        </svg>
                                                        <div className="absolute inset-0 flex flex-col items-center justify-center">
                                                            <span className="text-2xl font-bold">{(insights as any).productivityScore ?? insights.focusScore}</span>
                                                            <span className="text-[10px] uppercase font-bold text-muted-foreground">Productivity</span>
                                                        </div>
                                                    </div>
                                                    <p className="text-xs text-center font-medium text-muted-foreground leading-tight">Productivity Score based on 7-day consistency and MOVERS balance</p>
                                                </div>
                                                {insights.moversEvaluation && (
                                                    <div className="col-span-full mt-2 p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 dark:bg-emerald-950/20 backdrop-blur-sm space-y-3">
                                                        <div className="flex items-center justify-between flex-wrap gap-2">
                                                            <div className="flex items-center gap-2">
                                                                <span className="px-2.5 py-1 text-xs font-bold rounded-md bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border border-emerald-500/40">
                                                                    Daily Routine & Habit Balance
                                                                </span>
                                                                <span className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                                                                    Rating: {insights.moversEvaluation.overallRating}
                                                                </span>
                                                            </div>
                                                            <div className="flex items-center gap-1.5 text-xs text-emerald-800 dark:text-emerald-300 font-mono">
                                                                <span>Adherence:</span>
                                                                <span className="font-bold text-sm text-emerald-600 dark:text-emerald-400">{insights.moversEvaluation.adherenceScore}%</span>
                                                            </div>
                                                        </div>
                                                        <p className="text-xs text-foreground/90 dark:text-emerald-100/90 leading-relaxed">
                                                            {insights.moversEvaluation.feedback}
                                                        </p>
                                                        {insights.moversEvaluation.pillarBreakdown && (
                                                            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
                                                                {Object.entries(insights.moversEvaluation.pillarBreakdown).map(([pillar, status]) => (
                                                                    <div key={pillar} className="px-2.5 py-1.5 rounded-lg bg-card dark:bg-black/40 border border-border text-[11px] flex flex-col items-center shadow-xs">
                                                                        <span className="capitalize text-muted-foreground truncate w-full text-center text-[10px]">
                                                                            {pillar.replace(/([A-Z])/g, ' ').trim()}
                                                                        </span>
                                                                        <span className={status === 'Active' ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-zinc-500'}>
                                                                            {status}
                                                                        </span>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        ) : null}
                                    </CardContent>
                                </Card>
                            )}
                        </div>

                        <Card className="mt-4">
                            <CardHeader>
                                <CardTitle className="flex justify-between items-center">
                                    <span>Category Breakdown</span>
                                    {selectedCategory && (
                                        <Button variant="ghost" size="sm" onClick={() => setSelectedCategory(null)} className="h-auto px-2 py-1 text-xs">
                                            <X className="w-3 h-3 mr-1" />
                                            Clear filter
                                        </Button>
                                    )}
                                </CardTitle>
                                <CardDescription>{dateFilterLabel}</CardDescription>
                            </CardHeader>
                            <CardContent>
                                {filteredTasksByDate.length > 0 ? (
                                    <div className="space-y-6">
                                        <div className="grid md:grid-cols-2 gap-6 items-center">
                                            <div className="h-64 w-full">
                                                <ResponsiveContainer>
                                                    <RechartsPieChart>
                                                        <Pie
                                                            data={categoryData}
                                                            dataKey="value"
                                                            nameKey="name"
                                                            cx="50%"
                                                            cy="50%"
                                                            innerRadius={60}
                                                            outerRadius={80}
                                                            labelLine={false}
                                                            paddingAngle={2}
                                                        >
                                                            {categoryData.map((entry, index) => (
                                                                <Cell
                                                                    key={`cell-${index}`}
                                                                    fill={entry.color}
                                                                    stroke={entry.color}
                                                                    className={cn("transition-opacity outline-none", selectedCategory && selectedCategory !== entry.name && "opacity-30")}
                                                                />
                                                            ))}
                                                            <RechartsLabel
                                                                value={formatDuration(stats.totalTime)}
                                                                position="center"
                                                                className="fill-foreground text-2xl font-bold"
                                                            />
                                                        </Pie>
                                                    </RechartsPieChart>
                                                </ResponsiveContainer>
                                            </div>

                                            <div className="flex flex-col gap-2">
                                                {categoryData.map(cat => (
                                                    cat.value > 0 && (
                                                        <button
                                                            key={cat.name}
                                                            onClick={() => setSelectedCategory(selectedCategory === cat.name ? null : cat.name)}
                                                            className={cn(
                                                                "flex items-center gap-3 p-2 rounded-md transition-colors w-full",
                                                                selectedCategory === cat.name && 'bg-accent'
                                                            )}
                                                        >
                                                            <div className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: cat.color }} />
                                                            <span className={cn("text-sm text-muted-foreground", selectedCategory === cat.name && "text-accent-foreground")}>{cat.name}</span>
                                                            <span className={cn("ml-auto text-sm font-semibold text-foreground", selectedCategory === cat.name && "text-accent-foreground")}>{formatDuration(cat.value)}</span>
                                                        </button>
                                                    )
                                                ))}
                                            </div>
                                        </div>

                                        <Separator className="bg-border" />

                                        {/* TASK 2: Sleek Responsive Glassmorphic Cards Grid */}
                                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                                            {Object.keys(categoryStats).map((catName) => {
                                                const stat = categoryStats[catName];
                                                const color = categoryColors[catName as keyof typeof categoryColors] || '#64748b';
                                                const isSelected = selectedCategory === catName;
                                                
                                                // Map categories to Lucide icons
                                                let Icon = Laptop;
                                                if (catName === 'Hydration') Icon = Droplets;
                                                else if (catName === 'Fitness') Icon = Dumbbell;
                                                else if (catName === 'Meditation') Icon = BrainCircuit;
                                                else if (catName === 'Hygiene') Icon = ShowerHead;
                                                else if (catName === 'Creativity') Icon = Palette;
                                                
                                                return (
                                                    <button
                                                        key={catName}
                                                        onClick={() => setSelectedCategory(isSelected ? null : catName)}
                                                        className={cn(
                                                            "flex flex-col text-left p-5 rounded-2xl border transition-all duration-300 relative overflow-hidden group select-none cursor-pointer",
                                                            isSelected 
                                                                ? "bg-card border-primary/50 ring-2 ring-primary/20 shadow-md scale-[1.02] dark:bg-slate-900/60 dark:border-blue-500/50" 
                                                                : "bg-card hover:bg-muted/40 border-border hover:border-border/80 hover:scale-[1.01] shadow-sm dark:bg-slate-950/20 dark:hover:bg-slate-900/40 dark:border-white/5 dark:hover:border-white/10"
                                                        )}
                                                        style={{
                                                            boxShadow: isSelected ? `0 4px 20px -2px ${color}20` : undefined
                                                        }}
                                                    >
                                                        {/* Gradient glow bg effect */}
                                                        <div 
                                                            className="absolute -top-10 -right-10 w-24 h-24 rounded-full opacity-[0.08] blur-xl group-hover:scale-125 transition-transform duration-500"
                                                            style={{ backgroundColor: color }}
                                                        />
                                                        
                                                        <div className="flex items-center gap-3 mb-4">
                                                            <div 
                                                                className="p-2.5 rounded-xl border transition-colors"
                                                                style={{ 
                                                                    backgroundColor: `${color}15`, 
                                                                    borderColor: `${color}30`,
                                                                    color: color 
                                                                }}
                                                            >
                                                                <Icon className="w-5 h-5" />
                                                            </div>
                                                            <div>
                                                                <h4 className="font-bold text-sm tracking-tight text-foreground">{catName}</h4>
                                                                <p className="text-[10px] text-muted-foreground">{stat.taskCount} completed</p>
                                                            </div>
                                                        </div>
                                                        
                                                        <div className="mt-auto space-y-2 w-full">
                                                            <div className="flex justify-between items-baseline">
                                                                <span className="text-2xl font-black font-headline text-foreground">{formatDuration(stat.duration)}</span>
                                                                <span className="text-[10px] font-bold text-amber-500 flex items-center gap-0.5">
                                                                    🪙 {stat.coins}
                                                                </span>
                                                            </div>
                                                            
                                                            {/* HSL dynamic glow progress bar */}
                                                            <div className="h-1.5 w-full bg-muted dark:bg-white/10 rounded-full overflow-hidden">
                                                                <div 
                                                                    className="h-full rounded-full transition-all duration-500"
                                                                    style={{ 
                                                                        backgroundColor: color,
                                                                        width: `${stats.totalTime > 0 ? Math.min(100, Math.round((stat.duration / stats.totalTime) * 100)) : 0}%`,
                                                                        boxShadow: `0 0 8px ${color}`
                                                                    }}
                                                                />
                                                            </div>
                                                        </div>
                                                    </button>
                                                );
                                            })}
                                        </div>
                                    </div>
                                ) : (
                                    <div className="py-16 text-center text-muted-foreground border-2 border-dashed rounded-lg">
                                        <BookText className="mx-auto h-12 w-12" />
                                        <h3 className="mt-4 text-lg font-semibold">No Tasks Found</h3>
                                        <p className="mt-1 text-sm">No tasks were logged in this period.</p>
                                    </div>
                                )}
                            </CardContent>
                        </Card>
                    </div>
                    {/* Task log list is now outside the reportRef */}
                    {(filteredTasksByDate.length > 0 || (activeTimer && activeTimer.taskName)) && (
                        <Card>
                            <CardHeader>
                                <CardTitle>Task Log</CardTitle>
                                {selectedCategory && (
                                    <CardDescription>Showing tasks for the '{selectedCategory}' category</CardDescription>
                                )}
                            </CardHeader>
                            <CardContent>
                                <div className="space-y-4 max-h-[350px] md:max-h-[500px] lg:max-h-[650px] overflow-y-auto pr-2">
                                    {activeTimer && activeTimer.taskName && (
                                        <div className="mb-4 p-4 rounded-xl bg-primary/10 border border-primary/20 flex items-center justify-between gap-4 animate-in fade-in duration-300">
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-2 mb-1">
                                                    <span className="relative flex h-2 w-2">
                                                        <span className={cn(
                                                            "animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75",
                                                            activeTimer.isPaused && "bg-amber-500"
                                                        )}></span>
                                                        <span className={cn(
                                                            "relative inline-flex rounded-full h-2 w-2 bg-primary",
                                                            activeTimer.isPaused && "bg-amber-500"
                                                        )}></span>
                                                    </span>
                                                    <span className="text-[10px] font-black uppercase tracking-widest text-primary">
                                                        {activeTimer.isPaused ? "Paused Focus Session" : "Running Focus Session"}
                                                    </span>
                                                </div>
                                                <p className="font-bold text-foreground truncate">{activeTimer.taskName}</p>
                                                <p className="text-xs text-muted-foreground truncate">
                                                    Progress: {activeProgressLabel} focused / {formatDuration(activeTimer.initialDuration)} planned
                                                </p>
                                            </div>
                                            <div className="flex-shrink-0">
                                                <Button 
                                                    size="sm" 
                                                    onClick={() => {
                                                        const params = new URLSearchParams({
                                                            task: activeTimer.taskName,
                                                            duration: activeTimer.initialDuration.toString(),
                                                            initialDuration: activeTimer.initialDuration.toString(),
                                                            autoStart: "true",
                                                        });
                                                        if (activeTimer.taskId) params.set("taskId", activeTimer.taskId);
                                                        if (activeTimer.category) params.set("category", activeTimer.category);
                                                        if (activeTimer.color) params.set("color", activeTimer.color);
                                                        if (activeTimer.coOpSessionId) params.set("coOpSessionId", activeTimer.coOpSessionId);
                                                        if (activeTimer.isPaused && activeTimer.timeLeftWhenPaused !== undefined) {
                                                            params.set("seconds", activeTimer.timeLeftWhenPaused.toString());
                                                        } else if (!activeTimer.isPaused && activeTimer.expectedEndTime) {
                                                            const remSec = Math.max(1, Math.round((activeTimer.expectedEndTime - Date.now()) / 1000));
                                                            params.set("seconds", remSec.toString());
                                                            params.set("expectedEndTime", activeTimer.expectedEndTime.toString());
                                                        }
                                                        router.push(`/timer?${params.toString()}`);
                                                    }} 
                                                    className="h-auto py-1.5 px-3 bg-primary hover:bg-primary/95 text-primary-foreground font-semibold shadow-sm transition-all active:scale-95"
                                                >
                                                    <Play className="mr-1.5 h-3.5 w-3.5 fill-current" />
                                                    Resume
                                                </Button>
                                            </div>
                                        </div>
                                    )}

                                    {sortedGroupKeys.length > 0 ? sortedGroupKeys.map((day) => (
                                        <div key={day}>
                                            <h3 className="font-semibold text-lg mb-2 sticky top-0 bg-card py-1">{day}</h3>
                                            <div className="space-y-3">
                                                {groupedTasks[day].map((task) => (
                                                    <div 
                                                        key={task.id} 
                                                        onClick={() => !task.completed && handleTaskClick(task)}
                                                        className={cn(
                                                            "flex items-center justify-between gap-2.5 sm:gap-4 p-2.5 sm:p-3 rounded-xl bg-card border border-border shadow-sm transition-all",
                                                            !task.completed && "cursor-pointer hover:border-primary/40",
                                                            task.status === 'in_progress' ? "border-primary/30 bg-primary/[0.02]" : "hover:border-primary/30"
                                                        )}
                                                    >
                                                        <div className="flex items-center gap-2.5 sm:gap-3.5 flex-1 min-w-0">
                                                             {/* Visual Category Icon Container */}
                                                            <div className="p-2 rounded-xl bg-muted/60 border border-border flex-shrink-0 flex items-center justify-center">
                                                                {getCategoryIcon(task.category)}
                                                            </div>
                                                            <div className="flex-1 min-w-0 text-left">
                                                                <p className="font-semibold block truncate text-foreground text-sm sm:text-base leading-snug">{task.name}</p>
                                                                <p className="text-xs text-muted-foreground mt-0.5 truncate">
                                                                    Time spent: {formatTaskProgress(task)}
                                                                    {!task.completed && ` of ${formatDuration(task.initialDuration)}`}
                                                                    {task.createdAt && ` • ${format(new Date(task.createdAt), "p")}`}
                                                                </p>
                                                            </div>
                                                        </div>
                                                        <div className="flex-shrink-0">
                                                            {task.completed ? (
                                                                <div className="flex items-center gap-1.5 text-green-500 bg-green-500/10 border border-green-500/20 px-2.5 py-1 rounded-full text-xs font-bold whitespace-nowrap">
                                                                    <ThumbsUp className="h-3.5 w-3.5" />
                                                                    <span>Done</span>
                                                                </div>
                                                            ) : task.status === 'in_progress' ? (
                                                                <div className="flex flex-col sm:flex-row items-end sm:items-center gap-1.5 sm:gap-2">
                                                                    <div className="flex items-center gap-1 text-primary bg-primary/10 border border-primary/20 px-2 py-0.5 sm:px-2.5 sm:py-1 rounded-full text-[10px] sm:text-xs font-bold whitespace-nowrap">
                                                                        <span className="relative flex h-1.5 w-1.5 mr-0.5">
                                                                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                                                                            <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-primary"></span>
                                                                        </span>
                                                                        <span>In Progress</span>
                                                                    </div>
                                                                    <Button 
                                                                        size="sm" 
                                                                        variant="default" 
                                                                        onClick={(e) => {
                                                                            e.stopPropagation();
                                                                            handleTaskClick(task);
                                                                        }} 
                                                                        className="h-6 sm:h-auto py-0.5 sm:py-1 px-2.5 rounded-full text-xs shadow-sm bg-primary text-primary-foreground font-semibold whitespace-nowrap"
                                                                    >
                                                                        <Play className="mr-1 h-3 w-3 fill-current" />
                                                                        Resume
                                                                    </Button>
                                                                </div>
                                                            ) : (
                                                                <Button 
                                                                    size="sm" 
                                                                    variant="secondary" 
                                                                    onClick={(e) => {
                                                                        e.stopPropagation();
                                                                        handleTaskClick(task);
                                                                    }} 
                                                                    className="h-auto py-1.5 px-3 rounded-full text-xs shadow-sm whitespace-nowrap"
                                                                >
                                                                    <Play className="mr-1.5 h-3 w-3 fill-current" />
                                                                    Continue
                                                                </Button>
                                                            )}
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    )) : (
                                        <div className="py-10 text-center text-muted-foreground">
                                            <p>No tasks found for '{selectedCategory}' in this period.</p>
                                        </div>
                                    )}
                                </div>
                            </CardContent>
                        </Card>
                    )}
                </>
            )}
        </div>
    );
}

export default function WrappedTaskHistory() {
    return (
        <AuthWrapper>
            <TaskLogBookContent />
        </AuthWrapper>
    );
}
