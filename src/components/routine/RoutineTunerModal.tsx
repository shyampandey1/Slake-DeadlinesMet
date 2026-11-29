"use client";

import React, { useState, useMemo, useEffect } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Slider } from '@/components/ui/slider';
import {
  RoutineTuningAnswers, OccupationMode, StudyPreference, EveningActivity, CustomRoutineProfile, DMRoutineTaskBlock,
} from '@/types/routineTuner';
import { computeRoutineVector } from '@/lib/clientEmbedder';
import { formatTo12h } from '@/lib/routines';
import {
  Sparkles, Sun, Moon, Briefcase, Coffee, Car, BookOpen, Dumbbell, Users, Palette, Code, Flame,
  ArrowRight, ArrowLeft, CheckCircle2, PenSquare, Droplets, Bed, Eye, Loader2, Clock,
  SlidersHorizontal, X, GraduationCap, Laptop, Building2, Target,
} from 'lucide-react';
import { NativeTimePicker } from './NativeTimePicker';
import { cn } from '@/lib/utils';
import { motion, AnimatePresence } from 'framer-motion';

interface RoutineTunerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveProfile: (profile: CustomRoutineProfile) => Promise<void>;
  defaultUserName?: string;
  initialAnswers?: Partial<RoutineTuningAnswers>;
  existingProfileId?: string;
  currentProfession?: string;
}

const POPULAR_PROFESSIONS = [
  { name: 'Student', icon: GraduationCap },
  { name: 'Software Engineer', icon: Code },
  { name: 'Entrepreneur', icon: Flame },
  { name: 'Healthcare Professional', icon: Droplets },
  { name: 'Designer', icon: Palette },
  { name: 'Writer', icon: PenSquare },
  { name: 'Analyst', icon: Target },
  { name: 'Marketer', icon: Users },
];

const ALL_PROFESSION_CATEGORIES = [
  { category: 'Creative & Media', professions: ['Architect', 'Content Creator', 'Designer', 'Writer'] },
  { category: 'Business & Management', professions: ['Consultant', 'Entrepreneur', 'Manager', 'Marketer'] },
  { category: 'Technical & Health', professions: ['Analyst', 'Healthcare Professional', 'IT Professional', 'Software Engineer', 'Researcher'] },
  { category: 'General & Academic', professions: ['Student', 'Educator', 'Freelancer', 'Sales', 'Medical Representative', 'Delivery Agent', 'General'] },
];

const DEFAULT_ANSWERS: RoutineTuningAnswers = {
  profileName: 'My Tuned Routine',
  profession: 'General',
  occupationMode: 'work',
  wakeUpTime: '06:30',
  sleepTime: '23:00',
  workOrCollegeStart: '09:00',
  workOrCollegeEnd: '17:30',
  commuteDurationMinutes: 30,
  lunchBreakTime: '13:00',
  lunchDurationMinutes: 45,
  studyOrResearchPreference: 'split_blocks',
  studyDurationMinutes: 90,
  eveningCustomization: ['fitness', 'relaxation'],
  moversWrapperMode: 'morning_primer',
};

const COMMUTE_OPTIONS = [
  { label: 'Remote / 0m', value: 0 },
  { label: '15m', value: 15 },
  { label: '30m', value: 30 },
  { label: '45m', value: 45 },
  { label: '60m', value: 60 },
];

const STUDY_PREFERENCES: { id: StudyPreference; title: string; badge: string; description: string; icon: any }[] = [
  { id: 'early_morning', title: 'Dawn Focus Sprint', badge: 'Early Morning', description: 'High-leverage research before college/office while willpower is 100%.', icon: Sun },
  { id: 'late_afternoon', title: 'Twilight Sprint', badge: 'Late Afternoon', description: 'Bridge directly from office hours into study before evening relaxation.', icon: Coffee },
  { id: 'night_owl', title: 'Midnight Deep Dive', badge: 'Night Owl', description: 'Uninterrupted quiet sessions post-dinner when the world sleeps.', icon: Moon },
  { id: 'split_blocks', title: 'Biphasic Flow', badge: 'Split Sessions', description: 'Two balanced 45m blocks: morning theory & night application.', icon: Sparkles },
];

const EVENING_ACTIVITIES: { id: EveningActivity; label: string; icon: any }[] = [
  { id: 'fitness', label: 'Workout & Fitness', icon: Dumbbell },
  { id: 'skill_building', label: 'Code & Skill Upskill', icon: Code },
  { id: 'creative_hobby', label: 'Creative Arts & Hobby', icon: Palette },
  { id: 'family_social', label: 'Family & Social', icon: Users },
  { id: 'relaxation', label: 'Mindful Decompression', icon: Sparkles },
];

const OCCUPATION_MODES: Array<{ id: OccupationMode; btnLabel: string; label: string; activeCls: string; hoverCls: string }> = [
  { id: 'college', btnLabel: '🎓 College', label: '🎓 College & Academics', activeCls: 'bg-blue-500/20 border-blue-500 text-blue-300 shadow-sm', hoverCls: 'hover:border-blue-500/40' },
  { id: 'work', btnLabel: '🏢 Office / Work', label: '🏢 Office / Corporate', activeCls: 'bg-emerald-500/20 border-emerald-500 text-emerald-300 shadow-sm', hoverCls: 'hover:border-emerald-500/40' },
  { id: 'independent', btnLabel: '💻 Remote / Solo', label: '💻 Independent / Remote', activeCls: 'bg-purple-500/20 border-purple-500 text-purple-300 shadow-sm', hoverCls: 'hover:border-purple-500/40' },
];

const STEP_LABELS = ['', 'Anchors', 'Work & Commute', 'Study & Evening', 'MOVERS Protocol', 'Preview & Save'];

const inferOccupationMode = (prof: string): OccupationMode => {
  const lower = prof.toLowerCase();
  if (lower.includes('student')) return 'college';
  if (['writer', 'designer', 'freelancer', 'artist'].some((k) => lower.includes(k))) return 'independent';
  return 'work';
};

const buildInitialAnswers = (
  initialAnswers: Partial<RoutineTuningAnswers> | undefined,
  currentProfession: string,
  defaultUserName: string
): RoutineTuningAnswers => {
  const prof = initialAnswers?.profession || currentProfession || 'General';
  return {
    ...DEFAULT_ANSWERS,
    profileName: initialAnswers?.profileName || `${defaultUserName}'s ${prof} Routine`,
    profession: prof,
    occupationMode: initialAnswers?.occupationMode || inferOccupationMode(prof),
    ...initialAnswers,
  };
};

export function RoutineTunerModal({
  isOpen, onClose, onSaveProfile, defaultUserName = 'Reformer', initialAnswers, existingProfileId, currentProfession = 'General',
}: RoutineTunerModalProps) {
  const [step, setStep] = useState(1);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [previewTasks, setPreviewTasks] = useState<DMRoutineTaskBlock[]>([]);
  const [sustainabilityScore, setSustainabilityScore] = useState(94);
  const [optimizationSummary, setOptimizationSummary] = useState('');
  const [answers, setAnswers] = useState<RoutineTuningAnswers>(() =>
    buildInitialAnswers(initialAnswers, currentProfession, defaultUserName)
  );

  useEffect(() => {
    if (!isOpen) return;
    setStep(1);
    setPreviewTasks([]);
    setAnswers(buildInitialAnswers(initialAnswers, currentProfession, defaultUserName));
  }, [isOpen, initialAnswers, currentProfession, defaultUserName]);

  const handleSelectProfession = (prof: string) => {
    const newMode = inferOccupationMode(prof);
    setAnswers((prev) => ({
      ...prev,
      profession: prof,
      occupationMode: newMode,
      profileName: !prev.profileName || prev.profileName.endsWith('Routine') || prev.profileName === 'My Tuned Routine'
        ? `${defaultUserName}'s ${prof} Routine`
        : prev.profileName,
    }));
  };

  const isCollege = answers.occupationMode === 'college' || (answers.profession || '').toLowerCase().includes('student');
  const isIndependent = answers.occupationMode === 'independent' || ['freelancer', 'writer', 'designer'].some((k) => (answers.profession || '').toLowerCase().includes(k));
  const ModeIcon = isCollege ? GraduationCap : isIndependent ? Laptop : Briefcase;

  const sleepDurationHours = useMemo(() => {
    const [wH, wM] = answers.wakeUpTime.split(':').map(Number);
    const [sH, sM] = answers.sleepTime.split(':').map(Number);
    let diff = wH * 60 + wM - (sH * 60 + sM);
    if (diff <= 0) diff += 1440;
    return `${Math.floor(diff / 60)}h ${diff % 60 > 0 ? `${diff % 60}m` : ''}`;
  }, [answers.wakeUpTime, answers.sleepTime]);

  const updateAnswer = <K extends keyof RoutineTuningAnswers>(key: K, value: RoutineTuningAnswers[K]) =>
    setAnswers((prev) => ({ ...prev, [key]: value }));

  const toggleEveningActivity = (activity: EveningActivity) =>
    setAnswers((prev) => ({
      ...prev,
      eveningCustomization: prev.eveningCustomization.includes(activity)
        ? prev.eveningCustomization.filter((a) => a !== activity)
        : [...prev.eveningCustomization, activity],
    }));

  const synthesizeSchedule = async () => {
    const res = await fetch('/api/routine/tune', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(answers),
    });
    const data = await res.json();
    if (data.success && Array.isArray(data.tasks)) {
      return { tasks: data.tasks as DMRoutineTaskBlock[], score: data.sustainabilityScore || 92, summary: data.optimizationSummary || '' };
    }
    return null;
  };

  const handleNextStep = async () => {
    if (step === 4 && (typeof navigator === 'undefined' || navigator.onLine)) {
      setIsSubmitting(true);
      try {
        const res = await synthesizeSchedule();
        if (res) { setPreviewTasks(res.tasks); setSustainabilityScore(res.score); setOptimizationSummary(res.summary); }
      } catch (err) { console.warn('Preview synthesis error:', err); }
      finally { setIsSubmitting(false); }
    }
    setStep((s) => Math.min(5, s + 1));
  };

  const handleFinalSave = async () => {
    setIsSubmitting(true);
    try {
      let finalTasks = previewTasks, finalScore = sustainabilityScore, finalSummary = optimizationSummary;
      if (!finalTasks?.length) {
        const res = await synthesizeSchedule();
        if (res) { finalTasks = res.tasks; finalScore = res.score; finalSummary = res.summary; }
      }
      const vector = await computeRoutineVector(answers, (finalTasks || []).map((t) => t.title));
      await onSaveProfile({
        id: existingProfileId || `profile_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        name: answers.profileName.trim() || 'My Tuned Routine',
        updatedAt: new Date().toISOString(),
        tuningAnswers: answers,
        tasks: finalTasks,
        routineVector: vector,
        sustainabilityScore: finalScore,
        optimizationSummary: finalSummary,
      });
      onClose();
    } catch (err) {
      console.error('Failed to save tuned profile:', err);
    } finally {
      setIsSubmitting(false);
    }
  };

  const timeToPercent = (t: string) => {
    const [h, m] = (t || '00:00').split(':').map(Number);
    return (((h * 60 + m) % 1440) / 1440) * 100;
  };

  const previewSections = useMemo(() => {
    if (previewTasks?.length > 0) {
      return Array.from(new Set(previewTasks.map((t) => t.category))).map((cat) => {
        const list = previewTasks.filter((t) => t.category === cat);
        const f = list[0]?.startTime, l = list[list.length - 1]?.startTime;
        return { name: cat, time: f && l ? `${formatTo12h(f)} → ${formatTo12h(l)}` : '', count: list.length };
      });
    }
    return [
      { name: 'Morning Activation & Primer', time: `${formatTo12h(answers.wakeUpTime)} → Breakfast`, count: 5 },
      { name: 'Morning Transition & Prep', time: `Transit → ${formatTo12h(answers.workOrCollegeStart)}`, count: 3 },
      { name: 'Deep Focus: Morning Sprint', time: `${formatTo12h(answers.workOrCollegeStart)} → Lunch`, count: 4 },
      { name: 'Mid-Day Recovery & Lunch', time: formatTo12h(answers.lunchBreakTime), count: 3 },
      { name: 'Afternoon Strategic Execution', time: `Post-Lunch → ${formatTo12h(answers.workOrCollegeEnd)}`, count: 4 },
      { name: 'Evening Transition & Fitness', time: 'Workout → Dinner', count: 4 },
      { name: 'Evening Growth & Creative', time: 'Study → Wind-down', count: 4 },
      { name: 'Night Restoration & Sleep', time: `Wind-down → ${formatTo12h(answers.sleepTime)}`, count: 5 },
    ];
  }, [previewTasks, answers.wakeUpTime, answers.workOrCollegeStart, answers.lunchBreakTime, answers.workOrCollegeEnd, answers.sleepTime]);

  const MOVERS_CARDS = [
    {
      id: 'morning_primer' as const, badge: 'Front-Loaded',
      borderActive: 'border-emerald-500 bg-emerald-500/10 shadow-lg shadow-emerald-500/10', hoverCls: 'hover:border-emerald-500/40',
      badgeCls: 'bg-emerald-500/20 text-emerald-300',
      title: <><Sun className="w-4 h-4 shrink-0 text-amber-500" /> The Morning Primer</>,
      desc: <>Injects <strong>Meditation (M)</strong>, <strong>Oxygenation (O)</strong>, <strong>Visualization (V)</strong>, and <strong>Exercise (E)</strong> before work. Concludes day with <strong>Reading (R)</strong> &amp; <strong>Scribing (S)</strong>.</>,
    },
    {
      id: 'evening_restorer' as const, badge: 'Back-Loaded Recovery',
      borderActive: 'border-indigo-500 bg-indigo-500/10 shadow-lg shadow-indigo-500/10', hoverCls: 'hover:border-indigo-500/40',
      badgeCls: 'bg-indigo-500/20 text-indigo-300',
      title: <><Moon className="w-4 h-4 shrink-0 text-indigo-400" /> The Evening Restorer</>,
      desc: <>Quick kinetic stretch &amp; bed setup on waking; consolidates <strong>M + O + V + R + S</strong> in a soothing evening block before sleep.</>,
    },
    {
      id: 'jev_smart_weave' as const, badge: 'Dynamic Micro-Gaps',
      borderActive: 'border-teal-500 bg-teal-500/10 shadow-lg shadow-teal-500/10', hoverCls: 'hover:border-teal-500/40',
      badgeCls: 'bg-teal-500/20 text-teal-300',
      title: '⚡ JEV TypeSafe Smart Weave',
      desc: 'Dynamically slots MOVERS pillars into your natural open micro-gaps throughout the day to prevent cognitive fatigue and screen burnout.',
    },
  ];

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-50 flex flex-col w-[94vw] sm:w-[92vw] max-w-2xl h-[90dvh] max-h-[850px] bg-background/95 backdrop-blur-2xl border border-border/80 p-0 overflow-hidden rounded-3xl shadow-2xl">
        <div className="shrink-0 p-4 sm:p-5 border-b border-border/40 bg-gradient-to-r from-emerald-500/10 via-teal-500/5 to-transparent">
          <div className="flex items-center justify-between mb-3 gap-2">
            <div className="flex items-center gap-2.5 min-w-0 pr-1">
              <span className="p-2 rounded-xl bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 shrink-0"><SlidersHorizontal className="w-4 h-4 sm:w-5 sm:h-5" /></span>
              <div className="min-w-0">
                <DialogTitle className="text-base sm:text-lg font-bold font-headline leading-tight truncate">Interactive Routine Tuner</DialogTitle>
                <DialogDescription className="text-[11px] sm:text-xs text-muted-foreground truncate">Step {step} of 5 • Tailoring {answers.profession || currentProfession || 'Reformer'} MOVERS</DialogDescription>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="text-[10px] sm:text-xs font-mono font-bold px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 shrink-0">{STEP_LABELS[step]}</span>
              <button type="button" onClick={onClose} className="p-1.5 rounded-full hover:bg-muted text-muted-foreground hover:text-foreground transition-colors shrink-0" aria-label="Close dialog"><X className="w-4 h-4" /></button>
            </div>
          </div>
          <div className="w-full h-1.5 bg-muted/60 rounded-full overflow-hidden flex">
            <div className="h-full bg-gradient-to-r from-emerald-500 to-teal-400 transition-all duration-300" style={{ width: `${(step / 5) * 100}%` }} />
          </div>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain touch-pan-y p-4 sm:p-6 space-y-6 pb-8">
          <AnimatePresence mode="wait">
            {step === 1 && (
              <motion.div key="step-1" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-6">
                <div className="space-y-3 p-4 rounded-2xl bg-card border border-border/70 shadow-sm">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm font-bold flex items-center gap-2 text-foreground"><GraduationCap className="w-4 h-4 text-emerald-400" />Choose Your Profession / Domain</Label>
                    <span className="text-xs font-mono font-bold text-emerald-400 bg-emerald-500/10 px-2.5 py-0.5 rounded-full border border-emerald-500/20">{answers.profession || 'General'}</span>
                  </div>
                  <p className="text-xs text-muted-foreground">Generated schedules directly adapt to your profession&apos;s real workflows (no generic corporate filler for students or researchers).</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                    {POPULAR_PROFESSIONS.map(({ name, icon: IconC }) => (
                      <button key={name} type="button" onClick={() => handleSelectProfession(name)} className={cn('flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold border transition-all text-left', answers.profession === name ? 'bg-emerald-500/20 border-emerald-500 text-emerald-300 font-bold shadow-sm' : 'border-border/60 hover:border-emerald-500/40 text-muted-foreground hover:text-foreground bg-muted/20')}>
                        <IconC className="w-3.5 h-3.5 shrink-0 text-emerald-400" /><span className="truncate">{name}</span>
                      </button>
                    ))}
                  </div>
                  <div className="pt-2">
                    <label htmlFor="professionSelect" className="text-[11px] font-semibold text-muted-foreground block mb-1">Or select from all 19 Reformer domains:</label>
                    <select id="professionSelect" value={answers.profession} onChange={(e) => handleSelectProfession(e.target.value)} className="w-full h-10 px-3 rounded-xl bg-background border border-border/80 text-foreground text-xs font-medium focus:outline-none focus:border-emerald-500 [color-scheme:dark]">
                      {ALL_PROFESSION_CATEGORIES.map((cat) => (
                        <optgroup key={cat.category} label={cat.category}>{cat.professions.map((prof) => <option key={prof} value={prof}>{prof}</option>)}</optgroup>
                      ))}
                    </select>
                  </div>
                  <div className="pt-3 border-t border-border/40">
                    <div className="flex items-center justify-between mb-2">
                      <Label className="text-xs font-bold text-foreground flex items-center gap-1.5"><Building2 className="w-3.5 h-3.5 text-blue-400" />Schedule Framework Mode:</Label>
                      <span className="text-[11px] font-mono text-muted-foreground">{OCCUPATION_MODES.find((m) => m.id === answers.occupationMode)?.label}</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      {OCCUPATION_MODES.map((m) => (
                        <button key={m.id} type="button" onClick={() => updateAnswer('occupationMode', m.id)} className={cn('flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-bold border transition-all', answers.occupationMode === m.id ? m.activeCls : `${m.hoverCls} border-border/60 text-muted-foreground bg-muted/20`)}>
                          {m.btnLabel}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-muted/40 border border-border/50">
                  <h3 className="text-sm font-bold flex items-center gap-2 mb-1"><Sun className="w-4 h-4 text-amber-400" />Waking &amp; Sleeping Anchors</h3>
                  <p className="text-xs text-muted-foreground">Your circadian anchor points lock in your peak biological focus zones.</p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <div className="space-y-2 p-4 rounded-2xl bg-card border border-border/60">
                    <Label htmlFor="wakeUpTime" className="text-sm font-semibold flex items-center gap-1.5"><Sun className="w-4 h-4 text-amber-400" />Time Leaving Bed</Label>
                    <NativeTimePicker id="wakeUpTime" value={answers.wakeUpTime} onChange={(v) => updateAnswer('wakeUpTime', v)} />
                    <p className="text-[11px] text-muted-foreground">Hydration #1 and domestic bed setup trigger on wake.</p>
                  </div>
                  <div className="space-y-2 p-4 rounded-2xl bg-card border border-border/60">
                    <Label htmlFor="sleepTime" className="text-sm font-semibold flex items-center gap-1.5"><Moon className="w-4 h-4 text-indigo-400" />Target Sleep Time</Label>
                    <NativeTimePicker id="sleepTime" value={answers.sleepTime} onChange={(v) => updateAnswer('sleepTime', v)} />
                    <p className="text-[11px] text-muted-foreground">Bedtime routine and reading wind down 45m before sleep.</p>
                  </div>
                </div>
                <div className="flex items-center justify-between p-3.5 rounded-xl bg-indigo-500/10 border border-indigo-500/20 text-xs">
                  <span className="flex items-center gap-2 text-indigo-300 font-medium"><Clock className="w-4 h-4 text-indigo-400" />Calculated Rest Window:</span>
                  <span className="font-bold text-indigo-200 font-mono text-sm">{sleepDurationHours}</span>
                </div>
              </motion.div>
            )}

            {step === 2 && (
              <motion.div key="step-2" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-6">
                <div className="p-4 rounded-2xl bg-muted/40 border border-border/50">
                  <h3 className="text-sm font-bold flex items-center gap-2 mb-1">
                    <ModeIcon className={cn('w-4 h-4', isIndependent ? 'text-purple-400' : 'text-blue-400')} />
                    {isCollege ? 'College Class Hours & Campus Commute' : isIndependent ? 'Deep Production Hours & Studio Setup' : 'Office / Work Hours & Daily Commute'}
                  </h3>
                  <p className="text-xs text-muted-foreground">Non-negotiable obligations are cordoned off with zero overlapping tasks.</p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {([
                    ['workStart', 'workOrCollegeStart', isCollege ? 'Class / Lecture Start' : isIndependent ? 'Studio / Deep Focus Start' : 'Work / Office Start'],
                    ['workEnd', 'workOrCollegeEnd', isCollege ? 'Class / Lecture End' : isIndependent ? 'Studio / Deep Focus End' : 'Work / Office End'],
                  ] as const).map(([id, field, label]) => (
                    <div key={id} className="space-y-2 p-4 rounded-2xl bg-card border border-border/60">
                      <Label htmlFor={id} className="text-sm font-semibold flex items-center gap-1.5">
                        <ModeIcon className={cn('w-4 h-4', isIndependent ? 'text-purple-400' : 'text-blue-400')} />{label}
                      </Label>
                      <NativeTimePicker id={id} value={answers[field]} onChange={(v) => updateAnswer(field, v)} />
                    </div>
                  ))}
                </div>
                <div className="space-y-2.5">
                  <Label className="text-sm font-semibold flex items-center gap-1.5">
                    <Car className="w-4 h-4 text-amber-400" />
                    {isCollege ? 'Campus Commute Duration (One-way)' : isIndependent ? 'Workspace Transition / Setup (One-way)' : 'Commute Duration (One-way)'}
                  </Label>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                    {COMMUTE_OPTIONS.map((c) => (
                      <Button key={c.value} type="button" variant={answers.commuteDurationMinutes === c.value ? 'default' : 'outline'} size="sm" onClick={() => updateAnswer('commuteDurationMinutes', c.value)} className={cn('h-10 text-xs font-semibold rounded-xl transition-all', answers.commuteDurationMinutes === c.value ? 'bg-amber-500 hover:bg-amber-600 text-black font-bold shadow-md shadow-amber-500/20' : 'hover:border-amber-500/50')}>
                        {c.label}
                      </Button>
                    ))}
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-2 p-4 rounded-2xl bg-card border border-border/60">
                    <Label htmlFor="lunchTime" className="text-sm font-semibold flex items-center gap-1.5"><Coffee className="w-4 h-4 text-emerald-400" />Average Lunch Time</Label>
                    <NativeTimePicker id="lunchTime" value={answers.lunchBreakTime} onChange={(v) => updateAnswer('lunchBreakTime', v)} />
                  </div>
                  <div className="space-y-2 p-4 rounded-2xl bg-card border border-border/60">
                    <div className="flex items-center justify-between">
                      <Label className="text-sm font-semibold">Lunch Duration</Label>
                      <span className="text-xs font-mono font-bold text-emerald-400">{answers.lunchDurationMinutes} mins</span>
                    </div>
                    <Slider value={[answers.lunchDurationMinutes]} onValueChange={([v]) => updateAnswer('lunchDurationMinutes', v)} min={20} max={90} step={5} className="py-4" />
                  </div>
                </div>
              </motion.div>
            )}

            {step === 3 && (
              <motion.div key="step-3" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-6">
                <div className="p-4 rounded-2xl bg-muted/40 border border-border/50">
                  <h3 className="text-sm font-bold flex items-center gap-2 mb-1"><BookOpen className="w-4 h-4 text-purple-400" />Deep Research Window &amp; Evening Customization</h3>
                  <p className="text-xs text-muted-foreground">Slot your intellectual study sprint when your cognitive clarity is at peak.</p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {STUDY_PREFERENCES.map(({ id, title, badge, description, icon: IconC }) => (
                    <div key={id} onClick={() => updateAnswer('studyOrResearchPreference', id)} className={cn('p-4 rounded-2xl border-2 cursor-pointer transition-all flex flex-col justify-between gap-2', answers.studyOrResearchPreference === id ? 'border-purple-500 bg-purple-500/10 shadow-lg shadow-purple-500/10' : 'border-border/60 hover:border-purple-500/40 bg-card/50')}>
                      <div className="flex items-center justify-between">
                        <span className="flex items-center gap-2 font-bold text-sm text-foreground"><IconC className="w-4 h-4 text-purple-400" />{title}</span>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300">{badge}</span>
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed">{description}</p>
                    </div>
                  ))}
                </div>
                <div className="p-4 rounded-2xl bg-card border border-border/60 space-y-2">
                  <div className="flex items-center justify-between">
                    <Label className="text-sm font-semibold">Total Study / Research Target</Label>
                    <span className="text-xs font-mono font-bold text-purple-400 bg-purple-500/10 px-2 py-0.5 rounded-md">{answers.studyDurationMinutes} minutes</span>
                  </div>
                  <Slider value={[answers.studyDurationMinutes]} onValueChange={([v]) => updateAnswer('studyDurationMinutes', v)} min={30} max={180} step={15} className="py-3" />
                </div>
                <div className="space-y-2.5">
                  <Label className="text-sm font-semibold">Evening Customization (Select all that apply)</Label>
                  <div className="flex flex-wrap gap-2.5">
                    {EVENING_ACTIVITIES.map(({ id, label, icon: IconC }) => (
                      <Button key={id} type="button" variant="outline" size="sm" onClick={() => toggleEveningActivity(id)} className={cn('rounded-xl text-xs font-medium gap-2 border transition-all h-9', answers.eveningCustomization.includes(id) ? 'bg-purple-600 text-white border-purple-500 shadow-md shadow-purple-500/20 font-bold' : 'hover:border-purple-500/40')}>
                        <IconC className="w-3.5 h-3.5" />{label}
                      </Button>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}

            {step === 4 && (
              <motion.div key="step-4" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-6">
                <div className="p-4 rounded-2xl bg-muted/40 border border-border/50">
                  <h3 className="text-sm font-bold flex items-center gap-2 mb-1"><Flame className="w-4 h-4 text-emerald-400" />Reformers MOVERS Protocol Auto-Injector</h3>
                  <p className="text-xs text-muted-foreground">Choose how the 6 MOVERS pillars + 8 Hydration checks + 3 Eye-Strain breaks are structured.</p>
                </div>
                <div className="space-y-3">
                  {MOVERS_CARDS.map((card) => (
                    <div key={card.id} onClick={() => updateAnswer('moversWrapperMode', card.id)} className={cn('p-4 rounded-2xl border-2 cursor-pointer transition-all space-y-2', answers.moversWrapperMode === card.id ? card.borderActive : `border-border/60 ${card.hoverCls} bg-card/40`)}>
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-sm flex items-center gap-2 text-foreground">{card.title}</span>
                        <span className={cn('text-[10px] font-mono px-2 py-0.5 rounded-full font-bold', card.badgeCls)}>{card.badge}</span>
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed">{card.desc}</p>
                    </div>
                  ))}
                </div>
                <div className="p-4 rounded-2xl bg-card/60 border border-border/50">
                  <h4 className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2.5">Guaranteed Injected Protocols:</h4>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
                    {[
                      [CheckCircle2, 'text-emerald-400', '6 MOVERS Pillars'], [Droplets, 'text-blue-400', '8 Hydration Checks'],
                      [Eye, 'text-amber-400', '3 Eye-Strain Breaks'], [Bed, 'text-purple-400', 'Domestic Bed Setup'],
                      [Car, 'text-emerald-400', 'Commute Isolator'], [Target, 'text-cyan-400', 'Zero Overlap Engine'],
                    ].map(([IconC, cls, txt]: any) => (
                      <span key={txt} className="flex items-center gap-1.5 text-foreground/90"><IconC className={`w-3.5 h-3.5 ${cls}`} /> {txt}</span>
                    ))}
                  </div>
                </div>
              </motion.div>
            )}

            {step === 5 && (
              <motion.div key="step-5" initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="space-y-6">
                <div className="space-y-2">
                  <Label htmlFor="profileName" className="text-sm font-semibold">Routine Profile Name</Label>
                  <Input id="profileName" value={answers.profileName} onChange={(e) => updateAnswer('profileName', e.target.value)} placeholder="e.g., Shyam's Deep Research Routine" className="text-base h-11 bg-background/50 border-border/80 focus:border-emerald-500" />
                  <p className="text-xs text-muted-foreground">You can switch seamlessly between named profiles anytime on the Routine page.</p>
                </div>
                <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-transparent border border-emerald-500/30 flex items-center justify-between">
                  <div className="space-y-0.5">
                    <span className="text-xs font-semibold text-emerald-400 flex items-center gap-1.5"><Sparkles className="w-4 h-4" /> Schedule Sustainability Score</span>
                    <p className="text-xs text-muted-foreground max-w-sm">{optimizationSummary || 'Zero overlapping blocks, spaced hydration, and protected recovery periods.'}</p>
                  </div>
                  <div className="text-right"><span className="text-2xl font-black text-emerald-400 font-headline">{sustainabilityScore}</span><span className="text-xs text-muted-foreground block">/ 100</span></div>
                </div>
                <div className="space-y-2 p-4 rounded-2xl bg-card border border-border/60">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold flex items-center gap-1.5"><Clock className="w-3.5 h-3.5 text-muted-foreground" />24-Hour Schedule Distribution</span>
                    <span className="font-mono text-muted-foreground">00:00 → 24:00</span>
                  </div>
                  <div className="w-full h-8 bg-muted/60 rounded-xl overflow-hidden relative flex border border-border/40">
                    <div className="h-full bg-indigo-900/70 border-r border-indigo-700/50" style={{ width: `${timeToPercent(answers.wakeUpTime)}%` }} title="Sleep Anchor" />
                    <div className="h-full bg-gradient-to-r from-emerald-600 via-blue-600 to-purple-600 flex-1 relative" title="Active Schedule Window" />
                    <div className="h-full bg-indigo-900/70 border-l border-indigo-700/50" style={{ width: `${100 - timeToPercent(answers.sleepTime)}%` }} title="Night Rest Anchor" />
                  </div>
                  <div className="flex flex-wrap gap-3 pt-2 text-[11px] text-muted-foreground">
                    {[['bg-emerald-500', 'MOVERS'], ['bg-blue-500', 'Work/College'], ['bg-purple-500', 'Study'], ['bg-indigo-800', 'Rest/Sleep']].map(([bg, label]) => (
                      <span key={label} className="flex items-center gap-1"><span className={`w-2.5 h-2.5 rounded-full ${bg} inline-block`} /> {label}</span>
                    ))}
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-card border border-border/60 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground block">Circadian Schedule (8 Balanced Sections):</span>
                    <span className="text-[10px] font-mono text-emerald-400 font-semibold bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">≤ 6 Tasks Each</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                    {previewSections.map((sec) => (
                      <div key={sec.name} className="p-2.5 rounded-xl bg-muted/40 border border-border/50 flex items-center justify-between gap-2">
                        <div className="min-w-0 pr-1">
                          <p className="font-semibold text-foreground truncate">{sec.name}</p>
                          {sec.time && <p className="font-mono text-[10px] text-muted-foreground">{sec.time}</p>}
                        </div>
                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-background border border-border/60 shrink-0 text-emerald-400">{sec.count} tasks</span>
                      </div>
                    ))}
                  </div>
                </div>
                <div className="p-3 rounded-xl bg-muted/30 border border-border/40 text-xs flex items-center justify-between">
                  <span className="text-muted-foreground">Total Chronological Tasks ({answers.profession || currentProfession || 'Reformer'}):</span>
                  <span className="font-bold text-foreground font-mono">{previewTasks.length > 0 ? previewTasks.length : '30+'} Tasks</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="shrink-0 p-4 sm:p-5 border-t border-border/40 bg-card/95 backdrop-blur flex items-center justify-between gap-3 z-30">
          <Button type="button" variant={step > 1 ? 'outline' : 'ghost'} onClick={step > 1 ? () => setStep((s) => Math.max(1, s - 1)) : onClose} disabled={isSubmitting} className={cn('rounded-xl h-11 sm:h-12 px-4 text-xs sm:text-sm', step > 1 ? 'gap-1.5 font-semibold' : 'text-muted-foreground hover:text-foreground')}>
            {step > 1 ? <><ArrowLeft className="w-4 h-4" /> Back</> : 'Cancel'}
          </Button>
          {step < 5 ? (
            <Button type="button" onClick={handleNextStep} disabled={isSubmitting} className="gap-2 rounded-xl h-11 sm:h-12 px-6 bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs sm:text-sm shadow-lg shadow-emerald-500/20 ml-auto">
              {isSubmitting ? <><Loader2 className="w-4 h-4 animate-spin" />Synthesizing...</> : <>Next Step <ArrowRight className="w-4 h-4" /></>}
            </Button>
          ) : (
            <Button type="button" onClick={handleFinalSave} disabled={isSubmitting} className="gap-2 rounded-xl h-11 sm:h-12 px-6 bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-black font-extrabold text-xs sm:text-sm shadow-lg shadow-emerald-500/25 ml-auto">
              {isSubmitting ? <><Loader2 className="w-4 h-4 animate-spin" />Saving &amp; Vectorizing...</> : <><CheckCircle2 className="w-4 h-4" />Activate Tuned Routine</>}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
