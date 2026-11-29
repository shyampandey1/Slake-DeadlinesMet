import type { LifestyleCategory } from '@/types';
import type { VoiceIntentPayload } from '@/types/voice';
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


type RawCatalogRow = readonly [
  taskId: string,
  groupIdx: number,
  taskTitle: string,
  utterances: string[],
  intent: DailyLifeIntent,
  category: LifestyleCategory,
  durationMinutes: number,
  coinsAwarded: number,
  speechFeedback: string,
  icon: string,
  opts?: {
    actionType?: string;
    hudMinMatch?: number;
    autoExecMinMatch?: number;
    utteranceActionOverrides?: DailyLifeTaskSpec["utteranceActionOverrides"];
  }
];

const RAW_DAILY_LIFE_CATALOG: RawCatalogRow[] = [
  ["DL-001",0,"Wake Up & Stretch",["wake up stretch","morning stretch","just woke up","get out of bed stretch","bedside stretch"],"TASK_CREATE","Fitness",5,40,"Starting 5-minute Morning Stretch.","StretchHorizontal"],
  ["DL-002",0,"Make Bed",["make my bed","make bed","fix the bed","tidy the bed","fold blanket"],"TASK_CREATE","Hygiene",3,15,"Starting 3-minute Make Bed.","Bed"],
  ["DL-003",0,"Bed Made (Quick Log)",["bed made","made my bed","finished making bed","bed is done"],"TASK_LOG_QUICK","Hygiene",0,15,"Bed logged. Plus 15 coins!","Bed",{"actionType":"LOG_QUICK"}],
  ["DL-004",0,"Brush Teeth",["brush teeth","brush my teeth","brushing timer","oral care","clean teeth"],"TASK_CREATE","Hygiene",2,15,"Starting 2-minute Brush Teeth.","Sparkles"],
  ["DL-005",0,"Floss & Mouthwash",["floss teeth","flossing","mouthwash","tongue scraping","dental routine"],"TASK_CREATE","Hygiene",2,15,"Starting 2-minute Floss & Rinse.","Sparkles"],
  ["DL-006",0,"Face Wash",["wash my face","face wash","freshen up","cleanse face"],"TASK_CREATE","Hygiene",3,15,"Starting 3-minute Face Wash.","Droplets"],
  ["DL-007",0,"Morning Skincare",["morning skincare","skincare routine","apply sunscreen","moisturize face","skin care"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Skincare.","Sun"],
  ["DL-008",0,"Quick Shower",["take a shower","quick shower","bath time","take a bath","going to shower","cold shower"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Shower.","ShowerHead"],
  ["DL-009",0,"Long Bath & Hair Wash",["hair wash","wash my hair","shampoo and bath","long shower","relaxing bath"],"TASK_CREATE","Hygiene",20,15,"Starting 20-minute Hair Wash.","ShowerHead"],
  ["DL-010",0,"Shave & Grooming",["shave","trim beard","beard grooming","grooming time","fix my hair"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Grooming.","Scissors"],
  ["DL-011",0,"Get Dressed",["get dressed","getting ready","pick outfit","dress up for work","change clothes"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Get Dressed.","Shirt"],
  ["DL-012",0,"Hair Care & Styling",["style hair","blow dry hair","comb hair","hair oil massage","hair care"],"TASK_CREATE","Hygiene",8,15,"Starting 8-minute Hair Styling.","Sparkles"],
  ["DL-013",0,"Trim Nails",["cut nails","trim nails","nail care","manicure prep"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Nail Care.","Scissors"],
  ["DL-014",0,"Take Vitamins & Meds",["took vitamins","take medicine","supplements done","log vitamins","morning pills done"],"TASK_LOG_QUICK","Hygiene",0,15,"Vitamins logged. Stay healthy!","Pill",{"actionType":"LOG_QUICK"}],
  ["DL-015",0,"Weigh In",["check weight","weigh myself","logged my weight","morning weigh in"],"TASK_LOG_QUICK","Fitness",0,15,"Weigh-in logged!","Scale",{"actionType":"LOG_QUICK"}],
  ["DL-016",1,"Drink Water",["drink water","hydrate","water break","glass of water","drink some water"],"TASK_CREATE","Hydration",1,15,"Starting 1-minute Hydration.","Droplets"],
  ["DL-017",1,"Log Water (Quick)",["log water","drank water","finished my water","had a glass of water","water done"],"TASK_LOG_QUICK","Hydration",0,15,"Water logged. Plus 15 coins!","Droplets",{"actionType":"LOG_QUICK"}],
  ["DL-018",1,"Warm Lemon Water",["warm water","lemon water","detox water","honey lemon water","morning warm water"],"TASK_CREATE","Hydration",3,15,"Starting 3-minute Lemon Water.","Droplets"],
  ["DL-019",1,"Coffee Making",["make coffee","coffee making","brew coffee","pour over coffee","make espresso","cold coffee"],"TASK_CREATE","Hydration",6,15,"Starting 6-minute Coffee Making.","Coffee"],
  ["DL-020",1,"Coffee Break",["coffee break","grab a coffee","drink coffee","caffeine break","have coffee"],"TASK_CREATE","Hydration",10,15,"Starting 10-minute Coffee Break.","Coffee"],
  ["DL-021",1,"Chai / Tea Making",["make tea","make chai","boil chai","brew tea","masala chai","ginger tea"],"TASK_CREATE","Hydration",8,15,"Starting 8-minute Tea Making.","Coffee"],
  ["DL-022",1,"Afternoon Tea Break",["afternoon tea","evening chai","tea break","chai break","have tea"],"TASK_CREATE","Hydration",15,15,"Starting 15-minute Tea Break.","Coffee"],
  ["DL-023",1,"Green Tea / Herbal Tea",["green tea","steep herbal tea","chamomile tea","black tea","matcha prep"],"TASK_CREATE","Hydration",5,15,"Starting 5-minute Herbal Tea.","Leaf"],
  ["DL-024",1,"Protein Shake / Smoothie",["make smoothie","protein shake","blend shake","banana shake","post workout shake"],"TASK_CREATE","Hydration",5,15,"Starting 5-minute Smoothie Prep.","Zap"],
  ["DL-025",1,"Refill Water Bottle",["refill bottle","filled water bottle","refilled flask","water bottle full"],"TASK_LOG_QUICK","Hydration",0,15,"Bottle refilled. Plus 15 coins!","Droplets",{"actionType":"LOG_QUICK"}],
  ["DL-026",1,"Electrolytes / ORS",["drink electrolytes","coconut water","buttermilk","nimbu pani","hydration drink"],"TASK_CREATE","Hydration",2,15,"Starting 2-minute Electrolytes.","Droplets"],
  ["DL-027",2,"Breakfast Prep",["cook breakfast","make breakfast","make poha","make oats","make toast","breakfast cooking"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Breakfast Prep.","CookingPot"],
  ["DL-028",2,"Eat Breakfast",["breakfast","eat breakfast","having breakfast","morning meal","breakfast time"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Breakfast.","Utensils"],
  ["DL-029",2,"Mid-Morning Fruit",["eat fruit","fruit break","cut fruits","morning snack","eat apple"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Fruit Break.","Apple"],
  ["DL-030",2,"Lunch Prep & Cooking",["cook lunch","make lunch","prepare lunch","chop vegetables","lunch cooking"],"TASK_CREATE","Hygiene",30,15,"Starting 30-minute Lunch Prep.","CookingPot"],
  ["DL-031",2,"Lunch Break",["lunch","lunch break","eat lunch","having lunch","midday meal","lunch time"],"TASK_CREATE","Hygiene",30,15,"Starting 30-minute Lunch Break.","Utensils"],
  ["DL-032",2,"Evening Snack",["evening snack","snack break","quick bite","eat nuts","have a snack"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Snack Break.","Apple"],
  ["DL-033",2,"Dinner Cooking",["cook dinner","make dinner","prepare dinner","dinner prep","cooking food"],"TASK_CREATE","Hygiene",35,15,"Starting 35-minute Dinner Cooking.","CookingPot"],
  ["DL-034",2,"Eat Dinner",["dinner","eat dinner","having dinner","dinner time","supper"],"TASK_CREATE","Hygiene",25,15,"Starting 25-minute Dinner.","Utensils"],
  ["DL-035",2,"Weekly Meal Prep",["meal prep","prep meals for week","batch cooking","marinate food","prep ingredients"],"TASK_CREATE","Productivity",45,50,"Starting 45-minute Meal Prep.","CookingPot"],
  ["DL-036",2,"Pack Tiffin / Lunchbox",["pack lunch","pack tiffin","prepare lunchbox","pack snacks for office"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Pack Lunchbox.","Package"],
  ["DL-037",2,"Boiling / Simmering Timer",["boil pasta","boil rice","pressure cooker timer","simmer curry","boil milk","boil water"],"TASK_CREATE","Hygiene",12,15,"Starting 12-minute Cooking Timer.","AlarmClock"],
  ["DL-038",2,"Baking / Oven Timer",["baking timer","oven timer","air fryer timer","bake cake","roast veggies"],"TASK_CREATE","Creativity",25,30,"Starting 25-minute Baking Timer.","Flame"],
  ["DL-039",2,"Clean Kitchen Counter",["wipe kitchen counter","clean stove","kitchen cleanup","tidy kitchen"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Kitchen Wipe.","Sparkles"],
  ["DL-040",2,"Unpack Groceries",["put away groceries","unpack groceries","organize fridge","stock pantry"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Unpack Groceries.","ShoppingBag"],
  ["DL-041",3,"Wash Dishes",["wash dishes","do the dishes","clean utensils","clear the sink","load dishwasher"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Wash Dishes.","Droplets"],
  ["DL-042",3,"Unload Dishwasher",["unload dishwasher","put dishes away","dry utensils","empty dish rack"],"TASK_CREATE","Hygiene",8,15,"Starting 8-minute Unload Dishes.","Utensils"],
  ["DL-043",3,"Desk Reset",["clean desk","desk reset","tidy workspace","clear my table","organize desk","cable management"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Desk Reset.","Laptop"],
  ["DL-044",3,"Room Tidy Up",["clean my room","tidy room","declutter bedroom","pick up clothes","quick room cleanup"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Room Tidy.","Bed"],
  ["DL-045",3,"Sweep & Mop Floor",["sweep floor","mop floor","vacuum room","vacuuming","clean the floor"],"TASK_CREATE","Hygiene",20,15,"Starting 20-minute Floor Clean.","Sparkles"],
  ["DL-046",3,"Dusting Furniture",["dust furniture","wipe shelves","clean monitors","dusting room","clean keyboard"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Dusting.","Sparkles"],
  ["DL-047",3,"Start Laundry Load",["do laundry","wash clothes","start washing machine","sort laundry","load washer"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Laundry Prep.","WashingMachine"],
  ["DL-048",3,"Hang / Dry Laundry",["hang clothes","dry laundry","put clothes in dryer","take clothes off line"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Hang Clothes.","Shirt"],
  ["DL-049",3,"Fold & Put Away Clothes",["fold clothes","fold laundry","organize wardrobe","arrange closet","put clothes away"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Fold Clothes.","Shirt"],
  ["DL-050",3,"Iron Clothes",["iron clothes","press shirt","steam outfit","ironing"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Ironing.","Shirt"],
  ["DL-051",3,"Change Bed Sheets",["change bedsheets","fresh sheets","change pillow covers","wash bedding"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Change Sheets.","Bed"],
  ["DL-052",3,"Bathroom Cleanup",["clean bathroom","clean sink","wipe mirror","washroom cleanup"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Bathroom Clean.","ShowerHead"],
  ["DL-053",3,"Take Out Trash",["take out trash","emptied dustbin","throw garbage","trash done","change bin bag"],"TASK_LOG_QUICK","Hygiene",0,15,"Trash logged. Plus 15 coins!","Trash2",{"actionType":"LOG_QUICK"}],
  ["DL-054",3,"Declutter Drawer / Shelf",["declutter drawer","organize shelf","clear clutter","sort junk drawer"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Declutter.","Layers"],
  ["DL-055",3,"Sanitize Phone & Gadgets",["clean phone","wipe laptop","clean glasses","clean headphones"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Gadget Clean.","Smartphone"],
  ["DL-056",4,"Water Plants",["water plants","water the plants","garden care","mist indoor plants","rooftop garden check"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Plant Care.","Sprout"],
  ["DL-057",4,"Pruning & Soil Check",["prune plants","repot plant","check soil moisture","fertilize plants","tend garden"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Gardening.","Leaf"],
  ["DL-058",4,"Feed Pet",["feed my pet","give pet food","pet feeding","fresh water for pet","feed veggies to pet"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Pet Feeding.","PawPrint"],
  ["DL-059",4,"Pet Play & Bonding",["play with pet","pet bonding","cuddle pet","walk the dog","pet playtime"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Pet Time.","PawPrint"],
  ["DL-060",4,"Clean Pet Habitat",["clean pet cage","change pet bedding","clean litter box","pet habitat cleanup"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Pet Cleanup.","PawPrint"],
  ["DL-061",4,"Home Repair / DIY Fix",["fix something at home","home repair","diy fix","tighten screws","change light bulb","tool work"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute DIY Fix.","Hammer"],
  ["DL-062",4,"Check Smart Home / Devices",["check home devices","charge batteries","check wifi router","smart home check"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Device Check.","Power"],
  ["DL-063",5,"Daily Planning & Priorities",["plan my day","daily planning","set top 3 priorities","review today's schedule","morning planning"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Daily Plan.","Target"],
  ["DL-064",5,"Inbox & Email Triage",["check emails","clear inbox","reply to emails","email sprint","inbox zero"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Email Triage.","Mail"],
  ["DL-065",5,"Slack / Messages Catch-Up",["check slack","reply to messages","whatsapp work messages","team chat catchup"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Messages.","Users"],
  ["DL-066",5,"Pomodoro Focus Sprint",["start pomodoro","pomodoro","25 minute focus","focus sprint","quick work block"],"TASK_CREATE","Productivity",25,50,"Starting 25-minute Pomodoro.","Clock"],
  ["DL-067",5,"Deep Work Session",["deep work","start deep work","focus block","uninterrupted work","heavy focus"],"TASK_CREATE","Productivity",45,50,"Starting 45-minute Deep Work.","Flame"],
  ["DL-068",5,"Extended Flow Block",["one hour focus","60 minute sprint","flow state","hour of deep work","long focus block"],"TASK_CREATE","Productivity",60,50,"Starting 60-minute Flow Block.","Zap"],
  ["DL-069",5,"Coding & Development",["coding session","write code","software development","build feature","programming block"],"TASK_CREATE","Productivity",45,50,"Starting 45-minute Coding Sprint.","Code"],
  ["DL-070",5,"Debugging & Bug Fixing",["debug code","fix bugs","troubleshooting","solve error","code review"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute Debugging.","Bug"],
  ["DL-071",5,"System Design & Architecture",["system design","plan architecture","whiteboard session","design database","flow diagram"],"TASK_CREATE","Productivity",40,50,"Starting 40-minute Architecture.","Network"],
  ["DL-072",5,"Documentation & Writing",["write docs","documentation","draft proposal","write report","update readme"],"TASK_CREATE","Productivity",25,50,"Starting 25-minute Writing.","FileCode"],
  ["DL-073",5,"Meeting Preparation",["prep for meeting","prepare slides","review agenda","before client call"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Meeting Prep.","Presentation"],
  ["DL-074",5,"Standup / Sync Call",["daily standup","team sync","quick call","huddle","client check in"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Standup.","Users"],
  ["DL-075",5,"Client Presentation / Pitch",["client meeting","pitch call","demo session","zoom meeting","consultation call"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute Presentation.","Presentation"],
  ["DL-076",5,"Client Outreach & Follow-Up",["follow up with clients","send leads","cold outreach","linkedin outreach","networking"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute Outreach.","Briefcase"],
  ["DL-077",5,"File & Desktop Cleanup",["clean downloads folder","organize files","backup laptop","clear browser tabs","digital cleanup"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute File Cleanup.","FolderSync"],
  ["DL-078",5,"End-of-Day Shutdown",["work shutdown","wrap up work","close tasks for today","plan tomorrow's work","end of day review"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Work Shutdown.","Sunset"],
  ["DL-079",6,"Focused Study Block",["study session","start studying","study time","hit the books","college study"],"TASK_CREATE","Productivity",40,50,"Starting 40-minute Study Block.","GraduationCap"],
  ["DL-080",6,"Exam Revision Sprint",["exam prep","revise notes","revision session","study for test","review chapters"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute Revision.","BookOpen"],
  ["DL-081",6,"Flashcards & Active Recall",["flashcards","anki session","active recall","memorize formulas","quiz myself"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Active Recall.","BrainCircuit"],
  ["DL-082",6,"Practice Problems / Mock Test",["solve problems","mock test","practice questions","dsa practice","leetcode sprint"],"TASK_CREATE","Productivity",45,50,"Starting 45-minute Practice Test.","ClipboardList"],
  ["DL-083",6,"Deep Research & Papers",["research block","read research paper","literature review","deep research","topic research"],"TASK_CREATE","Productivity",35,50,"Starting 35-minute Research.","FlaskConical"],
  ["DL-084",6,"Online Course / Lecture",["watch lecture","online course","video tutorial","take course notes","upskilling"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute Lecture.","School"],
  ["DL-085",6,"Assignment & Homework",["do assignment","homework time","finish lab report","project submission"],"TASK_CREATE","Productivity",40,50,"Starting 40-minute Assignment.","ListChecks"],
  ["DL-086",6,"Note Summarization",["summarize notes","make mind map","clean up notes","organize study notes"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Note Summary.","PenSquare"],
  ["DL-087",7,"Expense & Budget Check",["check expenses","log spending","budget review","check bank balance","finance check"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Budget Check.","Wallet"],
  ["DL-088",7,"Pay Bills & Invoices",["pay bills","pay electricity bill","send invoice","clear dues","credit card payment"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Bill Pay.","Receipt"],
  ["DL-089",7,"Grocery List & Ordering",["order groceries","make grocery list","restock kitchen","buy vegetables","online grocery"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Grocery Order.","ShoppingCart"],
  ["DL-090",7,"Book Travel / Tickets",["book tickets","plan trip","book train","book flight","check travel itinerary"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Travel Booking.","Plane"],
  ["DL-091",7,"Appointments & Paperwork",["book doctor appointment","fill forms","renew insurance","paperwork","life admin"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Admin.","ClipboardList"],
  ["DL-092",7,"Quick Errand Run",["run errands","go to market","pick up parcel","visit bank","pharmacy run"],"TASK_CREATE","Productivity",25,50,"Starting 25-minute Errand Run.","ShoppingBag"],
  ["DL-093",7,"Package & Delivery Check",["received parcel","collected delivery","dropped off package","errand done"],"TASK_LOG_QUICK","Productivity",0,15,"Delivery task logged!","Package",{"actionType":"LOG_QUICK"}],
  ["DL-094",8,"Pack Bag & Essentials",["pack my bag","pack laptop bag","check wallet and keys","prep backpack","pack for travel"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Pack Bag.","Briefcase"],
  ["DL-095",8,"Morning Commute",["commute to office","drive to college","heading to work","bus commute","on the way"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute Commute.","Car"],
  ["DL-096",8,"Podcast / Audiobook Commute",["listen to podcast","audiobook time","commute podcast","audio learning"],"TASK_CREATE","Creativity",25,30,"Starting 25-minute Audio Learn.","Headphones"],
  ["DL-097",8,"Car / Bike Quick Wash",["wash car","clean bike","wipe dashboard","vehicle detailing","clean windshield"],"TASK_CREATE","Hygiene",20,15,"Starting 20-minute Vehicle Wash.","Car"],
  ["DL-098",8,"Vehicle Check & Fuel",["check tire pressure","refuel car","check oil level","bike maintenance","garage check"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Vehicle Check.","Wrench"],
  ["DL-099",9,"Warm-Up & Joint Mobility",["warm up","joint mobility","pre workout stretch","loosen up"],"TASK_CREATE","Fitness",8,40,"Starting 8-minute Warm-Up.","Activity"],
  ["DL-100",9,"Desk Stretch & Neck Relief",["desk stretch","neck stretch","shoulder stretch","back stretch","stretch my body"],"TASK_CREATE","Fitness",5,40,"Starting 5-minute Desk Stretch.","StretchHorizontal"],
  ["DL-101",9,"Strength / Gym Workout",["gym workout","lift weights","strength training","hit the gym","weight training"],"TASK_CREATE","Fitness",45,40,"Starting 45-minute Gym Workout.","Dumbbell"],
  ["DL-102",9,"Home Bodyweight Workout",["start workout","home workout","exercise for 20 minutes","hiit workout","bodyweight circuit"],"TASK_CREATE","Fitness",20,40,"Starting 20-minute Workout.","Dumbbell"],
  ["DL-103",9,"Quick Pushups / Squats",["did pushups","finished squats","quick stretch done","plank done","pullups done"],"TASK_LOG_QUICK","Fitness",0,40,"Fitness logged. Plus 40 coins!","Dumbbell",{"actionType":"LOG_QUICK"}],
  ["DL-104",9,"Yoga Flow",["start yoga","morning yoga","surya namaskar","yoga session","flexibility flow"],"TASK_CREATE","Fitness",20,40,"Starting 20-minute Yoga Flow.","Activity"],
  ["DL-105",9,"Morning / Evening Walk",["go for a walk","morning walk","evening walk","brisk walk","step count walk"],"TASK_CREATE","Fitness",20,40,"Starting 20-minute Walk.","Footprints"],
  ["DL-106",9,"Post-Meal Walk",["walk after lunch","walk after dinner","digestion walk","short 10 minute walk"],"TASK_CREATE","Fitness",10,40,"Starting 10-minute Post-Meal Walk.","Footprints"],
  ["DL-107",9,"Jogging / Running",["go for a run","jogging","morning run","cardio run","treadmill run"],"TASK_CREATE","Fitness",25,40,"Starting 25-minute Run.","Footprints"],
  ["DL-108",9,"Cycling / Ride",["go cycling","bike ride","stationary bike","cardio ride"],"TASK_CREATE","Fitness",30,40,"Starting 30-minute Cycling.","Activity"],
  ["DL-109",9,"Cool-Down Stretch",["cool down","post workout stretch","foam rolling","recovery stretch"],"TASK_CREATE","Fitness",8,40,"Starting 8-minute Cool-Down.","StretchHorizontal"],
  ["DL-110",9,"Posture & Ergonomic Reset",["posture check","sit straight","fix my posture","ergonomic reset","standing desk mode"],"TASK_LOG_QUICK","Fitness",0,15,"Posture logged. Sit tall!","Activity",{"actionType":"LOG_QUICK"}],
  ["DL-111",9,"Sunlight Break",["get sunlight","morning sun","step outside","balcony sunlight","vitamin d break"],"TASK_CREATE","Fitness",10,40,"Starting 10-minute Sunlight Break.","Sun"],
  ["DL-112",10,"Mindfulness Meditation",["start meditation","meditate","mindfulness","10 minute meditation","sit in silence"],"TASK_CREATE","Meditation",10,30,"Starting 10-minute Meditation.","BrainCircuit"],
  ["DL-113",10,"Quick Mental Reset",["quick meditation","5 minute calm","mental reset","clear my head","decompress"],"TASK_CREATE","Meditation",5,30,"Starting 5-minute Reset.","BrainCircuit"],
  ["DL-114",10,"Box Breathing (Oxygenation)",["box breathing","deep breathing","oxygenation","pranayama","breathe in and out","calm anxiety"],"TASK_CREATE","Meditation",4,30,"Starting 4-minute Breathing.","Wind"],
  ["DL-115",10,"Eye Exercise (20-20-20)",["eye exercise","eye strain break","rest my eyes","20 20 20 rule","screen break"],"TASK_CREATE","Hygiene",2,15,"Starting 2-minute Eye Exercise.","Eye"],
  ["DL-116",10,"Goal Visualization",["start visualization","visualize goals","mental rehearsal","vision review","affirmations"],"TASK_CREATE","Productivity",10,30,"Starting 10-minute Visualization.","Target"],
  ["DL-117",10,"Short Break",["short break","5 minute break","take a breather","quick rest","step away from screen"],"TASK_CREATE","Meditation",5,15,"Starting 5-minute Break.","Coffee"],
  ["DL-118",10,"Long Recharge Break",["long break","15 minute break","recharge break","rest for 15 minutes"],"TASK_CREATE","Meditation",15,15,"Starting 15-minute Break.","Coffee"],
  ["DL-119",10,"Power Nap",["power nap","take a nap","20 minute nap","afternoon nap","quick sleep"],"TASK_CREATE","Meditation",20,30,"Starting 20-minute Power Nap.","Moon"],
  ["DL-120",10,"NSDR / Yoga Nidra",["nsdr","yoga nidra","deep rest","body scan relaxation"],"TASK_CREATE","Meditation",15,30,"Starting 15-minute NSDR.","Moon"],
  ["DL-121",10,"Prayer / Gratitude Moment",["morning prayer","gratitude time","spiritual time","quiet reflection"],"TASK_CREATE","Meditation",10,30,"Starting 10-minute Gratitude.","Heart"],
  ["DL-122",11,"Call Parents / Family",["call mom","call dad","call family","call home","check in with parents"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Family Call.","Phone"],
  ["DL-123",11,"Catch Up with Friends",["call a friend","catch up with friends","text friends back","social check in"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Friend Call.","Users"],
  ["DL-124",11,"Quality Family Time",["family time","hang out with family","dinner chat","sit with family"],"TASK_CREATE","Creativity",30,30,"Starting 30-minute Family Time.","Heart"],
  ["DL-125",11,"Networking / Mentorship",["mentor call","community chat","reply to comments","developer community"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute Networking.","Users"],
  ["DL-126",12,"Positive Book Reading",["start reading","read a book","reading time","read 10 pages","wisdom reading"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Reading.","BookOpen"],
  ["DL-127",12,"Long Reading Session",["read for 30 minutes","deep reading","chapter reading","fiction reading"],"TASK_CREATE","Creativity",30,30,"Starting 30-minute Reading.","BookOpen"],
  ["DL-128",12,"Morning / Evening Scribing",["start scribing","write journal","journaling","write diary","gratitude journal","daily reflection"],"TASK_CREATE","Creativity",10,30,"Starting 10-minute Journaling.","PenSquare"],
  ["DL-129",12,"Brainstorming & Ideation",["brainstorming","ideation session","mind mapping","new ideas","creative thinking"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Brainstorm.","Lightbulb"],
  ["DL-130",12,"Content Creation & Editing",["edit video","make thumbnail","write script","record podcast","content creation"],"TASK_CREATE","Creativity",40,30,"Starting 40-minute Creator Block.","Camera"],
  ["DL-131",12,"Sketching & Design",["sketching","drawing","ui design","figma practice","digital art"],"TASK_CREATE","Creativity",25,30,"Starting 25-minute Design Time.","Palette"],
  ["DL-132",12,"Music / Instrument Practice",["practice guitar","play piano","music practice","listen to music"],"TASK_CREATE","Creativity",20,30,"Starting 20-minute Music Practice.","Music"],
  ["DL-133",12,"Maker / Hardware Tinkering",["3d printing","solder circuit","tinkering","hardware project","prototype build"],"TASK_CREATE","Creativity",35,30,"Starting 35-minute Maker Block.","Wrench"],
  ["DL-134",12,"Language Practice",["practice language","duolingo","vocabulary practice","speaking practice"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Language Prep.","Languages"],
  ["DL-135",12,"Timed Gaming Session",["gaming session","play games","sim racing","45 minutes gaming","play pc game"],"TASK_CREATE","Creativity",45,30,"Starting 45-minute Gaming.","Gamepad2"],
  ["DL-136",13,"Night Skincare & Brush",["night skincare","brush before bed","wash face at night","bedtime hygiene"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Night Routine.","Moon"],
  ["DL-137",13,"Prep Clothes & Bag for Tomorrow",["prep for tomorrow","set out clothes","lay out outfit","check tomorrow's calendar"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Tomorrow Prep.","Shirt"],
  ["DL-138",13,"Digital Sunset (No Screens)",["digital sunset","no phone time","put phone away","screen off wind down","unplug"],"TASK_CREATE","Meditation",20,30,"Starting 20-minute Digital Sunset.","Power"],
  ["DL-139",13,"Dim Lights & Bedroom Setup",["set alarm","dim lights","charge phone","lock doors","bedroom setup"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Sleep Setup.","Bed"],
  ["DL-140",13,"Bedtime Wind-Down",["wind down","bedtime prep","getting ready for bed","sleep routine","calm before sleep"],"TASK_CREATE","Meditation",15,30,"Starting 15-minute Wind-Down.","Moon"],
  ["DL-141",14,"Start Timer",["start timer","begin task","start the clock","let's go","run timer"],"TIMER_START","Productivity",0,0,"Timer started.","Play",{"actionType":"START"}],
  ["DL-142",14,"Pause Timer",["pause timer","pause clock","hold on","wait a second","freeze timer"],"TIMER_PAUSE","Productivity",0,0,"Timer paused.","Clock",{"actionType":"PAUSE"}],
  ["DL-143",14,"Resume Timer",["resume timer","unpause","keep going","continue session","back to work"],"TIMER_RESUME","Productivity",0,0,"Resuming timer.","Play",{"actionType":"RESUME"}],
  ["DL-144",14,"Complete Task",["stop timer","finish task","mark complete","task done","wrap it up"],"TIMER_STOP","Productivity",0,0,"Task complete. Great work!","ListChecks",{"actionType":"COMPLETE"}],
  ["DL-145",14,"Cancel / Reset Timer",["cancel timer","abort task","reset timer","discard clock"],"TIMER_STOP","Productivity",0,0,"Timer reset.","Power",{"actionType":"ABORT"}],
  ["DL-146",14,"Extend +5 Minutes",["add 5 minutes","5 more minutes","extend by 5","give me 5 minutes"],"TIMER_EXTEND","Productivity",5,0,"Added 5 minutes.","Plus",{"actionType":"EXTEND"}],
  ["DL-147",14,"Extend +10 Minutes",["add 10 minutes","10 more minutes","extend by 10","give me 10 minutes"],"TIMER_EXTEND","Productivity",10,0,"Added 10 minutes.","Plus",{"actionType":"EXTEND"}],
  ["DL-148",14,"Extend +15 Minutes",["add 15 minutes","15 more minutes","extend by 15"],"TIMER_EXTEND","Productivity",15,0,"Added 15 minutes.","Plus",{"actionType":"EXTEND"}],
  ["DL-149",14,"Set 5m Interval Chime",["remind me every 5 minutes","set interval 5 minutes","5 minute chimes"],"TIMER_SET_INTERVAL","Productivity",5,0,"Interval set to 5 minutes.","AlarmClock",{"actionType":"SET_INTERVAL"}],
  ["DL-150",14,"Set 10m Interval Chime",["remind me every 10 minutes","set interval 10 minutes","10 minute chimes"],"TIMER_SET_INTERVAL","Productivity",10,0,"Interval set to 10 minutes.","AlarmClock",{"actionType":"SET_INTERVAL"}],
  ["DL-151",14,"Open Routine Tuner",["tune my routine","open routine tuner","customize my schedule","launch schedule wizard"],"ROUTINE_CONTROL","Productivity",0,0,"Opening Routine Tuner.","SlidersHorizontal",{"actionType":"OPEN_TUNER_WIZARD"}],
  ["DL-152",14,"Export .dm Routine",["export my routine","download dm file","save routine to device"],"ROUTINE_CONTROL","Productivity",0,0,"Exporting your .dm routine.","Download",{"actionType":"EXPORT_DM_FILE"}],
  ["DL-153",14,"Find Focus Partner",["find focus partner","match me with a reformer","smart partner match","start co op"],"COOP_ACTION","Productivity",0,0,"Finding your focus partner.","Users",{"actionType":"FIND_MATCH"}],
  ["DL-154",14,"Toggle Eye Tracking",["turn on eye tracking","enable gaze control","turn off eye tracking","hands free mode"],"SENSOR_TOGGLE","Hygiene",0,0,"Toggling gaze control.","Eye",{"actionType":"TOGGLE_EYE_TRACKING_ON","utteranceActionOverrides":{"turn on eye tracking":{"actionType":"TOGGLE_EYE_TRACKING_ON","sensorType":"eye_tracking","sensorState":"on"},"enable gaze control":{"actionType":"TOGGLE_EYE_TRACKING_ON","sensorType":"eye_tracking","sensorState":"on"},"turn off eye tracking":{"actionType":"TOGGLE_EYE_TRACKING_OFF","sensorType":"eye_tracking","sensorState":"off"},"hands free mode":{"actionType":"TOGGLE_EYE_TRACKING_TOGGLE","sensorType":"eye_tracking","sensorState":"toggle"}}}],
  ["DL-155",14,"Toggle Ambient Audio",["turn on water sounds","enable breathing chimes","mute all audio","silent mode"],"SENSOR_TOGGLE","Meditation",0,0,"Updating ambient audio.","Volume2",{"actionType":"AUDIO_WATER_ON","utteranceActionOverrides":{"turn on water sounds":{"actionType":"AUDIO_WATER_ON","sensorType":"water_sounds","sensorState":"on"},"enable breathing chimes":{"actionType":"AUDIO_BREATHE_ON","sensorType":"breathing_chimes","sensorState":"on"},"mute all audio":{"actionType":"MUTE_ALL","sensorType":"ambient_noise","sensorState":"off"},"silent mode":{"actionType":"MUTE_ALL","sensorType":"ambient_noise","sensorState":"off"}}}],
];

export const DAILY_LIFE_CATALOG: DailyLifeTaskSpec[] = RAW_DAILY_LIFE_CATALOG.map(
  ([taskId, groupIdx, taskTitle, utterances, intent, category, durationMinutes, coinsAwarded, speechFeedback, icon, opts]) => ({
    taskId,
    domainGroup: DAILY_LIFE_DOMAIN_GROUPS[groupIdx],
    taskTitle,
    utterances,
    intent,
    ...(opts?.actionType !== undefined ? { actionType: opts.actionType } : {}),
    category,
    durationMinutes,
    coinsAwarded,
    hudMinMatch: opts?.hudMinMatch ?? 0.55,
    autoExecMinMatch: opts?.autoExecMinMatch ?? 0.68,
    speechFeedback,
    icon,
    ...(opts?.utteranceActionOverrides ? { utteranceActionOverrides: opts.utteranceActionOverrides } : {}),
  })
);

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
 * Builds a VoiceIntentPayload from a canonical DailyLifeTaskSpec cleanly across client & server callers.
 */
export function buildCatalogIntentPayload(
  spec: DailyLifeTaskSpec,
  extracted: { durationMinutes?: number; durationSeconds?: number } = {},
  opts: {
    confidence?: number;
    applyFirstUtteranceOverride?: boolean;
    formatSpeechWithUnits?: boolean;
  } = {}
): VoiceIntentPayload {
  const firstUtterance = spec.utterances[0] || '';
  const override = opts.applyFirstUtteranceOverride ? spec.utteranceActionOverrides?.[firstUtterance.toLowerCase()] : undefined;
  const hasExtracted = extracted.durationSeconds !== undefined || extracted.durationMinutes !== undefined;
  const finalMinutes = extracted.durationMinutes ?? spec.durationMinutes;
  const finalSeconds =
    extracted.durationSeconds ??
    (finalMinutes !== undefined && (finalMinutes > 0 || !opts.applyFirstUtteranceOverride) ? Math.round(finalMinutes * 60) : undefined);

  let speechFeedback = spec.speechFeedback;
  if (hasExtracted && (spec.intent === 'TASK_CREATE' || spec.intent === 'TIMER_START')) {
    const durLabel = opts.formatSpeechWithUnits
      ? (finalSeconds && finalSeconds < 60 ? `${finalSeconds} seconds` : finalMinutes === 1 ? '1 minute' : `${finalMinutes} minutes`)
      : (finalSeconds && finalSeconds < 60 ? `${finalSecsLabel(finalSeconds)}` : `${finalMinutes}m`);
    speechFeedback = `Starting ${durLabel} ${spec.taskTitle}.`;
  }

  return {
    taskId: spec.taskId,
    domainGroup: spec.domainGroup,
    action: spec.intent as any,
    actionType: override?.actionType || spec.actionType,
    taskName: spec.intent === 'TASK_CREATE' || spec.intent === 'TASK_LOG_QUICK' ? spec.taskTitle : undefined,
    category: spec.category as any,
    durationMinutes: finalMinutes,
    durationSeconds: finalSeconds,
    coinsAwarded: spec.coinsAwarded,
    earnedCoins: spec.coinsAwarded,
    extendMinutes: spec.actionType === 'EXTEND' ? finalMinutes : undefined,
    intervalMinutes: spec.actionType === 'SET_INTERVAL' ? finalMinutes : undefined,
    ...(override?.sensorType ? { sensorType: override.sensorType } : {}),
    ...(override?.sensorState ? { sensorState: override.sensorState } : {}),
    speechFeedback,
    confidence: Number(Math.min(0.99, opts.confidence ?? 1.0).toFixed(2)),
  };
}
const finalSecsLabel = (s: number) => `${s}s`;

const TIME_OF_DAY_TERMS = ['morning', 'afternoon', 'evening', 'night', 'bedtime'] as const;

function hasTimeOfDayConflict(queryNorm: string, candidateText: string): boolean {
  const qWords = new Set(queryNorm.toLowerCase().split(/[^a-z]+/).filter(Boolean));
  const cWords = new Set(candidateText.toLowerCase().split(/[^a-z]+/).filter(Boolean));
  const qTimes = TIME_OF_DAY_TERMS.filter((t) => qWords.has(t));
  if (qTimes.length === 0) return false;
  const cTimes = TIME_OF_DAY_TERMS.filter((t) => cWords.has(t));
  return cTimes.length > 0 && !qTimes.some((t) => cWords.has(t));
}

/**
 * Looks up a Daily Life catalog entry by exact TaskTitle, exact Utterance,
 * normalized prefix stripping, or high-confidence fuzzy/phonetic match.
 */
export function findCatalogTaskByTitleOrUtterance(
  query: string,
  options: { allowFuzzy?: boolean } = {}
): DailyLifeTaskSpec | undefined {
  const { allowFuzzy = true } = options;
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

  if (!allowFuzzy) return undefined;

  // Direct substring match when clean matches cleanly
  for (const item of DAILY_LIFE_TASKS) {
    const titleLower = item.taskTitle.toLowerCase();
    if (clean === titleLower || (clean.length >= 5 && titleLower.includes(clean) && !hasTimeOfDayConflict(clean, titleLower))) {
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

        // Prevent opposite time-of-day false matches (e.g. "Evening Commute" -> "Morning Commute")
        if (hasTimeOfDayConflict(qVar, phrase)) {
          score *= 0.35;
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
      if (qCoverage >= 0.85 && qHits >= 2 && !hasTimeOfDayConflict(norm, item.taskTitle)) {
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
