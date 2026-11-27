"use client";

import { useState, useEffect, useMemo } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Input } from "@/components/ui/input";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Loader2, Trash2, Wand2, Search, Sparkles, BookMarked } from "lucide-react";
import type { UserPresetTask } from "@/types";
import { Badge } from "./ui/badge";
import { cn } from "@/lib/utils";
import { suggestTaskDetails } from "@/ai/flows/suggest-task-details";
import { usePresetTasks } from "@/hooks/useFirestore";
import { TASK_ICON_MAP, getTaskIcon } from "@/lib/iconMap";
import {
  DAILY_LIFE_TASKS,
  DAILY_LIFE_TASK_DOMAIN_GROUPS,
  DailyLifeDomainGroup,
  DailyLifeTaskSpec,
  searchDailyLifeCatalog,
} from "@/config/dailyLifeCatalog";

interface AddTaskDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveTask: (task: Omit<UserPresetTask, 'id' | 'order'> & { category: string }, taskId?: string) => void;
  onDeleteTask?: (taskId: string) => void;
  initialTask?: UserPresetTask & { category: string };
  categories: { name: string; color: string }[];
  defaultShowLibrary?: boolean;
}

const formSchema = z.object({
  taskName: z.string().min(1, "Task name is required."),
  category: z.string({ required_error: "Please select a category." }),
  duration: z.coerce.number().min(1, "Duration must be at least 1 minute."),
  icon: z.string().min(1, "Icon is required."),
});

const icons = Object.entries(TASK_ICON_MAP).map(([name, icon]) => ({ name, icon }));
const iconNames = icons.map((i) => i.name);

const CATEGORY_PATTERNS: Record<string, RegExp> = {
  Hydration: /hydrat|break|meal|morning|primer/i,
  Fitness: /health|well|fit|exercise|morning|evening/i,
  Meditation: /meditat|mindful|evening|restorer|bedtime|health|well/i,
  Hygiene: /morning|prep|hygiene|break|meal|bedtime|wind/i,
  Creativity: /creat|hobby|hobbies|evening|growth|skill/i,
  Productivity: /work|focus|sprint|study|admin|execution|production/i,
};

export default function AddTaskDialog({
  isOpen,
  onClose,
  onSaveTask,
  onDeleteTask,
  initialTask,
  categories,
  defaultShowLibrary = false,
}: AddTaskDialogProps) {
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [showLibrary, setShowLibrary] = useState(defaultShowLibrary);
  const [libraryQuery, setLibraryQuery] = useState("");
  const [libraryDomain, setLibraryDomain] = useState<DailyLifeDomainGroup | "ALL">("ALL");
  const { isDefaultTask } = usePresetTasks();

  const isEditMode = !!initialTask?.id;

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      taskName: "",
      duration: 10,
      icon: "BrainCircuit",
      category: "Work & Focus",
    },
  });

  const taskNameValue = form.watch("taskName");

  const filteredLibrary = useMemo(() => {
    return searchDailyLifeCatalog(libraryQuery, {
      domainGroup: libraryDomain,
      tasksOnly: true,
    });
  }, [libraryQuery, libraryDomain]);

  const handleApplyCatalogTemplate = (spec: DailyLifeTaskSpec) => {
    form.setValue("taskName", spec.taskTitle, { shouldValidate: true });
    form.setValue("duration", Math.max(1, spec.durationMinutes || 5), { shouldValidate: true });
    if (iconNames.includes(spec.icon)) {
      form.setValue("icon", spec.icon, { shouldValidate: true });
    }
    const availableCats = categories.map((c) => c.name);
    if (!initialTask?.category && availableCats.length > 0) {
      const pat = CATEGORY_PATTERNS[spec.category] || /work|focus/i;
      const matched = availableCats.find((c) => pat.test(c)) || availableCats[0];
      form.setValue("category", matched, { shouldValidate: true });
    }
    setShowLibrary(false);
  };

  const handleSuggestDetails = async () => {
    const taskName = form.getValues("taskName");
    if (!taskName) return;

    setIsAnalyzing(true);
    try {
      const result = await suggestTaskDetails({
        taskName,
        availableIcons: iconNames,
        availableCategories: categories.map((c) => c.name),
      });
      if (result) {
        if (result.iconName && iconNames.includes(result.iconName)) {
          form.setValue("icon", result.iconName, { shouldValidate: true });
        }
        if (result.category && categories.map((c) => c.name).includes(result.category)) {
          form.setValue("category", result.category, { shouldValidate: true });
        }
        if (result.duration) {
          form.setValue("duration", result.duration, { shouldValidate: true });
        }
      }
    } catch (error) {
      console.error("Failed to suggest details:", error);
    } finally {
      setIsAnalyzing(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      form.reset({
        taskName: initialTask?.name ?? "",
        duration: initialTask?.duration ?? 10,
        icon: initialTask?.icon ?? "BrainCircuit",
        category: initialTask?.category ?? categories[0]?.name ?? "Work & Focus",
      });
      setShowLibrary(!initialTask?.id && defaultShowLibrary);
      setLibraryQuery("");
    }
  }, [isOpen, initialTask, form, defaultShowLibrary, categories]);

  const onSubmit = (values: z.infer<typeof formSchema>) => {
    onSaveTask(
      {
        name: values.taskName,
        duration: values.duration,
        icon: values.icon,
        category: values.category,
      },
      initialTask?.id
    );
    onClose();
  };

  const handleDelete = () => {
    if (isEditMode && onDeleteTask && initialTask?.id) {
      onDeleteTask(initialTask.id);
    }
    onClose();
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className="rounded-2xl max-h-[90vh] flex flex-col overflow-hidden sm:max-w-lg">
        <DialogHeader className="shrink-0">
          <DialogTitle className="flex items-center justify-between gap-2 pr-6">
            <span>{isEditMode ? "Edit Task" : "Add a New Quick Start Task"}</span>
            {!isEditMode && (
              <Button
                type="button"
                variant={showLibrary ? "default" : "outline"}
                size="sm"
                onClick={() => setShowLibrary((v) => !v)}
                className="h-7 px-2.5 text-[11px] rounded-xl gap-1 shrink-0"
              >
                <BookMarked className="w-3.5 h-3.5" />
                {showLibrary ? "Hide Library" : `Library (${DAILY_LIFE_TASKS.length})`}
              </Button>
            )}
          </DialogTitle>
          <DialogDescription>
            {isEditMode
              ? "Modify the details of your task or delete it."
              : "Pick a template from the Daily Task Library or customize your own reusable task."}
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 min-h-0 overflow-y-auto pr-1 space-y-4">
          {!isEditMode && showLibrary && (
            <div className="p-3 rounded-2xl border border-primary/30 bg-primary/5 space-y-2.5">
              <div className="flex items-center gap-2">
                <div className="relative flex-1">
                  <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <Input
                    value={libraryQuery}
                    onChange={(e) => setLibraryQuery(e.target.value)}
                    placeholder="Search 140 tasks (e.g. chai, dishes, leetcode, yoga)..."
                    className="pl-8 h-8 text-xs rounded-xl bg-background/80"
                  />
                </div>
              </div>

              <div className="flex items-center gap-1 overflow-x-auto pb-1 scrollbar-hide">
                <button
                  type="button"
                  onClick={() => setLibraryDomain("ALL")}
                  className={cn(
                    "px-2 py-0.5 rounded-full text-[10px] font-medium whitespace-nowrap border transition-colors",
                    libraryDomain === "ALL"
                      ? "bg-primary text-primary-foreground border-primary font-bold"
                      : "bg-background/60 text-muted-foreground border-border hover:border-primary/40"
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
                      "px-2 py-0.5 rounded-full text-[10px] font-medium whitespace-nowrap border transition-colors",
                      libraryDomain === group
                        ? "bg-primary text-primary-foreground border-primary font-bold"
                        : "bg-background/60 text-muted-foreground border-border hover:border-primary/40"
                    )}
                  >
                    {group}
                  </button>
                ))}
              </div>

              <ScrollArea className="h-44 rounded-xl border border-border/60 bg-background/60 p-1.5">
                <div className="space-y-1 pr-2">
                  {filteredLibrary.length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-6">
                      No matching tasks found.
                    </p>
                  ) : (
                    filteredLibrary.map((spec) => {
                      const SpecIcon = getTaskIcon(spec.icon, Sparkles);
                      return (
                        <button
                          key={spec.taskId}
                          type="button"
                          onClick={() => handleApplyCatalogTemplate(spec)}
                          className="w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl hover:bg-primary/10 border border-transparent hover:border-primary/30 text-left transition-colors"
                        >
                          <div className="flex items-center gap-2 min-w-0 flex-1">
                            <SpecIcon className="w-3.5 h-3.5 text-primary shrink-0" />
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-semibold truncate">{spec.taskTitle}</p>
                              <p className="text-[10px] text-muted-foreground truncate">
                                {spec.domainGroup}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <span className="text-[10px] font-mono text-amber-400">
                              +{spec.coinsAwarded} SC
                            </span>
                            <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                              {spec.durationMinutes > 0 ? `${spec.durationMinutes}m` : "Quick"}
                            </Badge>
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </ScrollArea>
            </div>
          )}

          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
              <FormField
                control={form.control}
                name="taskName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Task Name</FormLabel>
                    <div className="flex items-center gap-2">
                      <FormControl>
                        <Input placeholder="e.g., Morning Journal" className="rounded-xl" {...field} />
                      </FormControl>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className="rounded-xl shrink-0"
                        onClick={handleSuggestDetails}
                        disabled={isAnalyzing || !taskNameValue}
                        title="Auto-detect icon, duration & category"
                      >
                        {isAnalyzing ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Wand2 className="h-4 w-4" />
                        )}
                        <span className="sr-only">Suggest Details</span>
                      </Button>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="category"
                render={({ field }) => (
                  <FormItem className="space-y-3">
                    <FormLabel>Category</FormLabel>
                    <FormControl>
                      <RadioGroup
                        onValueChange={field.onChange}
                        value={field.value}
                        className="flex flex-wrap gap-2"
                      >
                        {categories.map((category) => (
                          <FormItem key={category.name} className="flex items-center space-x-2 space-y-0">
                            <FormControl>
                              <RadioGroupItem value={category.name} id={category.name} className="sr-only" />
                            </FormControl>
                            <FormLabel htmlFor={category.name} className="font-normal">
                              <Badge
                                className={cn(
                                  "cursor-pointer border-2",
                                  field.value === category.name
                                    ? "border-primary shadow-md"
                                    : "border-transparent opacity-70 hover:opacity-100",
                                  category.color
                                )}
                              >
                                {category.name}
                              </Badge>
                            </FormLabel>
                          </FormItem>
                        ))}
                      </RadioGroup>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="duration"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Duration (minutes)</FormLabel>
                    <FormControl>
                      <Input type="number" max={180} className="rounded-xl" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="icon"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Icon</FormLabel>
                    <Select onValueChange={field.onChange} value={field.value}>
                      <FormControl>
                        <SelectTrigger className="rounded-xl">
                          <SelectValue placeholder="Select an icon" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {icons.map(({ name, icon: Icon }) => (
                          <SelectItem key={name} value={name}>
                            <div className="flex items-center">
                              <Icon className="mr-2 h-4 w-4" />
                              <span>{name}</span>
                            </div>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <DialogFooter className="sm:justify-between pt-4">
                {isEditMode && initialTask && !isDefaultTask(initialTask) && onDeleteTask ? (
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button type="button" variant="destructive" className="sm:mr-auto rounded-xl">
                        <Trash2 className="mr-2 h-4 w-4" />
                        Delete Task
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent className="rounded-2xl">
                      <AlertDialogHeader>
                        <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                        <AlertDialogDescription>
                          This will permanently delete the preset task "{initialTask.name}". This action cannot be undone.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel className="rounded-xl">Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDelete} className="bg-destructive hover:bg-destructive/90 rounded-xl">
                          Delete
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                ) : (
                  <div />
                )}
                <div className="flex gap-2 justify-end">
                  <DialogClose asChild>
                    <Button type="button" variant="ghost" className="rounded-xl">
                      Cancel
                    </Button>
                  </DialogClose>
                  <Button type="submit" className="rounded-xl font-bold">
                    {isEditMode ? "Save Changes" : "Add Task"}
                  </Button>
                </div>
              </DialogFooter>
            </form>
          </Form>
        </div>
      </DialogContent>
    </Dialog>
  );
}
