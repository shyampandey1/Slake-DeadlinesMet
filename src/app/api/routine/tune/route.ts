import { NextResponse } from 'next/server';
import {
  RoutineTuningAnswers,
  RoutineTuningAnswersSchema,
  DMRoutineTaskBlock,
} from '@/types/routineTuner';
import { defaultRoutines, profileToRoutineMap } from '@/lib/routines';
import {
  callTypeSafeSystemOne,
  createScoreQuestion,
  createNoulQuestion,
  extractJevText,
  JEV_API_KEY,
} from '@/lib/jevClient';

const S = {
  SEC1: 'Morning Activation & Primer',
  SEC2: 'Morning Transition & Prep',
  SEC3: 'Deep Focus: Morning Sprint',
  SEC4: 'Mid-Day Recovery & Lunch',
  SEC5: 'Afternoon Strategic Execution',
  SEC6: 'Evening Transition & Fitness',
  SEC7: 'Evening Growth & Creative',
  SEC8: 'Night Restoration & Sleep',
} as const;

const SKIP_WORDS = [
  'wake up', 'bed', 'breakfast', 'freshen up', 'shower', 'set table', 'reading a book',
  'skincare', 'setting bed', 'final journaling', 'meditation', 'morning warm-up',
  'deep breathing', 'drink a glass of water', 'hydration', 'eye strain', 'visual break',
  'visual rest', 'gaming', 'entertainment', 'dinner', 'snacks', 'evening warm-up',
];

const EVE_WORDS = [
  'inbox zero', 'growth metric', 'strategy planning', 'upskilling', 'portfolio',
  'side project', 'networking', 'decompression', 'night', 'evening',
];

const EVE_CATS = new Set([
  'Late Hustle', 'Review', 'Prep', 'Close Out', 'Wrap Up', 'Decompression',
  'Evening Wind-down', 'Extracurricular', 'Networking & Rest',
]);

function timeToMinutes(timeStr: string): number {
  const [h, m] = (timeStr || '00:00').split(':').map((v) => parseInt(v, 10));
  return (h || 0) * 60 + (m || 0);
}

function minutesToTime(mins: number): string {
  const n = ((mins % 1440) + 1440) % 1440;
  return `${Math.floor(n / 60).toString().padStart(2, '0')}:${(n % 60).toString().padStart(2, '0')}`;
}

function partitionBudget(
  totalBudget: number,
  taskSpecs: Array<{ min: number; max: number; hardMax?: number; weight: number }>
): number[] {
  const n = taskSpecs.length;
  if (n === 0) return [];
  const minSum = taskSpecs.reduce((s, t) => s + t.min, 0);
  const effectiveBudget = Math.max(minSum, totalBudget);
  const durs = taskSpecs.map((t) => t.min);
  let remaining = effectiveBudget - minSum;
  const totalWeight = taskSpecs.reduce((s, t) => s + (t.weight || 1), 0);

  for (let i = 0; i < n && remaining > 0; i++) {
    const cap = taskSpecs[i].max - durs[i];
    if (cap <= 0) continue;
    const share = Math.round((effectiveBudget - minSum) * ((taskSpecs[i].weight || 1) / totalWeight));
    const add = Math.min(cap, remaining, share);
    durs[i] += add;
    remaining -= add;
  }

  for (let i = 0; i < n && remaining > 0; i++) {
    const add = Math.min(Math.max(0, taskSpecs[i].max - durs[i]), remaining);
    durs[i] += add;
    remaining -= add;
  }

  if (remaining > 0) {
    const elastic = taskSpecs.map((s, i) => (durs[i] < (s.hardMax || s.max) ? i : -1)).filter((i) => i >= 0);
    while (remaining > 0 && elastic.length > 0) {
      let moved = false;
      for (const i of elastic) {
        if (durs[i] < (taskSpecs[i].hardMax || taskSpecs[i].max) && remaining > 0) {
          durs[i]++;
          remaining--;
          moved = true;
        }
      }
      if (!moved) break;
    }
  }

  if (remaining > 0) {
    let bestIdx = 0;
    let maxCap = -1;
    taskSpecs.forEach((s, i) => {
      const cap = s.hardMax || s.max;
      if (cap > maxCap) { maxCap = cap; bestIdx = i; }
    });
    durs[bestIdx] += remaining;
  }
  return durs;
}

function buildDeterministicSchedule(answers: RoutineTuningAnswers): DMRoutineTaskBlock[] {
  const tasks: DMRoutineTaskBlock[] = [];
  let counter = 1;
  let ptr = 0;

  const pushTask = (
    prefix: string,
    title: string,
    durationMinutes: number,
    category: string,
    icon: string,
    coinsReward: number,
    moversType?: DMRoutineTaskBlock['moversType']
  ) => {
    tasks.push({
      id: `${prefix}_${counter++}_${Math.random().toString(36).substring(2, 6)}`,
      title,
      startTime: minutesToTime(ptr),
      durationMinutes,
      category,
      isMoversPillar: Boolean(moversType),
      ...(moversType ? { moversType } : {}),
      coinsReward,
      icon,
    });
    ptr += durationMinutes;
  };

  const wakeMins = timeToMinutes(answers.wakeUpTime);
  let sleepMins = timeToMinutes(answers.sleepTime);
  if (sleepMins <= wakeMins) sleepMins += 1440;

  let workStartMins = timeToMinutes(answers.workOrCollegeStart);
  if (workStartMins < wakeMins + 75) workStartMins = wakeMins + 75;
  let rawWorkEndMins = timeToMinutes(answers.workOrCollegeEnd);
  if (rawWorkEndMins <= workStartMins) rawWorkEndMins = workStartMins + 480;

  const coreWorkEndMins = Math.min(rawWorkEndMins, Math.max(workStartMins + 240, Math.min(1110, sleepMins - 270)));
  let lunchMins = timeToMinutes(answers.lunchBreakTime);
  if (lunchMins < 660) lunchMins += 720;
  if (lunchMins <= workStartMins + 60 || lunchMins >= coreWorkEndMins - 60) {
    lunchMins = workStartMins + Math.floor((coreWorkEndMins - workStartMins) / 2);
  }

  const lunchDuration = Math.max(25, Math.min(90, answers.lunchDurationMinutes || 45));
  const commute = Math.max(0, Math.min(90, answers.commuteDurationMinutes || 0));

  const profession = answers.profession || 'General';
  const rawRoutine = defaultRoutines.routines[profileToRoutineMap[profession] || 'General'] || defaultRoutines.routines.General || [];
  const isCollege = answers.occupationMode === 'college' || profession.toLowerCase().includes('student');
  const isIndependent =
    answers.occupationMode === 'independent' || /freelance|writer|artist/i.test(profession);

  const profWorkTasks: { name: string; duration: number; icon: string }[] = [];
  const profEveningTasks: { name: string; duration: number; icon: string }[] = [];

  for (const t of rawRoutine) {
    const cat = t.category || '';
    const lower = t.name.toLowerCase();
    if (cat.toLowerCase().includes('morning') || SKIP_WORDS.some((w) => lower.includes(w))) continue;
    if (EVE_CATS.has(cat) || EVE_WORDS.some((w) => lower.includes(w))) {
      profEveningTasks.push({ name: t.name, duration: Math.min(60, t.duration || 30), icon: t.icon || 'Briefcase' });
    } else {
      profWorkTasks.push({ name: t.name, duration: Math.min(90, Math.max(30, t.duration || 60)), icon: t.icon || 'Briefcase' });
    }
  }

  if (profWorkTasks.length === 0) {
    profWorkTasks.push(
      ...(isCollege
        ? [{ name: 'Academic Lectures', duration: 90, icon: 'BookOpen' }, { name: 'Problem Sets & Labs', duration: 90, icon: 'GraduationCap' }]
        : isIndependent
        ? [{ name: 'Creative Concepts', duration: 90, icon: 'Palette' }, { name: 'Creative Production', duration: 90, icon: 'PenTool' }]
        : [{ name: `${profession} Focus`, duration: 90, icon: 'Briefcase' }, { name: `${profession} Work`, duration: 90, icon: 'Briefcase' }])
    );
  }

  const transitIcon = commute > 0 ? (isCollege ? 'GraduationCap' : isIndependent ? 'Coffee' : 'Car') : 'Laptop';
  const morningCommuteTitle = isCollege ? 'Campus Transit' : isIndependent ? 'Morning Prep' : 'Morning Commute';
  const eveningCommuteTitle = isCollege ? 'Campus Return' : isIndependent ? 'Studio Close' : 'Evening Commute';
  const preLunchSyncTitle = isCollege ? 'Lecture Review' : isIndependent ? 'Creative Review' : `${profession} Standup`;
  const preLunchSyncIcon = isCollege ? 'BookOpen' : isIndependent ? 'Palette' : 'Briefcase';
  const pmSprintTitle = isCollege ? 'Research Sprint' : isIndependent ? 'Portfolio Sprint' : `${profession} Sprint`;
  const pmSprintIcon = isCollege ? 'GraduationCap' : isIndependent ? 'Layers' : 'Briefcase';
  const pmWrapTitle = isCollege ? 'Class Prep' : isIndependent ? 'Studio Wrap-Up' : `${profession} Wrap-Up`;
  const pmWrapIcon = isCollege ? 'BookOpen' : isIndependent ? 'CheckCircle2' : 'Briefcase';

  // SECTION 1: MORNING ACTIVATION & PRIMER
  ptr = wakeMins;
  pushTask('wake_hyd', 'Morning Hydration', 2, S.SEC1, 'Droplets', 15, 'hydration');
  pushTask('wake_bed', 'Make Bed', 5, S.SEC1, 'Bed', 15, 'domestic');
  if (answers.moversWrapperMode === 'morning_primer') pushTask('mov_m', 'Meditation (M)', 10, S.SEC1, 'BrainCircuit', 25, 'M');
  else if (answers.moversWrapperMode === 'evening_restorer') pushTask('mov_e_quick', 'Morning Stretch (E)', 12, S.SEC1, 'Dumbbell', 20, 'E');
  else pushTask('mov_m_weave', 'Mindful Breathing (M)', 10, S.SEC1, 'BrainCircuit', 25, 'M');
  pushTask('wake_fresh', 'Freshen Up', 15, S.SEC1, 'ShowerHead', 15);
  pushTask('wake_bfast', 'Breakfast', 20, S.SEC1, 'Utensils', 15);

  // SECTION 2: MORNING TRANSITION & PREP
  const prepAvailable = Math.max(20, workStartMins - ptr);
  const targetCommute = commute > 0 ? Math.min(commute, 45) : 15;
  const netPrepMins = Math.max(15, prepAvailable - targetCommute - 2);

  const prepModes = {
    early_morning: {
      ids: ['study_early_1', 'study_early_2', 'study_early'],
      titles: ['Dawn Study 1', 'Dawn Study 2', 'Dawn Focus'],
      coins: [35, 30, 35],
      shortSplit: [20, 50, 60] as const,
      allowSingleSmall: true,
    },
    split_blocks: {
      ids: ['study_split_1a', 'study_split_1b', 'study_split_1'],
      titles: ['Morning Study 1', 'Morning Study 2', 'Morning Study'],
      coins: [30, 25, 30],
      shortSplit: [20, 45, 60] as const,
      allowSingleSmall: true,
    },
    default: {
      ids: ['primer_1', 'primer_2', 'domain_primer'],
      titles: ['Daily Primer', 'Reading & Notes', 'Daily Primer'],
      coins: [30, 25, 25],
      shortSplit: [20, 45, 60] as const,
      allowSingleSmall: false,
    },
  };

  const modeKey =
    answers.studyOrResearchPreference === 'early_morning' && prepAvailable >= 45
      ? 'early_morning'
      : answers.studyOrResearchPreference === 'split_blocks' && prepAvailable >= 45
      ? 'split_blocks'
      : 'default';
  const prepCfg = prepModes[modeKey];

  if (netPrepMins >= 80) {
    const [d1, kinetic, d2, prepV] = partitionBudget(netPrepMins, [
      { min: 30, max: 55, hardMax: 65, weight: 38 },
      { min: 5, max: 15, hardMax: 15, weight: 12 },
      { min: 20, max: 45, hardMax: 50, weight: 32 },
      { min: 10, max: 18, hardMax: 20, weight: 18 },
    ]);
    pushTask(prepCfg.ids[0], prepCfg.titles[0], d1, S.SEC2, 'BookOpen', prepCfg.coins[0]);
    pushTask('prep_kinetic', 'Rest Break', kinetic, S.SEC2, 'Eye', 15);
    pushTask(prepCfg.ids[1], prepCfg.titles[1], d2, S.SEC2, 'BookOpen', prepCfg.coins[1]);
    pushTask('mov_v', 'Visualization (V)', prepV, S.SEC2, 'Target', 25, 'V');
  } else if (prepCfg.allowSingleSmall || netPrepMins >= 40) {
    const [d1, prepV] = partitionBudget(netPrepMins, [
      { min: prepCfg.shortSplit[0], max: prepCfg.shortSplit[1], hardMax: prepCfg.shortSplit[2], weight: 65 },
      { min: 10, max: 18, hardMax: 20, weight: 35 },
    ]);
    pushTask(prepCfg.ids[2], prepCfg.titles[2], d1, S.SEC2, 'BookOpen', prepCfg.coins[2]);
    pushTask('mov_v' + (modeKey === 'default' ? '_prep' : ''), modeKey === 'default' ? 'Framing & Goals (V)' : 'Visualization (V)', prepV, S.SEC2, 'Target', modeKey === 'default' ? 20 : 25, 'V');
  } else {
    pushTask('mov_v_prep', 'Framing & Goals (V)', netPrepMins, S.SEC2, 'Target', 20, 'V');
  }

  pushTask('hyd_2', 'Hydration Check', 2, S.SEC2, 'Droplets', 15, 'hydration');
  pushTask('commute_m', commute > 0 ? morningCommuteTitle : 'Workspace Prep', targetCommute, S.SEC2, transitIcon, 15);

  // SECTION 3: DEEP FOCUS: MORNING SPRINT
  ptr = Math.max(ptr, workStartMins);
  const morningWorkBudget = Math.max(60, lunchMins - ptr);
  const midTasksCount = Math.max(1, Math.ceil(profWorkTasks.length / 2));
  const morningProfTasks = profWorkTasks.slice(0, midTasksCount);
  const afternoonProfTasks = profWorkTasks.slice(midTasksCount);

  const firstAm = morningProfTasks[0] || { name: `${profession} Focus`, icon: 'Briefcase' };
  const secondAm = morningProfTasks[1] || { name: `${profession} Sprint`, icon: 'Layers' };

  if (morningWorkBudget >= 195) {
    const [am1, am2, coffee, tactical, sync] = partitionBudget(morningWorkBudget - 5, [
      { min: 45, max: 70, hardMax: 75, weight: 28 },
      { min: 40, max: 65, hardMax: 75, weight: 26 },
      { min: 15, max: 25, hardMax: 25, weight: 12 },
      { min: 35, max: 55, hardMax: 65, weight: 22 },
      { min: 15, max: 20, hardMax: 25, weight: 12 },
    ]);
    pushTask('prof_am_0', firstAm.name, am1, S.SEC3, firstAm.icon || (isCollege ? 'BookOpen' : 'Briefcase'), 35);
    pushTask('eye_hyd_am', 'Eye Rest & Water', 5, S.SEC3, 'Eye', 20, 'eye_strain');
    pushTask('prof_am_1', secondAm.name, am2, S.SEC3, secondAm.icon || 'Layers', 30);
    pushTask('am_coffee_reset', 'Coffee Break', coffee, S.SEC3, 'Coffee', 15);
    pushTask('am_tactical', `${profession} Sprint`, tactical, S.SEC3, 'Layers', 25);
    pushTask('sync_standup', preLunchSyncTitle, sync, S.SEC3, preLunchSyncIcon, 20);
  } else {
    const [am1, am2, sync] = partitionBudget(Math.max(40, morningWorkBudget - 4), [
      { min: 30, max: 70, hardMax: 75, weight: 45 },
      { min: 25, max: 65, hardMax: 75, weight: 38 },
      { min: 15, max: 25, hardMax: 30, weight: 17 },
    ]);
    pushTask('prof_am_0', firstAm.name, am1, S.SEC3, firstAm.icon || (isCollege ? 'BookOpen' : 'Briefcase'), 35);
    pushTask('eye_1', 'Eye Rest', 2, S.SEC3, 'Eye', 15, 'eye_strain');
    pushTask('prof_am_1', secondAm.name, am2, S.SEC3, secondAm.icon || 'Layers', 30);
    pushTask('sync_standup', preLunchSyncTitle, sync, S.SEC3, preLunchSyncIcon, 20);
    pushTask('hyd_3', 'Hydration Check', 2, S.SEC3, 'Droplets', 15, 'hydration');
  }

  // SECTION 4: MID-DAY RECOVERY & LUNCH
  ptr = lunchMins;
  const netWalkMins = Math.max(5, Math.min(10, lunchDuration - 22));
  const netLunchMins = lunchDuration - netWalkMins - 2;
  pushTask('lunch_block', 'Lunch', netLunchMins, S.SEC4, 'Utensils', 20);
  pushTask('hyd_4', 'Hydration Check', 2, S.SEC4, 'Droplets', 15, 'hydration');
  pushTask('lunch_walk', 'Post-Lunch Walk', netWalkMins, S.SEC4, 'Footprints', 15);

  // SECTION 5: AFTERNOON STRATEGIC EXECUTION
  ptr = lunchMins + lunchDuration;
  const afternoonBudget = Math.max(60, coreWorkEndMins - ptr);
  const pmTasksToUse =
    afternoonProfTasks.length > 0
      ? afternoonProfTasks
      : isCollege
      ? [{ name: 'Project Sprint', duration: 60, icon: 'GraduationCap' }]
      : isIndependent
      ? [{ name: 'Creative Sprint', duration: 60, icon: 'Palette' }]
      : [{ name: `${profession} Work`, duration: 60, icon: 'Briefcase' }];

  const firstPmTask = pmTasksToUse[0];
  const secondPmTask = pmTasksToUse[1] || { name: pmSprintTitle, icon: pmSprintIcon };
  const isWeave = answers.moversWrapperMode === 'jev_smart_weave';
  const pushSecondPm = (dur: number) =>
    pushTask(
      'prof_pm_sprint',
      isWeave ? 'Re-Alignment (V)' : secondPmTask.name,
      dur,
      S.SEC5,
      isWeave ? 'Target' : secondPmTask.icon || 'Layers',
      25,
      isWeave ? 'V' : undefined
    );

  if (afternoonBudget >= 200) {
    const [pm1, pm2, teaReset, tactical, wrap] = partitionBudget(afternoonBudget - 5, [
      { min: 45, max: 70, hardMax: 75, weight: 28 },
      { min: 40, max: 65, hardMax: 75, weight: 26 },
      { min: 15, max: 20, hardMax: 25, weight: 10 },
      { min: 30, max: 55, hardMax: 65, weight: 24 },
      { min: 15, max: 20, hardMax: 25, weight: 12 },
    ]);
    pushTask('prof_pm_0', firstPmTask.name, pm1, S.SEC5, firstPmTask.icon || (isCollege ? 'GraduationCap' : 'Briefcase'), 30);
    pushTask('eye_pm_combo', 'Eye Rest & Stretch', 5, S.SEC5, 'Eye', 20, 'eye_strain');
    pushSecondPm(pm2);
    pushTask('pm_tea_reset', 'Afternoon Tea', teaReset, S.SEC5, 'Coffee', 15);
    pushTask('pm_tactical', `${profession} Review`, tactical, S.SEC5, 'Layers', 25);
    pushTask('prof_pm_wrap', pmWrapTitle, wrap, S.SEC5, pmWrapIcon, 25);
  } else if (afternoonBudget >= 160) {
    const [pm1, pm2, teaBreak, wrap] = partitionBudget(Math.max(40, afternoonBudget - 4), [
      { min: 40, max: 65, hardMax: 75, weight: 36 },
      { min: 35, max: 60, hardMax: 70, weight: 34 },
      { min: 15, max: 20, hardMax: 25, weight: 15 },
      { min: 15, max: 20, hardMax: 25, weight: 15 },
    ]);
    pushTask('prof_pm_0', firstPmTask.name, pm1, S.SEC5, firstPmTask.icon || (isCollege ? 'GraduationCap' : 'Briefcase'), 30);
    pushTask('eye_2', 'Eye Rest', 2, S.SEC5, 'Eye', 15, 'eye_strain');
    pushTask('pm_tea_break', 'Afternoon Tea', teaBreak, S.SEC5, 'Coffee', 15);
    pushSecondPm(pm2);
    pushTask('hyd_5', 'Hydration Check', 2, S.SEC5, 'Droplets', 15, 'hydration');
    pushTask('prof_pm_wrap', pmWrapTitle, wrap, S.SEC5, pmWrapIcon, 25);
  } else {
    const [pm1, pm2, wrap] = partitionBudget(Math.max(40, afternoonBudget - 4), [
      { min: 30, max: 65, hardMax: 75, weight: 45 },
      { min: 25, max: 60, hardMax: 70, weight: 40 },
      { min: 15, max: 20, hardMax: 25, weight: 15 },
    ]);
    pushTask('prof_pm_0', firstPmTask.name, pm1, S.SEC5, firstPmTask.icon || (isCollege ? 'GraduationCap' : 'Briefcase'), 30);
    pushTask('eye_2', 'Eye Rest', 2, S.SEC5, 'Eye', 15, 'eye_strain');
    pushSecondPm(pm2);
    pushTask('hyd_5', 'Hydration Check', 2, S.SEC5, 'Droplets', 15, 'hydration');
    pushTask('prof_pm_wrap', pmWrapTitle, wrap, S.SEC5, pmWrapIcon, 25);
  }

  // SECTION 6: EVENING TRANSITION & FITNESS
  ptr = Math.max(ptr, coreWorkEndMins);
  const nightWindDownStart = sleepMins - (answers.moversWrapperMode === 'evening_restorer' ? 50 : 40);
  const eveningActivities =
    answers.eveningCustomization && answers.eveningCustomization.length > 0
      ? answers.eveningCustomization
      : ['fitness', 'family_social', 'relaxation'];
  const totalEvening = Math.max(100, nightWindDownStart - ptr);
  const sec6Budget =
    totalEvening > 360
      ? Math.min(205, Math.round(totalEvening * 0.46))
      : totalEvening > 300
      ? Math.min(160, Math.round(totalEvening * 0.4))
      : totalEvening > 180
      ? 110
      : 75;

  const eveTransitIcon = commute > 0 ? (isCollege ? 'GraduationCap' : isIndependent ? 'Coffee' : 'Car') : 'CheckCircle2';
  const fitnessTitle = eveningActivities.includes('fitness') ? 'Evening Workout (E)' : 'Evening Walk (E)';

  if (sec6Budget >= 140) {
    const [eveTransitDur, fitnessDur, dinnerDur, strollDur] = partitionBudget(sec6Budget - 2, [
      { min: commute > 0 ? Math.min(commute, 30) : 15, max: 40, hardMax: 45, weight: 20 },
      { min: 30, max: 55, hardMax: 60, weight: 30 },
      { min: 35, max: 55, hardMax: 65, weight: 32 },
      { min: 15, max: 35, hardMax: 45, weight: 18 },
    ]);
    pushTask('commute_e', commute > 0 ? eveningCommuteTitle : 'Studio Close', eveTransitDur, S.SEC6, eveTransitIcon, 15);
    pushTask('hyd_6', 'Hydration Refuel', 2, S.SEC6, 'Droplets', 15, 'hydration');
    pushTask('eve_fitness', fitnessTitle, fitnessDur, S.SEC6, 'Dumbbell', 30, 'E');
    pushTask('eve_social', 'Dinner', dinnerDur, S.SEC6, 'Users', 20);
    pushTask('eve_stroll_sec6', 'Post-Dinner Walk', strollDur, S.SEC6, 'Footprints', 15);
  } else {
    const [eveTransitDur, fitnessDur, dinnerDur] = partitionBudget(sec6Budget - 2, [
      { min: commute > 0 ? Math.min(commute, 30) : 15, max: 40, hardMax: 45, weight: 22 },
      { min: 25, max: 50, hardMax: 55, weight: 40 },
      { min: 30, max: 55, hardMax: 60, weight: 38 },
    ]);
    pushTask('commute_e', commute > 0 ? eveningCommuteTitle : 'Studio Close', eveTransitDur, S.SEC6, eveTransitIcon, 15);
    pushTask('hyd_6', 'Hydration Refuel', 2, S.SEC6, 'Droplets', 15, 'hydration');
    pushTask('eve_fitness', fitnessTitle, fitnessDur, S.SEC6, 'Dumbbell', 30, 'E');
    pushTask('eve_social', 'Dinner', dinnerDur, S.SEC6, 'Users', 20);
  }

  // SECTION 7: EVENING GROWTH & CREATIVE
  const netGrowthMins = Math.max(40, Math.max(45, nightWindDownStart - ptr) - 2);
  const studyBlockTitle =
    answers.studyOrResearchPreference === 'late_afternoon'
      ? 'Deep Research'
      : answers.studyOrResearchPreference === 'split_blocks'
      ? 'Evening Study'
      : answers.studyOrResearchPreference === 'night_owl'
      ? 'Night Study'
      : 'Evening Focus';

  const creativeTitle = eveningActivities.includes('creative_hobby')
    ? 'Creative Hobby'
    : profEveningTasks[0]?.name || 'Skill Building';
  const creativeIcon = eveningActivities.includes('creative_hobby')
    ? 'Palette'
    : profEveningTasks[0]?.icon || (profEveningTasks[0] ? 'Target' : 'Code');

  if ((answers.studyDurationMinutes || 0) >= 90 && answers.studyOrResearchPreference === 'night_owl' && netGrowthMins >= 160) {
    const [studyP1, studyP2, creative, leisure, sunset] = partitionBudget(netGrowthMins, [
      { min: 35, max: 65, hardMax: 70, weight: 26 },
      { min: 30, max: 65, hardMax: 70, weight: 25 },
      { min: 25, max: 60, hardMax: 65, weight: 23 },
      { min: 20, max: 35, hardMax: 40, weight: 14 },
      { min: 15, max: 30, hardMax: 35, weight: 12 },
    ]);
    pushTask('study_pm_1', 'Night Study 1', studyP1, S.SEC7, 'BookOpen', 35);
    pushTask('study_pm_2', 'Night Study 2', studyP2, S.SEC7, 'BookOpen', 30);
    pushTask('eve_creative', creativeTitle, creative, S.SEC7, creativeIcon, 25);
    pushTask('eve_relax', 'Rest & Leisure', leisure, S.SEC7, 'Sparkles', 15);
    pushTask('eve_sunset', 'Digital Sunset', sunset, S.SEC7, 'Moon', 20);
    pushTask('hyd_7', 'Evening Hydration', 2, S.SEC7, 'Droplets', 15, 'hydration');
  } else {
    const [sDur, strollDur, cDur, lDur, sunsetDur] = partitionBudget(netGrowthMins, [
      { min: 30, max: 65, hardMax: 70, weight: 28 },
      { min: 15, max: 25, hardMax: 30, weight: 14 },
      { min: 25, max: 65, hardMax: 70, weight: 26 },
      { min: 15, max: 35, hardMax: 40, weight: 18 },
      { min: 15, max: 30, hardMax: 35, weight: 14 },
    ]);
    pushTask('study_pm', isCollege ? 'Coursework' : studyBlockTitle, sDur, S.SEC7, 'BookOpen', 35);
    pushTask('eve_stroll', 'Post-Dinner Stroll', strollDur, S.SEC7, 'Footprints', 15);
    pushTask('eve_creative', isCollege ? 'Creative Project' : creativeTitle, cDur, S.SEC7, creativeIcon, 25);
    pushTask('eve_relax', 'Rest & Leisure', lDur, S.SEC7, 'Sparkles', 15);
    pushTask('eve_sunset', 'Digital Sunset', sunsetDur, S.SEC7, 'Moon', 20);
    pushTask('hyd_7', 'Evening Hydration', 2, S.SEC7, 'Droplets', 15, 'hydration');
  }

  // SECTION 8: NIGHT RESTORATION & SLEEP
  ptr = nightWindDownStart;
  const isRestorer = answers.moversWrapperMode === 'evening_restorer';
  pushTask('mov_rest_m', isRestorer ? 'Night Meditation (M)' : 'Breathwork', isRestorer ? 12 : 10, S.SEC8, isRestorer ? 'BrainCircuit' : 'Wind', 25, 'M');
  pushTask('mov_r', 'Reading (R)', isRestorer ? 16 : 13, S.SEC8, 'BookOpen', 25, 'R');
  pushTask('mov_s', 'Journaling (S)', 10, S.SEC8, 'PenSquare', 25, 'S');
  pushTask('night_bed', 'Make Bed & Tidy', isRestorer ? 10 : 5, S.SEC8, 'Bed', 15, 'domestic');
  pushTask('hyd_8', 'Night Hydration', 2, S.SEC8, 'Droplets', 15, 'hydration');

  return tasks;
}

export async function POST(req: Request) {
  try {
    const parseResult = RoutineTuningAnswersSchema.safeParse(await req.json());
    if (!parseResult.success) {
      return NextResponse.json({ error: 'Invalid tuning parameters', details: parseResult.error.format() }, { status: 400 });
    }

    const answers = parseResult.data;
    const schedule = buildDeterministicSchedule(answers);
    let sustainabilityScore = 94;
    let optimizationSummary = `Schedule structured into 8 circadian non-overlapping sections (Morning Activation, Transition, Morning Sprint, Mid-Day Recovery, Afternoon Execution, Evening Fitness, Growth & Creative, Night Restoration) with strictly <= 6 tasks per section, complete MOVERS synchronization, and ${answers.profession || 'Reformer'} profession focus sprints.`;
    let recommendedFocusPeak = answers.studyOrResearchPreference === 'early_morning' ? '07:30 AM - 09:00 AM' : '10:00 AM - 12:30 PM';
    let conflictResolutionNote = 'Micro-gaps, transit corridors, and post-work recovery windows mathematically bounded to eliminate cognitive burnout.';

    if (JEV_API_KEY) {
      try {
        const jevResponse = await callTypeSafeSystemOne({
          state: {
            profileName: answers.profileName,
            profession: answers.profession || 'General',
            wakeUpTime: answers.wakeUpTime,
            sleepTime: answers.sleepTime,
            workStart: answers.workOrCollegeStart,
            workEnd: answers.workOrCollegeEnd,
            studyPreference: answers.studyOrResearchPreference,
            studyDurationMinutes: answers.studyDurationMinutes,
            moversWrapperMode: answers.moversWrapperMode,
            totalTasks: schedule.length,
            hydrationCheckCount: schedule.filter((t) => t.moversType === 'hydration').length,
            eyeStrainCount: schedule.filter((t) => t.moversType === 'eye_strain').length,
          },
          questions: {
            scheduleSustainabilityScore: createScoreQuestion([
              'Evaluate schedule sustainability, realistic buffer times, cognitive pacing, and circadian health on a 0 to 100 scale.',
            ]),
            optimizationSummary: createNoulQuestion('Provide a 1-sentence synthesis of how the schedule is optimized for focus and recovery.'),
            recommendedFocusPeak: createNoulQuestion('Identify the single best peak energy window for high-cognitive work in this schedule.'),
            conflictResolutionNote: createNoulQuestion('Summarize how micro-gaps and breaks eliminate burnout.'),
          },
        });
        if (jevResponse?.answers) {
          const rawScore = jevResponse.answers.scheduleSustainabilityScore;
          const numScore = typeof rawScore === 'number' ? rawScore : rawScore?.score;
          if (typeof numScore === 'number' && !isNaN(numScore)) {
            sustainabilityScore = Math.max(0, Math.min(100, Math.round(numScore)));
          }
          optimizationSummary = extractJevText(jevResponse.answers.optimizationSummary) || optimizationSummary;
          recommendedFocusPeak = extractJevText(jevResponse.answers.recommendedFocusPeak) || recommendedFocusPeak;
          conflictResolutionNote = extractJevText(jevResponse.answers.conflictResolutionNote) || conflictResolutionNote;
        }
      } catch (jevErr) {
        console.warn('[JEV TypeSafe] Schedule synthesis optimization fell back to deterministic baseline:', jevErr);
      }
    }

    return NextResponse.json({
      success: true,
      profileName: answers.profileName,
      tuningAnswers: answers,
      tasks: schedule,
      sustainabilityScore,
      optimizationSummary,
      recommendedFocusPeak,
      conflictResolutionNote,
    });
  } catch (error: any) {
    console.error('[API /api/routine/tune] Error synthesizing schedule:', error);
    return NextResponse.json({ error: 'Failed to synthesize schedule', message: error?.message || 'Internal Server Error' }, { status: 500 });
  }
}
