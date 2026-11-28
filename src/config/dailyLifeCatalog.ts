import type { LifestyleCategory } from '@/types';
import {
  computeWordAlignment,
  diceCoefficient,
  SHARED_TASK_STOP_WORDS,
} from '@/lib/textSimilarity';

export type DailyLifeDomainGroup =
  | 'Morning & Personal Care'
  | 'Hydration & Beverages'
  | 'Kitchen, Cooking & Meals'
  | 'Household Chores & Cleaning'
  | 'Home Maintenance & Gardening'
  | 'Work, Coding & Office'
  | 'Study, Research & Exams'
  | 'Finance, Admin & Errands'
  | 'Commute & Vehicle Care'
  | 'Fitness, Movement & Mobility'
  | 'Meditation, Breathwork & Rest'
  | 'Social, Family & Communication'
  | 'Hobbies, Creativity & Learning'
  | 'Evening Wind-Down & Sleep'
  | 'Timer & Agent Controls';

export type DailyLifeIntent =
  | 'TASK_CREATE'
  | 'TASK_LOG_QUICK'
  | 'TIMER_START'
  | 'TIMER_PAUSE'
  | 'TIMER_RESUME'
  | 'TIMER_STOP'
  | 'TIMER_EXTEND'
  | 'TIMER_SET_INTERVAL'
  | 'ROUTINE_CONTROL'
  | 'COOP_ACTION'
  | 'SENSOR_TOGGLE';

export interface DailyLifeTaskSpec {
  taskId: string;
  domainGroup: DailyLifeDomainGroup;
  taskTitle: string;
  utterances: string[];
  intent: DailyLifeIntent;
  actionType?: string;
  category: LifestyleCategory;
  durationMinutes: number;
  coinsAwarded: number;
  hudMinMatch: number;
  autoExecMinMatch: number;
  speechFeedback: string;
  icon: string;
  /** Optional per-utterance action overrides (used for multi-direction toggles like DL-154 & DL-155) */
  utteranceActionOverrides?: Record<
    string,
    {
      actionType: string;
      sensorType?: 'eye_tracking' | 'water_sounds' | 'ambient_noise' | 'breathing_chimes' | 'haptics';
      sensorState?: 'on' | 'off' | 'toggle' | 'calibrate';
    }
  >;
}

export const DAILY_LIFE_DOMAIN_GROUPS: DailyLifeDomainGroup[] = [
  'Morning & Personal Care',
  'Hydration & Beverages',
  'Kitchen, Cooking & Meals',
  'Household Chores & Cleaning',
  'Home Maintenance & Gardening',
  'Work, Coding & Office',
  'Study, Research & Exams',
  'Finance, Admin & Errands',
  'Commute & Vehicle Care',
  'Fitness, Movement & Mobility',
  'Meditation, Breathwork & Rest',
  'Social, Family & Communication',
  'Hobbies, Creativity & Learning',
  'Evening Wind-Down & Sleep',
  'Timer & Agent Controls',
];

export const DAILY_LIFE_TASK_DOMAIN_GROUPS: DailyLifeDomainGroup[] = DAILY_LIFE_DOMAIN_GROUPS.filter(
  (g) => g !== 'Timer & Agent Controls'
);

export const DAILY_LIFE_CATALOG: DailyLifeTaskSpec[] = [
  // 1. Morning & Personal Care (DL-001 to DL-015)
  {
    taskId: 'DL-001',
    domainGroup: 'Morning & Personal Care',
    taskTitle: 'Wake Up & Stretch',
    utterances: ['wake up stretch', 'morning stretch', 'just woke up', 'get out of bed stretch', 'bedside stretch'],
    intent: 'TASK_CREATE',
    category: 'Fitness',
    durationMinutes: 5,
    coinsAwarded: 40,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 5-minute Morning Stretch.',
    icon: 'StretchHorizontal',
  },
  {
    taskId: 'DL-002',
    domainGroup: 'Morning & Personal Care',
    taskTitle: 'Make Bed',
    utterances: ['make my bed', 'make bed', 'fix the bed', 'tidy the bed', 'fold blanket'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 3,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 3-minute Make Bed.',
    icon: 'Bed',
  },
  {
    taskId: 'DL-003',
    domainGroup: 'Morning & Personal Care',
    taskTitle: 'Bed Made (Quick Log)',
    utterances: ['bed made', 'made my bed', 'finished making bed', 'bed is done'],
    intent: 'TASK_LOG_QUICK',
    actionType: 'LOG_QUICK',
    category: 'Hygiene',
    durationMinutes: 0,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Bed logged. Plus 15 coins!',
    icon: 'Bed',
  },
  {
    taskId: 'DL-004',
    domainGroup: 'Morning & Personal Care',
    taskTitle: 'Brush Teeth',
    utterances: ['brush teeth', 'brush my teeth', 'brushing timer', 'oral care', 'clean teeth'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 2,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 2-minute Brush Teeth.',
    icon: 'Sparkles',
  },
  {
    taskId: 'DL-005',
    domainGroup: 'Morning & Personal Care',
    taskTitle: 'Floss & Mouthwash',
    utterances: ['floss teeth', 'flossing', 'mouthwash', 'tongue scraping', 'dental routine'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 2,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 2-minute Floss & Rinse.',
    icon: 'Sparkles',
  },
  {
    taskId: 'DL-006',
    domainGroup: 'Morning & Personal Care',
    taskTitle: 'Face Wash',
    utterances: ['wash my face', 'face wash', 'freshen up', 'cleanse face'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 3,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 3-minute Face Wash.',
    icon: 'Droplets',
  },
  {
    taskId: 'DL-007',
    domainGroup: 'Morning & Personal Care',
    taskTitle: 'Morning Skincare',
    utterances: ['morning skincare', 'skincare routine', 'apply sunscreen', 'moisturize face', 'skin care'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 5,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 5-minute Skincare.',
    icon: 'Sun',
  },
  {
    taskId: 'DL-008',
    domainGroup: 'Morning & Personal Care',
    taskTitle: 'Quick Shower',
    utterances: ['take a shower', 'quick shower', 'bath time', 'take a bath', 'going to shower', 'cold shower'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 10,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 10-minute Shower.',
    icon: 'ShowerHead',
  },
  {
    taskId: 'DL-009',
    domainGroup: 'Morning & Personal Care',
    taskTitle: 'Long Bath & Hair Wash',
    utterances: ['hair wash', 'wash my hair', 'shampoo and bath', 'long shower', 'relaxing bath'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 20,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 20-minute Hair Wash.',
    icon: 'ShowerHead',
  },
  {
    taskId: 'DL-010',
    domainGroup: 'Morning & Personal Care',
    taskTitle: 'Shave & Grooming',
    utterances: ['shave', 'trim beard', 'beard grooming', 'grooming time', 'fix my hair'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 10,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 10-minute Grooming.',
    icon: 'Scissors',
  },
  {
    taskId: 'DL-011',
    domainGroup: 'Morning & Personal Care',
    taskTitle: 'Get Dressed',
    utterances: ['get dressed', 'getting ready', 'pick outfit', 'dress up for work', 'change clothes'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 10,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 10-minute Get Dressed.',
    icon: 'Shirt',
  },
  {
    taskId: 'DL-012',
    domainGroup: 'Morning & Personal Care',
    taskTitle: 'Hair Care & Styling',
    utterances: ['style hair', 'blow dry hair', 'comb hair', 'hair oil massage', 'hair care'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 8,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 8-minute Hair Styling.',
    icon: 'Sparkles',
  },
  {
    taskId: 'DL-013',
    domainGroup: 'Morning & Personal Care',
    taskTitle: 'Trim Nails',
    utterances: ['cut nails', 'trim nails', 'nail care', 'manicure prep'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 5,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 5-minute Nail Care.',
    icon: 'Scissors',
  },
  {
    taskId: 'DL-014',
    domainGroup: 'Morning & Personal Care',
    taskTitle: 'Take Vitamins & Meds',
    utterances: ['took vitamins', 'take medicine', 'supplements done', 'log vitamins', 'morning pills done'],
    intent: 'TASK_LOG_QUICK',
    actionType: 'LOG_QUICK',
    category: 'Hygiene',
    durationMinutes: 0,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Vitamins logged. Stay healthy!',
    icon: 'Pill',
  },
  {
    taskId: 'DL-015',
    domainGroup: 'Morning & Personal Care',
    taskTitle: 'Weigh In',
    utterances: ['check weight', 'weigh myself', 'logged my weight', 'morning weigh in'],
    intent: 'TASK_LOG_QUICK',
    actionType: 'LOG_QUICK',
    category: 'Fitness',
    durationMinutes: 0,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Weigh-in logged!',
    icon: 'Scale',
  },

  // 2. Hydration & Beverages (DL-016 to DL-026)
  {
    taskId: 'DL-016',
    domainGroup: 'Hydration & Beverages',
    taskTitle: 'Drink Water',
    utterances: ['drink water', 'hydrate', 'water break', 'glass of water', 'drink some water'],
    intent: 'TASK_CREATE',
    category: 'Hydration',
    durationMinutes: 1,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 1-minute Hydration.',
    icon: 'Droplets',
  },
  {
    taskId: 'DL-017',
    domainGroup: 'Hydration & Beverages',
    taskTitle: 'Log Water (Quick)',
    utterances: ['log water', 'drank water', 'finished my water', 'had a glass of water', 'water done'],
    intent: 'TASK_LOG_QUICK',
    actionType: 'LOG_QUICK',
    category: 'Hydration',
    durationMinutes: 0,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Water logged. Plus 15 coins!',
    icon: 'Droplets',
  },
  {
    taskId: 'DL-018',
    domainGroup: 'Hydration & Beverages',
    taskTitle: 'Warm Lemon Water',
    utterances: ['warm water', 'lemon water', 'detox water', 'honey lemon water', 'morning warm water'],
    intent: 'TASK_CREATE',
    category: 'Hydration',
    durationMinutes: 3,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 3-minute Lemon Water.',
    icon: 'Droplets',
  },
  {
    taskId: 'DL-019',
    domainGroup: 'Hydration & Beverages',
    taskTitle: 'Coffee Making',
    utterances: ['make coffee', 'coffee making', 'brew coffee', 'pour over coffee', 'make espresso', 'cold coffee'],
    intent: 'TASK_CREATE',
    category: 'Hydration',
    durationMinutes: 6,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 6-minute Coffee Making.',
    icon: 'Coffee',
  },
  {
    taskId: 'DL-020',
    domainGroup: 'Hydration & Beverages',
    taskTitle: 'Coffee Break',
    utterances: ['coffee break', 'grab a coffee', 'drink coffee', 'caffeine break', 'have coffee'],
    intent: 'TASK_CREATE',
    category: 'Hydration',
    durationMinutes: 10,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 10-minute Coffee Break.',
    icon: 'Coffee',
  },
  {
    taskId: 'DL-021',
    domainGroup: 'Hydration & Beverages',
    taskTitle: 'Chai / Tea Making',
    utterances: ['make tea', 'make chai', 'boil chai', 'brew tea', 'masala chai', 'ginger tea'],
    intent: 'TASK_CREATE',
    category: 'Hydration',
    durationMinutes: 8,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 8-minute Tea Making.',
    icon: 'Coffee',
  },
  {
    taskId: 'DL-022',
    domainGroup: 'Hydration & Beverages',
    taskTitle: 'Afternoon Tea Break',
    utterances: ['afternoon tea', 'evening chai', 'tea break', 'chai break', 'have tea'],
    intent: 'TASK_CREATE',
    category: 'Hydration',
    durationMinutes: 15,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 15-minute Tea Break.',
    icon: 'Coffee',
  },
  {
    taskId: 'DL-023',
    domainGroup: 'Hydration & Beverages',
    taskTitle: 'Green Tea / Herbal Tea',
    utterances: ['green tea', 'steep herbal tea', 'chamomile tea', 'black tea', 'matcha prep'],
    intent: 'TASK_CREATE',
    category: 'Hydration',
    durationMinutes: 5,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 5-minute Herbal Tea.',
    icon: 'Leaf',
  },
  {
    taskId: 'DL-024',
    domainGroup: 'Hydration & Beverages',
    taskTitle: 'Protein Shake / Smoothie',
    utterances: ['make smoothie', 'protein shake', 'blend shake', 'banana shake', 'post workout shake'],
    intent: 'TASK_CREATE',
    category: 'Hydration',
    durationMinutes: 5,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 5-minute Smoothie Prep.',
    icon: 'Zap',
  },
  {
    taskId: 'DL-025',
    domainGroup: 'Hydration & Beverages',
    taskTitle: 'Refill Water Bottle',
    utterances: ['refill bottle', 'filled water bottle', 'refilled flask', 'water bottle full'],
    intent: 'TASK_LOG_QUICK',
    actionType: 'LOG_QUICK',
    category: 'Hydration',
    durationMinutes: 0,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Bottle refilled. Plus 15 coins!',
    icon: 'Droplets',
  },
  {
    taskId: 'DL-026',
    domainGroup: 'Hydration & Beverages',
    taskTitle: 'Electrolytes / ORS',
    utterances: ['drink electrolytes', 'coconut water', 'buttermilk', 'nimbu pani', 'hydration drink'],
    intent: 'TASK_CREATE',
    category: 'Hydration',
    durationMinutes: 2,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 2-minute Electrolytes.',
    icon: 'Droplets',
  },

  // 3. Kitchen, Cooking & Meals (DL-027 to DL-040)
  {
    taskId: 'DL-027',
    domainGroup: 'Kitchen, Cooking & Meals',
    taskTitle: 'Breakfast Prep',
    utterances: ['cook breakfast', 'make breakfast', 'make poha', 'make oats', 'make toast', 'breakfast cooking'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 15,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 15-minute Breakfast Prep.',
    icon: 'CookingPot',
  },
  {
    taskId: 'DL-028',
    domainGroup: 'Kitchen, Cooking & Meals',
    taskTitle: 'Eat Breakfast',
    utterances: ['breakfast', 'eat breakfast', 'having breakfast', 'morning meal', 'breakfast time'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 15,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 15-minute Breakfast.',
    icon: 'Utensils',
  },
  {
    taskId: 'DL-029',
    domainGroup: 'Kitchen, Cooking & Meals',
    taskTitle: 'Mid-Morning Fruit',
    utterances: ['eat fruit', 'fruit break', 'cut fruits', 'morning snack', 'eat apple'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 10,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 10-minute Fruit Break.',
    icon: 'Apple',
  },
  {
    taskId: 'DL-030',
    domainGroup: 'Kitchen, Cooking & Meals',
    taskTitle: 'Lunch Prep & Cooking',
    utterances: ['cook lunch', 'make lunch', 'prepare lunch', 'chop vegetables', 'lunch cooking'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 30,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 30-minute Lunch Prep.',
    icon: 'CookingPot',
  },
  {
    taskId: 'DL-031',
    domainGroup: 'Kitchen, Cooking & Meals',
    taskTitle: 'Lunch Break',
    utterances: ['lunch', 'lunch break', 'eat lunch', 'having lunch', 'midday meal', 'lunch time'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 30,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 30-minute Lunch Break.',
    icon: 'Utensils',
  },
  {
    taskId: 'DL-032',
    domainGroup: 'Kitchen, Cooking & Meals',
    taskTitle: 'Evening Snack',
    utterances: ['evening snack', 'snack break', 'quick bite', 'eat nuts', 'have a snack'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 10,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 10-minute Snack Break.',
    icon: 'Apple',
  },
  {
    taskId: 'DL-033',
    domainGroup: 'Kitchen, Cooking & Meals',
    taskTitle: 'Dinner Cooking',
    utterances: ['cook dinner', 'make dinner', 'prepare dinner', 'dinner prep', 'cooking food'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 35,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 35-minute Dinner Cooking.',
    icon: 'CookingPot',
  },
  {
    taskId: 'DL-034',
    domainGroup: 'Kitchen, Cooking & Meals',
    taskTitle: 'Eat Dinner',
    utterances: ['dinner', 'eat dinner', 'having dinner', 'dinner time', 'supper'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 25,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 25-minute Dinner.',
    icon: 'Utensils',
  },
  {
    taskId: 'DL-035',
    domainGroup: 'Kitchen, Cooking & Meals',
    taskTitle: 'Weekly Meal Prep',
    utterances: ['meal prep', 'prep meals for week', 'batch cooking', 'marinate food', 'prep ingredients'],
    intent: 'TASK_CREATE',
    category: 'Productivity',
    durationMinutes: 45,
    coinsAwarded: 50,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 45-minute Meal Prep.',
    icon: 'CookingPot',
  },
  {
    taskId: 'DL-036',
    domainGroup: 'Kitchen, Cooking & Meals',
    taskTitle: 'Pack Tiffin / Lunchbox',
    utterances: ['pack lunch', 'pack tiffin', 'prepare lunchbox', 'pack snacks for office'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 10,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 10-minute Pack Lunchbox.',
    icon: 'Package',
  },
  {
    taskId: 'DL-037',
    domainGroup: 'Kitchen, Cooking & Meals',
    taskTitle: 'Boiling / Simmering Timer',
    utterances: ['boil pasta', 'boil rice', 'pressure cooker timer', 'simmer curry', 'boil milk', 'boil water'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 12,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 12-minute Cooking Timer.',
    icon: 'AlarmClock',
  },
  {
    taskId: 'DL-038',
    domainGroup: 'Kitchen, Cooking & Meals',
    taskTitle: 'Baking / Oven Timer',
    utterances: ['baking timer', 'oven timer', 'air fryer timer', 'bake cake', 'roast veggies'],
    intent: 'TASK_CREATE',
    category: 'Creativity',
    durationMinutes: 25,
    coinsAwarded: 30,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 25-minute Baking Timer.',
    icon: 'Flame',
  },
  {
    taskId: 'DL-039',
    domainGroup: 'Kitchen, Cooking & Meals',
    taskTitle: 'Clean Kitchen Counter',
    utterances: ['wipe kitchen counter', 'clean stove', 'kitchen cleanup', 'tidy kitchen'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 10,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 10-minute Kitchen Wipe.',
    icon: 'Sparkles',
  },
  {
    taskId: 'DL-040',
    domainGroup: 'Kitchen, Cooking & Meals',
    taskTitle: 'Unpack Groceries',
    utterances: ['put away groceries', 'unpack groceries', 'organize fridge', 'stock pantry'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 10,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 10-minute Unpack Groceries.',
    icon: 'ShoppingBag',
  },

  // 4. Household Chores & Cleaning (DL-041 to DL-055)
  {
    taskId: 'DL-041',
    domainGroup: 'Household Chores & Cleaning',
    taskTitle: 'Wash Dishes',
    utterances: ['wash dishes', 'do the dishes', 'clean utensils', 'clear the sink', 'load dishwasher'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 15,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 15-minute Wash Dishes.',
    icon: 'Droplets',
  },
  {
    taskId: 'DL-042',
    domainGroup: 'Household Chores & Cleaning',
    taskTitle: 'Unload Dishwasher',
    utterances: ['unload dishwasher', 'put dishes away', 'dry utensils', 'empty dish rack'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 8,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 8-minute Unload Dishes.',
    icon: 'Utensils',
  },
  {
    taskId: 'DL-043',
    domainGroup: 'Household Chores & Cleaning',
    taskTitle: 'Desk Reset',
    utterances: ['clean desk', 'desk reset', 'tidy workspace', 'clear my table', 'organize desk', 'cable management'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 5,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 5-minute Desk Reset.',
    icon: 'Laptop',
  },
  {
    taskId: 'DL-044',
    domainGroup: 'Household Chores & Cleaning',
    taskTitle: 'Room Tidy Up',
    utterances: ['clean my room', 'tidy room', 'declutter bedroom', 'pick up clothes', 'quick room cleanup'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 10,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 10-minute Room Tidy.',
    icon: 'Bed',
  },
  {
    taskId: 'DL-045',
    domainGroup: 'Household Chores & Cleaning',
    taskTitle: 'Sweep & Mop Floor',
    utterances: ['sweep floor', 'mop floor', 'vacuum room', 'vacuuming', 'clean the floor'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 20,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 20-minute Floor Clean.',
    icon: 'Sparkles',
  },
  {
    taskId: 'DL-046',
    domainGroup: 'Household Chores & Cleaning',
    taskTitle: 'Dusting Furniture',
    utterances: ['dust furniture', 'wipe shelves', 'clean monitors', 'dusting room', 'clean keyboard'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 10,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 10-minute Dusting.',
    icon: 'Sparkles',
  },
  {
    taskId: 'DL-047',
    domainGroup: 'Household Chores & Cleaning',
    taskTitle: 'Start Laundry Load',
    utterances: ['do laundry', 'wash clothes', 'start washing machine', 'sort laundry', 'load washer'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 10,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 10-minute Laundry Prep.',
    icon: 'WashingMachine',
  },
  {
    taskId: 'DL-048',
    domainGroup: 'Household Chores & Cleaning',
    taskTitle: 'Hang / Dry Laundry',
    utterances: ['hang clothes', 'dry laundry', 'put clothes in dryer', 'take clothes off line'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 10,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 10-minute Hang Clothes.',
    icon: 'Shirt',
  },
  {
    taskId: 'DL-049',
    domainGroup: 'Household Chores & Cleaning',
    taskTitle: 'Fold & Put Away Clothes',
    utterances: ['fold clothes', 'fold laundry', 'organize wardrobe', 'arrange closet', 'put clothes away'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 15,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 15-minute Fold Clothes.',
    icon: 'Shirt',
  },
  {
    taskId: 'DL-050',
    domainGroup: 'Household Chores & Cleaning',
    taskTitle: 'Iron Clothes',
    utterances: ['iron clothes', 'press shirt', 'steam outfit', 'ironing'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 15,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 15-minute Ironing.',
    icon: 'Shirt',
  },
  {
    taskId: 'DL-051',
    domainGroup: 'Household Chores & Cleaning',
    taskTitle: 'Change Bed Sheets',
    utterances: ['change bedsheets', 'fresh sheets', 'change pillow covers', 'wash bedding'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 10,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 10-minute Change Sheets.',
    icon: 'Bed',
  },
  {
    taskId: 'DL-052',
    domainGroup: 'Household Chores & Cleaning',
    taskTitle: 'Bathroom Cleanup',
    utterances: ['clean bathroom', 'clean sink', 'wipe mirror', 'washroom cleanup'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 15,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 15-minute Bathroom Clean.',
    icon: 'ShowerHead',
  },
  {
    taskId: 'DL-053',
    domainGroup: 'Household Chores & Cleaning',
    taskTitle: 'Take Out Trash',
    utterances: ['take out trash', 'emptied dustbin', 'throw garbage', 'trash done', 'change bin bag'],
    intent: 'TASK_LOG_QUICK',
    actionType: 'LOG_QUICK',
    category: 'Hygiene',
    durationMinutes: 0,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Trash logged. Plus 15 coins!',
    icon: 'Trash2',
  },
  {
    taskId: 'DL-054',
    domainGroup: 'Household Chores & Cleaning',
    taskTitle: 'Declutter Drawer / Shelf',
    utterances: ['declutter drawer', 'organize shelf', 'clear clutter', 'sort junk drawer'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 15,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 15-minute Declutter.',
    icon: 'Layers',
  },
  {
    taskId: 'DL-055',
    domainGroup: 'Household Chores & Cleaning',
    taskTitle: 'Sanitize Phone & Gadgets',
    utterances: ['clean phone', 'wipe laptop', 'clean glasses', 'clean headphones'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 5,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 5-minute Gadget Clean.',
    icon: 'Smartphone',
  },

  // 5. Home Maintenance & Gardening (DL-056 to DL-062)
  {
    taskId: 'DL-056',
    domainGroup: 'Home Maintenance & Gardening',
    taskTitle: 'Water Plants',
    utterances: ['water plants', 'water the plants', 'garden care', 'mist indoor plants', 'rooftop garden check'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 10,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 10-minute Plant Care.',
    icon: 'Sprout',
  },
  {
    taskId: 'DL-057',
    domainGroup: 'Home Maintenance & Gardening',
    taskTitle: 'Pruning & Soil Check',
    utterances: ['prune plants', 'repot plant', 'check soil moisture', 'fertilize plants', 'tend garden'],
    intent: 'TASK_CREATE',
    category: 'Creativity',
    durationMinutes: 15,
    coinsAwarded: 30,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 15-minute Gardening.',
    icon: 'Leaf',
  },
  {
    taskId: 'DL-058',
    domainGroup: 'Home Maintenance & Gardening',
    taskTitle: 'Feed Pet',
    utterances: ['feed my pet', 'give pet food', 'pet feeding', 'fresh water for pet', 'feed veggies to pet'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 5,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 5-minute Pet Feeding.',
    icon: 'PawPrint',
  },
  {
    taskId: 'DL-059',
    domainGroup: 'Home Maintenance & Gardening',
    taskTitle: 'Pet Play & Bonding',
    utterances: ['play with pet', 'pet bonding', 'cuddle pet', 'walk the dog', 'pet playtime'],
    intent: 'TASK_CREATE',
    category: 'Creativity',
    durationMinutes: 15,
    coinsAwarded: 30,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 15-minute Pet Time.',
    icon: 'PawPrint',
  },
  {
    taskId: 'DL-060',
    domainGroup: 'Home Maintenance & Gardening',
    taskTitle: 'Clean Pet Habitat',
    utterances: ['clean pet cage', 'change pet bedding', 'clean litter box', 'pet habitat cleanup'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 15,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 15-minute Pet Cleanup.',
    icon: 'PawPrint',
  },
  {
    taskId: 'DL-061',
    domainGroup: 'Home Maintenance & Gardening',
    taskTitle: 'Home Repair / DIY Fix',
    utterances: ['fix something at home', 'home repair', 'diy fix', 'tighten screws', 'change light bulb', 'tool work'],
    intent: 'TASK_CREATE',
    category: 'Productivity',
    durationMinutes: 30,
    coinsAwarded: 50,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 30-minute DIY Fix.',
    icon: 'Hammer',
  },
  {
    taskId: 'DL-062',
    domainGroup: 'Home Maintenance & Gardening',
    taskTitle: 'Check Smart Home / Devices',
    utterances: ['check home devices', 'charge batteries', 'check wifi router', 'smart home check'],
    intent: 'TASK_CREATE',
    category: 'Productivity',
    durationMinutes: 10,
    coinsAwarded: 50,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 10-minute Device Check.',
    icon: 'Power',
  },

  // 6. Work, Coding & Office (DL-063 to DL-078)
  {
    taskId: 'DL-063',
    domainGroup: 'Work, Coding & Office',
    taskTitle: 'Daily Planning & Priorities',
    utterances: ['plan my day', 'daily planning', 'set top 3 priorities', "review today's schedule", 'morning planning'],
    intent: 'TASK_CREATE',
    category: 'Productivity',
    durationMinutes: 10,
    coinsAwarded: 50,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 10-minute Daily Plan.',
    icon: 'Target',
  },
  {
    taskId: 'DL-064',
    domainGroup: 'Work, Coding & Office',
    taskTitle: 'Inbox & Email Triage',
    utterances: ['check emails', 'clear inbox', 'reply to emails', 'email sprint', 'inbox zero'],
    intent: 'TASK_CREATE',
    category: 'Productivity',
    durationMinutes: 15,
    coinsAwarded: 50,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 15-minute Email Triage.',
    icon: 'Mail',
  },
  {
    taskId: 'DL-065',
    domainGroup: 'Work, Coding & Office',
    taskTitle: 'Slack / Messages Catch-Up',
    utterances: ['check slack', 'reply to messages', 'whatsapp work messages', 'team chat catchup'],
    intent: 'TASK_CREATE',
    category: 'Productivity',
    durationMinutes: 10,
    coinsAwarded: 50,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 10-minute Messages.',
    icon: 'Users',
  },
  {
    taskId: 'DL-066',
    domainGroup: 'Work, Coding & Office',
    taskTitle: 'Pomodoro Focus Sprint',
    utterances: ['start pomodoro', 'pomodoro', '25 minute focus', 'focus sprint', 'quick work block'],
    intent: 'TASK_CREATE',
    category: 'Productivity',
    durationMinutes: 25,
    coinsAwarded: 50,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 25-minute Pomodoro.',
    icon: 'Clock',
  },
  {
    taskId: 'DL-067',
    domainGroup: 'Work, Coding & Office',
    taskTitle: 'Deep Work Session',
    utterances: ['deep work', 'start deep work', 'focus block', 'uninterrupted work', 'heavy focus'],
    intent: 'TASK_CREATE',
    category: 'Productivity',
    durationMinutes: 45,
    coinsAwarded: 50,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 45-minute Deep Work.',
    icon: 'Flame',
  },
  {
    taskId: 'DL-068',
    domainGroup: 'Work, Coding & Office',
    taskTitle: 'Extended Flow Block',
    utterances: ['one hour focus', '60 minute sprint', 'flow state', 'hour of deep work', 'long focus block'],
    intent: 'TASK_CREATE',
    category: 'Productivity',
    durationMinutes: 60,
    coinsAwarded: 50,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 60-minute Flow Block.',
    icon: 'Zap',
  },
  {
    taskId: 'DL-069',
    domainGroup: 'Work, Coding & Office',
    taskTitle: 'Coding & Development',
    utterances: ['coding session', 'write code', 'software development', 'build feature', 'programming block'],
    intent: 'TASK_CREATE',
    category: 'Productivity',
    durationMinutes: 45,
    coinsAwarded: 50,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 45-minute Coding Sprint.',
    icon: 'Code',
  },
  {
    taskId: 'DL-070',
    domainGroup: 'Work, Coding & Office',
    taskTitle: 'Debugging & Bug Fixing',
    utterances: ['debug code', 'fix bugs', 'troubleshooting', 'solve error', 'code review'],
    intent: 'TASK_CREATE',
    category: 'Productivity',
    durationMinutes: 30,
    coinsAwarded: 50,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 30-minute Debugging.',
    icon: 'Bug',
  },
  {
    taskId: 'DL-071',
    domainGroup: 'Work, Coding & Office',
    taskTitle: 'System Design & Architecture',
    utterances: ['system design', 'plan architecture', 'whiteboard session', 'design database', 'flow diagram'],
    intent: 'TASK_CREATE',
    category: 'Productivity',
    durationMinutes: 40,
    coinsAwarded: 50,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 40-minute Architecture.',
    icon: 'Network',
  },
  {
    taskId: 'DL-072',
    domainGroup: 'Work, Coding & Office',
    taskTitle: 'Documentation & Writing',
    utterances: ['write docs', 'documentation', 'draft proposal', 'write report', 'update readme'],
    intent: 'TASK_CREATE',
    category: 'Productivity',
    durationMinutes: 25,
    coinsAwarded: 50,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 25-minute Writing.',
    icon: 'FileCode',
  },
  {
    taskId: 'DL-073',
    domainGroup: 'Work, Coding & Office',
    taskTitle: 'Meeting Preparation',
    utterances: ['prep for meeting', 'prepare slides', 'review agenda', 'before client call'],
    intent: 'TASK_CREATE',
    category: 'Productivity',
    durationMinutes: 10,
    coinsAwarded: 50,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 10-minute Meeting Prep.',
    icon: 'Presentation',
  },
  {
    taskId: 'DL-074',
    domainGroup: 'Work, Coding & Office',
    taskTitle: 'Standup / Sync Call',
    utterances: ['daily standup', 'team sync', 'quick call', 'huddle', 'client check in'],
    intent: 'TASK_CREATE',
    category: 'Productivity',
    durationMinutes: 15,
    coinsAwarded: 50,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 15-minute Standup.',
    icon: 'Users',
  },
  {
    taskId: 'DL-075',
    domainGroup: 'Work, Coding & Office',
    taskTitle: 'Client Presentation / Pitch',
    utterances: ['client meeting', 'pitch call', 'demo session', 'zoom meeting', 'consultation call'],
    intent: 'TASK_CREATE',
    category: 'Productivity',
    durationMinutes: 30,
    coinsAwarded: 50,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 30-minute Presentation.',
    icon: 'Presentation',
  },
  {
    taskId: 'DL-076',
    domainGroup: 'Work, Coding & Office',
    taskTitle: 'Client Outreach & Follow-Up',
    utterances: ['follow up with clients', 'send leads', 'cold outreach', 'linkedin outreach', 'networking'],
    intent: 'TASK_CREATE',
    category: 'Productivity',
    durationMinutes: 20,
    coinsAwarded: 50,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 20-minute Outreach.',
    icon: 'Briefcase',
  },
  {
    taskId: 'DL-077',
    domainGroup: 'Work, Coding & Office',
    taskTitle: 'File & Desktop Cleanup',
    utterances: ['clean downloads folder', 'organize files', 'backup laptop', 'clear browser tabs', 'digital cleanup'],
    intent: 'TASK_CREATE',
    category: 'Productivity',
    durationMinutes: 10,
    coinsAwarded: 50,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 10-minute File Cleanup.',
    icon: 'FolderSync',
  },
  {
    taskId: 'DL-078',
    domainGroup: 'Work, Coding & Office',
    taskTitle: 'End-of-Day Shutdown',
    utterances: ['work shutdown', 'wrap up work', 'close tasks for today', "plan tomorrow's work", 'end of day review'],
    intent: 'TASK_CREATE',
    category: 'Productivity',
    durationMinutes: 10,
    coinsAwarded: 50,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 10-minute Work Shutdown.',
    icon: 'Sunset',
  },

  // 7. Study, Research & Exams (DL-079 to DL-086)
  {
    taskId: 'DL-079',
    domainGroup: 'Study, Research & Exams',
    taskTitle: 'Focused Study Block',
    utterances: ['study session', 'start studying', 'study time', 'hit the books', 'college study'],
    intent: 'TASK_CREATE',
    category: 'Productivity',
    durationMinutes: 40,
    coinsAwarded: 50,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 40-minute Study Block.',
    icon: 'GraduationCap',
  },
  {
    taskId: 'DL-080',
    domainGroup: 'Study, Research & Exams',
    taskTitle: 'Exam Revision Sprint',
    utterances: ['exam prep', 'revise notes', 'revision session', 'study for test', 'review chapters'],
    intent: 'TASK_CREATE',
    category: 'Productivity',
    durationMinutes: 30,
    coinsAwarded: 50,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 30-minute Revision.',
    icon: 'BookOpen',
  },
  {
    taskId: 'DL-081',
    domainGroup: 'Study, Research & Exams',
    taskTitle: 'Flashcards & Active Recall',
    utterances: ['flashcards', 'anki session', 'active recall', 'memorize formulas', 'quiz myself'],
    intent: 'TASK_CREATE',
    category: 'Productivity',
    durationMinutes: 15,
    coinsAwarded: 50,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 15-minute Active Recall.',
    icon: 'BrainCircuit',
  },
  {
    taskId: 'DL-082',
    domainGroup: 'Study, Research & Exams',
    taskTitle: 'Practice Problems / Mock Test',
    utterances: ['solve problems', 'mock test', 'practice questions', 'dsa practice', 'leetcode sprint'],
    intent: 'TASK_CREATE',
    category: 'Productivity',
    durationMinutes: 45,
    coinsAwarded: 50,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 45-minute Practice Test.',
    icon: 'ClipboardList',
  },
  {
    taskId: 'DL-083',
    domainGroup: 'Study, Research & Exams',
    taskTitle: 'Deep Research & Papers',
    utterances: ['research block', 'read research paper', 'literature review', 'deep research', 'topic research'],
    intent: 'TASK_CREATE',
    category: 'Productivity',
    durationMinutes: 35,
    coinsAwarded: 50,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 35-minute Research.',
    icon: 'FlaskConical',
  },
  {
    taskId: 'DL-084',
    domainGroup: 'Study, Research & Exams',
    taskTitle: 'Online Course / Lecture',
    utterances: ['watch lecture', 'online course', 'video tutorial', 'take course notes', 'upskilling'],
    intent: 'TASK_CREATE',
    category: 'Productivity',
    durationMinutes: 30,
    coinsAwarded: 50,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 30-minute Lecture.',
    icon: 'School',
  },
  {
    taskId: 'DL-085',
    domainGroup: 'Study, Research & Exams',
    taskTitle: 'Assignment & Homework',
    utterances: ['do assignment', 'homework time', 'finish lab report', 'project submission'],
    intent: 'TASK_CREATE',
    category: 'Productivity',
    durationMinutes: 40,
    coinsAwarded: 50,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 40-minute Assignment.',
    icon: 'ListChecks',
  },
  {
    taskId: 'DL-086',
    domainGroup: 'Study, Research & Exams',
    taskTitle: 'Note Summarization',
    utterances: ['summarize notes', 'make mind map', 'clean up notes', 'organize study notes'],
    intent: 'TASK_CREATE',
    category: 'Creativity',
    durationMinutes: 15,
    coinsAwarded: 30,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 15-minute Note Summary.',
    icon: 'PenSquare',
  },

  // 8. Finance, Admin & Errands (DL-087 to DL-093)
  {
    taskId: 'DL-087',
    domainGroup: 'Finance, Admin & Errands',
    taskTitle: 'Expense & Budget Check',
    utterances: ['check expenses', 'log spending', 'budget review', 'check bank balance', 'finance check'],
    intent: 'TASK_CREATE',
    category: 'Productivity',
    durationMinutes: 10,
    coinsAwarded: 50,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 10-minute Budget Check.',
    icon: 'Wallet',
  },
  {
    taskId: 'DL-088',
    domainGroup: 'Finance, Admin & Errands',
    taskTitle: 'Pay Bills & Invoices',
    utterances: ['pay bills', 'pay electricity bill', 'send invoice', 'clear dues', 'credit card payment'],
    intent: 'TASK_CREATE',
    category: 'Productivity',
    durationMinutes: 10,
    coinsAwarded: 50,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 10-minute Bill Pay.',
    icon: 'Receipt',
  },
  {
    taskId: 'DL-089',
    domainGroup: 'Finance, Admin & Errands',
    taskTitle: 'Grocery List & Ordering',
    utterances: ['order groceries', 'make grocery list', 'restock kitchen', 'buy vegetables', 'online grocery'],
    intent: 'TASK_CREATE',
    category: 'Productivity',
    durationMinutes: 10,
    coinsAwarded: 50,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 10-minute Grocery Order.',
    icon: 'ShoppingCart',
  },
  {
    taskId: 'DL-090',
    domainGroup: 'Finance, Admin & Errands',
    taskTitle: 'Book Travel / Tickets',
    utterances: ['book tickets', 'plan trip', 'book train', 'book flight', 'check travel itinerary'],
    intent: 'TASK_CREATE',
    category: 'Productivity',
    durationMinutes: 15,
    coinsAwarded: 50,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 15-minute Travel Booking.',
    icon: 'Plane',
  },
  {
    taskId: 'DL-091',
    domainGroup: 'Finance, Admin & Errands',
    taskTitle: 'Appointments & Paperwork',
    utterances: ['book doctor appointment', 'fill forms', 'renew insurance', 'paperwork', 'life admin'],
    intent: 'TASK_CREATE',
    category: 'Productivity',
    durationMinutes: 15,
    coinsAwarded: 50,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 15-minute Admin.',
    icon: 'ClipboardList',
  },
  {
    taskId: 'DL-092',
    domainGroup: 'Finance, Admin & Errands',
    taskTitle: 'Quick Errand Run',
    utterances: ['run errands', 'go to market', 'pick up parcel', 'visit bank', 'pharmacy run'],
    intent: 'TASK_CREATE',
    category: 'Productivity',
    durationMinutes: 25,
    coinsAwarded: 50,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 25-minute Errand Run.',
    icon: 'ShoppingBag',
  },
  {
    taskId: 'DL-093',
    domainGroup: 'Finance, Admin & Errands',
    taskTitle: 'Package & Delivery Check',
    utterances: ['received parcel', 'collected delivery', 'dropped off package', 'errand done'],
    intent: 'TASK_LOG_QUICK',
    actionType: 'LOG_QUICK',
    category: 'Productivity',
    durationMinutes: 0,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Delivery task logged!',
    icon: 'Package',
  },

  // 9. Commute & Vehicle Care (DL-094 to DL-098)
  {
    taskId: 'DL-094',
    domainGroup: 'Commute & Vehicle Care',
    taskTitle: 'Pack Bag & Essentials',
    utterances: ['pack my bag', 'pack laptop bag', 'check wallet and keys', 'prep backpack', 'pack for travel'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 5,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 5-minute Pack Bag.',
    icon: 'Briefcase',
  },
  {
    taskId: 'DL-095',
    domainGroup: 'Commute & Vehicle Care',
    taskTitle: 'Morning Commute',
    utterances: ['commute to office', 'drive to college', 'heading to work', 'bus commute', 'on the way'],
    intent: 'TASK_CREATE',
    category: 'Productivity',
    durationMinutes: 30,
    coinsAwarded: 50,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 30-minute Commute.',
    icon: 'Car',
  },
  {
    taskId: 'DL-096',
    domainGroup: 'Commute & Vehicle Care',
    taskTitle: 'Podcast / Audiobook Commute',
    utterances: ['listen to podcast', 'audiobook time', 'commute podcast', 'audio learning'],
    intent: 'TASK_CREATE',
    category: 'Creativity',
    durationMinutes: 25,
    coinsAwarded: 30,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 25-minute Audio Learn.',
    icon: 'Headphones',
  },
  {
    taskId: 'DL-097',
    domainGroup: 'Commute & Vehicle Care',
    taskTitle: 'Car / Bike Quick Wash',
    utterances: ['wash car', 'clean bike', 'wipe dashboard', 'vehicle detailing', 'clean windshield'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 20,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 20-minute Vehicle Wash.',
    icon: 'Car',
  },
  {
    taskId: 'DL-098',
    domainGroup: 'Commute & Vehicle Care',
    taskTitle: 'Vehicle Check & Fuel',
    utterances: ['check tire pressure', 'refuel car', 'check oil level', 'bike maintenance', 'garage check'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 15,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 15-minute Vehicle Check.',
    icon: 'Wrench',
  },

  // 10. Fitness, Movement & Mobility (DL-099 to DL-111)
  {
    taskId: 'DL-099',
    domainGroup: 'Fitness, Movement & Mobility',
    taskTitle: 'Warm-Up & Joint Mobility',
    utterances: ['warm up', 'joint mobility', 'pre workout stretch', 'loosen up'],
    intent: 'TASK_CREATE',
    category: 'Fitness',
    durationMinutes: 8,
    coinsAwarded: 40,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 8-minute Warm-Up.',
    icon: 'Activity',
  },
  {
    taskId: 'DL-100',
    domainGroup: 'Fitness, Movement & Mobility',
    taskTitle: 'Desk Stretch & Neck Relief',
    utterances: ['desk stretch', 'neck stretch', 'shoulder stretch', 'back stretch', 'stretch my body'],
    intent: 'TASK_CREATE',
    category: 'Fitness',
    durationMinutes: 5,
    coinsAwarded: 40,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 5-minute Desk Stretch.',
    icon: 'StretchHorizontal',
  },
  {
    taskId: 'DL-101',
    domainGroup: 'Fitness, Movement & Mobility',
    taskTitle: 'Strength / Gym Workout',
    utterances: ['gym workout', 'lift weights', 'strength training', 'hit the gym', 'weight training'],
    intent: 'TASK_CREATE',
    category: 'Fitness',
    durationMinutes: 45,
    coinsAwarded: 40,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 45-minute Gym Workout.',
    icon: 'Dumbbell',
  },
  {
    taskId: 'DL-102',
    domainGroup: 'Fitness, Movement & Mobility',
    taskTitle: 'Home Bodyweight Workout',
    utterances: ['start workout', 'home workout', 'exercise for 20 minutes', 'hiit workout', 'bodyweight circuit'],
    intent: 'TASK_CREATE',
    category: 'Fitness',
    durationMinutes: 20,
    coinsAwarded: 40,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 20-minute Workout.',
    icon: 'Dumbbell',
  },
  {
    taskId: 'DL-103',
    domainGroup: 'Fitness, Movement & Mobility',
    taskTitle: 'Quick Pushups / Squats',
    utterances: ['did pushups', 'finished squats', 'quick stretch done', 'plank done', 'pullups done'],
    intent: 'TASK_LOG_QUICK',
    actionType: 'LOG_QUICK',
    category: 'Fitness',
    durationMinutes: 0,
    coinsAwarded: 40,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Fitness logged. Plus 40 coins!',
    icon: 'Dumbbell',
  },
  {
    taskId: 'DL-104',
    domainGroup: 'Fitness, Movement & Mobility',
    taskTitle: 'Yoga Flow',
    utterances: ['start yoga', 'morning yoga', 'surya namaskar', 'yoga session', 'flexibility flow'],
    intent: 'TASK_CREATE',
    category: 'Fitness',
    durationMinutes: 20,
    coinsAwarded: 40,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 20-minute Yoga Flow.',
    icon: 'Activity',
  },
  {
    taskId: 'DL-105',
    domainGroup: 'Fitness, Movement & Mobility',
    taskTitle: 'Morning / Evening Walk',
    utterances: ['go for a walk', 'morning walk', 'evening walk', 'brisk walk', 'step count walk'],
    intent: 'TASK_CREATE',
    category: 'Fitness',
    durationMinutes: 20,
    coinsAwarded: 40,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 20-minute Walk.',
    icon: 'Footprints',
  },
  {
    taskId: 'DL-106',
    domainGroup: 'Fitness, Movement & Mobility',
    taskTitle: 'Post-Meal Walk',
    utterances: ['walk after lunch', 'walk after dinner', 'digestion walk', 'short 10 minute walk'],
    intent: 'TASK_CREATE',
    category: 'Fitness',
    durationMinutes: 10,
    coinsAwarded: 40,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 10-minute Post-Meal Walk.',
    icon: 'Footprints',
  },
  {
    taskId: 'DL-107',
    domainGroup: 'Fitness, Movement & Mobility',
    taskTitle: 'Jogging / Running',
    utterances: ['go for a run', 'jogging', 'morning run', 'cardio run', 'treadmill run'],
    intent: 'TASK_CREATE',
    category: 'Fitness',
    durationMinutes: 25,
    coinsAwarded: 40,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 25-minute Run.',
    icon: 'Footprints',
  },
  {
    taskId: 'DL-108',
    domainGroup: 'Fitness, Movement & Mobility',
    taskTitle: 'Cycling / Ride',
    utterances: ['go cycling', 'bike ride', 'stationary bike', 'cardio ride'],
    intent: 'TASK_CREATE',
    category: 'Fitness',
    durationMinutes: 30,
    coinsAwarded: 40,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 30-minute Cycling.',
    icon: 'Activity',
  },
  {
    taskId: 'DL-109',
    domainGroup: 'Fitness, Movement & Mobility',
    taskTitle: 'Cool-Down Stretch',
    utterances: ['cool down', 'post workout stretch', 'foam rolling', 'recovery stretch'],
    intent: 'TASK_CREATE',
    category: 'Fitness',
    durationMinutes: 8,
    coinsAwarded: 40,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 8-minute Cool-Down.',
    icon: 'StretchHorizontal',
  },
  {
    taskId: 'DL-110',
    domainGroup: 'Fitness, Movement & Mobility',
    taskTitle: 'Posture & Ergonomic Reset',
    utterances: ['posture check', 'sit straight', 'fix my posture', 'ergonomic reset', 'standing desk mode'],
    intent: 'TASK_LOG_QUICK',
    actionType: 'LOG_QUICK',
    category: 'Fitness',
    durationMinutes: 0,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Posture logged. Sit tall!',
    icon: 'Activity',
  },
  {
    taskId: 'DL-111',
    domainGroup: 'Fitness, Movement & Mobility',
    taskTitle: 'Sunlight Break',
    utterances: ['get sunlight', 'morning sun', 'step outside', 'balcony sunlight', 'vitamin d break'],
    intent: 'TASK_CREATE',
    category: 'Fitness',
    durationMinutes: 10,
    coinsAwarded: 40,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 10-minute Sunlight Break.',
    icon: 'Sun',
  },

  // 11. Meditation, Breathwork & Rest (DL-112 to DL-121)
  {
    taskId: 'DL-112',
    domainGroup: 'Meditation, Breathwork & Rest',
    taskTitle: 'Mindfulness Meditation',
    utterances: ['start meditation', 'meditate', 'mindfulness', '10 minute meditation', 'sit in silence'],
    intent: 'TASK_CREATE',
    category: 'Meditation',
    durationMinutes: 10,
    coinsAwarded: 30,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 10-minute Meditation.',
    icon: 'BrainCircuit',
  },
  {
    taskId: 'DL-113',
    domainGroup: 'Meditation, Breathwork & Rest',
    taskTitle: 'Quick Mental Reset',
    utterances: ['quick meditation', '5 minute calm', 'mental reset', 'clear my head', 'decompress'],
    intent: 'TASK_CREATE',
    category: 'Meditation',
    durationMinutes: 5,
    coinsAwarded: 30,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 5-minute Reset.',
    icon: 'BrainCircuit',
  },
  {
    taskId: 'DL-114',
    domainGroup: 'Meditation, Breathwork & Rest',
    taskTitle: 'Box Breathing (Oxygenation)',
    utterances: ['box breathing', 'deep breathing', 'oxygenation', 'pranayama', 'breathe in and out', 'calm anxiety'],
    intent: 'TASK_CREATE',
    category: 'Meditation',
    durationMinutes: 4,
    coinsAwarded: 30,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 4-minute Breathing.',
    icon: 'Wind',
  },
  {
    taskId: 'DL-115',
    domainGroup: 'Meditation, Breathwork & Rest',
    taskTitle: 'Eye Exercise (20-20-20)',
    utterances: ['eye exercise', 'eye strain break', 'rest my eyes', '20 20 20 rule', 'screen break'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 2,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 2-minute Eye Exercise.',
    icon: 'Eye',
  },
  {
    taskId: 'DL-116',
    domainGroup: 'Meditation, Breathwork & Rest',
    taskTitle: 'Goal Visualization',
    utterances: ['start visualization', 'visualize goals', 'mental rehearsal', 'vision review', 'affirmations'],
    intent: 'TASK_CREATE',
    category: 'Productivity',
    durationMinutes: 10,
    coinsAwarded: 30,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 10-minute Visualization.',
    icon: 'Target',
  },
  {
    taskId: 'DL-117',
    domainGroup: 'Meditation, Breathwork & Rest',
    taskTitle: 'Short Break',
    utterances: ['short break', '5 minute break', 'take a breather', 'quick rest', 'step away from screen'],
    intent: 'TASK_CREATE',
    category: 'Meditation',
    durationMinutes: 5,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 5-minute Break.',
    icon: 'Coffee',
  },
  {
    taskId: 'DL-118',
    domainGroup: 'Meditation, Breathwork & Rest',
    taskTitle: 'Long Recharge Break',
    utterances: ['long break', '15 minute break', 'recharge break', 'rest for 15 minutes'],
    intent: 'TASK_CREATE',
    category: 'Meditation',
    durationMinutes: 15,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 15-minute Break.',
    icon: 'Coffee',
  },
  {
    taskId: 'DL-119',
    domainGroup: 'Meditation, Breathwork & Rest',
    taskTitle: 'Power Nap',
    utterances: ['power nap', 'take a nap', '20 minute nap', 'afternoon nap', 'quick sleep'],
    intent: 'TASK_CREATE',
    category: 'Meditation',
    durationMinutes: 20,
    coinsAwarded: 30,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 20-minute Power Nap.',
    icon: 'Moon',
  },
  {
    taskId: 'DL-120',
    domainGroup: 'Meditation, Breathwork & Rest',
    taskTitle: 'NSDR / Yoga Nidra',
    utterances: ['nsdr', 'yoga nidra', 'deep rest', 'body scan relaxation'],
    intent: 'TASK_CREATE',
    category: 'Meditation',
    durationMinutes: 15,
    coinsAwarded: 30,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 15-minute NSDR.',
    icon: 'Moon',
  },
  {
    taskId: 'DL-121',
    domainGroup: 'Meditation, Breathwork & Rest',
    taskTitle: 'Prayer / Gratitude Moment',
    utterances: ['morning prayer', 'gratitude time', 'spiritual time', 'quiet reflection'],
    intent: 'TASK_CREATE',
    category: 'Meditation',
    durationMinutes: 10,
    coinsAwarded: 30,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 10-minute Gratitude.',
    icon: 'Heart',
  },

  // 12. Social, Family & Communication (DL-122 to DL-125)
  {
    taskId: 'DL-122',
    domainGroup: 'Social, Family & Communication',
    taskTitle: 'Call Parents / Family',
    utterances: ['call mom', 'call dad', 'call family', 'call home', 'check in with parents'],
    intent: 'TASK_CREATE',
    category: 'Creativity',
    durationMinutes: 15,
    coinsAwarded: 30,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 15-minute Family Call.',
    icon: 'Phone',
  },
  {
    taskId: 'DL-123',
    domainGroup: 'Social, Family & Communication',
    taskTitle: 'Catch Up with Friends',
    utterances: ['call a friend', 'catch up with friends', 'text friends back', 'social check in'],
    intent: 'TASK_CREATE',
    category: 'Creativity',
    durationMinutes: 15,
    coinsAwarded: 30,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 15-minute Friend Call.',
    icon: 'Users',
  },
  {
    taskId: 'DL-124',
    domainGroup: 'Social, Family & Communication',
    taskTitle: 'Quality Family Time',
    utterances: ['family time', 'hang out with family', 'dinner chat', 'sit with family'],
    intent: 'TASK_CREATE',
    category: 'Creativity',
    durationMinutes: 30,
    coinsAwarded: 30,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 30-minute Family Time.',
    icon: 'Heart',
  },
  {
    taskId: 'DL-125',
    domainGroup: 'Social, Family & Communication',
    taskTitle: 'Networking / Mentorship',
    utterances: ['mentor call', 'community chat', 'reply to comments', 'developer community'],
    intent: 'TASK_CREATE',
    category: 'Productivity',
    durationMinutes: 20,
    coinsAwarded: 50,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 20-minute Networking.',
    icon: 'Users',
  },

  // 13. Hobbies, Creativity & Learning (DL-126 to DL-135)
  {
    taskId: 'DL-126',
    domainGroup: 'Hobbies, Creativity & Learning',
    taskTitle: 'Positive Book Reading',
    utterances: ['start reading', 'read a book', 'reading time', 'read 10 pages', 'wisdom reading'],
    intent: 'TASK_CREATE',
    category: 'Creativity',
    durationMinutes: 15,
    coinsAwarded: 30,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 15-minute Reading.',
    icon: 'BookOpen',
  },
  {
    taskId: 'DL-127',
    domainGroup: 'Hobbies, Creativity & Learning',
    taskTitle: 'Long Reading Session',
    utterances: ['read for 30 minutes', 'deep reading', 'chapter reading', 'fiction reading'],
    intent: 'TASK_CREATE',
    category: 'Creativity',
    durationMinutes: 30,
    coinsAwarded: 30,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 30-minute Reading.',
    icon: 'BookOpen',
  },
  {
    taskId: 'DL-128',
    domainGroup: 'Hobbies, Creativity & Learning',
    taskTitle: 'Morning / Evening Scribing',
    utterances: ['start scribing', 'write journal', 'journaling', 'write diary', 'gratitude journal', 'daily reflection'],
    intent: 'TASK_CREATE',
    category: 'Creativity',
    durationMinutes: 10,
    coinsAwarded: 30,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 10-minute Journaling.',
    icon: 'PenSquare',
  },
  {
    taskId: 'DL-129',
    domainGroup: 'Hobbies, Creativity & Learning',
    taskTitle: 'Brainstorming & Ideation',
    utterances: ['brainstorming', 'ideation session', 'mind mapping', 'new ideas', 'creative thinking'],
    intent: 'TASK_CREATE',
    category: 'Creativity',
    durationMinutes: 15,
    coinsAwarded: 30,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 15-minute Brainstorm.',
    icon: 'Lightbulb',
  },
  {
    taskId: 'DL-130',
    domainGroup: 'Hobbies, Creativity & Learning',
    taskTitle: 'Content Creation & Editing',
    utterances: ['edit video', 'make thumbnail', 'write script', 'record podcast', 'content creation'],
    intent: 'TASK_CREATE',
    category: 'Creativity',
    durationMinutes: 40,
    coinsAwarded: 30,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 40-minute Creator Block.',
    icon: 'Camera',
  },
  {
    taskId: 'DL-131',
    domainGroup: 'Hobbies, Creativity & Learning',
    taskTitle: 'Sketching & Design',
    utterances: ['sketching', 'drawing', 'ui design', 'figma practice', 'digital art'],
    intent: 'TASK_CREATE',
    category: 'Creativity',
    durationMinutes: 25,
    coinsAwarded: 30,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 25-minute Design Time.',
    icon: 'Palette',
  },
  {
    taskId: 'DL-132',
    domainGroup: 'Hobbies, Creativity & Learning',
    taskTitle: 'Music / Instrument Practice',
    utterances: ['practice guitar', 'play piano', 'music practice', 'listen to music'],
    intent: 'TASK_CREATE',
    category: 'Creativity',
    durationMinutes: 20,
    coinsAwarded: 30,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 20-minute Music Practice.',
    icon: 'Music',
  },
  {
    taskId: 'DL-133',
    domainGroup: 'Hobbies, Creativity & Learning',
    taskTitle: 'Maker / Hardware Tinkering',
    utterances: ['3d printing', 'solder circuit', 'tinkering', 'hardware project', 'prototype build'],
    intent: 'TASK_CREATE',
    category: 'Creativity',
    durationMinutes: 35,
    coinsAwarded: 30,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 35-minute Maker Block.',
    icon: 'Wrench',
  },
  {
    taskId: 'DL-134',
    domainGroup: 'Hobbies, Creativity & Learning',
    taskTitle: 'Language Practice',
    utterances: ['practice language', 'duolingo', 'vocabulary practice', 'speaking practice'],
    intent: 'TASK_CREATE',
    category: 'Creativity',
    durationMinutes: 15,
    coinsAwarded: 30,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 15-minute Language Prep.',
    icon: 'Languages',
  },
  {
    taskId: 'DL-135',
    domainGroup: 'Hobbies, Creativity & Learning',
    taskTitle: 'Timed Gaming Session',
    utterances: ['gaming session', 'play games', 'sim racing', '45 minutes gaming', 'play pc game'],
    intent: 'TASK_CREATE',
    category: 'Creativity',
    durationMinutes: 45,
    coinsAwarded: 30,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 45-minute Gaming.',
    icon: 'Gamepad2',
  },

  // 14. Evening Wind-Down & Sleep (DL-136 to DL-140)
  {
    taskId: 'DL-136',
    domainGroup: 'Evening Wind-Down & Sleep',
    taskTitle: 'Night Skincare & Brush',
    utterances: ['night skincare', 'brush before bed', 'wash face at night', 'bedtime hygiene'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 5,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 5-minute Night Routine.',
    icon: 'Moon',
  },
  {
    taskId: 'DL-137',
    domainGroup: 'Evening Wind-Down & Sleep',
    taskTitle: 'Prep Clothes & Bag for Tomorrow',
    utterances: ['prep for tomorrow', 'set out clothes', 'lay out outfit', "check tomorrow's calendar"],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 5,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 5-minute Tomorrow Prep.',
    icon: 'Shirt',
  },
  {
    taskId: 'DL-138',
    domainGroup: 'Evening Wind-Down & Sleep',
    taskTitle: 'Digital Sunset (No Screens)',
    utterances: ['digital sunset', 'no phone time', 'put phone away', 'screen off wind down', 'unplug'],
    intent: 'TASK_CREATE',
    category: 'Meditation',
    durationMinutes: 20,
    coinsAwarded: 30,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 20-minute Digital Sunset.',
    icon: 'Power',
  },
  {
    taskId: 'DL-139',
    domainGroup: 'Evening Wind-Down & Sleep',
    taskTitle: 'Dim Lights & Bedroom Setup',
    utterances: ['set alarm', 'dim lights', 'charge phone', 'lock doors', 'bedroom setup'],
    intent: 'TASK_CREATE',
    category: 'Hygiene',
    durationMinutes: 5,
    coinsAwarded: 15,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 5-minute Sleep Setup.',
    icon: 'Bed',
  },
  {
    taskId: 'DL-140',
    domainGroup: 'Evening Wind-Down & Sleep',
    taskTitle: 'Bedtime Wind-Down',
    utterances: ['wind down', 'bedtime prep', 'getting ready for bed', 'sleep routine', 'calm before sleep'],
    intent: 'TASK_CREATE',
    category: 'Meditation',
    durationMinutes: 15,
    coinsAwarded: 30,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Starting 15-minute Wind-Down.',
    icon: 'Moon',
  },

  // 15. Timer & Agent Controls (DL-141 to DL-155)
  {
    taskId: 'DL-141',
    domainGroup: 'Timer & Agent Controls',
    taskTitle: 'Start Timer',
    utterances: ['start timer', 'begin task', 'start the clock', "let's go", 'run timer'],
    intent: 'TIMER_START',
    actionType: 'START',
    category: 'Productivity',
    durationMinutes: 0,
    coinsAwarded: 0,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Timer started.',
    icon: 'Play',
  },
  {
    taskId: 'DL-142',
    domainGroup: 'Timer & Agent Controls',
    taskTitle: 'Pause Timer',
    utterances: ['pause timer', 'pause clock', 'hold on', 'wait a second', 'freeze timer'],
    intent: 'TIMER_PAUSE',
    actionType: 'PAUSE',
    category: 'Productivity',
    durationMinutes: 0,
    coinsAwarded: 0,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Timer paused.',
    icon: 'Clock',
  },
  {
    taskId: 'DL-143',
    domainGroup: 'Timer & Agent Controls',
    taskTitle: 'Resume Timer',
    utterances: ['resume timer', 'unpause', 'keep going', 'continue session', 'back to work'],
    intent: 'TIMER_RESUME',
    actionType: 'RESUME',
    category: 'Productivity',
    durationMinutes: 0,
    coinsAwarded: 0,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Resuming timer.',
    icon: 'Play',
  },
  {
    taskId: 'DL-144',
    domainGroup: 'Timer & Agent Controls',
    taskTitle: 'Complete Task',
    utterances: ['stop timer', 'finish task', 'mark complete', 'task done', 'wrap it up'],
    intent: 'TIMER_STOP',
    actionType: 'COMPLETE',
    category: 'Productivity',
    durationMinutes: 0,
    coinsAwarded: 0,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Task complete. Great work!',
    icon: 'ListChecks',
  },
  {
    taskId: 'DL-145',
    domainGroup: 'Timer & Agent Controls',
    taskTitle: 'Cancel / Reset Timer',
    utterances: ['cancel timer', 'abort task', 'reset timer', 'discard clock'],
    intent: 'TIMER_STOP',
    actionType: 'ABORT',
    category: 'Productivity',
    durationMinutes: 0,
    coinsAwarded: 0,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Timer reset.',
    icon: 'Power',
  },
  {
    taskId: 'DL-146',
    domainGroup: 'Timer & Agent Controls',
    taskTitle: 'Extend +5 Minutes',
    utterances: ['add 5 minutes', '5 more minutes', 'extend by 5', 'give me 5 minutes'],
    intent: 'TIMER_EXTEND',
    actionType: 'EXTEND',
    category: 'Productivity',
    durationMinutes: 5,
    coinsAwarded: 0,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Added 5 minutes.',
    icon: 'Plus',
  },
  {
    taskId: 'DL-147',
    domainGroup: 'Timer & Agent Controls',
    taskTitle: 'Extend +10 Minutes',
    utterances: ['add 10 minutes', '10 more minutes', 'extend by 10', 'give me 10 minutes'],
    intent: 'TIMER_EXTEND',
    actionType: 'EXTEND',
    category: 'Productivity',
    durationMinutes: 10,
    coinsAwarded: 0,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Added 10 minutes.',
    icon: 'Plus',
  },
  {
    taskId: 'DL-148',
    domainGroup: 'Timer & Agent Controls',
    taskTitle: 'Extend +15 Minutes',
    utterances: ['add 15 minutes', '15 more minutes', 'extend by 15'],
    intent: 'TIMER_EXTEND',
    actionType: 'EXTEND',
    category: 'Productivity',
    durationMinutes: 15,
    coinsAwarded: 0,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Added 15 minutes.',
    icon: 'Plus',
  },
  {
    taskId: 'DL-149',
    domainGroup: 'Timer & Agent Controls',
    taskTitle: 'Set 5m Interval Chime',
    utterances: ['remind me every 5 minutes', 'set interval 5 minutes', '5 minute chimes'],
    intent: 'TIMER_SET_INTERVAL',
    actionType: 'SET_INTERVAL',
    category: 'Productivity',
    durationMinutes: 5,
    coinsAwarded: 0,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Interval set to 5 minutes.',
    icon: 'AlarmClock',
  },
  {
    taskId: 'DL-150',
    domainGroup: 'Timer & Agent Controls',
    taskTitle: 'Set 10m Interval Chime',
    utterances: ['remind me every 10 minutes', 'set interval 10 minutes', '10 minute chimes'],
    intent: 'TIMER_SET_INTERVAL',
    actionType: 'SET_INTERVAL',
    category: 'Productivity',
    durationMinutes: 10,
    coinsAwarded: 0,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Interval set to 10 minutes.',
    icon: 'AlarmClock',
  },
  {
    taskId: 'DL-151',
    domainGroup: 'Timer & Agent Controls',
    taskTitle: 'Open Routine Tuner',
    utterances: ['tune my routine', 'open routine tuner', 'customize my schedule', 'launch schedule wizard'],
    intent: 'ROUTINE_CONTROL',
    actionType: 'OPEN_TUNER_WIZARD',
    category: 'Productivity',
    durationMinutes: 0,
    coinsAwarded: 0,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Opening Routine Tuner.',
    icon: 'SlidersHorizontal',
  },
  {
    taskId: 'DL-152',
    domainGroup: 'Timer & Agent Controls',
    taskTitle: 'Export .dm Routine',
    utterances: ['export my routine', 'download dm file', 'save routine to device'],
    intent: 'ROUTINE_CONTROL',
    actionType: 'EXPORT_DM_FILE',
    category: 'Productivity',
    durationMinutes: 0,
    coinsAwarded: 0,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Exporting your .dm routine.',
    icon: 'Download',
  },
  {
    taskId: 'DL-153',
    domainGroup: 'Timer & Agent Controls',
    taskTitle: 'Find Focus Partner',
    utterances: ['find focus partner', 'match me with a reformer', 'smart partner match', 'start co op'],
    intent: 'COOP_ACTION',
    actionType: 'FIND_MATCH',
    category: 'Productivity',
    durationMinutes: 0,
    coinsAwarded: 0,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Finding your focus partner.',
    icon: 'Users',
  },
  {
    taskId: 'DL-154',
    domainGroup: 'Timer & Agent Controls',
    taskTitle: 'Toggle Eye Tracking',
    utterances: ['turn on eye tracking', 'enable gaze control', 'turn off eye tracking', 'hands free mode'],
    intent: 'SENSOR_TOGGLE',
    actionType: 'TOGGLE_EYE_TRACKING_ON',
    category: 'Hygiene',
    durationMinutes: 0,
    coinsAwarded: 0,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Toggling gaze control.',
    icon: 'Eye',
    utteranceActionOverrides: {
      'turn on eye tracking': { actionType: 'TOGGLE_EYE_TRACKING_ON', sensorType: 'eye_tracking', sensorState: 'on' },
      'enable gaze control': { actionType: 'TOGGLE_EYE_TRACKING_ON', sensorType: 'eye_tracking', sensorState: 'on' },
      'turn off eye tracking': { actionType: 'TOGGLE_EYE_TRACKING_OFF', sensorType: 'eye_tracking', sensorState: 'off' },
      'hands free mode': { actionType: 'TOGGLE_EYE_TRACKING_TOGGLE', sensorType: 'eye_tracking', sensorState: 'toggle' },
    },
  },
  {
    taskId: 'DL-155',
    domainGroup: 'Timer & Agent Controls',
    taskTitle: 'Toggle Ambient Audio',
    utterances: ['turn on water sounds', 'enable breathing chimes', 'mute all audio', 'silent mode'],
    intent: 'SENSOR_TOGGLE',
    actionType: 'AUDIO_WATER_ON',
    category: 'Meditation',
    durationMinutes: 0,
    coinsAwarded: 0,
    hudMinMatch: 0.55,
    autoExecMinMatch: 0.68,
    speechFeedback: 'Updating ambient audio.',
    icon: 'Volume2',
    utteranceActionOverrides: {
      'turn on water sounds': { actionType: 'AUDIO_WATER_ON', sensorType: 'water_sounds', sensorState: 'on' },
      'enable breathing chimes': { actionType: 'AUDIO_BREATHE_ON', sensorType: 'breathing_chimes', sensorState: 'on' },
      'mute all audio': { actionType: 'MUTE_ALL', sensorType: 'ambient_noise', sensorState: 'off' },
      'silent mode': { actionType: 'MUTE_ALL', sensorType: 'ambient_noise', sensorState: 'off' },
    },
  },
];

/** Actionable daily life tasks (DL-001 through DL-140, excluding pure timer/agent controls) */
export const DAILY_LIFE_TASKS: DailyLifeTaskSpec[] = DAILY_LIFE_CATALOG.filter(
  (item) => item.domainGroup !== 'Timer & Agent Controls'
);

const CATALOG_BY_ID = new Map<string, DailyLifeTaskSpec>();
const CATALOG_BY_TITLE = new Map<string, DailyLifeTaskSpec>();
const CATALOG_BY_UTTERANCE = new Map<string, DailyLifeTaskSpec>();

for (const item of DAILY_LIFE_CATALOG) {
  CATALOG_BY_ID.set(item.taskId.toLowerCase(), item);
  CATALOG_BY_TITLE.set(item.taskTitle.toLowerCase().trim(), item);
  for (const u of item.utterances) {
    const key = u.toLowerCase().trim();
    if (!CATALOG_BY_UTTERANCE.has(key)) {
      CATALOG_BY_UTTERANCE.set(key, item);
    }
  }
}

export function findCatalogTaskById(taskId: string): DailyLifeTaskSpec | undefined {
  return CATALOG_BY_ID.get(taskId.toLowerCase().trim());
}

/**
 * Looks up a Daily Life catalog entry by exact TaskTitle, exact Utterance,
 * normalized prefix stripping, or high-confidence fuzzy/phonetic match.
 */
export function findCatalogTaskByTitleOrUtterance(query: string): DailyLifeTaskSpec | undefined {
  const clean = (query || '')
    .toLowerCase()
    .replace(/\b(?:class|galss|glss|grass)\s+of\s+water\b/gi, 'glass of water')
    .replace(/[?.!,]+$/g, '')
    .trim();
  if (!clean) return undefined;

  const byTitle = CATALOG_BY_TITLE.get(clean);
  if (byTitle) return byTitle;

  const byUtt = CATALOG_BY_UTTERANCE.get(clean);
  if (byUtt) return byUtt;

  // Strip common prefixes like "start ", "begin ", "do ", "log ", and articles
  const stripped = clean
    .replace(/^(?:start|begin|do|run|launch|take|make|have|log|get|drink)\s+(?:a\s+|an\s+|the\s+|my\s+|some\s+)?/i, '')
    .replace(/^(?:a|an|the|some|my)\s+/i, '')
    .trim();
  if (stripped && stripped !== clean) {
    const byStrippedTitle = CATALOG_BY_TITLE.get(stripped);
    if (byStrippedTitle) return byStrippedTitle;
    const byStrippedUtt = CATALOG_BY_UTTERANCE.get(stripped);
    if (byStrippedUtt) return byStrippedUtt;
  }

  // Direct substring match when clean matches cleanly
  for (const item of DAILY_LIFE_TASKS) {
    const titleLower = item.taskTitle.toLowerCase();
    if (clean === titleLower || (clean.length >= 5 && titleLower.includes(clean))) {
      return item;
    }
    if (item.utterances.some((u) => u.toLowerCase() === clean)) {
      return item;
    }
  }

  // High-confidence fuzzy match against catalog
  const fuzzy = matchDailyLifeCatalogFuzzy(clean, { tasksOnly: true, minScore: 0.62 });
  if (fuzzy) {
    return fuzzy.item;
  }

  return undefined;
}

export interface CatalogFuzzyMatch {
  item: DailyLifeTaskSpec;
  matchedPhrase: string;
  score: number;
  matchedContentTokens: number;
}

function normalizeForCatalogMatch(raw: string): string {
  return (raw || '')
    .toLowerCase()
    .replace(/\b(?:class|galss|glss|grass)\s+of\s+water\b/gi, 'glass of water')
    .replace(/\b(?:class|galss)\s+water\b/gi, 'glass of water')
    .replace(/\bleet\s+code\b/gi, 'leetcode')
    .replace(/\b(?:medecine|medicin)\b/gi, 'medicine')
    .replace(/\b(?:chay|chaye)\b/gi, 'chai')
    .replace(/\s+ute$/i, '')
    .replace(/\b(?:for|in)\s+\d+(?:\.\d+)?\s*(?:sec|second|seconds|min|minute|minutes|hour|hours|hr|hrs)\b/gi, ' ')
    .replace(/\b\d+(?:\.\d+)?\s*(?:sec|second|seconds|min|minute|minutes|hour|hours|hr|hrs)\b/gi, ' ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Ranks DAILY_LIFE_CATALOG entries against any noisy STT or typed query using
 * token alignment, content-token recall, prefix/edit similarity, and bigram Dice.
 */
export function findBestCatalogMatches(
  query: string,
  options: {
    tasksOnly?: boolean;
    hasDuration?: boolean;
    isImperativeStart?: boolean;
    limit?: number;
  } = {}
): CatalogFuzzyMatch[] {
  const { tasksOnly = false, hasDuration = false, isImperativeStart = false, limit = 12 } = options;
  const norm = normalizeForCatalogMatch(query);
  if (!norm) return [];

  const stripped = norm
    .replace(/^(?:please|can\s+you|i\s+(?:want|need)\s+to|let\s*s|time\s+(?:to|for)|start|begin|do|run|launch|take|make|have|get|a|an|the|my|some)\s+/i, '')
    .trim();
  const queryVariants = stripped && stripped !== norm ? [norm, stripped] : [norm];
  const queryTokenSets = queryVariants.map((v) => v.split(/\s+/).filter(Boolean));

  const source = tasksOnly ? DAILY_LIFE_TASKS : DAILY_LIFE_CATALOG;
  const results: CatalogFuzzyMatch[] = [];

  for (const item of source) {
    if (item.intent === 'TASK_LOG_QUICK' && (hasDuration || isImperativeStart)) {
      const exactOrNormalizedQuick = item.utterances.some((u) => {
        const nu = normalizeForCatalogMatch(u);
        return nu === norm || nu === stripped || nu.replace(/\b(?:my|a|an|the)\b/g, '').replace(/\s+/g, ' ').trim() === norm.replace(/\b(?:my|a|an|the)\b/g, '').replace(/\s+/g, ' ').trim();
      });
      const startsWithTimerVerb = /^(?:start|begin|do|run|launch|drink|make)\b/i.test(norm);
      if (hasDuration || (startsWithTimerVerb && !exactOrNormalizedQuick)) continue;
    }

    const candidatePhrases = [item.taskTitle, ...item.utterances];
    let bestPhraseScore = 0;
    let bestPhrase = item.taskTitle;
    let bestContentMatches = 0;

    for (const phrase of candidatePhrases) {
      const pNorm = normalizeForCatalogMatch(phrase);
      if (!pNorm) continue;
      const pTokens = pNorm.split(/\s+/).filter(Boolean);

      for (let vi = 0; vi < queryVariants.length; vi++) {
        const qVar = queryVariants[vi];
        const qTokens = queryTokenSets[vi];

        if (qVar === pNorm) {
          bestPhraseScore = 1.0;
          bestPhrase = phrase;
          bestContentMatches = pTokens.filter((t) => !SHARED_TASK_STOP_WORDS.has(t)).length || 1;
          break;
        }

        const { bidirectionalScore, targetRecall, matchedContentTokens } = computeWordAlignment(
          qTokens,
          pTokens,
          SHARED_TASK_STOP_WORDS
        );
        const dice = diceCoefficient(qVar, pNorm);

        // Reward full target phrase recall even when STT prepended/appended noise tokens
        let score = Math.max(
          bidirectionalScore * 0.65 + dice * 0.35,
          targetRecall * 0.72 + dice * 0.28,
          bidirectionalScore,
          dice * 0.90
        );

        // Strong boost if all content words of a short catalog phrase appear in query
        if (targetRecall >= 0.92 && matchedContentTokens >= 1) {
          score = Math.max(score, Math.min(0.95, 0.72 + matchedContentTokens * 0.10));
        }

        // Penalize single-noise hits when zero content tokens aligned
        if (matchedContentTokens === 0 && dice < 0.60) {
          score *= 0.65;
        }

        if (score > bestPhraseScore) {
          bestPhraseScore = score;
          bestPhrase = phrase;
          bestContentMatches = matchedContentTokens;
        }
      }
      if (bestPhraseScore >= 0.99) break;
    }

    // Also check query content-token coverage across the combined item vocabulary (title + all utterances)
    const vocabTokens = Array.from(
      new Set(
        candidatePhrases
          .flatMap((p) => normalizeForCatalogMatch(p).split(/\s+/))
          .filter((t) => t.length >= 2 && !SHARED_TASK_STOP_WORDS.has(t))
      )
    );
    const primaryQTokens = queryTokenSets[queryTokenSets.length - 1] || [];
    const qContent = primaryQTokens.filter((t) => t.length >= 2 && !SHARED_TASK_STOP_WORDS.has(t));
    if (qContent.length >= 2 && vocabTokens.length > 0) {
      const vocabAlign = computeWordAlignment(qContent, vocabTokens, SHARED_TASK_STOP_WORDS);
      // Query coverage: how many of the user's content words appear in this catalog item's vocabulary
      let qHits = 0;
      for (const qt of qContent) {
        if (vocabTokens.some((vt) => vt === qt || (qt.length >= 4 && vt.startsWith(qt.slice(0, 4))) || (vt.length >= 4 && qt.startsWith(vt.slice(0, 4))))) {
          qHits++;
        }
      }
      const qCoverage = qHits / qContent.length;
      if (qCoverage >= 0.85 && qHits >= 2) {
        const vocabScore = Math.min(0.92, 0.70 + qCoverage * 0.18 + vocabAlign.bidirectionalScore * 0.1);
        if (vocabScore > bestPhraseScore) {
          bestPhraseScore = vocabScore;
          bestPhrase = item.taskTitle;
          bestContentMatches = qHits;
        }
      }
    }

    if (bestPhraseScore > 0.25) {
      results.push({
        item,
        matchedPhrase: bestPhrase,
        score: Number(bestPhraseScore.toFixed(4)),
        matchedContentTokens: bestContentMatches,
      });
    }
  }

  results.sort((a, b) => b.score - a.score || b.matchedContentTokens - a.matchedContentTokens);
  return results.slice(0, limit);
}

/**
 * Returns the single best catalog match only when it clears `minScore` and has
 * either a strong score (>= 0.65) or a clear margin over the runner-up.
 */
export function matchDailyLifeCatalogFuzzy(
  query: string,
  options: {
    tasksOnly?: boolean;
    hasDuration?: boolean;
    isImperativeStart?: boolean;
    minScore?: number;
  } = {}
): CatalogFuzzyMatch | null {
  const { minScore = 0.54, ...rest } = options;
  const ranked = findBestCatalogMatches(query, { ...rest, limit: 3 });
  if (ranked.length === 0) return null;

  const top = ranked[0];
  const secondScore = ranked[1]?.score ?? 0;

  if (top.score < minScore) return null;
  if (top.matchedContentTokens === 0 && top.score < 0.75) return null;
  if (top.score >= 0.68 || top.score - secondScore >= 0.08) {
    return top;
  }
  return null;
}

/**
 * Searches DAILY_LIFE_CATALOG across taskId, taskTitle, domainGroup, category, and utterances.
 */
export function searchDailyLifeCatalog(
  query: string,
  options: {
    domainGroup?: DailyLifeDomainGroup | 'ALL';
    tasksOnly?: boolean;
    limit?: number;
  } = {}
): DailyLifeTaskSpec[] {
  const { domainGroup = 'ALL', tasksOnly = false, limit } = options;
  const source = tasksOnly ? DAILY_LIFE_TASKS : DAILY_LIFE_CATALOG;
  const filteredByDomain =
    domainGroup === 'ALL' ? source : source.filter((item) => item.domainGroup === domainGroup);

  const q = (query || '').toLowerCase().trim();
  if (!q) {
    return typeof limit === 'number' ? filteredByDomain.slice(0, limit) : filteredByDomain;
  }

  const tokens = q.split(/\s+/).filter(Boolean);
  const scored: Array<{ item: DailyLifeTaskSpec; score: number }> = [];

  for (const item of filteredByDomain) {
    const titleLower = item.taskTitle.toLowerCase();
    const idLower = item.taskId.toLowerCase();
    const domainLower = item.domainGroup.toLowerCase();
    const catLower = item.category.toLowerCase();
    const uttsLower = item.utterances.map((u) => u.toLowerCase());

    let score = 0;
    if (idLower === q || titleLower === q || uttsLower.includes(q)) {
      score = 100;
    } else if (titleLower.startsWith(q) || uttsLower.some((u) => u.startsWith(q))) {
      score = 80;
    } else if (
      titleLower.includes(q) ||
      uttsLower.some((u) => u.includes(q)) ||
      domainLower.includes(q) ||
      catLower.includes(q) ||
      idLower.includes(q)
    ) {
      score = 60;
    } else if (
      tokens.length > 1 &&
      tokens.every(
        (t) =>
          titleLower.includes(t) ||
          domainLower.includes(t) ||
          catLower.includes(t) ||
          uttsLower.some((u) => u.includes(t))
      )
    ) {
      score = 45;
    }

    if (score > 0) {
      scored.push({ item, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const out = scored.map((s) => s.item);
  return typeof limit === 'number' ? out.slice(0, limit) : out;
}
