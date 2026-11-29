import type { UserPresetTask, ProfileType, Preset } from '@/types';

export const ROUTINE_TEMPLATE_VERSION = 11.0;

type RoutineItem = Omit<UserPresetTask, 'id' | 'order' | 'profession'>;
type RoutineTuple = [name: string, duration: number, icon: string, category: string];

const R = (items: Array<RoutineTuple | RoutineItem>): RoutineItem[] =>
  items.map((x) => (Array.isArray(x) ? { name: x[0], duration: x[1], icon: x[2], category: x[3] } : x));

export const commonEveningWindDown: RoutineItem[] = R([
  ['Evening Snack', 15, 'Coffee', 'Evening Wind-down'],
  ['Dinner', 35, 'Utensils', 'Evening Wind-down'],
  ['Deep Breathing', 3, 'Wind', 'Evening Wind-down'],
]);

export const commonBedtimeRoutine: RoutineItem[] = R([
  ['Read Book', 30, 'BookOpen', 'Bedtime Routine'],
  ['Hygiene & Skincare', 15, 'ShowerHead', 'Bedtime Routine'],
  ['Make Bed', 5, 'Bed', 'Bedtime Routine'],
  ['Night Journaling', 10, 'PenSquare', 'Bedtime Routine'],
]);

const contentCreatorRoutine = R([
  ['Make Bed', 5, 'Bed', 'Morning Kickstart'], ['Morning Hydration', 3, 'Wind', 'Morning Kickstart'], ['Meditation', 10, 'BrainCircuit', 'Morning Kickstart'], ['Morning Warm-up', 15, 'Dumbbell', 'Morning Kickstart'], ['Shower & Fresh', 20, 'ShowerHead', 'Morning Kickstart'], ['Breakfast', 30, 'Utensils', 'Morning Kickstart'],
  ['Content Planning', 45, 'FileCode', 'Pre-Production'], ['Scriptwriting', 60, 'PenTool', 'Pre-Production'], ['Eye strain & Hydration', 3, 'Eye', 'Pre-Production'],
  ['Filming Block', 120, 'Camera', 'Production Block'], ['Lunch', 35, 'Utensils', 'Production Block'],
  ['Video Editing', 120, 'Smartphone', 'Post-Production'], ['Visual Rest & Rehydrate', 3, 'Eye', 'Post-Production'], ['Thumbnail & SEO', 45, 'Palette', 'Post-Production'],
  ['Evening Warm-up', 15, 'Dumbbell', 'Evening & Close'], ...commonEveningWindDown, ...commonBedtimeRoutine,
]);

const designerRoutine = R([
  ['Make Bed', 5, 'Bed', 'Morning Kickstart'], ['Morning Warm-up', 11, 'Dumbbell', 'Morning Kickstart'], ['Shower & Fresh', 20, 'ShowerHead', 'Morning Kickstart'], ['Breakfast', 30, 'Utensils', 'Morning Kickstart'],
  ['Meditation & Breathing', 3, 'Wind', 'Pre-Production'], ['Mood Boarding', 60, 'Palette', 'Pre-Production'], ['Eye strain & Hydration', 3, 'Eye', 'Pre-Production'],
  ['UI Wireframing', 120, 'PenTool', 'Production Block'], ['Lunch', 30, 'Utensils', 'Production Block'],
  ['Prototyping', 90, 'Laptop', 'Post-Production'], ['Visual Rest & Rehydrate', 3, 'Eye', 'Post-Production'],
  ['Evening Warm-up', 15, 'Dumbbell', 'Evening & Close'], ...commonEveningWindDown, ...commonBedtimeRoutine,
]);

const artistRoutine = R([
  ['Make Bed', 5, 'Bed', 'Morning Kickstart'], ['Morning Hydration', 3, 'Wind', 'Morning Kickstart'], ['Shower & Fresh', 20, 'ShowerHead', 'Morning Kickstart'], ['Breakfast', 30, 'Utensils', 'Morning Kickstart'],
  ['Sketching', 90, 'Palette', 'Pre-Production'], ['Painting Session', 120, 'Wand2', 'Production Block'], ['Lunch', 30, 'Utensils', 'Production Block'],
  ['Portfolio Review', 60, 'PenTool', 'Post-Production'], ['Eye strain & Hydration', 3, 'Eye', 'Post-Production'],
  ['Evening Warm-up', 15, 'Dumbbell', 'Evening & Close'], ...commonEveningWindDown, ...commonBedtimeRoutine,
]);

const writerRoutine = R([
  ['Make Bed', 5, 'Bed', 'Morning Kickstart'], ['Meditation', 11, 'BrainCircuit', 'Morning Kickstart'], ['Morning Warm-up', 10, 'Dumbbell', 'Morning Kickstart'], ['Shower & Fresh', 20, 'ShowerHead', 'Morning Kickstart'], ['Breakfast', 25, 'Utensils', 'Morning Kickstart'],
  ['Topic Research', 90, 'FileCode', 'Pre-Production'], ['Eye strain & Hydration', 3, 'Eye', 'Pre-Production'],
  ['Content Drafting', 120, 'BookOpen', 'Production Block'], ['Lunch', 30, 'Utensils', 'Production Block'],
  ['Editing & Polish', 90, 'PenSquare', 'Post-Production'], ['Final Polish', 10, 'Lightbulb', 'Post-Production'],
  ['Evening Warm-up', 15, 'Dumbbell', 'Evening & Close'], ...commonEveningWindDown, ...commonBedtimeRoutine,
]);

const softwareEngineerRoutine = R([
  ['Make Bed', 5, 'Bed', 'System Initialization'], ['Morning Hydration', 3, 'Wind', 'System Initialization'], ['Morning Warm-up', 10, 'Dumbbell', 'System Initialization'], ['Shower & Fresh', 20, 'ShowerHead', 'System Initialization'], ['Breakfast', 30, 'Utensils', 'System Initialization'],
  ['Deep Coding', 120, 'Code', 'Sync & Sprint'], ['Eye strain & Hydration', 5, 'Eye', 'Sync & Sprint'],
  ['Lunch', 30, 'Utensils', 'Architecture & Logic'], ['Code Review & Bugs', 90, 'FileCode', 'Architecture & Logic'], ['System Design', 60, 'BrainCircuit', 'Architecture & Logic'],
  ['Docs & Deploy', 60, 'Laptop', 'Deployment & Decompression'], ['Evening Warm-up', 15, 'Dumbbell', 'Deployment & Decompression'],
  ...commonEveningWindDown, ['Side Project', 45, 'Puzzle', 'Late Hustle'], ['Tech Learning', 30, 'BookOpen', 'Late Hustle'], ...commonBedtimeRoutine,
]);

const medicalRepRoutine = R([
  ['Make Bed', 5, 'Bed', 'Field Prep'], ['Morning Warm-up', 16, 'Dumbbell', 'Field Prep'], ['Shower & Fresh', 20, 'ShowerHead', 'Field Prep'], ['Breakfast & Prep', 30, 'Utensils', 'Field Prep'],
  ['Clinic Visits', 180, 'Map', 'Clinic Visits'], ['Field Hydration Break', 5, 'Droplets', 'Clinic Visits'],
  ['Lunch', 30, 'Utensils', 'Product Demos & Reporting'], ['Sales & Leads', 90, 'Briefcase', 'Product Demos & Reporting'], ['Eye strain & Hydration', 5, 'Eye', 'Product Demos & Reporting'],
  ['Evening Warm-up', 15, 'Dumbbell', 'Inventory & Relax'], ...commonEveningWindDown, ...commonBedtimeRoutine,
]);

const entrepreneurRoutine = R([
  ['Make Bed', 5, 'Bed', 'Visionary Morning'], ['Meditation', 11, 'BrainCircuit', 'Visionary Morning'], ['Morning Warm-up', 20, 'Dumbbell', 'Visionary Morning'], ['Shower & Fresh', 20, 'ShowerHead', 'Visionary Morning'], ['Breakfast', 30, 'Utensils', 'Visionary Morning'],
  ['Investor Meetings', 120, 'Users', 'Strategic Execution'], ['Eye strain & Hydration', 3, 'Eye', 'Strategic Execution'],
  ['Team Sync', 90, 'Users', 'Operations'], ['Lunch', 30, 'Utensils', 'Operations'], ['Sales Calls', 120, 'Briefcase', 'Operations'], ['Visual Rest & Rehydrate', 3, 'Eye', 'Operations'],
  ['Evening Warm-up', 15, 'Dumbbell', 'Networking & Rest'], ['Founder Network', 30, 'Users', 'Networking & Rest'], ...commonEveningWindDown,
  ['Inbox Zero & Communications', 30, 'Mail', 'Late Hustle'], ['Growth Metrics', 20, 'TrendingUp', 'Late Hustle'], ['Next Day Plan', 15, 'Target', 'Late Hustle'], ...commonBedtimeRoutine,
]);

const consultantRoutine = R([
  ['Make Bed', 5, 'Bed', 'Discovery'], ['Meditation', 16, 'BrainCircuit', 'Discovery'], ['Breakfast', 30, 'Utensils', 'Discovery'],
  ['Client Analysis', 120, 'BarChart', 'Analysis'], ['Eye strain & Hydration', 3, 'Eye', 'Analysis'],
  ['Lunch', 30, 'Utensils', 'Recommendations'], ['Pitch Deck Prep', 120, 'Presentation', 'Deliverables'], ['Visual Rest & Rehydrate', 3, 'Eye', 'Deliverables'],
  ['Evening Warm-up', 15, 'Dumbbell', 'Strategy Sync'], ...commonEveningWindDown, ...commonBedtimeRoutine,
]);

const managerRoutine = R([
  ['Make Bed', 5, 'Bed', 'Allocation'], ['Morning Warm-up', 16, 'Dumbbell', 'Allocation'], ['Shower & Fresh', 20, 'ShowerHead', 'Allocation'], ['Breakfast', 30, 'Utensils', 'Allocation'],
  ['1-on-1 Reviews', 90, 'Users', 'Personnel'], ['Eye strain & Hydration', 3, 'Eye', 'Personnel'],
  ['Lunch', 30, 'Utensils', 'Reporting'], ['Project Oversight', 120, 'ClipboardList', 'Coordination'], ['Visual Rest & Rehydrate', 3, 'Eye', 'Coordination'],
  ['Evening Warm-up', 15, 'Dumbbell', 'Review'], ...commonEveningWindDown, ...commonBedtimeRoutine,
]);

const marketerRoutine = R([
  ['Make Bed', 5, 'Bed', 'Analytics'], ['Meditation', 12, 'BrainCircuit', 'Analytics'], ['Breakfast', 30, 'Utensils', 'Analytics'],
  ['Ad Campaigns', 120, 'TrendingUp', 'Campaigns'], ['Eye strain & Hydration', 3, 'Eye', 'Campaigns'],
  ['Lunch', 30, 'Utensils', 'Creative Flow'], ['Social Content', 90, 'Megaphone', 'Content Strategy'], ['Visual Rest & Rehydrate', 3, 'Eye', 'Content Strategy'],
  ['Evening Warm-up', 15, 'Dumbbell', 'Engagement'], ...commonEveningWindDown, ...commonBedtimeRoutine,
]);

const salesRoutine = R([
  ['Make Bed', 5, 'Bed', 'Prospecting'], ['Morning Warm-up', 16, 'Dumbbell', 'Prospecting'], ['Shower & Fresh', 20, 'ShowerHead', 'Prospecting'], ['Breakfast', 30, 'Utensils', 'Prospecting'],
  ['Cold Outreach', 150, 'Smartphone', 'Outreach'], ['Eye strain & Hydration', 3, 'Eye', 'Outreach'],
  ['Lunch', 30, 'Utensils', 'Negotiation'], ['Closing Deals', 120, 'Briefcase', 'Closings'], ['Visual Rest & Rehydrate', 3, 'Eye', 'Closings'],
  ['Evening Warm-up', 15, 'Dumbbell', 'Pipeline Review'], ...commonEveningWindDown, ...commonBedtimeRoutine,
]);

const studentRoutine = R([
  ['Make Bed', 5, 'Bed', 'Retention'], ['Morning Hydration', 3, 'Wind', 'Retention'], ['Morning Warm-up', 15, 'Dumbbell', 'Retention'], ['Shower & Fresh', 20, 'ShowerHead', 'Retention'], ['Breakfast', 25, 'Utensils', 'Retention'],
  ['Intensive Study', 150, 'BookOpen', 'Focus Block'], ['Eye strain & Hydration', 5, 'Eye', 'Focus Block'],
  ['Lunch', 30, 'Utensils', 'Academic Application'], ['Problem Sets', 120, 'GraduationCap', 'Academic Application'], ['Visual Rest & Rehydrate', 3, 'Eye', 'Academic Application'],
  ['Evening Warm-up', 20, 'Dumbbell', 'Extracurricular'], ...commonEveningWindDown, ...commonBedtimeRoutine,
]);

const educatorRoutine = R([
  ['Make Bed', 5, 'Bed', 'Lesson Logic'], ['Morning Warm-up', 16, 'Dumbbell', 'Lesson Logic'], ['Shower & Fresh', 20, 'ShowerHead', 'Lesson Logic'], ['Breakfast', 30, 'Utensils', 'Lesson Logic'],
  ['Class Lecture', 180, 'School', 'Instruction'], ['Post-Lecture Hydration', 5, 'Droplets', 'Instruction'],
  ['Lunch', 30, 'Utensils', 'Evaluation'], ['Grading & Notes', 120, 'FileCode', 'Grading'], ['Eye strain & Mental Rest', 5, 'Eye', 'Grading'],
  ['Evening Warm-up', 15, 'Dumbbell', 'Prep'], ...commonEveningWindDown, ...commonBedtimeRoutine,
]);

const freelancerRoutine = R([
  ['Make Bed', 5, 'Bed', 'Pipeline'], ['Meditation', 12, 'BrainCircuit', 'Pipeline'], ['Breakfast', 30, 'Utensils', 'Pipeline'],
  ['Client Work', 150, 'Code', 'Billable Work'], ['Eye strain & Hydration', 3, 'Eye', 'Billable Work'],
  ['Lunch', 30, 'Utensils', 'Fuel'], ['Invoicing & Admin', 90, 'FileCode', 'Admin'], ['Visual Rest & Rehydrate', 3, 'Eye', 'Admin'],
  ['Evening Warm-up', 15, 'Dumbbell', 'Close Out'], ...commonEveningWindDown,
  ['Upskilling & Coursework', 40, 'BrainCircuit', 'Late Hustle'], ['Portfolio Updates', 20, 'FolderSync', 'Late Hustle'], ...commonBedtimeRoutine,
]);

const generalDetailedRoutine = R([
  ['Make Bed', 5, 'Bed', 'Domestic Start'], ['Morning Warm-up', 16, 'Dumbbell', 'Domestic Start'], ['Shower & Fresh', 20, 'ShowerHead', 'Domestic Start'], ['Breakfast', 30, 'Utensils', 'Domestic Start'],
  ['Daily Errands', 120, 'ShoppingCart', 'Daily Admin'], ['Eye strain & Hydration', 3, 'Eye', 'Daily Admin'], ['Lunch', 30, 'Utensils', 'midday'],
  ['Skill Practice', 120, 'Gamepad2', 'Skills/Hobbies'], ['Visual Rest & Rehydrate', 3, 'Eye', 'Skills/Hobbies'],
  ['Evening Warm-up', 15, 'Dumbbell', 'Wrap Up'], ...commonEveningWindDown, ...commonBedtimeRoutine,
]);

const dayOffRoutine = R([
  ['Make Bed', 5, 'Bed', 'Morning Prep'], ['Meditation & Deep Breathing', 3, 'Wind', 'Morning Prep'], ['Gentle Walk', 20, 'Footprints', 'Morning Prep'], ['Breakfast', 30, 'Coffee', 'Morning Prep'], ['Shower & Fresh', 20, 'ShowerHead', 'Morning Prep'],
  ['Personal Errands', 90, 'ShoppingCart', 'Work & Focus'], ['Relaxing Hobby', 60, 'Gamepad2', 'Health & Wellness'], ['Lunch', 30, 'Utensils', 'Health & Wellness'], ['Social Time', 60, 'Users', 'Health & Wellness'],
  ...commonEveningWindDown, ...commonBedtimeRoutine,
]);

const dayOffRoutineHealthcare = R([
  ['Make Bed', 5, 'Bed', 'Morning Prep'], ['Deep Breathing & Meditation', 3, 'Wind', 'Morning Prep'], ['Gentle Walk', 20, 'Footprints', 'Morning Prep'], ['Breakfast', 30, 'Coffee', 'Morning Prep'],
  ['Personal Errands', 90, 'ShoppingCart', 'Work & Focus'], ['Relaxing Hobby', 60, 'Gamepad2', 'Health & Wellness'], ['Lunch', 30, 'Utensils', 'Health & Wellness'],
  ...commonEveningWindDown, ...commonBedtimeRoutine,
]);

const healthcareProfessionalRoutine = R([
  ['Make Bed', 5, 'Bed', 'Preparation'], ['Morning Hydration', 3, 'Wind', 'Preparation'], ['Morning Warm-up', 15, 'Dumbbell', 'Preparation'], ['Shower & Fresh', 20, 'ShowerHead', 'Preparation'], ['Breakfast', 25, 'Utensils', 'Preparation'],
  ['Clinical Rounds', 180, 'Stethoscope', 'Clinical Rounds'], ['Lunch', 30, 'Utensils', 'Nutrition'], ['Patient Records', 90, 'FileCode', 'Updates'], ['Eye strain & Hydration', 3, 'Eye', 'Updates'],
  ['Evening Warm-up', 20, 'Dumbbell', 'Decompression'], ...commonEveningWindDown, ...commonBedtimeRoutine,
]);

const itProfessionalRoutine = R([
  ['Make Bed', 5, 'Bed', 'Monitoring'], ['Meditation', 11, 'BrainCircuit', 'Monitoring'], ['Morning Warm-up', 10, 'Dumbbell', 'Monitoring'], ['Shower & Fresh', 20, 'ShowerHead', 'Monitoring'], ['Breakfast', 30, 'Utensils', 'Monitoring'],
  ['Server Maintenance', 120, 'Server', 'Infrastructure'], ['Eye strain & Hydration', 3, 'Eye', 'Infrastructure'], ['Lunch', 30, 'Utensils', 'Troubleshooting'],
  ['Ticket Resolution', 120, 'Laptop', 'Tickets'], ['Visual Rest & Rehydrate', 3, 'Eye', 'Tickets'],
  ['Evening Warm-up', 15, 'Dumbbell', 'System Lock'], ...commonEveningWindDown, ...commonBedtimeRoutine,
]);

const researcherRoutine = R([
  ['Make Bed', 5, 'Bed', 'Hypothesis'], ['Morning Hydration', 3, 'Wind', 'Hypothesis'], ['Morning Warm-up', 15, 'Dumbbell', 'Hypothesis'], ['Shower & Fresh', 20, 'ShowerHead', 'Hypothesis'], ['Breakfast', 25, 'Utensils', 'Hypothesis'],
  ['Data Collection', 150, 'FlaskConical', 'Lab Session'], ['Lunch', 30, 'Utensils', 'Analysis'],
  ['Data Analysis', 120, 'Laptop', 'Computation'], ['Eye strain & Hydration', 5, 'Eye', 'Computation'],
  ['Evening Warm-up', 15, 'Dumbbell', 'Peer Review'], ...commonEveningWindDown, ...commonBedtimeRoutine,
]);

const STANDALONE_BREAK_NAMES = new Set([
  'drink a glass of water',
  'eye strain exercise',
  'eye strain & hydration',
  'visual rest & rehydrate',
  'field hydration break',
  'post-lecture hydration',
  'eye strain & mental rest',
]);

const enrichTasks = (tasks: ReadonlyArray<RoutineItem>): RoutineItem[] => {
  const cleanedTasks = tasks.map((t) => ({ ...t })).filter((t) => !STANDALONE_BREAK_NAMES.has(t.name.toLowerCase().trim()));
  const enriched: RoutineItem[] = [];
  let waterCount = 0;
  let eyeCount = 0;
  let entCount = 0;

  for (let i = 0; i < cleanedTasks.length; i++) {
    const task = cleanedTasks[i];
    const progress = (i + 1) / cleanedTasks.length;
    enriched.push(task);
    if (waterCount < Math.floor(progress * 8)) {
      waterCount++;
      enriched.push({ name: 'Drink Water', duration: 1, icon: 'Droplets', category: task.category });
    }
    if (eyeCount < Math.floor(progress * 4)) {
      eyeCount++;
      enriched.push({ name: 'Eye Rest', duration: 2, icon: 'Eye', category: task.category });
    }
    if (entCount === 0 && progress >= 0.5) {
      entCount++;
      enriched.push({ name: 'Visual Break', duration: 15, icon: 'Gamepad2', category: 'Entertainment & Gaming' });
    } else if (entCount === 1 && progress >= 0.75) {
      entCount++;
      enriched.push({ name: 'Entertainment Break', duration: 20, icon: 'Tv', category: 'Entertainment & Gaming' });
    } else if (entCount === 2 && progress >= 0.95) {
      entCount++;
      enriched.push({ name: 'Night Gaming', duration: 25, icon: 'Gamepad2', category: 'Entertainment & Gaming' });
    }
  }
  return enriched;
};

export const wrapRoutineWithMOVERS = (
  tasks: RoutineItem[],
  profession: ProfileType,
  preference: 'morning_primer' | 'evening_restorer'
) => {
  const isPhysical = ['Healthcare Professional', 'Sales', 'Medical Representative', 'Delivery Agent'].includes(profession);
  const isCognitive = ['Software Engineer', 'Analyst', 'Manager', 'Consultant', 'Entrepreneur', 'Researcher'].includes(profession);
  const protoCat = preference === 'morning_primer' ? 'Morning Protocol' : 'Evening Protocol';

  const M: RoutineItem = { name: 'Meditation (M)', duration: 10, icon: 'BrainCircuit', category: protoCat };
  const O: RoutineItem = { name: 'Oxygenation (O)', duration: 3, icon: 'Wind', category: protoCat };
  const V: RoutineItem = { name: isCognitive ? 'Planning (V)' : 'Visualization (V)', duration: 10, icon: 'Target', category: protoCat };
  const E: RoutineItem = { name: isPhysical && preference === 'evening_restorer' ? 'Stretch (E)' : 'Exercise (E)', duration: 30, icon: 'Dumbbell', category: protoCat };
  const RItem: RoutineItem = { name: 'Reading (R)', duration: 15, icon: 'BookOpen', category: 'Evening Protocol' };
  const S: RoutineItem = { name: 'Scribing (S)', duration: 15, icon: 'PenSquare', category: 'Evening Protocol' };

  const result = Array.isArray(tasks) ? [...tasks] : [];
  if (preference === 'morning_primer') {
    result.unshift(M, O, V, E);
    result.push(RItem, S);
  } else {
    result.unshift({ ...E, category: 'Morning Protocol' });
    result.push(M, O, V, RItem, S);
  }
  return result;
};

export const defaultRoutines: { version: number; routines: { [key in ProfileType]: RoutineItem[] } } = {
  version: 11.0,
  routines: {
    Analyst: enrichTasks(softwareEngineerRoutine),
    Artist: enrichTasks(artistRoutine),
    Consultant: enrichTasks(consultantRoutine),
    'Content Creator': enrichTasks(contentCreatorRoutine),
    Designer: enrichTasks(designerRoutine),
    Educator: enrichTasks(educatorRoutine),
    Entrepreneur: enrichTasks(entrepreneurRoutine),
    Freelancer: enrichTasks(freelancerRoutine),
    'Healthcare Professional': enrichTasks(healthcareProfessionalRoutine),
    'Day Off - Analyst': enrichTasks(dayOffRoutine),
    'Day Off - Healthcare': enrichTasks(dayOffRoutineHealthcare),
    'Admin Day - On The Go': enrichTasks(entrepreneurRoutine),
    'Day Off': enrichTasks(dayOffRoutine),
    'IT Professional': enrichTasks(itProfessionalRoutine),
    Manager: enrichTasks(managerRoutine),
    Marketer: enrichTasks(marketerRoutine),
    Researcher: enrichTasks(researcherRoutine),
    Sales: enrichTasks(salesRoutine),
    'Software Engineer': enrichTasks(softwareEngineerRoutine),
    Student: enrichTasks(studentRoutine),
    Writer: enrichTasks(writerRoutine),
    'Medical Representative': enrichTasks(medicalRepRoutine),
    'Delivery Agent': enrichTasks(medicalRepRoutine),
    General: enrichTasks(generalDetailedRoutine),
  },
};

export const profileToRoutineMap: { [key: string]: keyof typeof defaultRoutines.routines } = Object.fromEntries(
  Object.keys(defaultRoutines.routines).map((k) => [k, k])
) as { [key: string]: keyof typeof defaultRoutines.routines };

const CAT_SPECS: Array<[string, string, number]> = [
  ['Morning Activation & Primer', 'bg-emerald-950/80 text-emerald-100 border-emerald-500/40', 5],
  ['Morning Transition & Prep', 'bg-teal-950/80 text-teal-100 border-teal-500/40', 12],
  ['Deep Focus: Morning Sprint', 'bg-sky-950/80 text-sky-100 border-sky-500/40', 20],
  ['Mid-Day Recovery & Lunch', 'bg-amber-950/80 text-amber-100 border-amber-500/40', 32],
  ['Afternoon Strategic Execution', 'bg-blue-950/80 text-blue-100 border-blue-500/40', 42],
  ['Evening Transition & Fitness', 'bg-orange-950/80 text-orange-100 border-orange-500/40', 55],
  ['Evening Growth & Creative', 'bg-purple-950/80 text-purple-100 border-purple-500/40', 68],
  ['Night Restoration & Sleep', 'bg-indigo-950/80 text-indigo-100 border-indigo-500/40', 80],
  ['Morning Primer', 'bg-emerald-900 text-emerald-100 border-emerald-500/50', 5],
  ['Morning Activation', 'bg-emerald-900 text-emerald-100 border-emerald-500/50', 5],
  ['MOVERS Protocol', 'bg-emerald-900 text-emerald-100 border-emerald-500/50', 5],
  ['Morning Protocol', 'bg-emerald-900 text-emerald-100 border-emerald-500/50', 10],
  ['Afternoon Execution', 'bg-blue-900 text-blue-100 border-blue-500/50', 30],
  ['Evening Recharge & Growth', 'bg-purple-900 text-purple-100 border-purple-500/50', 55],
  ['Night Restoration', 'bg-indigo-950 text-indigo-100 border-indigo-500/50', 80],
  ["Day's End Recovery", 'bg-indigo-950 text-indigo-100 border-indigo-500/50', 78],
  ['Evening Restorer Block', 'bg-indigo-950 text-indigo-100 border-indigo-500/50', 78],
  ['Evening Protocol', 'bg-indigo-950 text-indigo-100 border-indigo-500/50', 78],
  ['Morning Kickstart', 'bg-indigo-800 text-white', 10], ['Pre-Production', 'bg-blue-800 text-white', 20], ['Production Block', 'bg-cyan-800 text-white', 25], ['Post-Production', 'bg-purple-800 text-white', 40], ['Evening & Close', 'bg-slate-800 text-white', 50],
  ['Concept Phase', 'bg-indigo-800 text-white', 10], ['Visual Research', 'bg-blue-800 text-white', 20], ['Interface Design', 'bg-cyan-800 text-white', 25], ['Iteration', 'bg-purple-800 text-white', 40],
  ['Morning Flow', 'bg-indigo-800 text-white', 10], ['Studio Foundation', 'bg-blue-800 text-white', 20], ['Execution', 'bg-cyan-800 text-white', 25], ['Management', 'bg-purple-800 text-white', 40], ['Reflection', 'bg-slate-800 text-white', 50],
  ['Early Draft', 'bg-indigo-800 text-white', 10], ['Research Block', 'bg-blue-800 text-white', 20], ['Core Writing', 'bg-cyan-800 text-white', 25], ['Polishing', 'bg-purple-800 text-white', 40], ['Creative Rest', 'bg-slate-800 text-white', 50],
  ['System Initialization', 'bg-amber-800 text-white', 10], ['Sync & Sprint', 'bg-orange-800 text-white', 20], ['Architecture & Logic', 'bg-rose-800 text-white', 30], ['Deployment & Decompression', 'bg-indigo-800 text-white', 50],
  ['Boot Sequence', 'bg-amber-800 text-white', 10], ['Deep Logic', 'bg-orange-800 text-white', 20], ['Sync & Lunch', 'bg-rose-800 text-white', 30], ['Architecture', 'bg-indigo-800 text-white', 40], ['Maintenance', 'bg-slate-800 text-white', 50], ['Rest Mode', 'bg-slate-900 text-white', 80],
  ['Preparation', 'bg-teal-800 text-white', 10], ['Clinical Rounds', 'bg-blue-800 text-white', 20], ['Nutrition', 'bg-indigo-800 text-white', 30], ['Updates', 'bg-purple-800 text-white', 40], ['Decompression', 'bg-slate-800 text-white', 50],
  ['Monitoring', 'bg-amber-800 text-white', 10], ['Infrastructure', 'bg-orange-800 text-white', 20], ['Troubleshooting', 'bg-rose-800 text-white', 30], ['Tickets', 'bg-indigo-800 text-white', 40], ['System Lock', 'bg-slate-800 text-white', 50],
  ['Hypothesis', 'bg-emerald-800 text-white', 10], ['Lab Session', 'bg-blue-800 text-white', 20], ['Analysis', 'bg-indigo-800 text-white', 25], ['Computation', 'bg-purple-800 text-white', 40], ['Peer Review', 'bg-slate-800 text-white', 50],
  ['Visionary Morning', 'bg-sky-800 text-white', 10], ['Strategic Execution', 'bg-blue-900 text-white', 20], ['Operations', 'bg-emerald-800 text-white', 30], ['Networking & Rest', 'bg-slate-900 text-white', 50], ['Late Hustle', 'bg-rose-900 text-white', 70],
  ['Vision Block', 'bg-sky-800 text-white', 10], ['High Stakes', 'bg-blue-900 text-white', 20], ['Operation', 'bg-emerald-800 text-white', 30], ['Business Development', 'bg-indigo-800 text-white', 40], ['Networking', 'bg-slate-900 text-white', 50],
  ['Route Planning', 'bg-teal-800 text-white', 10], ['Field Execution', 'bg-blue-800 text-white', 20], ['Review', 'bg-indigo-800 text-white', 50], ['CRM Reporting', 'bg-purple-800 text-white', 40], ['Inventory', 'bg-slate-800 text-white', 50],
  ['Discovery', 'bg-sky-800 text-white', 10], ['Recommendations', 'bg-emerald-800 text-white', 30], ['Deliverables', 'bg-indigo-800 text-white', 40], ['Strategy Sync', 'bg-slate-900 text-white', 50],
  ['Allocation', 'bg-sky-800 text-white', 10], ['Personnel', 'bg-blue-900 text-white', 20], ['Reporting', 'bg-emerald-800 text-white', 30], ['Coordination', 'bg-indigo-800 text-white', 40],
  ['Analytics', 'bg-sky-800 text-white', 10], ['Campaigns', 'bg-pink-800 text-white', 20], ['Creative Flow', 'bg-rose-800 text-white', 30], ['Content Strategy', 'bg-purple-800 text-white', 40], ['Engagement', 'bg-slate-900 text-white', 50],
  ['Prospecting', 'bg-sky-800 text-white', 10], ['Outreach', 'bg-blue-900 text-white', 20], ['Negotiation', 'bg-emerald-800 text-white', 30], ['Closings', 'bg-indigo-800 text-white', 40], ['Pipeline Review', 'bg-slate-900 text-white', 50],
  ['Field Prep', 'bg-teal-800 text-white', 10], ['Clinic Visits', 'bg-blue-800 text-white', 20], ['Product Demos & Reporting', 'bg-indigo-800 text-white', 30], ['Inventory & Relax', 'bg-purple-800 text-white', 50],
  ['Learning Ready', 'bg-sky-800 text-white', 10], ['Academics I', 'bg-blue-800 text-white', 20], ['Academics II', 'bg-indigo-800 text-white', 30], ['Review & Rest', 'bg-purple-800 text-white', 50],
  ['Retention', 'bg-sky-800 text-white', 10], ['Focus Block', 'bg-blue-800 text-white', 20], ['Academic Application', 'bg-indigo-800 text-white', 30], ['Extracurricular', 'bg-purple-800 text-white', 50], ['Mastery', 'bg-slate-900 text-white', 50],
  ['Lesson Logic', 'bg-sky-800 text-white', 10], ['Instruction', 'bg-blue-800 text-white', 20], ['Evaluation', 'bg-emerald-800 text-white', 30], ['Grading', 'bg-orange-800 text-white', 40], ['Prep', 'bg-slate-800 text-white', 50],
  ['Pipeline', 'bg-sky-800 text-white', 10], ['Billable Work', 'bg-indigo-800 text-white', 20], ['Fuel', 'bg-orange-800 text-white', 30], ['Admin', 'bg-purple-800 text-white', 40], ['Close Out', 'bg-slate-900 text-white', 50],
  ['Domestic Start', 'bg-sky-800 text-white', 10], ['Daily Admin', 'bg-emerald-800 text-white', 20], ['midday', 'bg-orange-800 text-white', 30], ['Skills/Hobbies', 'bg-rose-800 text-white', 40], ['Wrap Up', 'bg-indigo-800 text-white', 50],
  ['Transit & Prep', 'bg-amber-900 text-amber-100 border-amber-500/50', 15], ['Work & Academics', 'bg-blue-800 text-white', 20], ['Morning Work Sprint', 'bg-blue-800 text-white', 20], ['Nutrition & Energy', 'bg-teal-800 text-white', 30], ['Midday Nutrition & Recharge', 'bg-teal-800 text-white', 30], ['Deep Focus & Study', 'bg-violet-900 text-violet-100 border-violet-500/50', 45], ['Evening Custom', 'bg-slate-800 text-white', 55],
  ['Morning Prep', 'bg-sky-800 text-white', 10], ['Morning Recovery', 'bg-sky-800 text-white', 10], ['Morning Routine', 'bg-sky-800 text-white', 10], ['Work & Focus', 'bg-emerald-800 text-white', 20], ['Primary Work Session', 'bg-emerald-800 text-white', 20], ['Breaks & Meals', 'bg-orange-800 text-white', 30], ['Lunch Break', 'bg-orange-800 text-white', 30], ['Afternoon Session', 'bg-indigo-800 text-white', 40], ['Afternoon Life Admin & Recharge', 'bg-indigo-800 text-white', 30], ['Health & Wellness', 'bg-rose-800 text-white', 50], ['Post-Work Decompression', 'bg-slate-800 text-white', 50], ['Evening Wind-down', 'bg-indigo-800 text-white', 60], ['Evening Routine', 'bg-indigo-800 text-white', 60], ['Entertainment & Gaming', 'bg-indigo-900 text-white', 75], ['Bedtime Routine', 'bg-slate-800 text-white', 80], ['Evening & Bedtime', 'bg-slate-800 text-white', 80], ['Evening & Bedtime Reset', 'bg-slate-800 text-white', 80], ['Default', 'bg-slate-800 text-white', 99],
];

export const categoryConfig: { [key: string]: { color: string; order: number } } = Object.fromEntries(
  CAT_SPECS.map(([name, color, order]) => [name, { color, order }])
);

const TIME_BLOCK_GROUPS: Array<[number, number, string[]]> = [
  [5.5, 7.5, ['Morning Activation & Primer']],
  [7.5, 9.0, ['Morning Transition & Prep']],
  [9.0, 13.0, ['Deep Focus: Morning Sprint', 'Work & Academics', 'Morning Work Sprint', 'Sync & Sprint', 'Deep Logic', 'Clinic Visits', 'Field Execution', 'Analysis', 'Personnel', 'Campaigns', 'Outreach', 'Focus Block', 'Academics I', 'Instruction', 'Billable Work', 'Daily Admin', 'Infrastructure', 'Lab Session', 'Primary Work Session', 'Work & Focus']],
  [13.0, 14.5, ['Mid-Day Recovery & Lunch', 'Nutrition & Energy', 'Midday Nutrition & Recharge', 'Recommendations', 'Reporting', 'Creative Flow', 'Negotiation', 'Evaluation', 'Fuel', 'midday', 'Nutrition', 'Troubleshooting', 'Breaks & Meals', 'Sync & Lunch']],
  [14.5, 17.5, ['Afternoon Strategic Execution', 'Afternoon Execution']],
  [17.5, 19.5, ['Evening Transition & Fitness']],
  [19.5, 22.0, ['Evening Growth & Creative']],
  [22.0, 24.0, ['Night Restoration & Sleep', 'Night Restoration', 'Bedtime Routine', 'Rest Mode', 'Evening & Bedtime', 'Evening & Bedtime Reset']],
  [6, 7.5, ['Morning Primer', 'Morning Activation', 'MOVERS Protocol']],
  [5.5, 7.0, ['Morning Protocol']],
  [5, 7, ['Pre-Shift Routine']],
  [6, 8, ['Visionary Morning', 'Vision Block', 'Preparation']],
  [6, 8.5, ['Morning Prep', 'Morning Routine']],
  [7.0, 8.5, ['Morning Kickstart']],
  [8.5, 9.0, ['Transit & Prep']],
  [17.5, 19.0, ['Deep Focus & Study']],
  [19.0, 20.5, ['Evening Custom']],
  [17.5, 22.0, ['Evening Recharge & Growth']],
  [6.5, 8.5, ['Concept Phase', 'Morning Flow', 'Early Draft']],
  [7, 9, ['System Initialization', 'Boot Sequence', 'Field Prep', 'Route Planning', 'Discovery', 'Allocation', 'Analytics', 'Prospecting', 'Retention', 'Learning Ready', 'Lesson Logic', 'Pipeline', 'Domestic Start', 'Monitoring', 'Hypothesis']],
  [7, 11, ['Morning Recovery']],
  [8, 13, ['Strategic Execution', 'High Stakes', 'Clinical Rounds']],
  [8.5, 10.5, ['Pre-Production', 'Visual Research', 'Studio Foundation', 'Research Block']],
  [10.5, 13.5, ['Production Block', 'Interface Design', 'Execution', 'Core Writing']],
  [9, 17, ['On the Road']],
  [7, 18, ['During Shift']],
  [13, 18, ['Operations', 'Operation', 'Product Demos & Reporting', 'Academic Application', 'Academics II']],
  [13, 17, ['Architecture & Logic']],
  [13, 14, ['Lunch Break']],
  [11, 18, ['Afternoon Life Admin & Recharge']],
  [13.5, 18, ['Post-Production', 'Iteration', 'Management', 'Polishing']],
  [14.5, 18, ['Deliverables', 'Coordination', 'Content Strategy', 'Closings', 'Grading', 'Admin', 'Skills/Hobbies', 'Updates', 'Tickets', 'Computation', 'Architecture', 'Business Development', 'CRM Reporting']],
  [14, 18, ['Afternoon Session']],
  [18, 19, ['Networking & Rest', 'Evening & Close', 'Inventory & Relax', 'Review & Rest', 'Extracurricular', 'Strategy Sync', 'Review', 'Engagement', 'Pipeline Review', 'Prep', 'Close Out', 'Wrap Up', 'Decompression', 'Post-Shift Decompression', 'System Lock', 'Peer Review', 'Post-Work Decompression', 'Reflection', 'Creative Rest', 'Maintenance', 'Networking', 'Inventory', 'Mastery']],
  [17, 19, ['Deployment & Decompression', 'Post-Work Admin']],
  [14.5, 19, ['Health & Wellness']],
  [19, 21, ['Evening Wind-down', 'Evening Routine']],
  [21, 22, ['Late Hustle', 'Entertainment & Gaming']],
  [21, 22.5, ["Day's End Recovery", 'Evening Restorer Block', 'Evening Protocol']],
];

export const CATEGORY_TIME_BLOCKS: { [category: string]: { start: number; end: number } } = Object.fromEntries(
  TIME_BLOCK_GROUPS.flatMap(([start, end, names]) => names.map((name) => [name, { start, end }]))
);

export function getCategoryTimeBlock(category: string): { start: number; end: number } {
  if (CATEGORY_TIME_BLOCKS[category]) return CATEGORY_TIME_BLOCKS[category];
  const order = categoryConfig[category]?.order ?? 99;
  if (order <= 5) return { start: 5.5, end: 7.0 };
  if (order <= 15) return { start: 7.0, end: 8.5 };
  if (order <= 28) return { start: 8.5, end: 13.0 };
  if (order <= 35) return { start: 13.0, end: 14.5 };
  if (order <= 45) return { start: 14.5, end: 17.5 };
  if (order <= 55) return { start: 17.5, end: 19.5 };
  if (order <= 65) return { start: 19.5, end: 21.0 };
  if (order <= 79) return { start: 21.0, end: 22.5 };
  return { start: 22.5, end: 24.0 };
}

export const computeCategoryTimeRanges = (
  presetTasks: Preset,
  referenceDate: Date = new Date()
): { [category: string]: { start: Date; end: Date } } => {
  const ranges: { [category: string]: { start: Date; end: Date } } = {};
  if (!presetTasks || Object.keys(presetTasks).length === 0) return ranges;

  const hasExplicitTimes = Object.values(presetTasks).some(
    (cat) => cat.tasks?.some((t) => typeof t.startTime === 'string' && t.startTime.includes(':'))
  );

  if (hasExplicitTimes) {
    let circadianWakeMins = 1440;
    Object.values(presetTasks).forEach((cat) => {
      (cat.tasks || []).forEach((t) => {
        if (typeof t.startTime === 'string' && t.startTime.includes(':')) {
          const [h, m] = t.startTime.split(':').map((v) => parseInt(v, 10));
          const mins = (h || 0) * 60 + (m || 0);
          if (mins >= 240 && mins < circadianWakeMins) circadianWakeMins = mins;
        }
      });
    });
    if (circadianWakeMins === 1440) circadianWakeMins = 360;

    const toCircadian = (mins: number) => (mins < circadianWakeMins ? mins + 1440 : mins);
    const toCircadianDate = (circMins: number): Date => {
      const d = new Date(referenceDate);
      if (circMins >= 1440) {
        d.setDate(d.getDate() + 1);
        circMins -= 1440;
      }
      d.setHours(Math.floor(circMins / 60), circMins % 60, 0, 0);
      return d;
    };

    Object.keys(presetTasks).forEach((category) => {
      const timedTasks = (presetTasks[category]?.tasks || []).filter(
        (t) => typeof t.startTime === 'string' && t.startTime.includes(':')
      );
      if (timedTasks.length === 0) return;
      let minStart = 2880;
      let maxEnd = 0;
      timedTasks.forEach((t) => {
        const [h, m] = (t.startTime || '00:00').split(':').map((v) => parseInt(v, 10));
        const startCirc = toCircadian((h || 0) * 60 + (m || 0));
        const endCirc = startCirc + (t.duration || 15);
        if (startCirc < minStart) minStart = startCirc;
        if (endCirc > maxEnd) maxEnd = endCirc;
      });
      if (minStart < 2880 && maxEnd > 0) {
        ranges[category] = { start: toCircadianDate(minStart), end: toCircadianDate(maxEnd) };
      }
    });
  }

  Object.keys(presetTasks).forEach((category) => {
    if (ranges[category]) return;
    const block = getCategoryTimeBlock(category);
    const startDate = new Date(referenceDate);
    startDate.setHours(Math.floor(block.start), Math.round((block.start % 1) * 60), 0, 0);
    const endDate = new Date(referenceDate);
    if (block.end >= 24) endDate.setHours(23, 59, 59, 999);
    else endDate.setHours(Math.floor(block.end), Math.round((block.end % 1) * 60), 0, 0);
    ranges[category] = { start: startDate, end: endDate };
  });

  const sortedCategories = Object.keys(ranges).sort(
    (a, b) =>
      (categoryConfig[a]?.order ?? 99) - (categoryConfig[b]?.order ?? 99) ||
      ranges[a].start.getTime() - ranges[b].start.getTime()
  );

  for (let i = 0; i < sortedCategories.length - 1; i++) {
    const curCat = sortedCategories[i];
    const nextCat = sortedCategories[i + 1];
    if (ranges[nextCat].start.getTime() < ranges[curCat].start.getTime()) {
      ranges[nextCat].start = new Date(ranges[curCat].end.getTime());
    }
    if (ranges[curCat].end.getTime() > ranges[nextCat].start.getTime()) {
      ranges[curCat].end = new Date(ranges[nextCat].start.getTime());
    }
  }
  return ranges;
};

export const computeActiveCategory = (
  presetTasks: Preset,
  categoryTimeRanges: { [category: string]: { start: Date; end: Date } },
  completedTaskNamesToday?: Set<string>,
  now: Date = new Date()
): string | null => {
  const categories = Object.keys(presetTasks).sort(
    (a, b) => (categoryConfig[a]?.order || 99) - (categoryConfig[b]?.order || 99)
  );
  if (categories.length === 0) return null;

  const hasIncomplete = (cat: string): boolean => {
    if (!completedTaskNamesToday || completedTaskNamesToday.size === 0) return true;
    const catTasks = presetTasks[cat]?.tasks || [];
    return catTasks.length > 0 && catTasks.some((t) => !completedTaskNamesToday.has(t.name.toLowerCase()));
  };

  const matches = categories.filter((cat) => {
    const r = categoryTimeRanges[cat];
    return r && now >= r.start && now <= r.end;
  });

  if (matches.length > 0) {
    matches.sort((a, b) => {
      const incDiff = (hasIncomplete(a) ? 0 : 1) - (hasIncomplete(b) ? 0 : 1);
      if (incDiff !== 0) return incDiff;
      const startDiff = (categoryTimeRanges[b]?.start.getTime() || 0) - (categoryTimeRanges[a]?.start.getTime() || 0);
      return startDiff || (categoryConfig[a]?.order || 99) - (categoryConfig[b]?.order || 99);
    });
    const best = matches[0];
    if (hasIncomplete(best)) return best;
    const nextIncomplete = categories.slice(categories.indexOf(best) + 1).find(hasIncomplete);
    return nextIncomplete || best;
  }

  const upcoming = categories.find((cat) => categoryTimeRanges[cat]?.start > now && hasIncomplete(cat));
  return upcoming || categories.find(hasIncomplete) || categories[0];
};

export const getAvailableCategories = () => Object.keys(categoryConfig);
export const getAvailableIcons = () => [
  'ListChecks', 'Bed', 'StretchHorizontal', 'Dumbbell', 'BrainCircuit', 'Mail', 'Users', 'Coffee',
  'Footprints', 'Wind', 'Droplets', 'BookOpen', 'Utensils', 'Target', 'Wrench', 'ShoppingBag',
  'Gamepad2', 'Eye', 'PenTool', 'Smartphone', 'Car', 'Tv', 'Apple', 'ShowerHead', 'Truck',
  'FileCode', 'PenSquare', 'Puzzle', 'Lightbulb', 'Presentation', 'BarChart', 'ShoppingCart',
  'Headphones', 'Power', 'Map', 'Wand2', 'Camera', 'Briefcase', 'Megaphone', 'Stethoscope',
  'Laptop', 'Code', 'FlaskConical', 'School', 'Network', 'GraduationCap', 'TrendingUp',
  'Package', 'ClipboardList',
];

export const applyMoversTemplate = (
  baseTasks: ReadonlyArray<RoutineItem>,
  template: 'morning_primer' | 'evening_restorer' = 'morning_primer'
): RoutineItem[] => {
  const filteredBase = baseTasks.filter((t) => {
    const n = t.name.toLowerCase();
    const cat = (t.category || '').toLowerCase();
    if (cat === 'evening wind-down' || cat === 'bedtime routine') return false;
    return (
      !n.includes('morning kickstart') &&
      !n.includes('morning primer') &&
      !n.includes('evening restorer') &&
      !n.includes('reading a book') &&
      !n.includes('journaling') &&
      !n.includes('meditation')
    );
  });

  if (template === 'evening_restorer') {
    return enrichTasks([
      ...R([
        ['Make Bed', 5, 'Bed', 'Morning Activation'],
        ['Morning Exercise & Physical Activation (E)', 20, 'Dumbbell', 'Morning Activation'],
        ['Morning Hydration & Shower', 15, 'ShowerHead', 'Morning Activation'],
        ['Set table & Energizing Breakfast', 25, 'Utensils', 'Morning Activation'],
      ]),
      ...filteredBase,
      ...commonEveningWindDown,
      ...R([
        ['Evening Unwind Meditation (M)', 10, 'BrainCircuit', 'Evening Restorer Block'],
        ['Deep Box Breathing & Oxygenation (O)', 3, 'Wind', 'Evening Restorer Block'],
        ["Tomorrow's Visualization & Intention Setting (V)", 10, 'Target', 'Evening Restorer Block'],
        ['Reading Positive & Uplifting Books (R)', 25, 'BookOpen', 'Evening Restorer Block'],
        ['Reflective Scribing & Gratitude Journal (S)', 15, 'PenSquare', 'Evening Restorer Block'],
        ['Hygiene & Bed Preparation for Sleep', 10, 'Bed', 'Bedtime Routine'],
      ]),
    ]);
  }

  return enrichTasks([
    ...R([
      ['Make Bed', 5, 'Bed', 'Morning Primer'],
      ['Morning Centering Meditation (M)', 10, 'BrainCircuit', 'Morning Primer'],
      ['Deep Breathing & Morning Hydration (O)', 3, 'Wind', 'Morning Primer'],
      ['Daily Visualization & Mental Rehearsal (V)', 10, 'Target', 'Morning Primer'],
      ['Energizing Exercise & Movement (E)', 15, 'Dumbbell', 'Morning Primer'],
      ['Shower & Fresh', 20, 'ShowerHead', 'Morning Primer'],
      ['Set table & Nutritious Breakfast', 25, 'Utensils', 'Morning Primer'],
    ]),
    ...filteredBase,
    ...commonEveningWindDown,
    ...R([
      ['Reading Positive & Mindset Expansion (R)', 25, 'BookOpen', "Day's End Recovery"],
      ['Scribing & Evening Reflection Journal (S)', 15, 'PenSquare', "Day's End Recovery"],
      ['Setting bed & room prep for night', 5, 'Bed', 'Bedtime Routine'],
    ]),
  ]);
};

export function formatTo12h(timeStr: string): string {
  if (!timeStr) return '';
  const [hStr, mStr] = timeStr.split(':');
  const h = parseInt(hStr, 10);
  if (isNaN(h)) return timeStr;
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12.toString().padStart(2, '0')}:${mStr || '00'} ${period}`;
}
