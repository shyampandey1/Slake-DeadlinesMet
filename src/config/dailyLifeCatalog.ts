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
  | 'Family Caregiving'
  | 'Health, Medical & Recovery'
  | 'Sports & Outdoor Recreation'
  | 'Business & Freelance Ops'
  | 'Spiritual & Cultural Practice'
  | 'Digital Wellbeing & Tech Hygiene'
  | 'Specialized Professions & Craft'
  | 'Timer & Agent Controls';

export type DailyLifeIntent =
  | 'TASK_CREATE'
  | 'TASK_LOG_QUICK'
  | 'TIMER_START'
  | 'TIMER_PAUSE'
  | 'TIMER_RESUME'
  | 'TIMER_STOP'
  | 'TIMER_EXTEND'
  | 'TIMER_REDUCE'
  | 'TIMER_MULTIPLY'
  | 'TIMER_RESTART'
  | 'TIMER_SKIP'
  | 'TIMER_SET_INTERVAL'
  | 'ROUTINE_CONTROL'
  | 'COOP_ACTION'
  | 'SENSOR_TOGGLE'
  | 'NAVIGATE'
  | 'INTERCEPT_STATUS'
  | 'REWARDS_ACTION'
  | 'SYSTEM_CONTROL'
  | 'ANALYTICS_ACTION';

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
  'Family Caregiving',
  'Health, Medical & Recovery',
  'Sports & Outdoor Recreation',
  'Business & Freelance Ops',
  'Spiritual & Cultural Practice',
  'Digital Wellbeing & Tech Hygiene',
  'Specialized Professions & Craft',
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
  ["DL-0001",0,"Wake Up & Stretch",["wake up stretch","morning stretch","just woke up","get out of bed stretch","bedside stretch"],"TASK_CREATE","Fitness",5,40,"Starting 5-minute Morning Stretch.","StretchHorizontal"],
  ["DL-0002",0,"Make Bed",["make my bed","make bed","fix the bed","tidy the bed","fold blanket"],"TASK_CREATE","Hygiene",3,15,"Starting 3-minute Make Bed.","Bed"],
  ["DL-0003",0,"Bed Made (Quick Log)",["bed made","made my bed","finished making bed","bed is done"],"TASK_LOG_QUICK","Hygiene",0,15,"Bed logged. Plus 15 coins!","Bed",{"actionType":"LOG_QUICK"}],
  ["DL-0004",0,"Brush Teeth",["brush teeth","brush my teeth","brushing timer","oral care","clean teeth"],"TASK_CREATE","Hygiene",2,15,"Starting 2-minute Brush Teeth.","Sparkles"],
  ["DL-0005",0,"Floss & Mouthwash",["floss teeth","flossing","mouthwash","tongue scraping","dental routine"],"TASK_CREATE","Hygiene",2,15,"Starting 2-minute Floss & Rinse.","Sparkles"],
  ["DL-0006",0,"Face Wash",["wash my face","face wash","freshen up","cleanse face"],"TASK_CREATE","Hygiene",3,15,"Starting 3-minute Face Wash.","Droplets"],
  ["DL-0007",0,"Morning Skincare",["morning skincare","skincare routine","apply sunscreen","moisturize face","skin care"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Skincare.","Sun"],
  ["DL-0008",0,"Quick Shower",["take a shower","quick shower","bath time","take a bath","going to shower","cold shower"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Shower.","ShowerHead"],
  ["DL-0009",0,"Long Bath & Hair Wash",["hair wash","wash my hair","shampoo and bath","long shower","relaxing bath"],"TASK_CREATE","Hygiene",20,15,"Starting 20-minute Hair Wash.","ShowerHead"],
  ["DL-0010",0,"Shave & Grooming",["shave","trim beard","beard grooming","grooming time","fix my hair"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Grooming.","Scissors"],
  ["DL-0011",0,"Get Dressed",["get dressed","getting ready","pick outfit","dress up for work","change clothes"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Get Dressed.","Shirt"],
  ["DL-0012",0,"Hair Care & Styling",["style hair","blow dry hair","comb hair","hair oil massage","hair care"],"TASK_CREATE","Hygiene",8,15,"Starting 8-minute Hair Styling.","Sparkles"],
  ["DL-0013",0,"Trim Nails",["cut nails","trim nails","nail care","manicure prep"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Nail Care.","Scissors"],
  ["DL-0014",0,"Take Vitamins & Meds",["took vitamins","take medicine","supplements done","log vitamins","morning pills done"],"TASK_LOG_QUICK","Hygiene",0,15,"Vitamins logged. Stay healthy!","Pill",{"actionType":"LOG_QUICK"}],
  ["DL-0015",0,"Weigh In",["check weight","weigh myself","logged my weight","morning weigh in"],"TASK_LOG_QUICK","Fitness",0,15,"Weigh-in logged!","Scale",{"actionType":"LOG_QUICK"}],
  ["DL-0016",1,"Drink Water",["drink water","hydrate","water break","glass of water","drink some water"],"TASK_CREATE","Hydration",1,15,"Starting 1-minute Hydration.","Droplets"],
  ["DL-0017",1,"Log Water (Quick)",["log water","drank water","finished my water","had a glass of water","water done"],"TASK_LOG_QUICK","Hydration",0,15,"Water logged. Plus 15 coins!","Droplets",{"actionType":"LOG_QUICK"}],
  ["DL-0018",1,"Warm Lemon Water",["warm water","lemon water","detox water","honey lemon water","morning warm water"],"TASK_CREATE","Hydration",3,15,"Starting 3-minute Lemon Water.","Droplets"],
  ["DL-0019",1,"Coffee Making",["make coffee","coffee making","brew coffee","pour over coffee","make espresso","cold coffee"],"TASK_CREATE","Hydration",6,15,"Starting 6-minute Coffee Making.","Coffee"],
  ["DL-0020",1,"Coffee Break",["coffee break","grab a coffee","drink coffee","caffeine break","have coffee"],"TASK_CREATE","Hydration",10,15,"Starting 10-minute Coffee Break.","Coffee"],
  ["DL-0021",1,"Chai / Tea Making",["make tea","make chai","boil chai","brew tea","masala chai","ginger tea"],"TASK_CREATE","Hydration",8,15,"Starting 8-minute Tea Making.","Coffee"],
  ["DL-0022",1,"Afternoon Tea Break",["afternoon tea","evening chai","tea break","chai break","have tea"],"TASK_CREATE","Hydration",15,15,"Starting 15-minute Tea Break.","Coffee"],
  ["DL-0023",1,"Green Tea / Herbal Tea",["green tea","steep herbal tea","chamomile tea","black tea","matcha prep"],"TASK_CREATE","Hydration",5,15,"Starting 5-minute Herbal Tea.","Leaf"],
  ["DL-0024",1,"Protein Shake / Smoothie",["make smoothie","protein shake","blend shake","banana shake","post workout shake"],"TASK_CREATE","Hydration",5,15,"Starting 5-minute Smoothie Prep.","Zap"],
  ["DL-0025",1,"Refill Water Bottle",["refill bottle","filled water bottle","refilled flask","water bottle full"],"TASK_LOG_QUICK","Hydration",0,15,"Bottle refilled. Plus 15 coins!","Droplets",{"actionType":"LOG_QUICK"}],
  ["DL-0026",1,"Electrolytes / ORS",["drink electrolytes","coconut water","buttermilk","nimbu pani","hydration drink"],"TASK_CREATE","Hydration",2,15,"Starting 2-minute Electrolytes.","Droplets"],
  ["DL-0027",2,"Breakfast Prep",["cook breakfast","make breakfast","make poha","make oats","make toast","breakfast cooking"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Breakfast Prep.","CookingPot"],
  ["DL-0028",2,"Eat Breakfast",["breakfast","eat breakfast","having breakfast","morning meal","breakfast time"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Breakfast.","Utensils"],
  ["DL-0029",2,"Mid-Morning Fruit",["eat fruit","fruit break","cut fruits","morning snack","eat apple"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Fruit Break.","Apple"],
  ["DL-0030",2,"Lunch Prep & Cooking",["cook lunch","make lunch","prepare lunch","chop vegetables","lunch cooking"],"TASK_CREATE","Hygiene",30,15,"Starting 30-minute Lunch Prep.","CookingPot"],
  ["DL-0031",2,"Lunch Break",["lunch","lunch break","eat lunch","having lunch","midday meal","lunch time"],"TASK_CREATE","Hygiene",30,15,"Starting 30-minute Lunch Break.","Utensils"],
  ["DL-0032",2,"Evening Snack",["evening snack","snack break","quick bite","eat nuts","have a snack"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Snack Break.","Apple"],
  ["DL-0033",2,"Dinner Cooking",["cook dinner","make dinner","prepare dinner","dinner prep","cooking food"],"TASK_CREATE","Hygiene",35,15,"Starting 35-minute Dinner Cooking.","CookingPot"],
  ["DL-0034",2,"Eat Dinner",["dinner","eat dinner","having dinner","dinner time","supper"],"TASK_CREATE","Hygiene",25,15,"Starting 25-minute Dinner.","Utensils"],
  ["DL-0035",2,"Weekly Meal Prep",["meal prep","prep meals for week","batch cooking","marinate food","prep ingredients"],"TASK_CREATE","Productivity",45,50,"Starting 45-minute Meal Prep.","CookingPot"],
  ["DL-0036",2,"Pack Tiffin / Lunchbox",["pack lunch","pack tiffin","prepare lunchbox","pack snacks for office"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Pack Lunchbox.","Package"],
  ["DL-0037",2,"Boiling / Simmering Timer",["boil pasta","boil rice","pressure cooker timer","simmer curry","boil milk","boil water"],"TASK_CREATE","Hygiene",12,15,"Starting 12-minute Cooking Timer.","AlarmClock"],
  ["DL-0038",2,"Baking / Oven Timer",["baking timer","oven timer","air fryer timer","bake cake","roast veggies"],"TASK_CREATE","Creativity",25,30,"Starting 25-minute Baking Timer.","Flame"],
  ["DL-0039",2,"Clean Kitchen Counter",["wipe kitchen counter","clean stove","kitchen cleanup","tidy kitchen"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Kitchen Wipe.","Sparkles"],
  ["DL-0040",2,"Unpack Groceries",["put away groceries","unpack groceries","organize fridge","stock pantry"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Unpack Groceries.","ShoppingBag"],
  ["DL-0041",3,"Wash Dishes",["wash dishes","do the dishes","clean utensils","clear the sink","load dishwasher"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Wash Dishes.","Droplets"],
  ["DL-0042",3,"Unload Dishwasher",["unload dishwasher","put dishes away","dry utensils","empty dish rack"],"TASK_CREATE","Hygiene",8,15,"Starting 8-minute Unload Dishes.","Utensils"],
  ["DL-0043",3,"Desk Reset",["clean desk","desk reset","tidy workspace","clear my table","organize desk","cable management"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Desk Reset.","Laptop"],
  ["DL-0044",3,"Room Tidy Up",["clean my room","tidy room","declutter bedroom","pick up clothes","quick room cleanup"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Room Tidy.","Bed"],
  ["DL-0045",3,"Sweep & Mop Floor",["sweep floor","mop floor","vacuum room","vacuuming","clean the floor"],"TASK_CREATE","Hygiene",20,15,"Starting 20-minute Floor Clean.","Sparkles"],
  ["DL-0046",3,"Dusting Furniture",["dust furniture","wipe shelves","clean monitors","dusting room","clean keyboard"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Dusting.","Sparkles"],
  ["DL-0047",3,"Start Laundry Load",["do laundry","wash clothes","start washing machine","sort laundry","load washer"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Laundry Prep.","WashingMachine"],
  ["DL-0048",3,"Hang / Dry Laundry",["hang clothes","dry laundry","put clothes in dryer","take clothes off line"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Hang Clothes.","Shirt"],
  ["DL-0049",3,"Fold & Put Away Clothes",["fold clothes","fold laundry","organize wardrobe","arrange closet","put clothes away"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Fold Clothes.","Shirt"],
  ["DL-0050",3,"Iron Clothes",["iron clothes","press shirt","steam outfit","ironing"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Ironing.","Shirt"],
  ["DL-0051",3,"Change Bed Sheets",["change bedsheets","fresh sheets","change pillow covers","wash bedding"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Change Sheets.","Bed"],
  ["DL-0052",3,"Bathroom Cleanup",["clean bathroom","clean sink","wipe mirror","washroom cleanup"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Bathroom Clean.","ShowerHead"],
  ["DL-0053",3,"Take Out Trash",["take out trash","emptied dustbin","throw garbage","trash done","change bin bag"],"TASK_LOG_QUICK","Hygiene",0,15,"Trash logged. Plus 15 coins!","Trash2",{"actionType":"LOG_QUICK"}],
  ["DL-0054",3,"Declutter Drawer / Shelf",["declutter drawer","organize shelf","clear clutter","sort junk drawer"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Declutter.","Layers"],
  ["DL-0055",3,"Sanitize Phone & Gadgets",["clean phone","wipe laptop","clean glasses","clean headphones"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Gadget Clean.","Smartphone"],
  ["DL-0056",4,"Water Plants",["water plants","water the plants","garden care","mist indoor plants","rooftop garden check"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Plant Care.","Sprout"],
  ["DL-0057",4,"Pruning & Soil Check",["prune plants","repot plant","check soil moisture","fertilize plants","tend garden"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Gardening.","Leaf"],
  ["DL-0058",4,"Feed Pet",["feed my pet","give pet food","pet feeding","fresh water for pet","feed veggies to pet"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Pet Feeding.","PawPrint"],
  ["DL-0059",4,"Pet Play & Bonding",["play with pet","pet bonding","cuddle pet","walk the dog","pet playtime"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Pet Time.","PawPrint"],
  ["DL-0060",4,"Clean Pet Habitat",["clean pet cage","change pet bedding","clean litter box","pet habitat cleanup"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Pet Cleanup.","PawPrint"],
  ["DL-0061",4,"Home Repair / DIY Fix",["fix something at home","home repair","diy fix","tighten screws","change light bulb","tool work"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute DIY Fix.","Hammer"],
  ["DL-0062",4,"Check Smart Home / Devices",["check home devices","charge batteries","check wifi router","smart home check"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Device Check.","Power"],
  ["DL-0063",5,"Daily Planning & Priorities",["plan my day","daily planning","set top 3 priorities","review today's schedule","morning planning"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Daily Plan.","Target"],
  ["DL-0064",5,"Inbox & Email Triage",["check emails","clear inbox","reply to emails","email sprint","inbox zero"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Email Triage.","Mail"],
  ["DL-0065",5,"Slack / Messages Catch-Up",["check slack","reply to messages","whatsapp work messages","team chat catchup"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Messages.","Users"],
  ["DL-0066",5,"Pomodoro Focus Sprint",["start pomodoro","pomodoro","25 minute focus","focus sprint","quick work block"],"TASK_CREATE","Productivity",25,50,"Starting 25-minute Pomodoro.","Clock"],
  ["DL-0067",5,"Deep Work Session",["deep work","start deep work","focus block","uninterrupted work","heavy focus"],"TASK_CREATE","Productivity",45,50,"Starting 45-minute Deep Work.","Flame"],
  ["DL-0068",5,"Extended Flow Block",["one hour focus","60 minute sprint","flow state","hour of deep work","long focus block"],"TASK_CREATE","Productivity",60,50,"Starting 60-minute Flow Block.","Zap"],
  ["DL-0069",5,"Coding & Development",["coding session","write code","software development","build feature","programming block"],"TASK_CREATE","Productivity",45,50,"Starting 45-minute Coding Sprint.","Code"],
  ["DL-0070",5,"Debugging & Bug Fixing",["debug code","fix bugs","troubleshooting","solve error","code review"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute Debugging.","Bug"],
  ["DL-0071",5,"System Design & Architecture",["system design","plan architecture","whiteboard session","design database","flow diagram"],"TASK_CREATE","Productivity",40,50,"Starting 40-minute Architecture.","Network"],
  ["DL-0072",5,"Documentation & Writing",["write docs","documentation","draft proposal","write report","update readme"],"TASK_CREATE","Productivity",25,50,"Starting 25-minute Writing.","FileCode"],
  ["DL-0073",5,"Meeting Preparation",["prep for meeting","prepare slides","review agenda","before client call"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Meeting Prep.","Presentation"],
  ["DL-0074",5,"Standup / Sync Call",["daily standup","team sync","quick call","huddle","client check in"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Standup.","Users"],
  ["DL-0075",5,"Client Presentation / Pitch",["client meeting","pitch call","demo session","zoom meeting","consultation call"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute Presentation.","Presentation"],
  ["DL-0076",5,"Client Outreach & Follow-Up",["follow up with clients","send leads","cold outreach","linkedin outreach","networking"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute Outreach.","Briefcase"],
  ["DL-0077",5,"File & Desktop Cleanup",["clean downloads folder","organize files","backup laptop","clear browser tabs","digital cleanup"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute File Cleanup.","FolderSync"],
  ["DL-0078",5,"End-of-Day Shutdown",["work shutdown","wrap up work","close tasks for today","plan tomorrow's work","end of day review"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Work Shutdown.","Sunset"],
  ["DL-0079",6,"Focused Study Block",["study session","start studying","study time","hit the books","college study"],"TASK_CREATE","Productivity",40,50,"Starting 40-minute Study Block.","GraduationCap"],
  ["DL-0080",6,"Exam Revision Sprint",["exam prep","revise notes","revision session","study for test","review chapters"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute Revision.","BookOpen"],
  ["DL-0081",6,"Flashcards & Active Recall",["flashcards","anki session","active recall","memorize formulas","quiz myself"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Active Recall.","BrainCircuit"],
  ["DL-0082",6,"Practice Problems / Mock Test",["solve problems","mock test","practice questions","dsa practice","leetcode sprint"],"TASK_CREATE","Productivity",45,50,"Starting 45-minute Practice Test.","ClipboardList"],
  ["DL-0083",6,"Deep Research & Papers",["research block","read research paper","literature review","deep research","topic research"],"TASK_CREATE","Productivity",35,50,"Starting 35-minute Research.","FlaskConical"],
  ["DL-0084",6,"Online Course / Lecture",["watch lecture","online course","video tutorial","take course notes","upskilling"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute Lecture.","School"],
  ["DL-0085",6,"Assignment & Homework",["do assignment","homework time","finish lab report","project submission"],"TASK_CREATE","Productivity",40,50,"Starting 40-minute Assignment.","ListChecks"],
  ["DL-0086",6,"Note Summarization",["summarize notes","make mind map","clean up notes","organize study notes"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Note Summary.","PenSquare"],
  ["DL-0087",7,"Expense & Budget Check",["check expenses","log spending","budget review","check bank balance","finance check"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Budget Check.","Wallet"],
  ["DL-0088",7,"Pay Bills & Invoices",["pay bills","pay electricity bill","send invoice","clear dues","credit card payment"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Bill Pay.","Receipt"],
  ["DL-0089",7,"Grocery List & Ordering",["order groceries","make grocery list","restock kitchen","buy vegetables","online grocery"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Grocery Order.","ShoppingCart"],
  ["DL-0090",7,"Book Travel / Tickets",["book tickets","plan trip","book train","book flight","check travel itinerary"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Travel Booking.","Plane"],
  ["DL-0091",7,"Appointments & Paperwork",["book doctor appointment","fill forms","renew insurance","paperwork","life admin"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Admin.","ClipboardList"],
  ["DL-0092",7,"Quick Errand Run",["run errands","go to market","pick up parcel","visit bank","pharmacy run"],"TASK_CREATE","Productivity",25,50,"Starting 25-minute Errand Run.","ShoppingBag"],
  ["DL-0093",7,"Package & Delivery Check",["received parcel","collected delivery","dropped off package","errand done"],"TASK_LOG_QUICK","Productivity",0,15,"Delivery task logged!","Package",{"actionType":"LOG_QUICK"}],
  ["DL-0094",8,"Pack Bag & Essentials",["pack my bag","pack laptop bag","check wallet and keys","prep backpack","pack for travel"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Pack Bag.","Briefcase"],
  ["DL-0095",8,"Morning Commute",["commute to office","drive to college","heading to work","bus commute","on the way"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute Commute.","Car"],
  ["DL-0096",8,"Podcast / Audiobook Commute",["listen to podcast","audiobook time","commute podcast","audio learning"],"TASK_CREATE","Creativity",25,30,"Starting 25-minute Audio Learn.","Headphones"],
  ["DL-0097",8,"Car / Bike Quick Wash",["wash car","clean bike","wipe dashboard","vehicle detailing","clean windshield"],"TASK_CREATE","Hygiene",20,15,"Starting 20-minute Vehicle Wash.","Car"],
  ["DL-0098",8,"Vehicle Check & Fuel",["check tire pressure","refuel car","check oil level","bike maintenance","garage check"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Vehicle Check.","Wrench"],
  ["DL-0099",9,"Warm-Up & Joint Mobility",["warm up","joint mobility","pre workout stretch","loosen up"],"TASK_CREATE","Fitness",8,40,"Starting 8-minute Warm-Up.","Activity"],
  ["DL-0100",9,"Desk Stretch & Neck Relief",["desk stretch","neck stretch","shoulder stretch","back stretch","stretch my body"],"TASK_CREATE","Fitness",5,40,"Starting 5-minute Desk Stretch.","StretchHorizontal"],
  ["DL-0101",9,"Strength / Gym Workout",["gym workout","lift weights","strength training","hit the gym","weight training"],"TASK_CREATE","Fitness",45,40,"Starting 45-minute Gym Workout.","Dumbbell"],
  ["DL-0102",9,"Home Bodyweight Workout",["start workout","home workout","exercise for 20 minutes","hiit workout","bodyweight circuit"],"TASK_CREATE","Fitness",20,40,"Starting 20-minute Workout.","Dumbbell"],
  ["DL-0103",9,"Quick Pushups / Squats",["did pushups","finished squats","quick stretch done","plank done","pullups done"],"TASK_LOG_QUICK","Fitness",0,40,"Fitness logged. Plus 40 coins!","Dumbbell",{"actionType":"LOG_QUICK"}],
  ["DL-0104",9,"Yoga Flow",["start yoga","morning yoga","surya namaskar","yoga session","flexibility flow"],"TASK_CREATE","Fitness",20,40,"Starting 20-minute Yoga Flow.","Activity"],
  ["DL-0105",9,"Morning / Evening Walk",["go for a walk","morning walk","evening walk","brisk walk","step count walk"],"TASK_CREATE","Fitness",20,40,"Starting 20-minute Walk.","Footprints"],
  ["DL-0106",9,"Post-Meal Walk",["walk after lunch","walk after dinner","digestion walk","short 10 minute walk"],"TASK_CREATE","Fitness",10,40,"Starting 10-minute Post-Meal Walk.","Footprints"],
  ["DL-0107",9,"Jogging / Running",["go for a run","jogging","morning run","cardio run","treadmill run"],"TASK_CREATE","Fitness",25,40,"Starting 25-minute Run.","Footprints"],
  ["DL-0108",9,"Cycling / Ride",["go cycling","bike ride","stationary bike","cardio ride"],"TASK_CREATE","Fitness",30,40,"Starting 30-minute Cycling.","Activity"],
  ["DL-0109",9,"Cool-Down Stretch",["cool down","post workout stretch","foam rolling","recovery stretch"],"TASK_CREATE","Fitness",8,40,"Starting 8-minute Cool-Down.","StretchHorizontal"],
  ["DL-0110",9,"Posture & Ergonomic Reset",["posture check","sit straight","fix my posture","ergonomic reset","standing desk mode"],"TASK_LOG_QUICK","Fitness",0,15,"Posture logged. Sit tall!","Activity",{"actionType":"LOG_QUICK"}],
  ["DL-0111",9,"Sunlight Break",["get sunlight","morning sun","step outside","balcony sunlight","vitamin d break"],"TASK_CREATE","Fitness",10,40,"Starting 10-minute Sunlight Break.","Sun"],
  ["DL-0112",10,"Mindfulness Meditation",["start meditation","meditate","mindfulness","10 minute meditation","sit in silence"],"TASK_CREATE","Meditation",10,30,"Starting 10-minute Meditation.","BrainCircuit"],
  ["DL-0113",10,"Quick Mental Reset",["quick meditation","5 minute calm","mental reset","clear my head","decompress"],"TASK_CREATE","Meditation",5,30,"Starting 5-minute Reset.","BrainCircuit"],
  ["DL-0114",10,"Box Breathing (Oxygenation)",["box breathing","deep breathing","oxygenation","pranayama","breathe in and out","calm anxiety"],"TASK_CREATE","Meditation",4,30,"Starting 4-minute Breathing.","Wind"],
  ["DL-0115",10,"Eye Exercise (20-20-20)",["eye exercise","eye strain break","rest my eyes","20 20 20 rule","screen break"],"TASK_CREATE","Hygiene",2,15,"Starting 2-minute Eye Exercise.","Eye"],
  ["DL-0116",10,"Goal Visualization",["start visualization","visualize goals","mental rehearsal","vision review","affirmations"],"TASK_CREATE","Productivity",10,30,"Starting 10-minute Visualization.","Target"],
  ["DL-0117",10,"Short Break",["short break","5 minute break","take a breather","quick rest","step away from screen"],"TASK_CREATE","Meditation",5,15,"Starting 5-minute Break.","Coffee"],
  ["DL-0118",10,"Long Recharge Break",["long break","15 minute break","recharge break","rest for 15 minutes"],"TASK_CREATE","Meditation",15,15,"Starting 15-minute Break.","Coffee"],
  ["DL-0119",10,"Power Nap",["power nap","take a nap","20 minute nap","afternoon nap","quick sleep"],"TASK_CREATE","Meditation",20,30,"Starting 20-minute Power Nap.","Moon"],
  ["DL-0120",10,"NSDR / Yoga Nidra",["nsdr","yoga nidra","deep rest","body scan relaxation"],"TASK_CREATE","Meditation",15,30,"Starting 15-minute NSDR.","Moon"],
  ["DL-0121",10,"Prayer / Gratitude Moment",["morning prayer","gratitude time","spiritual time","quiet reflection"],"TASK_CREATE","Meditation",10,30,"Starting 10-minute Gratitude.","Heart"],
  ["DL-0122",11,"Call Parents / Family",["call mom","call dad","call family","call home","check in with parents"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Family Call.","Phone"],
  ["DL-0123",11,"Catch Up with Friends",["call a friend","catch up with friends","text friends back","social check in"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Friend Call.","Users"],
  ["DL-0124",11,"Quality Family Time",["family time","hang out with family","dinner chat","sit with family"],"TASK_CREATE","Creativity",30,30,"Starting 30-minute Family Time.","Heart"],
  ["DL-0125",11,"Networking / Mentorship",["mentor call","community chat","reply to comments","developer community"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute Networking.","Users"],
  ["DL-0126",12,"Positive Book Reading",["start reading","read a book","reading time","read 10 pages","wisdom reading"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Reading.","BookOpen"],
  ["DL-0127",12,"Long Reading Session",["read for 30 minutes","deep reading","chapter reading","fiction reading"],"TASK_CREATE","Creativity",30,30,"Starting 30-minute Reading.","BookOpen"],
  ["DL-0128",12,"Morning / Evening Scribing",["start scribing","write journal","journaling","write diary","gratitude journal","daily reflection"],"TASK_CREATE","Creativity",10,30,"Starting 10-minute Journaling.","PenSquare"],
  ["DL-0129",12,"Brainstorming & Ideation",["brainstorming","ideation session","mind mapping","new ideas","creative thinking"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Brainstorm.","Lightbulb"],
  ["DL-0130",12,"Content Creation & Editing",["edit video","make thumbnail","write script","record podcast","content creation"],"TASK_CREATE","Creativity",40,30,"Starting 40-minute Creator Block.","Camera"],
  ["DL-0131",12,"Sketching & Design",["sketching","drawing","ui design","figma practice","digital art"],"TASK_CREATE","Creativity",25,30,"Starting 25-minute Design Time.","Palette"],
  ["DL-0132",12,"Music / Instrument Practice",["practice guitar","play piano","music practice","listen to music"],"TASK_CREATE","Creativity",20,30,"Starting 20-minute Music Practice.","Music"],
  ["DL-0133",12,"Maker / Hardware Tinkering",["3d printing","solder circuit","tinkering","hardware project","prototype build"],"TASK_CREATE","Creativity",35,30,"Starting 35-minute Maker Block.","Wrench"],
  ["DL-0134",12,"Language Practice",["practice language","duolingo","vocabulary practice","speaking practice"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Language Prep.","Languages"],
  ["DL-0135",12,"Timed Gaming Session",["gaming session","play games","sim racing","45 minutes gaming","play pc game"],"TASK_CREATE","Creativity",45,30,"Starting 45-minute Gaming.","Gamepad2"],
  ["DL-0136",13,"Night Skincare & Brush",["night skincare","brush before bed","wash face at night","bedtime hygiene"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Night Routine.","Moon"],
  ["DL-0137",13,"Prep Clothes & Bag for Tomorrow",["prep for tomorrow","set out clothes","lay out outfit","check tomorrow's calendar"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Tomorrow Prep.","Shirt"],
  ["DL-0138",13,"Digital Sunset (No Screens)",["digital sunset","no phone time","put phone away","screen off wind down","unplug"],"TASK_CREATE","Meditation",20,30,"Starting 20-minute Digital Sunset.","Power"],
  ["DL-0139",13,"Dim Lights & Bedroom Setup",["set alarm","dim lights","charge phone","lock doors","bedroom setup"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Sleep Setup.","Bed"],
  ["DL-0140",13,"Bedtime Wind-Down",["wind down","bedtime prep","getting ready for bed","sleep routine","calm before sleep"],"TASK_CREATE","Meditation",15,30,"Starting 15-minute Wind-Down.","Moon"],
  ["DL-0141",21,"Start Timer",["start timer","begin task","start the clock","let's go","run timer"],"TIMER_START","Productivity",0,0,"Timer started.","Play",{"actionType":"START"}],
  ["DL-0142",21,"Pause Timer",["pause timer","pause clock","hold on","wait a second","freeze timer"],"TIMER_PAUSE","Productivity",0,0,"Timer paused.","Clock",{"actionType":"PAUSE"}],
  ["DL-0143",21,"Resume Timer",["resume timer","unpause","keep going","continue session","back to work"],"TIMER_RESUME","Productivity",0,0,"Resuming timer.","Play",{"actionType":"RESUME"}],
  ["DL-0144",21,"Complete Task",["stop timer","finish task","mark complete","task done","wrap it up"],"TIMER_STOP","Productivity",0,0,"Task complete. Great work!","ListChecks",{"actionType":"COMPLETE"}],
  ["DL-0145",21,"Cancel / Reset Timer",["cancel timer","abort task","reset timer","discard clock"],"TIMER_STOP","Productivity",0,0,"Timer reset.","Power",{"actionType":"ABORT"}],
  ["DL-0146",21,"Extend +5 Minutes",["add 5 minutes","5 more minutes","extend by 5","give me 5 minutes"],"TIMER_EXTEND","Productivity",5,0,"Added 5 minutes.","Plus",{"actionType":"EXTEND"}],
  ["DL-0147",21,"Extend +10 Minutes",["add 10 minutes","10 more minutes","extend by 10","give me 10 minutes"],"TIMER_EXTEND","Productivity",10,0,"Added 10 minutes.","Plus",{"actionType":"EXTEND"}],
  ["DL-0148",21,"Extend +15 Minutes",["add 15 minutes","15 more minutes","extend by 15"],"TIMER_EXTEND","Productivity",15,0,"Added 15 minutes.","Plus",{"actionType":"EXTEND"}],
  ["DL-0149",21,"Set 5m Interval Chime",["remind me every 5 minutes","set interval 5 minutes","5 minute chimes"],"TIMER_SET_INTERVAL","Productivity",5,0,"Interval set to 5 minutes.","AlarmClock",{"actionType":"SET_INTERVAL"}],
  ["DL-0150",21,"Set 10m Interval Chime",["remind me every 10 minutes","set interval 10 minutes","10 minute chimes"],"TIMER_SET_INTERVAL","Productivity",10,0,"Interval set to 10 minutes.","AlarmClock",{"actionType":"SET_INTERVAL"}],
  ["DL-0151",21,"Open Routine Tuner",["tune my routine","open routine tuner","customize my schedule","launch schedule wizard"],"ROUTINE_CONTROL","Productivity",0,0,"Opening Routine Tuner.","SlidersHorizontal",{"actionType":"OPEN_TUNER_WIZARD"}],
  ["DL-0152",21,"Export .dm Routine",["export my routine","download dm file","save routine to device"],"ROUTINE_CONTROL","Productivity",0,0,"Exporting your .dm routine.","Download",{"actionType":"EXPORT_DM_FILE"}],
  ["DL-0153",21,"Find Focus Partner",["find focus partner","match me with a reformer","smart partner match","start co op"],"COOP_ACTION","Productivity",0,0,"Finding your focus partner.","Users",{"actionType":"FIND_MATCH"}],
  ["DL-0154",21,"Toggle Eye Tracking",["turn on eye tracking","enable gaze control","turn off eye tracking","hands free mode"],"SENSOR_TOGGLE","Hygiene",0,0,"Toggling gaze control.","Eye",{"actionType":"TOGGLE_EYE_TRACKING_ON","utteranceActionOverrides":{"turn on eye tracking":{"actionType":"TOGGLE_EYE_TRACKING_ON","sensorType":"eye_tracking","sensorState":"on"},"enable gaze control":{"actionType":"TOGGLE_EYE_TRACKING_ON","sensorType":"eye_tracking","sensorState":"on"},"turn off eye tracking":{"actionType":"TOGGLE_EYE_TRACKING_OFF","sensorType":"eye_tracking","sensorState":"off"},"hands free mode":{"actionType":"TOGGLE_EYE_TRACKING_TOGGLE","sensorType":"eye_tracking","sensorState":"toggle"}}}],
  ["DL-0155",21,"Toggle Ambient Audio",["turn on water sounds","enable breathing chimes","mute all audio","silent mode"],"SENSOR_TOGGLE","Meditation",0,0,"Updating ambient audio.","Volume2",{"actionType":"AUDIO_WATER_ON","utteranceActionOverrides":{"turn on water sounds":{"actionType":"AUDIO_WATER_ON","sensorType":"water_sounds","sensorState":"on"},"enable breathing chimes":{"actionType":"AUDIO_BREATHE_ON","sensorType":"breathing_chimes","sensorState":"on"},"mute all audio":{"actionType":"MUTE_ALL","sensorType":"ambient_noise","sensorState":"off"},"silent mode":{"actionType":"MUTE_ALL","sensorType":"ambient_noise","sensorState":"off"}}}],
  ["DL-0156",14,"Elder Medication Check",["check parents medicine","elder medication","give medicine to parents","mom dad meds","family medicine check"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Med Check.","PawPrint"],
  ["DL-0157",14,"Help Kids with Homework",["help with homework","teach kids","kids study time","help sibling study","tutoring kids"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute Homework Help.","Heart"],
  ["DL-0158",14,"School / Tiffin Prep",["pack school bag","get kids ready","school uniform prep","morning school routine","drop kids prep"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute School Prep.","Heart"],
  ["DL-0159",14,"Read Story to Kids",["bedtime story","read to kids","story time","children reading"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Story Time.","BookOpen"],
  ["DL-0160",14,"Visit Grandparents / Elders",["visit grandparents","sit with grandparents","talk to elders","spend time with dada dadi","elder care time"],"TASK_CREATE","Creativity",30,30,"Starting 30-minute Elder Visit.","Heart"],
  ["DL-0161",14,"Accompany Family to Clinic",["take parents to doctor","family hospital visit","clinic accompaniment","elder checkup"],"TASK_CREATE","Productivity",45,50,"Starting 45-minute Clinic Visit.","Pill"],
  ["DL-0162",14,"Family Check-In & Planning",["family meeting","plan weekend with family","discuss household tasks","family schedule sync"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Family Sync.","Heart"],
  ["DL-0163",15,"Check Blood Pressure",["check blood pressure","check bp","bp monitor","measure blood pressure","log bp"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute BP Check.","Stethoscope"],
  ["DL-0164",15,"Blood Sugar / Glucose Check",["check blood sugar","glucose test","sugar level check","glucometer check"],"TASK_CREATE","Hygiene",3,15,"Starting 3-minute Sugar Check.","Stethoscope"],
  ["DL-0165",15,"Steam Inhalation",["take steam","steam inhalation","sinus relief steam","vaporizer session","clear congestion"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Steam.","Coffee"],
  ["DL-0166",15,"Warm Salt Water Gargle",["salt water gargle","gargle for throat","sore throat care","warm gargle"],"TASK_CREATE","Hygiene",3,15,"Starting 3-minute Gargle.","Droplets"],
  ["DL-0167",15,"Eye Drops & Eye Care",["put eye drops","lubricating eye drops","used eye drops","eye drops done"],"TASK_LOG_QUICK","Hygiene",0,15,"Eye care logged. Plus 15!","Car",{"actionType":"LOG_QUICK"}],
  ["DL-0168",15,"Physiotherapy / Rehab Exercises",["physio exercises","physiotherapy","rehab workout","back pain exercises","knee rehab"],"TASK_CREATE","Fitness",20,40,"Starting 20-minute Rehab.","Stethoscope"],
  ["DL-0169",15,"Ice Pack / Heat Therapy",["ice pack","hot water bag","heating pad","cold compress","muscle recovery"],"TASK_CREATE","Meditation",15,30,"Starting 15-minute Recovery.","Stethoscope"],
  ["DL-0170",15,"Allergy / Evening Medication",["evening medicine","night pills done","took allergy meds","logged night medicine"],"TASK_LOG_QUICK","Hygiene",0,15,"Medication logged. Stay well!","PawPrint",{"actionType":"LOG_QUICK"}],
  ["DL-0171",15,"Therapy / Counseling Session",["therapy session","counseling call","mental health check","talk to therapist"],"TASK_CREATE","Meditation",45,30,"Starting 45-minute Therapy.","Stethoscope"],
  ["DL-0172",15,"Doctor / Telehealth Call",["doctor consultation","telehealth call","online doctor visit","medical checkup"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute Doctor Call.","Phone"],
  ["DL-0173",15,"Rest & Recovery Nap (Unwell)",["feeling unwell rest","sick rest","migraine rest","lie down and rest","recovery rest"],"TASK_CREATE","Meditation",30,30,"Starting 30-minute Recovery Rest.","Bed"],
  ["DL-0174",15,"First Aid / Dressing",["change bandage","clean wound","apply ointment","first aid care"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute First Aid.","Music"],
  ["DL-0175",16,"Badminton Session",["play badminton","badminton match","badminton court","shuttlecock practice"],"TASK_CREATE","Fitness",45,40,"Starting 45-minute Badminton.","Trophy"],
  ["DL-0176",16,"Cricket Nets / Practice",["play cricket","cricket nets","batting practice","bowling practice","turf cricket"],"TASK_CREATE","Fitness",45,40,"Starting 45-minute Cricket.","Trophy"],
  ["DL-0177",16,"Swimming Laps",["go swimming","swim laps","pool workout","swimming session"],"TASK_CREATE","Fitness",30,40,"Starting 30-minute Swimming.","Trophy"],
  ["DL-0178",16,"Jump Rope / Skipping",["jump rope","skipping rope","10 minute skipping","cardio skipping"],"TASK_CREATE","Fitness",10,40,"Starting 10-minute Jump Rope.","Trophy"],
  ["DL-0179",16,"Football / Turf Match",["play football","turf football","soccer practice","football match"],"TASK_CREATE","Fitness",60,40,"Starting 60-minute Football.","Trophy"],
  ["DL-0180",16,"Table Tennis / Indoor Sport",["table tennis","ping pong","play carrom","play chess","indoor sports"],"TASK_CREATE","Fitness",30,40,"Starting 30-minute Table Tennis.","Trophy"],
  ["DL-0181",16,"Trail Walk / Park Hike",["nature walk","park walk","trail hike","outdoor trek","green space walk"],"TASK_CREATE","Fitness",40,40,"Starting 40-minute Nature Walk.","Footprints"],
  ["DL-0182",16,"Pack Gym / Sports Bag",["pack gym bag","prep sports gear","pack workout clothes","gym shoes and bottle"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Gym Bag Prep.","Trophy"],
  ["DL-0183",16,"Core & Abs Circuit",["abs workout","core circuit","plank challenge","10 minute abs","core strength"],"TASK_CREATE","Fitness",12,40,"Starting 12-minute Core Circuit.","Trophy"],
  ["DL-0184",16,"Calisthenics / Pull-Up Bar",["calisthenics","pull up session","bar workout","street workout","bodyweight strength"],"TASK_CREATE","Fitness",25,40,"Starting 25-minute Calisthenics.","Trophy"],
  ["DL-0185",17,"Sales & Revenue Review",["check sales dashboard","review revenue","daily sales check","business metrics","check stripe"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Sales Review.","Briefcase"],
  ["DL-0186",17,"Team 1-on-1 Check-In",["team check in","1 on 1 meeting","intern sync","mentor team member","staff briefing"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute Team Sync.","Coffee"],
  ["DL-0187",17,"Hiring & Resume Screening",["review resumes","screen candidates","interview prep","hiring review","shortlist interns"],"TASK_CREATE","Productivity",25,50,"Starting 25-minute Hiring Block.","Briefcase"],
  ["DL-0188",17,"Customer Support Triage",["customer support","resolve tickets","reply to user queries","helpdesk triage","client support"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute Support.","Briefcase"],
  ["DL-0189",17,"QA Testing & Bug Hunt",["qa testing","test app build","manual testing","run test suite","check production bugs"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute QA Sprint.","Briefcase"],
  ["DL-0190",17,"Production Deployment",["deploy to production","push release","vercel deploy","firebase deploy","release build"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute Deployment.","Code"],
  ["DL-0191",17,"Product Roadmap & Strategy",["product roadmap","sprint planning","backlog grooming","feature planning","business strategy"],"TASK_CREATE","Productivity",35,50,"Starting 35-minute Strategy.","Briefcase"],
  ["DL-0192",17,"Marketing & Social Scheduling",["schedule social posts","write linkedin post","marketing campaign","ad analytics","brand content"],"TASK_CREATE","Creativity",25,30,"Starting 25-minute Marketing.","Briefcase"],
  ["DL-0193",17,"Vendor & Supplier Call",["call supplier","vendor follow up","order inventory","procurement call","check delivery status"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Vendor Call.","Phone"],
  ["DL-0194",17,"Accounting, GST & Tax Prep",["gst filing prep","bookkeeping","reconcile accounts","upload receipts","ca consultation prep"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute Accounting.","Briefcase"],
  ["DL-0195",17,"Proposal & Quotation Drafting",["create quote","send quotation","write client proposal","prepare estimate","scope of work"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute Proposal.","Briefcase"],
  ["DL-0196",17,"Competitor & Market Research",["market research","competitor analysis","industry news","product benchmarking"],"TASK_CREATE","Productivity",25,50,"Starting 25-minute Market Check.","PawPrint"],
  ["DL-0197",18,"Morning Puja / Lighting Diya",["morning puja","light diya","puja time","worship time","morning devotion"],"TASK_CREATE","Meditation",10,30,"Starting 10-minute Morning Puja.","Sun"],
  ["DL-0198",18,"Evening Aarti & Prayer",["evening aarti","evening prayer","sandhya prayer","night prayer","lighting incense"],"TASK_CREATE","Meditation",10,30,"Starting 10-minute Evening Prayer.","Sun"],
  ["DL-0199",18,"Mantra Chanting / Japa",["mantra chanting","japa meditation","chant om","spiritual chanting","mala meditation"],"TASK_CREATE","Meditation",15,30,"Starting 15-minute Chanting.","Sun"],
  ["DL-0200",18,"Sacred / Philosophy Reading",["read gita","spiritual reading","philosophy book","scripture reading","stoic reading"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Wisdom Read.","BookOpen"],
  ["DL-0201",18,"Temple / Quiet Sanctuary Visit",["visit temple","visit gurudwara","quiet sanctuary","peaceful visit"],"TASK_CREATE","Meditation",30,30,"Starting 30-minute Sanctuary Visit.","Sun"],
  ["DL-0202",18,"Volunteering & Community Help",["volunteer work","community service","help neighbor","donate items","charity prep"],"TASK_CREATE","Creativity",30,30,"Starting 30-minute Volunteering.","Sun"],
  ["DL-0203",19,"Unsubscribe Spam Emails",["unsubscribe newsletters","delete spam emails","clean gmail","email detox"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Inbox Detox.","Mail"],
  ["DL-0204",19,"Clean Phone Photo Gallery",["delete duplicate photos","clean phone storage","clear screenshots","organize phone photos"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Gallery Clean.","Phone"],
  ["DL-0205",19,"Update Apps & System OS",["update laptop","update phone apps","check windows update","system maintenance"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute System Update.","Smartphone"],
  ["DL-0206",19,"Password & Security Audit",["update passwords","check 2fa","security audit","clean browser extensions"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Security Check.","Smartphone"],
  ["DL-0207",19,"Charge Devices & Power Bank",["charge power bank","charge airpods","plug in laptop","charging all devices"],"TASK_LOG_QUICK","Hygiene",0,15,"Devices charging logged!","Smartphone",{"actionType":"LOG_QUICK"}],
  ["DL-0208",19,"Social Media Timed Break",["15 minutes instagram","timed youtube break","scroll limit","controlled social media","watch reels 10 minutes"],"TASK_CREATE","Creativity",15,15,"Starting 15-minute Social Limit.","Pill"],
  ["DL-0209",19,"Cloud Backup & Sync",["backup to drive","sync github repos","backup photos","export database backup"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Cloud Backup.","Smartphone"],
  ["DL-0210",2,"Soak Almonds / Lentils",["soak almonds","soak dal","soak chana","soak chia seeds","overnight oats prep"],"TASK_LOG_QUICK","Hygiene",0,15,"Soaking logged. Plus 15!","Utensils",{"actionType":"LOG_QUICK"}],
  ["DL-0211",2,"Wash Fruits & Vegetables",["wash vegetables","wash fruits","clean greens","rinse produce"],"TASK_CREATE","Hygiene",8,15,"Starting 8-minute Produce Wash.","Utensils"],
  ["DL-0212",2,"Knead Dough & Make Roti",["make roti","knead dough","make chapati","make paratha","dough prep"],"TASK_CREATE","Hygiene",20,15,"Starting 20-minute Roti Prep.","Utensils"],
  ["DL-0213",2,"Quick Noodles / Sandwich",["make maggi","make noodles","make sandwich","make salad","quick toast"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Quick Meal.","Utensils"],
  ["DL-0214",2,"Make Soup / Bowl",["make soup","heat soup","make khichdi","make upma","make daliya"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Soup Prep.","Utensils"],
  ["DL-0215",2,"Set Curd / Yogurt",["set curd","make dahi","warm milk for curd","ferment batter"],"TASK_LOG_QUICK","Hygiene",0,15,"Curd set logged!","Utensils",{"actionType":"LOG_QUICK"}],
  ["DL-0216",2,"Clean Fridge & Check Expiry",["clean fridge","throw expired food","organize refrigerator","defrost freezer"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Fridge Clean.","Utensils"],
  ["DL-0217",2,"Refill Spice & Pantry Jars",["refill spices","refill tea sugar","restock jars","organize pantry shelf"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Pantry Refill.","Utensils"],
  ["DL-0218",2,"Make Lassi / Chaas / Juice",["make lassi","make chaas","fresh juice","make cold brew","make iced coffee"],"TASK_CREATE","Hydration",5,15,"Starting 5-minute Drink Prep.","Utensils"],
  ["DL-0219",3,"Clean Balcony / Terrace",["clean balcony","sweep terrace","wash balcony floor","tidy patio"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Balcony Clean.","WashingMachine"],
  ["DL-0220",3,"Clean Microwave & Appliances",["clean microwave","descale kettle","clean mixer grinder","wipe toaster","clean coffee maker"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Appliance Clean.","WashingMachine"],
  ["DL-0221",3,"Clean AC / Water Filter",["clean ac filter","check water purifier","clean air purifier","clean ceiling fan"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Filter Clean.","Droplets"],
  ["DL-0222",3,"Polish & Clean Shoes",["clean sneakers","polish shoes","organize shoe rack","wipe boots"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Shoe Care.","WashingMachine"],
  ["DL-0223",3,"Sew / Mend Clothes",["sew a button","mend clothes","stitch tear","fix zipper"],"TASK_CREATE","Creativity",10,30,"Starting 10-minute Mending.","WashingMachine"],
  ["DL-0224",3,"Fold Towels & Linens",["fold towels","change hand towel","organize linens","wash curtains"],"TASK_CREATE","Hygiene",8,15,"Starting 8-minute Linen Fold.","WashingMachine"],
  ["DL-0225",3,"Evening Mosquito & Lock Check",["close windows","turn on mosquito repellent","lock main gate","check gas stove off"],"TASK_LOG_QUICK","Hygiene",0,15,"Home security check logged!","WashingMachine",{"actionType":"LOG_QUICK"}],
  ["DL-0226",7,"Barber / Salon Visit",["get haircut","visit barber","salon appointment","haircut time"],"TASK_CREATE","Hygiene",35,15,"Starting 35-minute Salon Visit.","Wallet"],
  ["DL-0227",7,"Dry Cleaning / Tailor Run",["drop dry cleaning","pick up dry cleaning","visit tailor","alter clothes"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute Service Run.","Footprints"],
  ["DL-0228",7,"Bank / ATM Errand",["atm cash withdrawal","deposit cheque","update passbook"],"TASK_CREATE","Productivity",25,50,"Starting 25-minute Bank Run.","Wallet"],
  ["DL-0229",7,"Courier / Post Office Drop",["send courier","post office visit","return amazon parcel","ship package"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute Courier Run.","Wallet"],
  ["DL-0230",7,"Hardware / Stationery Shopping",["hardware store","buy stationery","buy notebooks","electronics shop"],"TASK_CREATE","Productivity",25,50,"Starting 25-minute Supply Run.","Wallet"],
  ["DL-0231",7,"Mobile / WiFi / DTH Recharge",["recharge phone","pay wifi bill","renew subscription","fastag recharge"],"TASK_LOG_QUICK","Productivity",0,15,"Recharge task logged!","Wallet",{"actionType":"LOG_QUICK"}],
  ["DL-0232",7,"Car / Bike Service Drop-Off",["car service center","bike servicing","wheel alignment","mechanic visit","ecu diagnostics"],"TASK_CREATE","Productivity",40,50,"Starting 40-minute Service Drop.","Car"],
  ["DL-0233",12,"Photography & Photo Editing",["edit photos","lightroom session","camera practice","photo walk"],"TASK_CREATE","Creativity",30,30,"Starting 30-minute Photo Edit.","Palette"],
  ["DL-0234",12,"3D Printing & Slicing Prep",["slice 3d model","orca slicer","cad modeling","check 3d printer","change filament"],"TASK_CREATE","Creativity",25,30,"Starting 25-minute 3D Print Prep.","Palette"],
  ["DL-0235",12,"Drone / Electronics Build",["esp32 project","drone tuning","arduino coding","pcb assembly","iot prototype"],"TASK_CREATE","Creativity",40,30,"Starting 40-minute Hardware Build.","Palette"],
  ["DL-0236",12,"Blogging & Newsletter Writing",["write blog post","draft newsletter","medium article","creative writing"],"TASK_CREATE","Creativity",30,30,"Starting 30-minute Writing.","Palette"],
  ["DL-0237",12,"Chess / Puzzle / Sudoku",["solve sudoku","crossword puzzle","wordle break","brain teaser"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Brain Game.","Palette"],
  ["DL-0238",12,"Typing Speed Practice",["typing practice","monkeytype","improve typing speed","touch typing"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Typing Drill.","Palette"],
  ["DL-0239",12,"Watch Documentary / Learning Video",["watch documentary","ted talk","educational youtube","learn something new"],"TASK_CREATE","Creativity",25,30,"Starting 25-minute Documentary.","Palette"],
  ["DL-0240",12,"Cooking New Recipe",["try new recipe","experiment cooking","bake cookies","make homemade pizza"],"TASK_CREATE","Creativity",35,30,"Starting 35-minute Recipe Try.","CookingPot"],
  ["DL-0241",21,"Go Home / Dashboard",["go home","open dashboard","take me home","main screen","back to home"],"NAVIGATE","Productivity",0,0,"Opening home dashboard.","SlidersHorizontal"],
  ["DL-0242",21,"Open Daily Routine",["open routine","show my routine","today's schedule","view routine","check my schedule"],"NAVIGATE","Productivity",0,0,"Opening your routine.","SlidersHorizontal"],
  ["DL-0243",21,"Open Reformers League",["open reformers","go to reformers","show reformers league","community page"],"NAVIGATE","Productivity",0,0,"Opening Reformers League.","SlidersHorizontal"],
  ["DL-0244",21,"Open Rewards & Wallet",["open rewards","check my wallet","view my coins","achievement center","open badges"],"NAVIGATE","Productivity",0,0,"Opening Achievement Center.","SlidersHorizontal"],
  ["DL-0245",21,"Open Task Log Book",["open log book","show task log","open analytics","view my history","productivity logs"],"NAVIGATE","Productivity",0,0,"Opening Task Log Book.","BookOpen"],
  ["DL-0246",21,"Open Settings",["open settings","app settings","preferences","system config"],"NAVIGATE","Productivity",0,0,"Opening settings.","SlidersHorizontal"],
  ["DL-0247",21,"Check Time Remaining",["how much time is left","time remaining","minutes left","check the clock"],"INTERCEPT_STATUS","Productivity",0,0,"Checking remaining time.","SlidersHorizontal"],
  ["DL-0248",21,"Check Next Task",["what is my next task","what's next","upcoming task","next on my schedule"],"INTERCEPT_STATUS","Productivity",0,0,"Checking your next task.","SlidersHorizontal"],
  ["DL-0249",21,"Check Daily Progress & Streak",["what is my streak","my progress today","how many tasks done","check streak"],"INTERCEPT_STATUS","Productivity",0,0,"Checking your progress.","SlidersHorizontal"],
  ["DL-0250",21,"Check Coin Balance",["how many coins do i have","check coin balance","my slake coins","wallet balance"],"REWARDS_ACTION","Productivity",0,0,"Checking your coin balance.","SlidersHorizontal"],
  ["DL-0251",21,"Redeem Direct Payout",["redeem payout","withdraw coins","cash out coins","claim upi payout"],"REWARDS_ACTION","Productivity",0,0,"Opening payout window.","SlidersHorizontal"],
  ["DL-0252",21,"Switch to Morning Primer",["switch to morning primer","enable morning primer","morning primer mode"],"ROUTINE_CONTROL","Productivity",0,0,"Morning Primer active.","SlidersHorizontal"],
  ["DL-0253",21,"Switch to Evening Restorer",["switch to evening restorer","enable evening restorer","evening restorer mode"],"ROUTINE_CONTROL","Productivity",0,0,"Evening Restorer active.","SlidersHorizontal"],
  ["DL-0254",21,"Enable Smart Weave",["switch to smart weave","enable smart weave","jev smart weave"],"ROUTINE_CONTROL","Productivity",0,0,"Smart Weave schedule active.","SlidersHorizontal"],
  ["DL-0255",21,"Set Rest / Day Off Mode",["set today as day off","weekend mode","enable rest day","take day off"],"ROUTINE_CONTROL","Meditation",0,0,"Rest day routine applied.","SlidersHorizontal"],
  ["DL-0256",21,"Import .dm Routine File",["import dm file","load routine file","upload dm routine"],"ROUTINE_CONTROL","Productivity",0,0,"Opening routine importer.","SlidersHorizontal"],
  ["DL-0257",21,"Share Routine to Reformers",["share my routine","publish routine","share dm file"],"ROUTINE_CONTROL","Productivity",0,0,"Sharing routine with Reformers.","SlidersHorizontal"],
  ["DL-0258",21,"Coach Start Group Sprint",["coach start group sprint","start class timer","start co op sprint"],"COOP_ACTION","Productivity",0,0,"Group sprint started.","SlidersHorizontal"],
  ["DL-0259",21,"Coach Pause Group Timer",["coach pause group timer","pause class timer","pause co op"],"COOP_ACTION","Productivity",0,0,"Group timer paused.","SlidersHorizontal"],
  ["DL-0260",21,"Toggle Fullscreen / Zen Mode",["enter fullscreen","exit fullscreen","zen mode","distraction free mode"],"SYSTEM_CONTROL","Productivity",0,0,"Toggling focus display.","SlidersHorizontal"],
  ["DL-0261",21,"Read Weekly AI Insights",["read my insights","summarize my week","analyze my productivity","generate ai insights"],"ANALYTICS_ACTION","Productivity",0,0,"Reading your weekly summary.","BookOpen"],
  ["DL-0262",21,"Switch Assistant Voice",["switch to female voice","switch to male voice","talk faster","normal voice speed"],"SYSTEM_CONTROL","Productivity",0,0,"Updating assistant voice.","SlidersHorizontal"],
  ["DL-0263",21,"Dismiss / Close Modal",["close this","dismiss popup","never mind","go away"],"SYSTEM_CONTROL","Productivity",0,0,"Dismissed.","SlidersHorizontal"],
  ["DL-0264",0,"Oil Pulling Rinse",["oil pulling","coconut oil rinse","swish coconut oil","ayurvedic oral rinse"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Oil Pulling.","Sparkles"],
  ["DL-0265",0,"Tongue Scraping",["scrape tongue","cleaned tongue","tongue scraper done"],"TASK_LOG_QUICK","Hygiene",0,15,"Tongue cleaning logged!","Code",{"actionType":"LOG_QUICK"}],
  ["DL-0266",0,"Ice Water Face Dip",["ice face dip","cold water face plunge","ice roller face","depuff face"],"TASK_CREATE","Hygiene",2,15,"Starting 2-minute Ice Dip.","Droplets"],
  ["DL-0267",0,"Dry Brushing Skin",["dry brushing","skin dry brush","lymphatic brush","pre shower brush"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Dry Brushing.","Sparkles"],
  ["DL-0268",0,"Apply Facial Serum",["apply serum","vitamin c serum","niacinamide step","face serum"],"TASK_CREATE","Hygiene",2,15,"Starting 2-minute Serum Step.","Sparkles"],
  ["DL-0269",0,"Apply Sunscreen",["put on sunscreen","spf applied","sunblock done","reapply sunscreen"],"TASK_LOG_QUICK","Hygiene",0,15,"Sunscreen logged. Stay protected!","Sparkles",{"actionType":"LOG_QUICK"}],
  ["DL-0270",0,"Face Sheet Mask",["sheet mask","clay face mask","face pack timer","multani mitti mask"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Face Mask.","Sparkles"],
  ["DL-0271",0,"Face Exfoliation",["exfoliate face","face scrub","dead skin scrub","gentle peel"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Exfoliation.","Sparkles"],
  ["DL-0272",0,"Beard Oiling & Brushing",["beard oil","brush beard","beard balm","style my beard"],"TASK_CREATE","Hygiene",3,15,"Starting 3-minute Beard Care.","Sparkles"],
  ["DL-0273",0,"Eyebrow & Nose Trimming",["trim eyebrows","nose hair trim","ear trim","detail grooming"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Detail Trim.","Sparkles"],
  ["DL-0274",0,"Insert Contact Lenses",["put in contacts","wear contact lenses","clean contact lens case"],"TASK_CREATE","Hygiene",3,15,"Starting 3-minute Lens Prep.","Sparkles"],
  ["DL-0275",0,"Remove Contact Lenses",["take out contacts","remove lenses","soak contact lenses"],"TASK_CREATE","Hygiene",3,15,"Starting 3-minute Lens Removal.","Sparkles"],
  ["DL-0276",0,"Warm Foot Soak",["foot soak","epsom salt foot bath","soak tired feet","pedicure soak"],"TASK_CREATE","Meditation",15,30,"Starting 15-minute Foot Soak.","Sparkles"],
  ["DL-0277",0,"Heel & Foot Moisturizing",["pumice stone feet","foot cream","moisturize heels","cut toenails"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Foot Care.","Sparkles"],
  ["DL-0278",0,"Scalp Oil Massage",["champi","head massage","scalp oil massage","apply hair oil"],"TASK_CREATE","Meditation",15,30,"Starting 15-minute Champi.","Sparkles"],
  ["DL-0279",0,"Deep Hair Conditioning Mask",["hair mask timer","deep conditioner","leave in hair mask","hair spa at home"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Hair Mask.","Sparkles"],
  ["DL-0280",0,"Lip Scrub & Balm",["apply lip balm","lip scrub done","moisturize lips"],"TASK_LOG_QUICK","Hygiene",0,15,"Lip care logged!","Sparkles",{"actionType":"LOG_QUICK"}],
  ["DL-0281",0,"Hand & Cuticle Care",["apply hand cream","cuticle oil","file fingernails","hand moisturizer"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Hand Care.","Car"],
  ["DL-0282",0,"Body Lotion Application",["apply body lotion","moisturize skin","post shower lotion","body butter"],"TASK_CREATE","Hygiene",3,15,"Starting 3-minute Moisturize.","PawPrint"],
  ["DL-0283",0,"Open Curtains & Air Out Room",["open curtains","open windows","air out bedroom","morning ventilation"],"TASK_LOG_QUICK","Hygiene",0,15,"Fresh air logged!","Sparkles",{"actionType":"LOG_QUICK"}],
  ["DL-0284",0,"Pick Accessories & Watch",["put on watch","pick perfume","apply deodorant","wear accessories"],"TASK_CREATE","Hygiene",3,15,"Starting 3-minute Final Prep.","Sparkles"],
  ["DL-0285",0,"Daily Makeup Routine",["do makeup","morning makeup","put on eyeliner","light makeup"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Makeup.","Sparkles"],
  ["DL-0286",0,"Remove Makeup & Double Cleanse",["remove makeup","micellar water","double cleanse","cleansing balm"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Cleanse.","Sparkles"],
  ["DL-0287",0,"Cold Shower Plunge",["cold plunge","3 minute cold shower","ice cold shower","cold exposure"],"TASK_CREATE","Fitness",3,40,"Starting 3-minute Cold Plunge.","Sparkles"],
  ["DL-0288",0,"Wash Glasses & Sunglasses",["wash spectacles","wipe eyeglasses","clean sunglasses"],"TASK_LOG_QUICK","Hygiene",0,15,"Eyewear cleaned!","Sparkles",{"actionType":"LOG_QUICK"}],
  ["DL-0289",0,"Clean Comb & Hairbrush",["clean hairbrush","wash comb","clean makeup brushes","sanitize razor"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Brush Clean.","Sparkles"],
  ["DL-0290",0,"Retainer / Mouthguard Cleaning",["clean retainer","soak aligners","wash mouthguard","dental retainer"],"TASK_CREATE","Hygiene",3,15,"Starting 3-minute Retainer Clean.","Sparkles"],
  ["DL-0291",0,"Under-Eye Patches",["under eye patches","cucumber slices on eyes","eye gel mask"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Eye Patches.","Sparkles"],
  ["DL-0292",0,"Post-Commute Face Refresh",["freshen up after commute","wash hands and face","change into home clothes"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Refresh.","Car"],
  ["DL-0293",0,"Check Grooming Kit Restock",["check toothpaste and soap","restock bathroom essentials","check razor blades"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Kit Check.","Sparkles"],
  ["DL-0294",1,"French Press Coffee",["french press","steep french press","plunge coffee","french press brew"],"TASK_CREATE","Hydration",5,15,"Starting 5-minute French Press.","Coffee"],
  ["DL-0295",1,"AeroPress Coffee",["aeropress","make aeropress coffee","inverted aeropress"],"TASK_CREATE","Hydration",3,15,"Starting 3-minute AeroPress.","Coffee"],
  ["DL-0296",1,"Moka Pot Espresso",["moka pot","stovetop espresso","brew moka pot"],"TASK_CREATE","Hydration",6,15,"Starting 6-minute Moka Pot.","Coffee"],
  ["DL-0297",1,"South Indian Filter Coffee",["filter coffee","madras filter kaapi","coffee decoction","south indian coffee"],"TASK_CREATE","Hydration",10,15,"Starting 10-minute Filter Coffee.","Coffee"],
  ["DL-0298",1,"Iced Cold Brew Prep",["prep cold brew","strain cold brew","iced black coffee","iced americano"],"TASK_CREATE","Hydration",5,15,"Starting 5-minute Cold Brew.","Droplets"],
  ["DL-0299",1,"Cappuccino / Latte Frothing",["froth milk","make cappuccino","make latte","oat milk latte"],"TASK_CREATE","Hydration",6,15,"Starting 6-minute Latte Prep.","Droplets"],
  ["DL-0300",1,"Matcha Latte Whisk",["whisk matcha","iced matcha latte","hot matcha","japanese green tea"],"TASK_CREATE","Hydration",5,15,"Starting 5-minute Matcha Prep.","Coffee"],
  ["DL-0301",1,"Turmeric Milk (Haldi Doodh)",["haldi doodh","turmeric milk","golden milk","warm milk before bed"],"TASK_CREATE","Hydration",6,15,"Starting 6-minute Haldi Doodh.","Droplets"],
  ["DL-0302",1,"Tulsi Ginger Kadha",["make kadha","tulsi ginger tea","immunity tea","boil herbal kadha"],"TASK_CREATE","Hydration",10,15,"Starting 10-minute Kadha Brew.","Droplets"],
  ["DL-0303",1,"Kashmiri Kahwa",["make kahwa","kashmiri tea","saffron green tea","spiced tea"],"TASK_CREATE","Hydration",8,15,"Starting 8-minute Kahwa Brew.","Droplets"],
  ["DL-0304",1,"Jeera (Cumin) Water",["boil jeera water","cumin water","morning jeera drink","digestion water"],"TASK_CREATE","Hydration",5,15,"Starting 5-minute Jeera Water.","Droplets"],
  ["DL-0305",1,"Ajwain / Fennel Water",["ajwain water","saunf water","fennel seed tea","methi water"],"TASK_CREATE","Hydration",5,15,"Starting 5-minute Herbal Water.","Droplets"],
  ["DL-0306",1,"Cucumber Mint Infused Water",["infused water","cucumber mint water","spa water","fruit water pitcher"],"TASK_CREATE","Hydration",4,15,"Starting 4-minute Infused Water.","Droplets"],
  ["DL-0307",1,"Apple Cider Vinegar Drink",["apple cider vinegar","drank acv water","acv shot diluted"],"TASK_LOG_QUICK","Hydration",0,15,"ACV drink logged!","Droplets",{"actionType":"LOG_QUICK"}],
  ["DL-0308",1,"Chia Seed Hydration Drink",["chia seed water","sabja drink","basil seed water"],"TASK_CREATE","Hydration",5,15,"Starting 5-minute Chia Drink.","Droplets"],
  ["DL-0309",1,"Sattu Cooling Drink",["make sattu","sattu sharbat","namkeen sattu","roasted gram drink"],"TASK_CREATE","Hydration",5,15,"Starting 5-minute Sattu Drink.","Droplets"],
  ["DL-0310",1,"Fresh Orange / Citrus Juice",["squeeze orange juice","mosambi juice","fresh citrus juice","pomegranate juice"],"TASK_CREATE","Hydration",8,15,"Starting 8-minute Fresh Juice.","Droplets"],
  ["DL-0311",1,"Green Detox Smoothie",["green smoothie","spinach smoothie","veggie juice","abc juice"],"TASK_CREATE","Hydration",7,15,"Starting 7-minute Green Smoothie.","Droplets"],
  ["DL-0312",1,"Aam Panna / Bel Sharbat",["aam panna","bel sharbat","kokum sharbat","summer cooler drink"],"TASK_CREATE","Hydration",6,15,"Starting 6-minute Summer Cooler.","Droplets"],
  ["DL-0313",1,"Hot Chocolate / Cocoa",["hot chocolate","make cocoa","warm cocoa drink","spiced hot chocolate"],"TASK_CREATE","Hydration",6,15,"Starting 6-minute Hot Cocoa.","Droplets"],
  ["DL-0314",1,"Peppermint Digestion Tea",["peppermint tea","fresh mint tea","pudina tea","post meal tea"],"TASK_CREATE","Hydration",5,15,"Starting 5-minute Mint Tea.","Coffee"],
  ["DL-0315",1,"Hibiscus / Rose Tea",["hibiscus tea","rose petal tea","iced hibiscus","blue pea tea"],"TASK_CREATE","Hydration",5,15,"Starting 5-minute Floral Tea.","Coffee"],
  ["DL-0316",1,"Chamomile Bedtime Tea",["chamomile sleep tea","lavender bedtime tea","night herbal tea"],"TASK_CREATE","Meditation",6,30,"Starting 6-minute Sleep Tea.","Coffee"],
  ["DL-0317",1,"Warm Vegetable Broth",["vegetable broth","clear soup mug","sipping broth","warm rasam cup"],"TASK_CREATE","Hydration",8,15,"Starting 8-minute Warm Broth.","Droplets"],
  ["DL-0318",1,"Make Iced Tea Pitcher",["lemon iced tea","peach iced tea","brew iced tea"],"TASK_CREATE","Hydration",10,15,"Starting 10-minute Iced Tea.","Coffee"],
  ["DL-0319",1,"Mid-Afternoon Hydration Check",["afternoon water done","half liter done","2 liters water reached","hydration goal hit"],"TASK_LOG_QUICK","Hydration",0,15,"Afternoon hydration logged!","Droplets",{"actionType":"LOG_QUICK"}],
  ["DL-0320",1,"Wash Water Bottle & Flask",["wash water bottle","clean thermos","scrub sipper","sanitize copper bottle"],"TASK_CREATE","Hygiene",4,15,"Starting 4-minute Bottle Wash.","Droplets"],
  ["DL-0321",1,"Refill Ice Trays",["refill ice trays","fill ice cube tray","make ice"],"TASK_LOG_QUICK","Hydration",0,15,"Ice trays refilled!","Droplets",{"actionType":"LOG_QUICK"}],
  ["DL-0322",2,"Chop Onions & Garlic",["chop onions","peel garlic","dice tomatoes","mince ginger garlic"],"TASK_CREATE","Hygiene",8,15,"Starting 8-minute Prep Chop.","Utensils"],
  ["DL-0323",2,"Peel & Dice Potatoes",["peel potatoes","cut potatoes","dice veggies","prep stir fry veggies"],"TASK_CREATE","Hygiene",8,15,"Starting 8-minute Veggie Prep.","Utensils"],
  ["DL-0324",2,"Wash & Soak Rice",["wash rice","soak basmati rice","rinse rice","prep rice cooker"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Rice Prep.","Utensils"],
  ["DL-0325",2,"Cook Steamed Rice",["cook rice","jeera rice","steam rice","rice cooker timer"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Rice Timer.","Coffee"],
  ["DL-0326",2,"Cook Dal Tadka",["cook dal","make dal tadka","pressure cook lentils","make moong dal"],"TASK_CREATE","Hygiene",25,15,"Starting 25-minute Dal Cooking.","CookingPot"],
  ["DL-0327",2,"Cook Paneer Sabzi",["cook paneer","paneer butter masala","kadhai paneer","palak paneer","paneer bhurji"],"TASK_CREATE","Hygiene",25,15,"Starting 25-minute Paneer Prep.","CookingPot"],
  ["DL-0328",2,"Cook Seasonal Dry Sabzi",["make aloo gobi","cook bhindi","make mix veg","dry sabzi","cook cabbage"],"TASK_CREATE","Hygiene",20,15,"Starting 20-minute Sabzi Prep.","CookingPot"],
  ["DL-0329",2,"Cook Veg Pulao / Biryani",["make pulao","cook veg biryani","tehri cooking","one pot rice"],"TASK_CREATE","Hygiene",35,15,"Starting 35-minute Pulao Timer.","CookingPot"],
  ["DL-0330",2,"Cook Sambar",["make sambar","south indian sambar","cook drumstick sambar"],"TASK_CREATE","Hygiene",25,15,"Starting 25-minute Sambar Prep.","CookingPot"],
  ["DL-0331",2,"Cook Rasam",["make rasam","tomato rasam","pepper rasam"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Rasam Prep.","CookingPot"],
  ["DL-0332",2,"Make Kanda Poha",["cook poha","kanda poha","batata poha","indori poha"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Poha Prep.","Utensils"],
  ["DL-0333",2,"Make Rava Upma",["cook upma","suji upma","vermicelli upma","semiya upma"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Upma Prep.","Utensils"],
  ["DL-0334",2,"Make Besan / Moong Chilla",["make chilla","besan chilla","moong dal chilla","savory crepe"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Chilla Prep.","Utensils"],
  ["DL-0335",2,"Make Crispy Dosa / Uttapam",["make dosa","masala dosa","make uttapam","cook dosas"],"TASK_CREATE","Hygiene",20,15,"Starting 20-minute Dosa Prep.","Utensils"],
  ["DL-0336",2,"Steam Idli Batch",["steam idli","idli steamer timer","rava idli","dhokla steam timer"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Idli Steam.","Coffee"],
  ["DL-0337",2,"Make Stuffed Paratha",["aloo paratha","paneer paratha","gobi paratha","stuffed flatbread"],"TASK_CREATE","Hygiene",25,15,"Starting 25-minute Paratha Prep.","Utensils"],
  ["DL-0338",2,"Grind Fresh Chutney",["make chutney","mint chutney","coconut chutney","coriander chutney","peanut chutney"],"TASK_CREATE","Hygiene",8,15,"Starting 8-minute Chutney Prep.","Utensils"],
  ["DL-0339",2,"Make Cucumber / Boondi Raita",["make raita","cucumber raita","boondi raita","whisk curd"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Raita Prep.","Utensils"],
  ["DL-0340",2,"Toss Sprouts Salad",["sprouts salad","kachumber salad","chickpea salad","chop fresh salad"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Salad Prep.","Utensils"],
  ["DL-0341",2,"Make Oats / Porridge",["cook oatmeal","masala oats","porridge","rolled oats breakfast"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Oats Prep.","Utensils"],
  ["DL-0342",2,"Make Pancakes / Waffles",["make pancakes","banana pancakes","make waffles","french toast"],"TASK_CREATE","Creativity",20,30,"Starting 20-minute Pancake Prep.","Utensils"],
  ["DL-0343",2,"Make Avocado / Peanut Toast",["avocado toast","peanut butter toast","garlic bread toast","grilled cheese"],"TASK_CREATE","Hygiene",6,15,"Starting 6-minute Toast Prep.","Utensils"],
  ["DL-0344",2,"Make Pasta & Marinara",["cook pasta","white sauce pasta","red sauce pasta","pesto pasta","mac and cheese"],"TASK_CREATE","Hygiene",20,15,"Starting 20-minute Pasta Cook.","Utensils"],
  ["DL-0345",2,"Make Veg Stir-Fry / Noodles",["veg stir fry","hakka noodles","fried rice","chilli paneer","indo chinese cook"],"TASK_CREATE","Hygiene",20,15,"Starting 20-minute Stir-Fry.","Utensils"],
  ["DL-0346",2,"Make Tofu / Paneer Scramble",["tofu scramble","high protein scramble","saute tofu"],"TASK_CREATE","Hygiene",12,15,"Starting 12-minute Scramble.","Utensils"],
  ["DL-0347",2,"Roast Makhana / Peanuts",["roast makhana","fox nuts roast","roast peanuts","roast chickpeas","trail mix prep"],"TASK_CREATE","Hygiene",8,15,"Starting 8-minute Snack Roast.","Utensils"],
  ["DL-0348",2,"Air Fryer Snack Timer",["air fry potatoes","air fryer paneer","air fry veggies","crispy snacks"],"TASK_CREATE","Hygiene",12,15,"Starting 12-minute Air Fryer.","Utensils"],
  ["DL-0349",2,"Make Homemade Hummus / Dip",["make hummus","make guacamole","make salsa","make pesto sauce"],"TASK_CREATE","Creativity",10,30,"Starting 10-minute Dip Prep.","Utensils"],
  ["DL-0350",2,"Proof Bread / Pizza Dough",["proof dough","dough rising timer","pizza dough rest","ferment bread dough"],"TASK_CREATE","Creativity",45,30,"Starting 45-minute Dough Proof.","BookOpen"],
  ["DL-0351",2,"Bake Sourdough / Loaf Bread",["bake bread","sourdough bake","banana bread timer","bake muffins"],"TASK_CREATE","Creativity",35,30,"Starting 35-minute Bread Bake.","CookingPot"],
  ["DL-0352",2,"Bake Brownies / Cupcakes",["bake brownies","bake cupcakes","chocolate cake timer","cookie sheet timer"],"TASK_CREATE","Creativity",25,30,"Starting 25-minute Dessert Bake.","CookingPot"],
  ["DL-0353",2,"Make Indian Sweet / Kheer",["make kheer","suji halwa","gajar halwa","make payasam","seviyan"],"TASK_CREATE","Creativity",30,30,"Starting 30-minute Sweet Cook.","Utensils"],
  ["DL-0354",2,"Dry Roast & Grind Spices",["roast spices","grind garam masala","make sambar powder","roast cumin"],"TASK_CREATE","Hygiene",12,15,"Starting 12-minute Spice Prep.","Utensils"],
  ["DL-0355",2,"Make Ginger-Garlic Paste",["ginger garlic paste","prep tomato puree","freeze herbs","blanch spinach"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Paste Prep.","Utensils"],
  ["DL-0356",2,"Defrost Frozen Ingredients",["defrost peas","thaw frozen paneer","defrost meal","thaw berries"],"TASK_CREATE","Hygiene",20,15,"Starting 20-minute Defrost.","Utensils"],
  ["DL-0357",2,"Reheat Leftover Meal",["reheat food","heat leftovers","warm up lunch","microwave meal"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Reheat.","CookingPot"],
  ["DL-0358",2,"Boil Corn / Sweet Potato",["boil sweet corn","boil sweet potato","steam broccoli","steam momos"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Boil Timer.","CookingPot"],
  ["DL-0359",2,"Make Rajma / Chole Curry",["cook rajma","make chole","chana masala","black bean curry"],"TASK_CREATE","Hygiene",35,15,"Starting 35-minute Curry Cook.","Utensils"],
  ["DL-0360",2,"Make Kadhi Pakora",["cook kadhi","punjabi kadhi","simmer kadhi"],"TASK_CREATE","Hygiene",30,15,"Starting 30-minute Kadhi Cook.","Utensils"],
  ["DL-0361",2,"Make Wraps / Burrito Bowl",["paneer kathi roll","veg wrap","burrito bowl","taco assembly"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Wrap Prep.","Utensils"],
  ["DL-0362",2,"Make Homemade Pizza",["top pizza","bake pizza","pan pizza","cheese pizza timer"],"TASK_CREATE","Creativity",25,30,"Starting 25-minute Pizza Prep.","Utensils"],
  ["DL-0363",2,"Check Cooking Oil & Ghee Stock",["make homemade ghee","clarify butter","refill oil dispenser"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Stock Check.","CookingPot"],
  ["DL-0364",2,"Pickle / Achar Sun Drying",["instant pickle","green chilli pickle","sun dry papad","check pickle jar"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Pickle Prep.","Utensils"],
  ["DL-0365",2,"Set Dining Table",["set the table","lay out plates","serve food","prep dining table"],"TASK_CREATE","Hygiene",4,15,"Starting 4-minute Table Setup.","Utensils"],
  ["DL-0366",2,"Clear Table & Store Leftovers",["clear dining table","pack leftovers","put food in fridge","wipe dining table"],"TASK_CREATE","Hygiene",8,15,"Starting 8-minute Post-Meal Clear.","Utensils"],
  ["DL-0367",2,"Soak & Scrub Burnt Pan",["soak burnt pot","scrub kadhai","clean tawa","wash pressure cooker"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Pan Scrub.","Utensils"],
  ["DL-0368",2,"Sharpen Kitchen Knives",["sharpen knives","hone chef knife","oil wooden chopping board"],"TASK_CREATE","Hygiene",8,15,"Starting 8-minute Knife Care.","Utensils"],
  ["DL-0369",2,"Sanitize Chopping Board & Sponges",["sanitize cutting board","replace kitchen sponge","wash dishcloth"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Sanitize.","Utensils"],
  ["DL-0370",2,"Compost Kitchen Peels",["compost veggie peels","empty wet waste","separate organic waste"],"TASK_LOG_QUICK","Hygiene",0,15,"Kitchen compost logged!","Utensils",{"actionType":"LOG_QUICK"}],
  ["DL-0371",2,"Check Gas Cylinder & Regulator",["book gas cylinder","check gas regulator","turn off gas knob"],"TASK_LOG_QUICK","Hygiene",0,15,"Gas safety check logged!","Utensils",{"actionType":"LOG_QUICK"}],
  ["DL-0372",3,"Scrub Kitchen Sink & Tap",["scrub kitchen sink","polish faucet","clean sink strainer","baking soda sink clean"],"TASK_CREATE","Hygiene",8,15,"Starting 8-minute Sink Scrub.","WashingMachine"],
  ["DL-0373",3,"Clean Chimney / Exhaust Hood",["clean kitchen chimney","degrease exhaust hood","wash chimney mesh","clean exhaust fan"],"TASK_CREATE","Hygiene",20,15,"Starting 20-minute Chimney Clean.","WashingMachine"],
  ["DL-0374",3,"Deep Clean Gas Burners",["clean gas stove","soak gas burners","wipe hob glass","degrease stovetop"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Burner Clean.","WashingMachine"],
  ["DL-0375",3,"Wipe Kitchen Cabinets",["wipe kitchen cabinets","clean cupboard doors","organize kitchen shelves"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Cabinet Wipe.","WashingMachine"],
  ["DL-0376",3,"Organize Tupperware & Lids",["match tupperware lids","organize food boxes","declutter plastic containers"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Container Sort.","WashingMachine"],
  ["DL-0377",3,"Clean Toaster & Kettle",["empty toaster crumbs","clean electric kettle","clean sandwich maker","wipe air fryer basket"],"TASK_CREATE","Hygiene",8,15,"Starting 8-minute Small Appliance.","WashingMachine"],
  ["DL-0378",3,"Run Washer Drum Clean Cycle",["clean washing machine","descaling washer","clean washer filter","wipe rubber gasket"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Washer Care.","Footprints"],
  ["DL-0379",3,"Clean Dryer Lint Trap",["clean lint filter","empty dryer lint","check dryer vent"],"TASK_LOG_QUICK","Hygiene",0,15,"Lint trap cleaned!","WashingMachine",{"actionType":"LOG_QUICK"}],
  ["DL-0380",3,"Spot-Treat Clothing Stains",["treat stain","soak stained shirt","collar stain scrub","hand wash delicates"],"TASK_CREATE","Hygiene",8,15,"Starting 8-minute Stain Care.","WashingMachine"],
  ["DL-0381",3,"Sort Laundry by Color",["sort whites and darks","empty laundry hamper","separate gym clothes"],"TASK_CREATE","Hygiene",6,15,"Starting 6-minute Laundry Sort.","WashingMachine"],
  ["DL-0382",3,"Match Socks & Undergarments",["match socks","fold socks","organize innerwear drawer"],"TASK_CREATE","Hygiene",8,15,"Starting 8-minute Sock Sort.","WashingMachine"],
  ["DL-0383",3,"Hang Shirts & Trousers",["hang shirts","put clothes on hangers","arrange work outfits"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Hanging.","WashingMachine"],
  ["DL-0384",3,"Steam Formal Wear / Kurta",["steam kurta","steam blazer","garment steamer","prep formal outfit"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Garment Steam.","Coffee"],
  ["DL-0385",3,"Seasonal Wardrobe Swap",["pack winter jackets","unpack summer clothes","store woolens","reorganize almirah"],"TASK_CREATE","Hygiene",30,15,"Starting 30-minute Wardrobe Swap.","WashingMachine"],
  ["DL-0386",3,"Sort Clothes for Donation",["donate old clothes","declutter closet","bag unused clothes"],"TASK_CREATE","Hygiene",20,15,"Starting 20-minute Donation Sort.","WashingMachine"],
  ["DL-0387",3,"Dust Ceiling Fans & Lights",["dust ceiling fans","wipe light fixtures","remove cobwebs","clean chandeliers"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Fan Dusting.","WashingMachine"],
  ["DL-0388",3,"Clean Window Panes & Grills",["wash windows","wipe glass doors","clean window tracks","dust window blinds"],"TASK_CREATE","Hygiene",20,15,"Starting 20-minute Window Clean.","WashingMachine"],
  ["DL-0389",3,"Wipe Switches & Doorknobs",["wipe light switches","sanitize doorknobs","wipe door frames","clean baseboards"],"TASK_CREATE","Hygiene",8,15,"Starting 8-minute Surface Wipe.","WashingMachine"],
  ["DL-0390",3,"Vacuum Sofa & Cushions",["vacuum couch","clean sofa cushions","fluff throw pillows","lint roll sofa"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Sofa Vacuum.","WashingMachine"],
  ["DL-0391",3,"Shake Out Doormats & Rugs",["shake doormats","vacuum carpet","wash bath mats","spot clean rug"],"TASK_CREATE","Hygiene",8,15,"Starting 8-minute Rug Clean.","WashingMachine"],
  ["DL-0392",3,"Scrub Toilet & Bathroom Tiles",["scrub toilet","clean shower tiles","scrub grout","squeegee shower glass"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Bath Scrub.","WashingMachine"],
  ["DL-0393",3,"Unclog Bathroom Drain",["clear shower drain","clean hair trap","pour drain cleaner"],"TASK_CREATE","Hygiene",8,15,"Starting 8-minute Drain Clean.","WashingMachine"],
  ["DL-0394",3,"Refill Soaps & Toiletries",["refill hand wash","replace toilet paper","put out fresh towels","refill shampoo"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Bath Refill.","WashingMachine"],
  ["DL-0395",3,"Wash & Sanitize Trash Bins",["wash dustbin","sanitize trash can","line all bins"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Bin Wash.","Trash2"],
  ["DL-0396",3,"Sort Recycling & Cardboard",["flatten amazon boxes","sort dry waste","bundle newspapers","recycle plastic bottles"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Recycling.","Car"],
  ["DL-0397",3,"Living Room 10-Minute Reset",["tidy living room","put remotes away","clear coffee table","straighten hall"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Living Reset.","WashingMachine"],
  ["DL-0398",3,"Entryway & Shoe Rack Tidy",["tidy entryway","sweep front porch","line up shoes","organize umbrellas"],"TASK_CREATE","Hygiene",8,15,"Starting 8-minute Entryway Tidy.","WashingMachine"],
  ["DL-0399",3,"Dust Bookshelf & Collectibles",["dust bookshelf","arrange books","wipe tv stand","clean display models"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Shelf Dust.","BookOpen"],
  ["DL-0400",3,"Air Out Quilts & Rotate Mattress",["sun dry blankets","rotate mattress","vacuum mattress","wash pillow covers"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Bedding Care.","Bed"],
  ["DL-0401",3,"Wash Curtains & Drapes",["take down curtains","wash drapes","rehang curtains"],"TASK_CREATE","Hygiene",20,15,"Starting 20-minute Curtain Care.","WashingMachine"],
  ["DL-0402",3,"Organize Medicine Box",["check expired medicines","organize first aid kit","sort thermometer and strips"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Med Box Sort.","Pill"],
  ["DL-0403",3,"Organize Storage / Loft",["clean store room","organize attic boxes","label storage bins","clear garage clutter"],"TASK_CREATE","Hygiene",30,15,"Starting 30-minute Storage Sort.","WashingMachine"],
  ["DL-0404",4,"Replace Burnt-Out LED Bulb",["replace light bulb","change tube light","install smart bulb"],"TASK_CREATE","Productivity",5,50,"Starting 5-minute Bulb Swap.","Wrench"],
  ["DL-0405",4,"Tighten Loose Hinges & Screws",["tighten door hinges","fix loose handle","tighten chair screws","fix wobbly table"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Screw Fix.","Wrench"],
  ["DL-0406",4,"Oil Squeaky Doors & Locks",["oil squeaky door","lubricate padlock","wd40 door hinges","oil sliding window"],"TASK_CREATE","Productivity",8,50,"Starting 8-minute Door Oil.","Wrench"],
  ["DL-0407",4,"Inspect Under-Sink Plumbing",["check under sink leaks","inspect bathroom pipes","fix dripping tap","replace tap washer"],"TASK_CREATE","Productivity",8,50,"Starting 8-minute Leak Check.","Wrench"],
  ["DL-0408",4,"Test Smoke & CO Alarms",["test smoke detector","check fire alarm","check fire extinguisher"],"TASK_CREATE","Productivity",5,50,"Starting 5-minute Safety Test.","Wrench"],
  ["DL-0409",4,"Replace Remote & Clock Batteries",["change ac remote battery","replace wall clock battery","swap mouse battery"],"TASK_CREATE","Productivity",5,50,"Starting 5-minute Battery Swap.","Wrench"],
  ["DL-0410",4,"Hang Picture Frame / Wall Art",["hang wall frame","mount shelf","install wall hooks","drill wall anchor"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Wall Hang.","Wrench"],
  ["DL-0411",4,"Patch & Touch-Up Wall Paint",["touch up wall paint","patch nail hole","apply wall putty","paint door trim"],"TASK_CREATE","Creativity",25,30,"Starting 25-minute Paint Touchup.","Wrench"],
  ["DL-0412",4,"Weatherstrip Doors & Windows",["seal window draft","install door sweep","apply silicone caulk","check mosquito net"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Draft Seal.","Wrench"],
  ["DL-0413",4,"Clear Terrace / Balcony Drains",["clear roof drain","clean rainwater gutter","check monsoon drainage"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Drain Clear.","Wrench"],
  ["DL-0414",4,"Assemble Flat-Pack Furniture",["assemble ikea furniture","build office chair","assemble bookshelf","setup standing desk"],"TASK_CREATE","Productivity",40,50,"Starting 40-minute Assembly.","Wrench"],
  ["DL-0415",4,"Organize Toolbox & Hardware",["organize toolbox","sort screws and bolts","charge power drill","clean hand tools"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Toolbox Sort.","Wrench"],
  ["DL-0416",4,"Check Inverter & UPS Battery",["check inverter battery water","top up distilled water","test ups backup","check mcb panel"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Power Check.","Wrench"],
  ["DL-0417",4,"Check Overhead Water Tank",["check water tank","test tank overflow alarm","turn on water motor","check ro tds"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Tank Check.","Droplets"],
  ["DL-0418",4,"Read Utility Meters",["read electricity meter","check gas meter","log solar generation"],"TASK_LOG_QUICK","Productivity",0,15,"Meter reading logged!","BookOpen",{"actionType":"LOG_QUICK"}],
  ["DL-0419",4,"Pest Control & Prevention",["spray ant repellent","place cockroach gel","check standing water","refill liquid vaporizer"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Pest Check.","Wrench"],
  ["DL-0420",4,"Power Wash Driveway / Patio",["pressure wash porch","wash garage floor","hose down courtyard"],"TASK_CREATE","Hygiene",30,15,"Starting 30-minute Pressure Wash.","Car"],
  ["DL-0421",4,"Service Room Heater / Cooler",["clean desert cooler pads","clean room heater","switch ceiling fan direction"],"TASK_CREATE","Hygiene",20,15,"Starting 20-minute Seasonal Prep.","Wrench"],
  ["DL-0422",4,"Install Smart Plug / Sensor",["pair smart plug","mount motion sensor","setup smart switch","configure iot relay"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Smart Setup.","Wrench"],
  ["DL-0423",4,"Check CCTV & Security Locks",["check cctv cameras","verify camera sd card","test smart door lock"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Security Check.","Wrench"],
  ["DL-0424",4,"Mist Indoor Foliage & Ferns",["spray money plant","humidify ferns","mist moss rose"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Plant Mist.","Wrench"],
  ["DL-0425",4,"Deadhead Dried Flowers",["remove dead leaves","deadhead roses","trim yellow leaves","pinch herbs"],"TASK_CREATE","Creativity",10,30,"Starting 10-minute Flower Care.","Wrench"],
  ["DL-0426",4,"Weed Garden Beds & Pots",["pull weeds","weed garden pots","loosen topsoil","aerate planter soil"],"TASK_CREATE","Fitness",15,40,"Starting 15-minute Weeding.","Bed"],
  ["DL-0427",4,"Add Vermicompost & Fertilizer",["add compost to pots","fertilize rooftop garden","add liquid fertilizer","mulch soil"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Feeding Plants.","Wrench"],
  ["DL-0428",4,"Apply Neem Oil Pest Spray",["spray neem oil","check leaves for mealybugs","treat plant pests"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Neem Spray.","Wrench"],
  ["DL-0429",4,"Propagate Plant Cuttings",["take stem cuttings","change propagation water","rooting hormone dip","propagate pothos"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Propagation.","Sprout"],
  ["DL-0430",4,"Sow Vegetable & Flower Seeds",["plant seeds","prep seedling tray","transplant saplings","sow coriander seeds"],"TASK_CREATE","Creativity",20,30,"Starting 20-minute Seed Sowing.","Sprout"],
  ["DL-0431",4,"Stake & Tie Climbing Vines",["stake tomato plant","tie climbing vines","fix moss pole"],"TASK_CREATE","Creativity",10,30,"Starting 10-minute Vine Support.","Wrench"],
  ["DL-0432",4,"Wipe Dusty Plant Leaves",["wipe monstera leaves","clean dusty plants","drain plant saucers"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Leaf Wipe.","Sprout"],
  ["DL-0433",4,"Harvest Homegrown Herbs",["pick fresh mint","harvest curry leaves","pick cherry tomatoes","harvest basil"],"TASK_CREATE","Creativity",8,30,"Starting 8-minute Garden Harvest.","Wrench"],
  ["DL-0434",4,"Turn & Aerate Compost Bin",["turn compost pile","add dry leaves to compost","check compost moisture"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Compost Turn.","Wrench"],
  ["DL-0435",4,"Check Smart Garden Telemetry",["check soil moisture sensor","test drip irrigation","check garden esp32","calibrate watering pump"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Telemetry.","Sprout"],
  ["DL-0436",4,"Refill Bird Feeder & Water",["fill bird feeder","change birdbath water","put water for birds"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Bird Care.","Droplets"],
  ["DL-0437",4,"Brush & Groom Pet Fur",["brush pet fur","comb dog coat","groom rabbit fur","brush guinea pig"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Pet Groom.","PawPrint"],
  ["DL-0438",4,"Clip Pet Nails",["trim pet nails","clip guinea pig nails","trim dog claws"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Pet Nails.","PawPrint"],
  ["DL-0439",4,"Wash Pet Food & Water Bowls",["wash pet bowls","clean pet water bottle","scrub feeding dish"],"TASK_CREATE","Hygiene",6,15,"Starting 6-minute Pet Bowls.","Droplets"],
  ["DL-0440",4,"Prep Fresh Veggies & Hay for Pet",["chop veggies for guinea pig","refill timothy hay","prep rabbit greens","give vitamin c treat"],"TASK_CREATE","Hygiene",8,15,"Starting 8-minute Pet Meal.","PawPrint"],
  ["DL-0441",4,"Wash Pet Fleece & Toys",["wash pet fleece liner","wash dog bed","sanitize pet toys"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Pet Laundry.","PawPrint"],
  ["DL-0442",4,"Pet Health & Weight Check",["weigh pet","check pet teeth and coat","give pet dewormer","book vet checkup"],"TASK_CREATE","Hygiene",8,15,"Starting 8-minute Pet Check.","PawPrint"],
  ["DL-0443",4,"Set Up Pet Floor Time / Playpen",["pet floor time","setup playpen","pet enrichment toys","train dog commands"],"TASK_CREATE","Creativity",20,30,"Starting 20-minute Floor Time.","PawPrint"],
  ["DL-0444",5,"Git Sync & Branch Cleanup",["git pull main","rebase feature branch","prune old branches","sync git repo"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Git Sync.","Code"],
  ["DL-0445",5,"Pull Request Code Review",["review pull requests","github pr review","leave review comments","merge approved pr"],"TASK_CREATE","Productivity",25,50,"Starting 25-minute Code Review.","Code"],
  ["DL-0446",5,"Resolve Git Merge Conflicts",["fix merge conflicts","resolve git conflict","cherry pick commits"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute Conflict Fix.","Code"],
  ["DL-0447",5,"Write Unit Tests",["write unit tests","jest test suite","vitest coverage","pytest unit tests"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute Unit Tests.","Laptop"],
  ["DL-0448",5,"Write E2E / Integration Tests",["playwright tests","cypress e2e","api integration test","test user flows"],"TASK_CREATE","Productivity",35,50,"Starting 35-minute E2E Tests.","Laptop"],
  ["DL-0449",5,"Run Linter & TypeScript Audit",["fix typescript errors","run eslint","remove any types","run next build check"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Typecheck.","Footprints"],
  ["DL-0450",5,"Frontend Component Build",["build react component","tailwind styling","framer motion animation","dark mode ui"],"TASK_CREATE","Productivity",40,50,"Starting 40-minute UI Build.","Laptop"],
  ["DL-0451",5,"Mobile Responsive Polish",["fix mobile layout","test viewport breakpoints","check safari mobile ui","pwa responsive check"],"TASK_CREATE","Productivity",25,50,"Starting 25-minute Mobile Polish.","Laptop"],
  ["DL-0452",5,"Backend API Endpoint Build",["build nextjs api route","write server action","flask endpoint","rest api integration"],"TASK_CREATE","Productivity",40,50,"Starting 40-minute API Build.","Code"],
  ["DL-0453",5,"API Testing in Postman / Thunder",["test api endpoints","postman collection","verify webhook payload","check cors headers"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute API Testing.","Code"],
  ["DL-0454",5,"Database Schema & Indexing",["firestore security rules","create composite index","sql schema migration","optimize db queries"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute DB Schema.","Laptop"],
  ["DL-0455",5,"Web Performance & Lighthouse",["run lighthouse audit","core web vitals","bundle size analyzer","optimize image loading"],"TASK_CREATE","Productivity",25,50,"Starting 25-minute Perf Audit.","Laptop"],
  ["DL-0456",5,"Dependency & Security Audit",["npm audit fix","update packages","rotate api keys","check env secrets"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Security Audit.","Laptop"],
  ["DL-0457",5,"CI/CD Pipeline Configuration",["github actions workflow","fix build pipeline","configure vercel env","dockerize app"],"TASK_CREATE","Productivity",25,50,"Starting 25-minute CI/CD.","Laptop"],
  ["DL-0458",5,"Check Error Logs & Monitoring",["check sentry errors","inspect vercel logs","firebase crashlytics","server uptime check"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Log Check.","Laptop"],
  ["DL-0459",5,"Cloud Billing & Quota Check",["check firebase usage","google cloud billing","api rate limit check","aws cost explorer"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Quota Check.","Laptop"],
  ["DL-0460",5,"AI Prompt Engineering & Evals",["tune system prompt","run eval benchmarks","test jev contracts","reduce hallucination"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute Prompt Evals.","Laptop"],
  ["DL-0461",5,"Embedding & Vector Index Tuning",["tune cosine threshold","test embeddinggemma","webgpu benchmark","curate voice dataset"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute Vector Tuning.","Bed"],
  ["DL-0462",5,"Wix Velo / Apps Script Automation",["wix velo script","google apps script","automate spreadsheet","webhook workflow"],"TASK_CREATE","Productivity",35,50,"Starting 35-minute Automation.","Laptop"],
  ["DL-0463",5,"Linux / Dev Environment Maintenance",["update distrobox","configure vs code","clean docker images","setup ssh keys"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute Dev Env.","Laptop"],
  ["DL-0464",5,"Write Release Notes & Changelog",["write release notes","update changelog","tag github release","document breaking changes"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Changelog.","BookOpen"],
  ["DL-0465",5,"Issue Triage & Ticket Grooming",["triage github issues","update jira board","clean linear backlog","estimate story points"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute Triage.","Laptop"],
  ["DL-0466",5,"Pair Programming Session",["pair programming","live share coding","co debug session","architecture pairing"],"TASK_CREATE","Productivity",45,50,"Starting 45-minute Pair Coding.","Laptop"],
  ["DL-0467",5,"Read Tech Blogs & Changelogs",["read hacker news","read engineering blog","check nextjs release","ai research papers"],"TASK_CREATE","Creativity",20,30,"Starting 20-minute Tech Reading.","BookOpen"],
  ["DL-0468",5,"Refactor Legacy Module",["refactor code","clean up tech debt","remove dead code","simplify state hooks"],"TASK_CREATE","Productivity",40,50,"Starting 40-minute Refactor.","Laptop"],
  ["DL-0469",17,"CRM Pipeline & Lead Update",["update crm","qualify leads","log client calls","review sales funnel"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute CRM Update.","Briefcase"],
  ["DL-0470",17,"Build Investor / Client Pitch Deck",["design pitch deck","update investor slides","refine startup deck","company profile slides"],"TASK_CREATE","Creativity",40,30,"Starting 40-minute Pitch Deck.","Briefcase"],
  ["DL-0471",17,"Rehearse Pitch Presentation",["rehearse pitch","practice demo script","time sales pitch","dry run presentation"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute Pitch Practice.","Briefcase"],
  ["DL-0472",17,"Review Contracts & NDAs",["review client contract","sign nda","draft service agreement","check terms of service"],"TASK_CREATE","Productivity",25,50,"Starting 25-minute Legal Review.","Briefcase"],
  ["DL-0473",17,"Client Onboarding & Kickoff",["onboard new client","send kickoff email","create client folder","collect brand assets"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute Onboarding.","Briefcase"],
  ["DL-0474",17,"Collect Testimonials & Case Study",["ask for client review","write case study","publish testimonial","google review request"],"TASK_CREATE","Creativity",20,30,"Starting 20-minute Case Study.","BookOpen"],
  ["DL-0475",17,"SEO & Search Console Audit",["check google analytics","search console audit","optimize meta tags","keyword research"],"TASK_CREATE","Productivity",25,50,"Starting 25-minute SEO Audit.","Briefcase"],
  ["DL-0476",17,"Paid Ads Campaign Review",["check meta ads","google ads optimization","review ad spend","pause low roas ads"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute Ads Review.","Briefcase"],
  ["DL-0477",17,"Record Product Loom Demo",["record loom video","product walkthrough","screen record feature","client update video"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Demo Record.","Briefcase"],
  ["DL-0478",17,"Write Email Newsletter",["schedule email blast","write launch announcement","drip campaign copy"],"TASK_CREATE","Creativity",30,30,"Starting 30-minute Newsletter.","Mail"],
  ["DL-0479",17,"Invoice Generation & Follow-Up",["generate client invoice","chase overdue payment","payment reminder email","confirm wire transfer"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Invoicing.","Briefcase"],
  ["DL-0480",17,"Monthly Burn & Cashflow Check",["check runway","review monthly burn","update p and l sheet","profit margin check"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute Cashflow.","Briefcase"],
  ["DL-0481",17,"Payroll & Stipend Processing",["process payroll","transfer intern stipends","verify attendance sheet","approve reimbursements"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute Payroll.","Music"],
  ["DL-0482",17,"Shop / Workshop Bay Inspection",["inspect washing bay","check detailing supplies","workshop quality check","check cafe kitchen"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute Bay Check.","Briefcase"],
  ["DL-0483",17,"Inventory Stock Count",["count inventory","check stock levels","reorder consumables","audit store stock"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute Stock Count.","Briefcase"],
  ["DL-0484",17,"Write Standard Operating Procedure",["write sop","document process","create training checklist","update staff handbook"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute SOP Draft.","Briefcase"],
  ["DL-0485",17,"Quarterly OKR & Goal Review",["review quarterly okrs","set monthly kpis","company retrospective","milestone review"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute OKR Review.","Briefcase"],
  ["DL-0486",17,"Expert Consultation Call Prep",["consultation call prep","research network call","review interview topics","prep expert notes"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Consult Prep.","Phone"],
  ["DL-0487",17,"Update Portfolio & LinkedIn Profile",["update portfolio site","refresh linkedin bio","update resume","add recent projects"],"TASK_CREATE","Creativity",25,30,"Starting 25-minute Portfolio.","Briefcase"],
  ["DL-0488",17,"Startup Compliance & Filings",["mca compliance check","startup india portal","trademark status check","renew domain and ssl"],"TASK_CREATE","Productivity",25,50,"Starting 25-minute Compliance.","Briefcase"],
  ["DL-0489",6,"Read Textbook Chapter",["read textbook","highlight key concepts","study unit one"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute Textbook Read.","BookOpen"],
  ["DL-0490",6,"Make Cornell / Visual Notes",["make cornell notes","create revision sheet","draw concept map","handwritten study notes"],"TASK_CREATE","Creativity",25,30,"Starting 25-minute Note Making.","BookOpen"],
  ["DL-0491",6,"Build Formula Cheat Sheet",["formula cheat sheet","list key theorems","memorize equations","quick reference sheet"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute Formula Sheet.","BookOpen"],
  ["DL-0492",6,"Discrete Math & Logic Proofs",["discrete math practice","solve recurrence relations","graph theory practice","logic proofs"],"TASK_CREATE","Productivity",35,50,"Starting 35-minute Math Proofs.","BookOpen"],
  ["DL-0493",6,"Computer Networks & Subnetting",["practice subnetting","study osi layers","routing algorithms","tcp congestion study"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute Networks Study.","BookOpen"],
  ["DL-0494",6,"Cloud Computing & AWS Study",["study cloud computing","aws fundamentals","google cloud lab","cloud architecture review"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute Cloud Study.","BookOpen"],
  ["DL-0495",6,"DSA & Algorithm Drills",["solve dsa problems","dynamic programming practice","tree and graph coding","c++ stl practice"],"TASK_CREATE","Productivity",45,50,"Starting 45-minute DSA Drill.","BookOpen"],
  ["DL-0496",6,"MBA Case Study Analysis",["mba case study","swot analysis","business analytics case","marketing strategy study"],"TASK_CREATE","Productivity",35,50,"Starting 35-minute Case Analysis.","BookOpen"],
  ["DL-0497",6,"Live Online Class / Webinar",["attend online class","join college lecture","zoom class","live webinar"],"TASK_CREATE","Productivity",60,50,"Starting 60-minute Live Class.","BookOpen"],
  ["DL-0498",6,"Lab Manual & Practical Prep",["write lab manual","prep for viva","run lab experiment","practical exam prep"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute Lab Prep.","BookOpen"],
  ["DL-0499",6,"Write Term Paper / Thesis",["write research paper","draft thesis section","write college essay","format apa citations"],"TASK_CREATE","Productivity",45,50,"Starting 45-minute Paper Writing.","BookOpen"],
  ["DL-0500",6,"Create Class Presentation Slides",["make ppt for class","academic presentation","design seminar slides","rehearse class speech"],"TASK_CREATE","Creativity",30,30,"Starting 30-minute Slide Design.","BookOpen"],
  ["DL-0501",6,"Solve Previous Year Question Paper",["previous year paper","timed sample paper","ca exam practice","end term mock"],"TASK_CREATE","Productivity",60,50,"Starting 60-minute Past Paper.","BookOpen"],
  ["DL-0502",6,"Analyze Mock Test Mistakes",["review wrong answers","mock test analysis","error log update","weak topic drill"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute Error Review.","BookOpen"],
  ["DL-0503",6,"Feynman Technique Explanation",["explain concept aloud","feynman study method","teach back topic","self quiz"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Feynman Drill.","BookOpen"],
  ["DL-0504",6,"Group Study Sync",["group study call","peer revision","discuss exam syllabus","study with classmate"],"TASK_CREATE","Productivity",40,50,"Starting 40-minute Group Study.","BookOpen"],
  ["DL-0505",6,"Check LMS Portal & Deadlines",["check lpu lms","check assignment deadlines","download lecture pdfs","submit online quiz"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute LMS Check.","BookOpen"],
  ["DL-0506",6,"Aptitude & Quantitative Practice",["aptitude questions","logical reasoning","verbal ability prep","placement test prep"],"TASK_CREATE","Productivity",25,50,"Starting 25-minute Quant Drill.","BookOpen"],
  ["DL-0507",6,"Read Daily Newspaper & Editorials",["read newspaper","current affairs","read editorials","general knowledge notes"],"TASK_CREATE","Creativity",20,30,"Starting 20-minute News Read.","BookOpen"],
  ["DL-0508",6,"Apply for Internships / Scholarships",["apply for internship","scholarship form","write cover letter","job portal search"],"TASK_CREATE","Productivity",25,50,"Starting 25-minute Applications.","BookOpen"],
  ["DL-0509",7,"Verify Credit Card Statement",["check credit card bill","audit card transactions","pay credit card","check reward points"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Card Audit.","Car"],
  ["DL-0510",7,"Audit UPI & Bank Passbook",["check upi history","reconcile bank statement","check auto debits","track weekly spend"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Bank Audit.","BookOpen"],
  ["DL-0511",7,"Review SIP & Investment Portfolio",["check mutual funds","review sip","check stock portfolio","rebalance investments"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Portfolio.","Wallet"],
  ["DL-0512",7,"Transfer Monthly Savings / RD",["transferred savings","deposited to ppf","emergency fund transfer","invested monthly sip"],"TASK_LOG_QUICK","Productivity",0,15,"Savings transfer logged!","Wallet",{"actionType":"LOG_QUICK"}],
  ["DL-0513",7,"Cancel Unused Subscriptions",["audit subscriptions","cancel unused apps","check ott renewals","review recurring charges"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Sub Audit.","Wallet"],
  ["DL-0514",7,"Check Insurance Policy Renewals",["check health insurance","renew car insurance","term life policy check","bike insurance renewal"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Insurance.","Wallet"],
  ["DL-0515",7,"Organize Income Tax Documents",["download form 26as","collect tax receipts","itr filing prep","section 80c proofs"],"TASK_CREATE","Productivity",25,50,"Starting 25-minute Tax Prep.","Wallet"],
  ["DL-0516",7,"Scan & Back Up ID Documents",["scan passport","digilocker upload","organize pan aadhaar","scan property papers"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Doc Scan.","Wallet"],
  ["DL-0517",7,"Check Credit Score (CIBIL)",["check cibil score","credit report review","check loan emi"],"TASK_CREATE","Productivity",5,50,"Starting 5-minute Credit Check.","Wallet"],
  ["DL-0518",7,"Split & Settle Group Expenses",["update splitwise","settle trip bills","split dinner bill","pay back friend"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Splitwise.","Wallet"],
  ["DL-0519",7,"Pay Rent & Society Maintenance",["paid house rent","society maintenance paid","paid tuition fees","paid maid salary"],"TASK_LOG_QUICK","Productivity",0,15,"Rent payment logged!","Wallet",{"actionType":"LOG_QUICK"}],
  ["DL-0520",7,"Track Returns & Warranty Claims",["initiate amazon return","file device warranty","track refund status","customer care chat"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Claim Check.","Wallet"],
  ["DL-0521",7,"Compare Prices Before Purchase",["compare product specs","read buyer reviews","check price history","research gadget"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Comparison.","Wallet"],
  ["DL-0522",7,"Plan Monthly Household Budget",["make monthly budget","set spending limits","review savings rate","plan big purchase"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute Budget Plan.","Wallet"],
  ["DL-0523",7,"Update Bank KYC & Nominees",["update bank kyc","check nominee details","update emergency contacts","update address proof"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute KYC Update.","Wallet"],
  ["DL-0524",7,"Book Dentist / Optometrist Visit",["book dental cleaning","book eye test","schedule annual lab test","book health checkup"],"TASK_CREATE","Productivity",8,50,"Starting 8-minute Booking.","BookOpen"],
  ["DL-0525",7,"Order Prescriptions / Pharmacy",["order medicines online","refill prescription","buy first aid supplies"],"TASK_CREATE","Productivity",8,50,"Starting 8-minute Pharmacy Order.","Wallet"],
  ["DL-0526",7,"Renew Passport / Driving License",["passport appointment","renew driving license","check voter id","check fastag balance"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute ID Renewal.","Wallet"],
  ["DL-0527",7,"Plan Festival / Event Budget",["plan birthday party","festival shopping list","book venue","event checklist"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute Event Plan.","Wallet"],
  ["DL-0528",7,"Donate Items / Charitable Giving",["make charity donation","schedule pickup for donations","donate old books"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Giving.","Wallet"],
  ["DL-0529",9,"Dynamic Full-Body Warm-Up",["dynamic warmup","arm circles and leg swings","jumping jacks warmup","cardio warmup"],"TASK_CREATE","Fitness",7,40,"Starting 7-minute Warm-Up.","Dumbbell"],
  ["DL-0530",9,"Push-Up Strength Set",["pushup set","do pushups","incline pushups","diamond pushups"],"TASK_CREATE","Fitness",5,40,"Starting 5-minute Push-Ups.","Dumbbell"],
  ["DL-0531",9,"Pull-Up & Chin-Up Set",["pullup set","chin ups","dead hang","bar hangs"],"TASK_CREATE","Fitness",8,40,"Starting 8-minute Pull-Ups.","Dumbbell"],
  ["DL-0532",9,"Bodyweight Squats & Lunges",["bodyweight squats","walking lunges","bulgarian split squats","glute bridges"],"TASK_CREATE","Fitness",10,40,"Starting 10-minute Leg Burn.","Dumbbell"],
  ["DL-0533",9,"Burpees & HIIT Tabata",["tabata hiit","burpees workout","mountain climbers","high knees hiit"],"TASK_CREATE","Fitness",12,40,"Starting 12-minute HIIT.","Dumbbell"],
  ["DL-0534",9,"Wall Sit Endurance Hold",["wall sit","isometric squat hold","leg endurance hold"],"TASK_CREATE","Fitness",3,40,"Starting 3-minute Wall Sit.","Dumbbell"],
  ["DL-0535",9,"Plank & Side Plank Hold",["plank hold","side plank","hollow body hold","core stability"],"TASK_CREATE","Fitness",5,40,"Starting 5-minute Plank.","Dumbbell"],
  ["DL-0536",9,"Dumbbell Upper Body",["dumbbell chest press","bicep curls","shoulder press","dumbbell rows"],"TASK_CREATE","Fitness",25,40,"Starting 25-minute Upper Body.","Dumbbell"],
  ["DL-0537",9,"Dumbbell Lower Body",["goblet squats","romanian deadlift","calf raises","dumbbell lunges"],"TASK_CREATE","Fitness",25,40,"Starting 25-minute Lower Body.","Dumbbell"],
  ["DL-0538",9,"Kettlebell Swings & Flow",["kettlebell swings","turkish get up","kettlebell flow","kettlebell circuit"],"TASK_CREATE","Fitness",15,40,"Starting 15-minute Kettlebell.","Dumbbell"],
  ["DL-0539",9,"Resistance Band Workout",["resistance bands","band pull aparts","band glute work","travel band workout"],"TASK_CREATE","Fitness",15,40,"Starting 15-minute Band Work.","Dumbbell"],
  ["DL-0540",9,"Chest & Triceps Gym Day",["push day workout","chest and triceps","bench press session","dips and chest"],"TASK_CREATE","Fitness",45,40,"Starting 45-minute Push Day.","Dumbbell"],
  ["DL-0541",9,"Back & Biceps Gym Day",["pull day workout","back and biceps","lat pulldown","deadlift session"],"TASK_CREATE","Fitness",45,40,"Starting 45-minute Pull Day.","Dumbbell"],
  ["DL-0542",9,"Leg Day Gym Session",["leg day","barbell squats","leg press session","hamstrings and quads"],"TASK_CREATE","Fitness",45,40,"Starting 45-minute Leg Day.","Dumbbell"],
  ["DL-0543",9,"Shoulders & Arms Session",["shoulder day","lateral raises","arms workout","delts and forearms"],"TASK_CREATE","Fitness",35,40,"Starting 35-minute Arms Day.","Dumbbell"],
  ["DL-0544",9,"Treadmill Incline Walk",["incline walk","12 3 30 treadmill","treadmill cardio","zone 2 walk"],"TASK_CREATE","Fitness",30,40,"Starting 30-minute Incline Walk.","BookOpen"],
  ["DL-0545",9,"Stationary Bike / Spin",["spin class","indoor cycling","zone 2 cycling","exercise bike"],"TASK_CREATE","Fitness",30,40,"Starting 30-minute Spin Ride.","Car"],
  ["DL-0546",9,"Rowing Machine Cardio",["rowing machine","concept2 row","2k row sprint","cardio row"],"TASK_CREATE","Fitness",20,40,"Starting 20-minute Rowing.","Car"],
  ["DL-0547",9,"Elliptical Trainer Cardio",["elliptical workout","cross trainer","low impact cardio"],"TASK_CREATE","Fitness",25,40,"Starting 25-minute Elliptical.","Car"],
  ["DL-0548",9,"Stair Climbing Workout",["climb stairs","stairmaster","building stairs cardio","step ups"],"TASK_CREATE","Fitness",15,40,"Starting 15-minute Stair Climb.","Dumbbell"],
  ["DL-0549",9,"Shadow Boxing Rounds",["shadow boxing","boxing rounds","heavy bag workout","kickboxing drill"],"TASK_CREATE","Fitness",15,40,"Starting 15-minute Boxing.","Dumbbell"],
  ["DL-0550",9,"Pilates Core & Control",["mat pilates","pilates core","pilates stretch","reformer pilates"],"TASK_CREATE","Fitness",25,40,"Starting 25-minute Pilates.","Dumbbell"],
  ["DL-0551",9,"Hip Flexor & Hamstring Stretch",["stretch hip flexors","hamstring stretch","pigeon pose stretch","tight hips relief"],"TASK_CREATE","Fitness",10,40,"Starting 10-minute Lower Stretch.","Dumbbell"],
  ["DL-0552",9,"Thoracic Spine & Chest Opener",["thoracic mobility","open up chest","cat cow stretch","upper back stretch"],"TASK_CREATE","Fitness",8,40,"Starting 8-minute Spine Mobility.","Dumbbell"],
  ["DL-0553",9,"Wrist & Ankle Mobility",["wrist stretches","carpal tunnel stretch","ankle circles","desk wrist relief"],"TASK_CREATE","Fitness",5,40,"Starting 5-minute Joint Care.","Dumbbell"],
  ["DL-0554",9,"Foam Rolling Recovery",["foam roll back","foam roll quads","myofascial release","lacrosse ball massage"],"TASK_CREATE","Fitness",10,40,"Starting 10-minute Foam Roll.","Dumbbell"],
  ["DL-0555",9,"Massage Gun Muscle Recovery",["massage gun","percussion massage","sore calves relief","post gym recovery"],"TASK_CREATE","Fitness",8,40,"Starting 8-minute Muscle Relief.","Dumbbell"],
  ["DL-0556",9,"Grip Strength & Forearm Drill",["hand gripper","forearm workout","farmer carry","grip training"],"TASK_CREATE","Fitness",6,40,"Starting 6-minute Grip Drill.","Dumbbell"],
  ["DL-0557",9,"Outdoor Sprint Intervals",["track sprints","hill sprints","interval running","5k tempo run"],"TASK_CREATE","Fitness",20,40,"Starting 20-minute Sprints.","Dumbbell"],
  ["DL-0558",9,"10,000 Steps Walk Check",["finish daily steps","indoor walking pad","paced walk"],"TASK_CREATE","Fitness",20,40,"Starting 20-minute Step Walk.","Footprints"],
  ["DL-0559",9,"Dance Cardio / Zumba",["dance workout","zumba session","bhangra cardio","fun cardio"],"TASK_CREATE","Fitness",25,40,"Starting 25-minute Dance Cardio.","Car"],
  ["DL-0560",16,"Basketball Shootaround",["shoot hoops","basketball practice","pickup basketball","free throw practice"],"TASK_CREATE","Fitness",30,40,"Starting 30-minute Basketball.","Trophy"],
  ["DL-0561",16,"Tennis / Pickleball Match",["play tennis","play pickleball","squash match","wall rallies"],"TASK_CREATE","Fitness",45,40,"Starting 45-minute Court Match.","Trophy"],
  ["DL-0562",16,"Volleyball / Throwball",["play volleyball","beach volleyball","throwball match"],"TASK_CREATE","Fitness",40,40,"Starting 40-minute Volleyball.","Trophy"],
  ["DL-0563",16,"Bouldering / Indoor Climbing",["rock climbing","bouldering session","climbing gym"],"TASK_CREATE","Fitness",50,40,"Starting 50-minute Climbing.","Trophy"],
  ["DL-0564",16,"Skating / Skateboarding",["roller skating","skateboarding","longboard ride"],"TASK_CREATE","Fitness",30,40,"Starting 30-minute Skating.","Trophy"],
  ["DL-0565",16,"Frisbee / Park Catch",["play frisbee","ultimate frisbee","park catch"],"TASK_CREATE","Fitness",25,40,"Starting 25-minute Park Play.","PawPrint"],
  ["DL-0566",16,"Golf Driving Range",["golf practice","putting practice","driving range"],"TASK_CREATE","Fitness",40,40,"Starting 40-minute Driving Range.","Trophy"],
  ["DL-0567",10,"Anulom Vilom Pranayama",["anulom vilom","alternate nostril breathing","nadi shodhana","balanced breathwork"],"TASK_CREATE","Meditation",8,30,"Starting 8-minute Anulom Vilom.","BrainCircuit"],
  ["DL-0568",10,"Kapalbhati Pranayama",["kapalbhati","skull shining breath","energizing pranayama"],"TASK_CREATE","Meditation",6,30,"Starting 6-minute Kapalbhati.","BrainCircuit"],
  ["DL-0569",10,"Bhramari Humming Breath",["bhramari pranayama","humming bee breath","headache relief breath"],"TASK_CREATE","Meditation",5,30,"Starting 5-minute Bhramari.","BrainCircuit"],
  ["DL-0570",10,"Bhastrika Breathwork",["bhastrika","bellows breath","morning oxygen boost"],"TASK_CREATE","Meditation",5,30,"Starting 5-minute Bhastrika.","BrainCircuit"],
  ["DL-0571",10,"4-7-8 Sleep Breathing",["4 7 8 breathing","sleep breathwork","relax nervous system","calming breath"],"TASK_CREATE","Meditation",5,30,"Starting 5-minute 4-7-8 Breath.","Bed"],
  ["DL-0572",10,"Physiological Sigh Reset",["physiological sigh","double inhale exhale","instant stress drop","2 minute calm"],"TASK_CREATE","Meditation",2,30,"Starting 2-minute Sigh Reset.","Wind"],
  ["DL-0573",10,"Surya Namaskar (12 Rounds)",["12 surya namaskar","sun salutation","morning surya namaskar"],"TASK_CREATE","Fitness",15,40,"Starting 15-minute Sun Salutes.","Wind"],
  ["DL-0574",10,"Chandra Namaskar (Evening Yoga)",["chandra namaskar","moon salutation","cooling evening yoga"],"TASK_CREATE","Meditation",12,30,"Starting 12-minute Moon Flow.","BrainCircuit"],
  ["DL-0575",10,"Vinyasa Flow Yoga",["vinyasa yoga","power yoga","ashtanga practice","hatha yoga"],"TASK_CREATE","Fitness",30,40,"Starting 30-minute Vinyasa.","BrainCircuit"],
  ["DL-0576",10,"Yin Yoga Deep Release",["yin yoga","restorative yoga","deep passive stretch","chair yoga"],"TASK_CREATE","Meditation",20,30,"Starting 20-minute Yin Yoga.","BrainCircuit"],
  ["DL-0577",10,"Shavasana Deep Relaxation",["shavasana","corpse pose rest","lie flat and relax"],"TASK_CREATE","Meditation",10,30,"Starting 10-minute Shavasana.","Wind"],
  ["DL-0578",10,"Vipassana Breath Awareness",["vipassana","silent sitting","observe breath","20 minute meditation"],"TASK_CREATE","Meditation",20,30,"Starting 20-minute Vipassana.","BrainCircuit"],
  ["DL-0579",10,"Loving-Kindness (Metta) Meditation",["metta meditation","loving kindness","compassion meditation"],"TASK_CREATE","Meditation",10,30,"Starting 10-minute Metta.","BrainCircuit"],
  ["DL-0580",10,"Guided Body Scan",["body scan","progressive muscle relaxation","release jaw tension","scan body tension"],"TASK_CREATE","Meditation",10,30,"Starting 10-minute Body Scan.","Wind"],
  ["DL-0581",10,"Mindful Walking Meditation",["walking meditation","slow mindful walk","barefoot grass walk","grounding walk"],"TASK_CREATE","Meditation",12,30,"Starting 12-minute Mindful Walk.","BrainCircuit"],
  ["DL-0582",10,"Trataka Candle Gazing",["trataka","candle gazing","focus concentration drill","dot gazing"],"TASK_CREATE","Meditation",8,30,"Starting 8-minute Trataka.","Wind"],
  ["DL-0583",10,"5-4-3-2-1 Grounding Exercise",["grounding exercise","5 4 3 2 1 anxiety","overwhelm reset","panic calm down"],"TASK_CREATE","Meditation",4,30,"Starting 4-minute Grounding.","Wind"],
  ["DL-0584",10,"Worry Brain Dump",["brain dump","clear racing thoughts","write down worries","mental declutter"],"TASK_CREATE","Creativity",8,30,"Starting 8-minute Brain Dump.","Wind"],
  ["DL-0585",10,"Morning Intentions & Affirmations",["positive affirmations","set daily intention","self talk reset","morning mantra"],"TASK_CREATE","Meditation",5,30,"Starting 5-minute Intentions.","Wind"],
  ["DL-0586",10,"Midday Emotional Check-In",["mood check in","how am i feeling","stress check in","mindful pause"],"TASK_CREATE","Meditation",3,30,"Starting 3-minute Check-In.","Wind"],
  ["DL-0587",10,"Binaural Beats Focus / Calm",["binaural beats","brown noise rest","rain sounds break","sound bath"],"TASK_CREATE","Meditation",15,30,"Starting 15-minute Sound Bath.","Wind"],
  ["DL-0588",10,"Silent Tea / Coffee Mindfulness",["mindful coffee","silent tea break","drink without phone","no screen coffee"],"TASK_CREATE","Meditation",10,30,"Starting 10-minute Mindful Sip.","Coffee"],
  ["DL-0589",10,"Digital Pause Before Scrolling",["digital pause","put phone down 2 minutes","breathe before checking phone"],"TASK_CREATE","Meditation",2,30,"Starting 2-minute Digital Pause.","Code"],
  ["DL-0590",10,"Legs-Up-The-Wall Pose",["legs up the wall","viparita karani","tired legs recovery"],"TASK_CREATE","Meditation",10,30,"Starting 10-minute Wall Pose.","Wind"],
  ["DL-0591",10,"Gratitude Three Things",["three things grateful for","gratitude list","count blessings"],"TASK_CREATE","Creativity",5,30,"Starting 5-minute Gratitude.","Wind"],
  ["DL-0592",15,"Check Heart Rate & SpO2",["pulse oximeter","check oxygen level","resting heart rate","measure spo2"],"TASK_CREATE","Hygiene",3,15,"Starting 3-minute Vitals Check.","Stethoscope"],
  ["DL-0593",15,"Log Body Temperature",["check fever","measure temperature","logged body temp"],"TASK_LOG_QUICK","Hygiene",0,15,"Temperature logged!","Stethoscope",{"actionType":"LOG_QUICK"}],
  ["DL-0594",15,"Take Vitamin D3 / B12 / Omega-3",["took omega 3","vitamin d3 done","took magnesium","took probiotic","creatine done"],"TASK_LOG_QUICK","Hygiene",0,15,"Supplements logged!","Pill",{"actionType":"LOG_QUICK"}],
  ["DL-0595",15,"Jal Neti / Saline Nasal Rinse",["jal neti","nasal saline rinse","neti pot","sinus rinse"],"TASK_CREATE","Hygiene",6,15,"Starting 6-minute Nasal Rinse.","Stethoscope"],
  ["DL-0596",15,"Warm Eye Compress",["warm eye compress","dry eyes relief","heated eye mask","soothe tired eyes"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Eye Compress.","Stethoscope"],
  ["DL-0597",15,"Posture Wall Angels",["wall angels","chin tucks","tech neck fix","rounded shoulders stretch"],"TASK_CREATE","Fitness",4,40,"Starting 4-minute Wall Angels.","Stethoscope"],
  ["DL-0598",15,"Ergonomic Desk & Chair Adjust",["adjust monitor height","fix chair lumbar","ergonomic desk check","raise standing desk"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Ergo Check.","Coffee"],
  ["DL-0599",15,"Refill Weekly Pill Organizer",["fill pill box","sort weekly vitamins","prep supplement organizer"],"TASK_CREATE","Hygiene",6,15,"Starting 6-minute Pill Prep.","Pill"],
  ["DL-0600",15,"Review Lab / Blood Test Report",["read blood report","check lipid profile","review health report","upload lab pdf"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Lab Review.","Stethoscope"],
  ["DL-0601",15,"Log Daily Calories & Protein",["log meals","track protein intake","count calories","update food diary"],"TASK_CREATE","Productivity",5,50,"Starting 5-minute Macro Log.","Stethoscope"],
  ["DL-0602",15,"Log Sleep Quality & Hours",["log sleep hours","check sleep tracker","recorded sleep score"],"TASK_LOG_QUICK","Hygiene",0,15,"Sleep log saved!","Bed",{"actionType":"LOG_QUICK"}],
  ["DL-0603",15,"Apply Pain Relief Balm / Gel",["apply volini","tiger balm","muscle pain gel","knee brace wrap"],"TASK_CREATE","Hygiene",4,15,"Starting 4-minute Relief Care.","Stethoscope"],
  ["DL-0604",15,"Inhaler / Nebulizer Session",["nebulizer session","use inhaler","asthma care"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Breathing Aid.","Stethoscope"],
  ["DL-0605",15,"Sauna / Steam Room Session",["sauna session","steam bath","infrared sauna","heat exposure"],"TASK_CREATE","Meditation",15,30,"Starting 15-minute Sauna.","Coffee"],
  ["DL-0606",15,"Contrast Shower (Hot & Cold)",["contrast shower","hot cold shower","athletic recovery shower"],"TASK_CREATE","Fitness",10,40,"Starting 10-minute Contrast.","Stethoscope"],
  ["DL-0607",15,"Check Step & Fitness Tracker",["sync smartwatch","check apple health","check google fit"],"TASK_LOG_QUICK","Fitness",0,15,"Fitness stats checked!","Footprints",{"actionType":"LOG_QUICK"}],
  ["DL-0608",15,"Blood Donation Prep & Rest",["blood donation rest","post donation recovery","hydrate after donation"],"TASK_CREATE","Meditation",20,30,"Starting 20-minute Donor Rest.","Stethoscope"],
  ["DL-0609",14,"Video Call Parents / Relatives",["video call mom","facetime family","whatsapp video call home","call relatives"],"TASK_CREATE","Creativity",20,30,"Starting 20-minute Video Call.","Phone"],
  ["DL-0610",14,"Help Parents with Phone / Banking",["help dad with phone","fix mom's app","parents online banking","setup parents phone"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Tech Help.","Phone"],
  ["DL-0611",14,"Help Sibling with Studies / Work",["help sister with slides","help brother study","sibling mentoring","family study help"],"TASK_CREATE","Productivity",25,50,"Starting 25-minute Sibling Help.","Heart"],
  ["DL-0612",14,"Pick Up / Drop Off Family",["pick up from station","airport drop off","drop mom at market","school pickup"],"TASK_CREATE","Productivity",25,50,"Starting 25-minute Family Ride.","Heart"],
  ["DL-0613",14,"Prepare Kids Snacks / Milk",["make kids snack","warm milk for baby","pack kids fruit box","sanitize baby bottles"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Kids Snack.","Heart"],
  ["DL-0614",14,"Toddler Bath & Dress Up",["bathe toddler","change baby diaper","dress kids","comb kids hair"],"TASK_CREATE","Hygiene",20,15,"Starting 20-minute Kids Care.","Heart"],
  ["DL-0615",14,"Playground / Park with Kids",["take kids to park","playground time","cycling with kids","play catch with kids"],"TASK_CREATE","Fitness",30,40,"Starting 30-minute Park Time.","Heart"],
  ["DL-0616",14,"Check School Diary & Notices",["check school whatsapp","sign school diary","prep school project","parent teacher prep"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute School Check.","Heart"],
  ["DL-0617",11,"Send Birthday / Anniversary Wishes",["send birthday wishes","wish happy anniversary","reply to wishes","send voice note"],"TASK_CREATE","Creativity",5,30,"Starting 5-minute Wishes.","Users"],
  ["DL-0618",11,"Buy & Wrap a Gift",["wrap birthday gift","order gift online","write greeting card","pick flowers"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Gift Prep.","Users"],
  ["DL-0619",11,"Prep Home for Guests",["prep guest room","tidy for visitors","make snacks for guests","set up tea tray"],"TASK_CREATE","Hygiene",20,15,"Starting 20-minute Guest Prep.","Users"],
  ["DL-0620",11,"Host Tea / Coffee with Friend",["coffee with friend","chai with buddy","catch up in person","lunch with colleague"],"TASK_CREATE","Creativity",30,30,"Starting 30-minute Catch-Up.","Coffee"],
  ["DL-0621",11,"Family Board Game Night",["play ludo","play monopoly","uno with family","board game night","play cards"],"TASK_CREATE","Creativity",40,30,"Starting 40-minute Game Night.","Users"],
  ["DL-0622",11,"Family Movie Night",["watch movie with family","family tv time","make popcorn for movie"],"TASK_CREATE","Creativity",90,30,"Starting 90-minute Movie Night.","Users"],
  ["DL-0623",11,"Organize Family Photo Album",["sort trip photos","share google photos album","print family photos","frame photo"],"TASK_CREATE","Creativity",20,30,"Starting 20-minute Photo Sort.","Users"],
  ["DL-0624",11,"Attend Alumni / Community Meetup",["alumni reunion","attend devfest","gdg meetup","tech networking event"],"TASK_CREATE","Creativity",60,30,"Starting 60-minute Meetup.","Users"],
  ["DL-0625",11,"Plan Group Road Trip",["plan road trip","book group hotel","make trip itinerary","share travel plan"],"TASK_CREATE","Productivity",25,50,"Starting 25-minute Trip Plan.","Users"],
  ["DL-0626",11,"Check on Neighbor / Friend",["check on neighbor","drop food to friend","call old friend","send thank you note"],"TASK_CREATE","Creativity",10,30,"Starting 10-minute Check-In.","Users"],
  ["DL-0627",11,"Reply to Pending Personal Chats",["reply to whatsapp","clear personal dms","return missed calls","reply to family group"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Chat Clear.","Users"],
  ["DL-0628",11,"Wedding / Festival Outfit Prep",["get ready for wedding","pack ethnic wear","polish formal shoes"],"TASK_CREATE","Hygiene",20,15,"Starting 20-minute Event Prep.","Users"],
  ["DL-0629",8,"Check Traffic & Best Route",["check google maps","check highway traffic","plan commute route","book cab"],"TASK_CREATE","Productivity",3,50,"Starting 3-minute Route Check.","Car"],
  ["DL-0630",8,"Warm Up Car / Bike Engine",["warm up diesel engine","start bike warmup","idle car engine","check dash warnings"],"TASK_CREATE","Hygiene",3,15,"Starting 3-minute Engine Warmup.","Car"],
  ["DL-0631",8,"Check Tire Pressure & Spare",["check psi","inflate car tires","check bike tire air","inspect spare wheel"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Tire Check.","Car"],
  ["DL-0632",8,"Check Engine Oil & Coolant",["check oil dipstick","check coolant level","top up washer fluid","check brake fluid"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Fluid Check.","Car"],
  ["DL-0633",8,"Inspect Car Battery & Terminals",["check car battery","clean battery terminals","test alternator voltage"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Battery Check.","Car"],
  ["DL-0634",8,"Vacuum Car Interior & Mats",["vacuum car seats","wash car floor mats","clean cup holders","wipe car console"],"TASK_CREATE","Hygiene",20,15,"Starting 20-minute Car Interior.","Car"],
  ["DL-0635",8,"Polish & Wax Car Exterior",["wax car","ceramic detail spray","polish headlights","clean alloy wheels"],"TASK_CREATE","Hygiene",35,15,"Starting 35-minute Car Detail.","Car"],
  ["DL-0636",8,"Clean & Lube Motorcycle Chain",["lube bike chain","clean motorcycle chain","check chain slack","check brake pads"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Chain Lube.","Coffee"],
  ["DL-0637",8,"Clean Helmet & Visor",["clean helmet visor","wash helmet liner","wipe riding gloves","prep riding gear"],"TASK_CREATE","Hygiene",8,15,"Starting 8-minute Helmet Care.","Car"],
  ["DL-0638",8,"OBD2 / VCDS ECU Diagnostic Scan",["vcds scan","obd2 fault scan","check injector values","ecu adaptation","turbo log"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute ECU Scan.","Car"],
  ["DL-0639",8,"Organize Car Glovebox & Papers",["clean glovebox","check rc and puc","check car insurance copy","check car first aid"],"TASK_CREATE","Hygiene",8,15,"Starting 8-minute Glovebox Tidy.","Car"],
  ["DL-0640",8,"Fuel Station Refuel Stop",["fill petrol","fill diesel","log fuel mileage","check fuel tank"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Fuel Stop.","Car"],
  ["DL-0641",8,"Pack Suitcase for Outstation Trip",["pack suitcase","pack clothes for trip","pack travel bag","weekend bag pack"],"TASK_CREATE","Productivity",25,50,"Starting 25-minute Packing.","Car"],
  ["DL-0642",8,"Pack Tech Pouch & Chargers",["pack chargers","pack power bank and cables","pack laptop adapter","check airpods case"],"TASK_CREATE","Productivity",8,50,"Starting 8-minute Tech Pack.","Car"],
  ["DL-0643",8,"Pack Travel Toiletries Kit",["pack toothbrush and paste","travel toiletries","pack travel meds"],"TASK_CREATE","Hygiene",6,15,"Starting 6-minute Toiletry Kit.","Car"],
  ["DL-0644",8,"Web Check-In & Boarding Pass",["flight web check in","download boarding pass","check train pnr","check bus boarding point"],"TASK_CREATE","Productivity",8,50,"Starting 8-minute Web Check-In.","Car"],
  ["DL-0645",8,"Download Offline Maps & Playlists",["download offline maps","download travel playlist","download netflix episodes"],"TASK_CREATE","Productivity",8,50,"Starting 8-minute Offline Prep.","Car"],
  ["DL-0646",8,"Unpack Suitcase After Trip",["unpack travel bag","empty suitcase","dump travel laundry","store luggage"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Unpacking.","Car"],
  ["DL-0647",8,"Train / Flight Wait Productive Block",["lounge work","airport gate work","train seat reading","travel journal"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute Transit Work.","Car"],
  ["DL-0648",8,"Sunrise / Leisure Motorcycle Ride",["morning bike ride","highway cruise","sunset drive","weekend ride"],"TASK_CREATE","Creativity",45,30,"Starting 45-minute Ride.","Car"],
  ["DL-0649",12,"3D Printer Bed Leveling & Maint",["level 3d printer bed","clean build plate","unload filament","nozzle check"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Printer Prep.","Bed"],
  ["DL-0650",12,"Dry 3D Printer Filament",["dry petg filament","load asa spool","prep pla print","start 3d print"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Filament Prep.","Palette"],
  ["DL-0651",12,"CAD / 3D Enclosure Modeling",["fusion 360 design","blender 3d modeling","design enclosure","tinkercad session"],"TASK_CREATE","Creativity",40,30,"Starting 40-minute CAD Design.","Palette"],
  ["DL-0652",12,"Post-Process & Sand 3D Print",["remove print supports","sand 3d print","prime and paint print","assemble 3d parts"],"TASK_CREATE","Creativity",20,30,"Starting 20-minute Print Finish.","Palette"],
  ["DL-0653",12,"Electronics Soldering & Wiring",["solder pins","crimp connectors","wire breadboard","multimeter test"],"TASK_CREATE","Creativity",30,30,"Starting 30-minute Soldering.","Palette"],
  ["DL-0654",12,"Flash Microcontroller Firmware",["flash esp32","arduino ide upload","serial monitor debug","ota firmware test"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute Firmware.","Palette"],
  ["DL-0655",12,"Drone Pre-Flight & Calibration",["calibrate drone imu","charge drone batteries","check propellers","test payload drop"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Drone Check.","Palette"],
  ["DL-0656",12,"Watercolor / Acrylic Painting",["paint canvas","watercolor practice","mix paint colors","oil painting"],"TASK_CREATE","Creativity",35,30,"Starting 35-minute Painting.","Droplets"],
  ["DL-0657",12,"Pencil Sketching & Shading",["charcoal sketch","figure drawing","portrait sketch","doodle sketchbook"],"TASK_CREATE","Creativity",25,30,"Starting 25-minute Sketching.","Palette"],
  ["DL-0658",12,"Calligraphy & Hand Lettering",["practice calligraphy","brush pen lettering","fountain pen practice"],"TASK_CREATE","Creativity",20,30,"Starting 20-minute Calligraphy.","Phone"],
  ["DL-0659",12,"Origami & Paper Crafting",["fold origami","scrapbooking","diy greeting card","paper craft"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Papercraft.","Palette"],
  ["DL-0660",12,"Knitting / Crocheting / Embroidery",["crochet project","knitting session","hand embroidery","cross stitch"],"TASK_CREATE","Creativity",30,30,"Starting 30-minute Needlecraft.","Palette"],
  ["DL-0661",12,"Acoustic / Electric Guitar Drills",["guitar chord practice","fingerstyle guitar","learn guitar solo","tune guitar"],"TASK_CREATE","Creativity",25,30,"Starting 25-minute Guitar.","Music"],
  ["DL-0662",12,"Piano / Keyboard Practice",["piano scales","learn piano song","synth patch design","midi keyboard"],"TASK_CREATE","Creativity",25,30,"Starting 25-minute Keyboard.","Music"],
  ["DL-0663",12,"Vocal Warm-Up & Singing",["vocal scales","riyaaz practice","singing warmup","karaoke practice"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Vocal Practice.","Music"],
  ["DL-0664",12,"Audio Mixing & Music Production",["produce beat","mix audio track","ableton session","fl studio session"],"TASK_CREATE","Creativity",40,30,"Starting 40-minute Music Prod.","Music"],
  ["DL-0665",12,"Film YouTube A-Roll",["record youtube video","setup studio lighting","shoot a roll","camera mic test"],"TASK_CREATE","Creativity",30,30,"Starting 30-minute Filming.","Palette"],
  ["DL-0666",12,"Shoot B-Roll & Product Shots",["shoot b roll","macro product video","timelapse recording","gimbal shots"],"TASK_CREATE","Creativity",25,30,"Starting 25-minute B-Roll.","Palette"],
  ["DL-0667",12,"Record Podcast Episode",["podcast recording","interview guest","record voiceover","audio narration"],"TASK_CREATE","Creativity",40,30,"Starting 40-minute Podcast.","Palette"],
  ["DL-0668",12,"Edit Podcast & Master Audio",["edit podcast","remove background noise","audacity edit","master podcast"],"TASK_CREATE","Creativity",35,30,"Starting 35-minute Audio Edit.","Palette"],
  ["DL-0669",12,"Color Grading & Video Cut",["premiere pro edit","davinci resolve grade","cut reels","add captions"],"TASK_CREATE","Creativity",45,30,"Starting 45-minute Video Edit.","Palette"],
  ["DL-0670",12,"Design YouTube Thumbnail",["photoshop thumbnail","canva thumbnail","ab test thumbnail","youtube banner"],"TASK_CREATE","Creativity",20,30,"Starting 20-minute Thumbnail.","Palette"],
  ["DL-0671",12,"Upload & SEO Tag Video",["upload youtube video","write video description","add chapters timestamps","schedule premiere"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Video Upload.","Palette"],
  ["DL-0672",12,"Sim Racing Practice Laps",["sim racing laps","tune force feedback","hotlap session","assetto corsa practice"],"TASK_CREATE","Creativity",30,30,"Starting 30-minute Sim Racing.","Palette"],
  ["DL-0673",12,"Story-Mode PC Gaming Block",["gta story mission","single player gaming","open world gaming","console gaming"],"TASK_CREATE","Creativity",45,30,"Starting 45-minute Story Game.","Palette"],
  ["DL-0674",12,"Co-Op Multiplayer Gaming Match",["play with squad","multiplayer match","ranked match","online co op game"],"TASK_CREATE","Creativity",40,30,"Starting 40-minute Co-Op Match.","Palette"],
  ["DL-0675",12,"Clean PC Dust Filters & Fans",["blow dust out of pc","clean cpu cooler","wipe pc glass panel","check gpu temps"],"TASK_CREATE","Hygiene",20,15,"Starting 20-minute PC Cleaning.","Palette"],
  ["DL-0676",12,"Read Comics / Manga / Graphic Novel",["read manga","read comic book","webtoon break","graphic novel"],"TASK_CREATE","Creativity",20,30,"Starting 20-minute Comic Read.","BookOpen"],
  ["DL-0677",12,"Rubik's Cube Speed Drill",["solve rubiks cube","speedcubing practice","learn cube algorithm"],"TASK_CREATE","Creativity",10,30,"Starting 10-minute Cube Drill.","Palette"],
  ["DL-0678",12,"Stargazing & Astronomy",["stargazing","setup telescope","watch night sky","spot constellations"],"TASK_CREATE","Meditation",25,30,"Starting 25-minute Stargazing.","Palette"],
  ["DL-0679",12,"Creative Fiction / Poetry Writing",["write short story","write poetry","worldbuilding notes","character sketch"],"TASK_CREATE","Creativity",25,30,"Starting 25-minute Creative Write.","Palette"],
  ["DL-0680",12,"Public Speaking & Storytelling Drill",["impromptu speaking","toastmasters prep","record speaking drill","storytelling practice"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Speaking.","Palette"],
  ["DL-0681",12,"Memory Palace & Recall Game",["memory palace","dual n back","mental math drill","lumosity brain train"],"TASK_CREATE","Creativity",10,30,"Starting 10-minute Memory Drill.","Phone"],
  ["DL-0682",12,"Woodworking & Sanding Craft",["woodworking","sand wood piece","apply wood varnish","workshop craft"],"TASK_CREATE","Creativity",40,30,"Starting 40-minute Woodcraft.","Palette"],
  ["DL-0683",12,"Origami / Model Kit Assembly",["build lego set","assemble scale model","diecast display prep"],"TASK_CREATE","Creativity",30,30,"Starting 30-minute Model Build.","Palette"],
  ["DL-0684",18,"Clean Home Mandir / Altar",["clean mandir","polish brass diya","change altar cloth","wash puja vessels"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Altar Clean.","Sun"],
  ["DL-0685",18,"Arrange Fresh Puja Flowers",["pick fresh flowers","make flower garland","arrange puja thali","offer flowers"],"TASK_CREATE","Creativity",8,30,"Starting 8-minute Flower Prep.","Sun"],
  ["DL-0686",18,"Recite Stotra / Chalisa",["read hanuman chalisa","vishnu sahasranama","recite shlokas","morning hymns"],"TASK_CREATE","Meditation",10,30,"Starting 10-minute Recitation.","Sun"],
  ["DL-0687",18,"Listen to Devotional Music / Kirtan",["play bhajans","listen to kirtan","gurbani listening","peaceful hymns"],"TASK_CREATE","Meditation",15,30,"Starting 15-minute Devotional.","Music"],
  ["DL-0688",18,"Fasting / Vrat Meal Prep",["make sabudana khichdi","vrat fruit bowl","fasting meal prep","kuttu paratha"],"TASK_CREATE","Hygiene",20,15,"Starting 20-minute Vrat Prep.","CookingPot"],
  ["DL-0689",18,"Festival Decoration & Rangoli",["make rangoli","hang fairy lights","decorate for diwali","hang toran"],"TASK_CREATE","Creativity",30,30,"Starting 30-minute Festive Decor.","Sun"],
  ["DL-0690",18,"Prepare Festive Prasad / Sweets",["make prasad","make ladoo","panchamrit prep","festive sweets"],"TASK_CREATE","Creativity",30,30,"Starting 30-minute Prasad Prep.","Sun"],
  ["DL-0691",18,"Community Clean-Up / Plantation",["plant a tree","neighborhood cleanup","community garden drive"],"TASK_CREATE","Fitness",45,40,"Starting 45-minute Green Drive.","Sprout"],
  ["DL-0692",18,"Prepare Tech Workshop / Guest Talk",["prep guest lecture","hackathon mentor prep","workshop demo slides","community talk"],"TASK_CREATE","Productivity",35,50,"Starting 35-minute Talk Prep.","Sun"],
  ["DL-0693",18,"Mentor Student / Junior Peer",["career mentoring","resume review for student","guide junior developer"],"TASK_CREATE","Productivity",25,50,"Starting 25-minute Mentorship.","Sun"],
  ["DL-0694",18,"Write Appreciation / Thank-You Note",["thank a mentor","write appreciation note","express gratitude text"],"TASK_CREATE","Creativity",8,30,"Starting 8-minute Appreciation.","Sun"],
  ["DL-0695",18,"Reflect on Personal Values",["life values check","philosophical reflection","ethical reflection"],"TASK_CREATE","Meditation",12,30,"Starting 12-minute Reflection.","Sun"],
  ["DL-0696",18,"Silent Nature Observation",["watch sunrise","watch sunset","listen to birds","sit under trees"],"TASK_CREATE","Meditation",15,30,"Starting 15-minute Nature Sit.","Sun"],
  ["DL-0697",18,"Feed Stray Animals / Birds",["feed stray dogs","feed cows","put grains for pigeons","water bowl outside"],"TASK_CREATE","Creativity",10,30,"Starting 10-minute Kindness.","Sun"],
  ["DL-0698",19,"Clear Mobile Notifications & Badges",["clear phone notifications","mute noisy groups","turn off promo alerts"],"TASK_CREATE","Productivity",5,50,"Starting 5-minute Notif Clear.","PawPrint"],
  ["DL-0699",19,"Delete Unused Mobile Apps",["uninstall unused apps","declutter home screen","organize app folders"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute App Purge.","Smartphone"],
  ["DL-0700",19,"Clear WhatsApp Media Junk",["delete forwarded videos","clear whatsapp cache","free up phone storage"],"TASK_CREATE","Hygiene",8,15,"Starting 8-minute Storage Clean.","Pill"],
  ["DL-0701",19,"Organize Browser Bookmarks & Tabs",["close 50 chrome tabs","sort bookmarks","clear browser cache","reading list cleanup"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Tab Clean.","BookOpen"],
  ["DL-0702",19,"Sort Notion / Obsidian Vault",["organize notion workspace","tag obsidian notes","archive old projects","second brain tidy"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Note Sync.","Smartphone"],
  ["DL-0703",19,"External Hard Drive Backup",["plug in external ssd","backup raw videos","time machine backup","verify drive backup"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute Drive Backup.","Car"],
  ["DL-0704",19,"Review App Privacy Permissions",["check location permissions","audit google account access","revoke old oauth apps"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Privacy Check.","Smartphone"],
  ["DL-0705",19,"Empty Desktop & Recycle Bin",["clear desktop clutter","empty recycle bin","sort screenshots folder"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Desktop Sweep.","Smartphone"],
  ["DL-0706",19,"Clean Keyboard, Mouse & Screen",["wipe monitor screen","clean mechanical keyboard","clean mousepad","wipe trackpad"],"TASK_CREATE","Hygiene",6,15,"Starting 6-minute Desk Tech Clean.","Smartphone"],
  ["DL-0707",19,"Calibrate Webcam & Mic Setup",["test microphone levels","adjust desk lighting","check webcam framing","test speaker audio"],"TASK_CREATE","Productivity",8,50,"Starting 8-minute AV Check.","Smartphone"],
  ["DL-0708",19,"Label & Untangle Charging Cables",["velcro tie cables","label usb adapters","organize power strip","hide desk wires"],"TASK_CREATE","Hygiene",12,15,"Starting 12-minute Cable Sort.","Smartphone"],
  ["DL-0709",19,"Internet Speed & Router Check",["run speedtest","reboot wifi router","check mesh node","update router firmware"],"TASK_CREATE","Productivity",6,50,"Starting 6-minute Network Check.","Smartphone"],
  ["DL-0710",19,"Archive Old Discord / Slack Channels",["leave dead servers","mute discord channels","archive completed projects"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Chat Tidy.","Smartphone"],
  ["DL-0711",19,"Review Screen Time Report",["check screen time","set app timers","enable grayscale mode","activate focus mode"],"TASK_CREATE","Productivity",5,50,"Starting 5-minute Screen Audit.","Smartphone"],
  ["DL-0712",19,"Update GPU & Peripheral Drivers",["update nvidia drivers","update bios","update headphone firmware"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Driver Update.","Car"],
  ["DL-0713",13,"Close Work Laptop & Power Down",["shut down laptop","closed work tabs","done with screens for work"],"TASK_LOG_QUICK","Hygiene",0,15,"Work shutdown logged!","Moon",{"actionType":"LOG_QUICK"}],
  ["DL-0714",13,"Dock Phone Away from Bed",["phone on night charger","parked phone across room","dnd sleep mode on"],"TASK_LOG_QUICK","Meditation",0,15,"Phone parked for sleep!","Bed",{"actionType":"LOG_QUICK"}],
  ["DL-0715",13,"Switch Lights to Warm Amber",["turn on warm lamp","dim overhead lights","enable night shift mode"],"TASK_LOG_QUICK","Meditation",0,15,"Evening lighting set!","Moon",{"actionType":"LOG_QUICK"}],
  ["DL-0716",13,"Set Bedroom AC & Air Purifier",["set ac sleep timer","turn on air purifier","turn on humidifier","close bedroom blinds"],"TASK_LOG_QUICK","Hygiene",0,15,"Sleep climate set!","Bed",{"actionType":"LOG_QUICK"}],
  ["DL-0717",13,"Bedside Water & Morning Alarm",["set morning alarm","put water by bed","check alarm volume","spray pillow mist"],"TASK_LOG_QUICK","Hygiene",0,15,"Bedside ready for sleep!","Droplets",{"actionType":"LOG_QUICK"}],
  ["DL-0718",13,"Gentle Bedtime Stretch",["bedtime stretching","child's pose before bed","release back tension","sleep yoga"],"TASK_CREATE","Meditation",8,30,"Starting 8-minute Sleep Stretch.","Bed"],
  ["DL-0719",13,"Write Tomorrow's Top 3 Tasks",["tomorrow's top 3","write tomorrow to do","set morning priority","check tomorrow calendar"],"TASK_CREATE","Productivity",5,50,"Starting 5-minute Next-Day Plan.","Moon"],
  ["DL-0720",13,"Check Tomorrow's Weather & Outfit",["check tomorrow weather","lay out gym clothes","pack work bag tonight","iron tomorrow's shirt"],"TASK_CREATE","Hygiene",4,15,"Starting 4-minute Outfit Prep.","Moon"],
  ["DL-0721",13,"Read Fiction Before Sleep",["read novel in bed","kindle before sleep","light reading at night"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Bedtime Read.","Bed"],
  ["DL-0722",13,"Sleep Story / Brown Noise",["play brown noise","play sleep story","play rain audio for sleep","white noise timer"],"TASK_CREATE","Meditation",15,30,"Starting 15-minute Sleep Audio.","Bed"],
  ["DL-0723",13,"Sunday Weekly Review & Reset",["sunday reset","weekly review","review weekly wins","plan next week"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute Weekly Review.","Moon"],
  ["DL-0724",13,"Monthly Goal & Habit Audit",["monthly review","audit habit streaks","reset monthly targets","vision board check"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute Monthly Audit.","Moon"],
  ["DL-0725",13,"Clear Whiteboard & Sticky Notes",["wipe whiteboard","clear sticky notes","refresh desk calendar"],"TASK_CREATE","Hygiene",6,15,"Starting 6-minute Board Reset.","BookOpen"],
  ["DL-0726",13,"Check Keys, Wallet & Door Locks",["keys in bowl","wallet ready","double check front door","balcony door locked"],"TASK_LOG_QUICK","Hygiene",0,15,"Night security check done!","Moon",{"actionType":"LOG_QUICK"}],
  ["DL-0727",20,"UI/UX Wireframing & Prototyping",["figma prototype","design user flow","component library update","ux wireframe"],"TASK_CREATE","Creativity",40,30,"Starting 40-minute Wireframing.","Hammer"],
  ["DL-0728",20,"Usability Testing & Heuristic Audit",["usability testing","heuristic evaluation","accessibility contrast check","user interview notes"],"TASK_CREATE","Productivity",25,50,"Starting 25-minute UX Audit.","Hammer"],
  ["DL-0729",20,"Graphic & Poster Design",["design instagram post","illustrator vector art","logo concepts","brand typography"],"TASK_CREATE","Creativity",30,30,"Starting 30-minute Graphic Design.","Hammer"],
  ["DL-0730",20,"Architectural CAD / Floor Plan",["autocad drafting","2000 sqft house plan","interior layout design","3d elevation model"],"TASK_CREATE","Creativity",45,30,"Starting 45-minute Floor Plan.","Hammer"],
  ["DL-0731",20,"Teacher Lesson Plan Prep",["prepare lesson plan","create quiz questions","grade student papers","update class attendance"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute Lesson Plan.","Coffee"],
  ["DL-0732",20,"Medical Charting & Case Review",["update patient notes","review medical journal","cme study block","clinical rounds prep"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute Case Review.","Pill"],
  ["DL-0733",20,"Legal Brief & Compliance Draft",["draft legal notice","review case law","compliance audit","contract redlining"],"TASK_CREATE","Productivity",40,50,"Starting 40-minute Legal Draft.","Hammer"],
  ["DL-0734",20,"Data Analysis & Visualization",["python pandas analysis","build power bi dashboard","clean csv dataset","sql analytics"],"TASK_CREATE","Productivity",40,50,"Starting 40-minute Data Analysis.","Hammer"],
  ["DL-0735",20,"Financial Modeling & Excel",["build financial model","excel pivot tables","forecast revenue sheet","valuation sheet"],"TASK_CREATE","Productivity",35,50,"Starting 35-minute Excel Model.","Hammer"],
  ["DL-0736",20,"Copywriting & Landing Page",["write landing page copy","write ad headlines","edit sales copy","proofread article"],"TASK_CREATE","Creativity",30,30,"Starting 30-minute Copywriting.","Hammer"],
  ["DL-0737",20,"Social Media Community Reply",["reply to instagram comments","engage on x twitter","moderate discord","answer reddit thread"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Community.","Pill"],
  ["DL-0738",20,"E-Commerce Store & Product Upload",["upload product listings","update shopify prices","check order fulfillment","update upvan catalog"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute Store Ops.","Hammer"],
  ["DL-0739",20,"Event Planning & Vendor Checklist",["confirm catering menu","finalize event timeline","check sound and lighting","update guest list"],"TASK_CREATE","Productivity",25,50,"Starting 25-minute Event Ops.","Hammer"],
  ["DL-0740",20,"Real Estate Outreach & Site Visit",["developer outreach","property site visit","smart home demo prep","follow up builder"],"TASK_CREATE","Productivity",35,50,"Starting 35-minute Site Ops.","Hammer"],
  ["DL-0741",20,"Hospitality / Cafe Shift Prep",["check cafe menu stock","prep coffee machine","clean cafe tables","pos terminal check"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute Cafe Prep.","Hammer"],
  ["DL-0742",2,"Overnight Chia Pudding Prep",["chia pudding","prep overnight chia","soak chia with milk"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Chia Prep.","Utensils"],
  ["DL-0743",2,"High-Protein Oats Bowl",["protein oats","whey oatmeal","overnight protein oats","peanut butter oats"],"TASK_CREATE","Hygiene",8,15,"Starting 8-minute Protein Oats.","Utensils"],
  ["DL-0744",2,"Greek Yogurt & Berry Bowl",["yogurt berry bowl","granola bowl","hung curd bowl","parfait prep"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Yogurt Bowl.","Utensils"],
  ["DL-0745",2,"Boiled Chickpeas / Chana Chaat",["chana chaat","kala chana salad","boiled chickpeas snack","protein chaat"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Chana Chaat.","CookingPot"],
  ["DL-0746",2,"Grilled Paneer Tikka",["paneer tikka","marinate paneer","grill paneer cubes","tandoori paneer"],"TASK_CREATE","Creativity",20,30,"Starting 20-minute Paneer Tikka.","Utensils"],
  ["DL-0747",2,"Roasted Sweet Potato Chaat",["roast sweet potato","shakarkandi chaat","air fry sweet potato"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Sweet Potato.","Utensils"],
  ["DL-0748",2,"Sautéed Garlic Greens / Spinach",["saute spinach","garlic broccoli","stir fry beans","steamed veggies"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Sauté Greens.","Utensils"],
  ["DL-0749",2,"Sprouting Moong & Chana",["rinse sprouts","tie moong sprouts","start sprouting","drain soaked beans"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Sprouts Prep.","Utensils"],
  ["DL-0750",2,"Portion Mixed Nuts & Seeds",["portion almonds walnuts","pumpkin seeds snack","dry fruits bowl","flaxseed mix"],"TASK_CREATE","Hygiene",4,15,"Starting 4-minute Nut Portion.","Sprout"],
  ["DL-0751",2,"Make Homemade Peanut Butter",["blend peanut butter","almond butter prep","grind roasted peanuts"],"TASK_CREATE","Creativity",12,30,"Starting 12-minute Nut Butter.","Utensils"],
  ["DL-0752",2,"Make Salad Dressing / Vinaigrette",["lemon olive oil dressing","tahini dressing","honey mustard dressing"],"TASK_CREATE","Creativity",5,30,"Starting 5-minute Dressing Prep.","Music"],
  ["DL-0753",2,"Make Vegetable Clear Soup",["tomato soup","sweet corn soup","manchow soup","hot and sour soup"],"TASK_CREATE","Hygiene",20,15,"Starting 20-minute Soup Cook.","Utensils"],
  ["DL-0754",2,"Make Quinoa / Millet Bowl",["cook quinoa","millet khichdi","jowar roti","ragi malt"],"TASK_CREATE","Hygiene",20,15,"Starting 20-minute Millet Cook.","Utensils"],
  ["DL-0755",2,"Make Stuffed Bell Peppers",["stuffed capsicum","bharwa bhindi","stuffed mushrooms","baked zucchini"],"TASK_CREATE","Creativity",25,30,"Starting 25-minute Stuffed Veg.","Utensils"],
  ["DL-0756",2,"Make Soya Chunk Curry / Stir-Fry",["boil soya chunks","soya pulao","soya bhurji","high protein soya"],"TASK_CREATE","Hygiene",20,15,"Starting 20-minute Soya Prep.","Utensils"],
  ["DL-0757",2,"Make Idli / Dosa Batter Grind",["grind dosa batter","soak urad dal","ferment idli batter"],"TASK_CREATE","Hygiene",20,15,"Starting 20-minute Batter Grind.","Utensils"],
  ["DL-0758",2,"Make Dhokla / Handvo",["make khaman dhokla","khandvi prep","gujarati handvo","besan dhokla"],"TASK_CREATE","Creativity",25,30,"Starting 25-minute Dhokla Prep.","Utensils"],
  ["DL-0759",2,"Make Pav Bhaji",["cook pav bhaji","mash bhaji veggies","toast butter pav"],"TASK_CREATE","Creativity",30,30,"Starting 30-minute Pav Bhaji.","Utensils"],
  ["DL-0760",2,"Make Veg Momos / Dumplings",["fold momos","steam dumplings","make momos chutney"],"TASK_CREATE","Creativity",35,30,"Starting 35-minute Momos Prep.","Phone"],
  ["DL-0761",2,"Make Club / Grilled Sandwich",["bombay sandwich","paneer grilled sandwich","corn spinach toast"],"TASK_CREATE","Hygiene",12,15,"Starting 12-minute Sandwich.","Utensils"],
  ["DL-0762",2,"Make Homemade Granola",["bake granola","honey oats crunch","toast seeds and oats"],"TASK_CREATE","Creativity",25,30,"Starting 25-minute Granola Bake.","Utensils"],
  ["DL-0763",2,"Make Energy Laddoo / Protein Balls",["dates nut laddoo","protein energy balls","dry fruit barfi"],"TASK_CREATE","Creativity",20,30,"Starting 20-minute Energy Balls.","Utensils"],
  ["DL-0764",2,"Make Cornflakes / Muesli Bowl",["muesli bowl","cornflakes and milk","quick cereal breakfast"],"TASK_CREATE","Hygiene",4,15,"Starting 4-minute Quick Cereal.","Utensils"],
  ["DL-0765",2,"Make Masala Papad / Khakhra",["roast papad","masala papad","khakhra snack","bhel puri mix"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Light Crunch.","Utensils"],
  ["DL-0766",2,"Make Fruit Custard / Salad",["fruit custard","mango shake","cut watermelon","peel pomegranate"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Fruit Bowl.","Utensils"],
  ["DL-0767",7,"Local Vegetable Market Run",["sabzi mandi run","buy fresh veggies","farmers market","buy fresh fruits"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute Market Run.","Footprints"],
  ["DL-0768",7,"Morning Milk & Dairy Pickup",["buy milk packet","buy fresh paneer","dairy booth run","buy curd"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Dairy Run.","Wallet"],
  ["DL-0769",7,"Bakery Bread & Buns Run",["buy sourdough bread","bakery run","buy whole wheat bread","buy burger buns"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Bakery Run.","CookingPot"],
  ["DL-0770",7,"Supermarket Monthly Stock-Up",["monthly grocery trip","supermarket haul","buy atta and dal","restock staples"],"TASK_CREATE","Productivity",45,50,"Starting 45-minute Supermarket.","Wallet"],
  ["DL-0771",7,"Order Drinking Water Can",["order 20 liter water","call water delivery","bisleri can ordered"],"TASK_LOG_QUICK","Hydration",0,15,"Water can order logged!","Droplets",{"actionType":"LOG_QUICK"}],
  ["DL-0772",7,"Weekly Pantry Inventory Check",["check what is in fridge","pantry stock list","check spice inventory"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Pantry Check.","Wallet"],
  ["DL-0773",7,"Unpack & Inspect Online Parcels",["unbox amazon delivery","check flipkart parcel","inspect delivery items"],"TASK_CREATE","Hygiene",8,15,"Starting 8-minute Unboxing.","Wallet"],
  ["DL-0774",7,"Order Pet Food & Bedding",["order timothy hay","buy pet pellets","order pet bedding","restock pet treats"],"TASK_CREATE","Productivity",8,50,"Starting 8-minute Pet Order.","Bed"],
  ["DL-0775",7,"Order 3D Filament & Maker Parts",["buy pla filament","order esp32 modules","order jumper wires","robu order"],"TASK_CREATE","Productivity",12,50,"Starting 12-minute Parts Order.","Wallet"],
  ["DL-0776",7,"Buy Clothing & Footwear",["shop for clothes","buy running shoes","check clothing sizes","wardrobe shopping"],"TASK_CREATE","Creativity",30,30,"Starting 30-minute Shopping.","Wallet"],
  ["DL-0777",7,"Sell / List Unused Items Online",["list on olx","sell old phone","photograph item to sell","declutter resale"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Resell List.","Wallet"],
  ["DL-0778",7,"Check Newspaper / Milk Bill",["pay milkman","pay newspaper bill","pay laundry man","settle local vendors"],"TASK_CREATE","Productivity",5,50,"Starting 5-minute Local Bills.","Wallet"],
  ["DL-0779",4,"Monsoon Umbrella & Raincoat Check",["check umbrella","pack rain cover","waterproof riding gear","check roof leaks"],"TASK_CREATE","Hygiene",8,15,"Starting 8-minute Rain Prep.","Wrench"],
  ["DL-0780",4,"Check Emergency Torch & Power Bank",["charge emergency light","test flashlight","check surge protector","check candles"],"TASK_CREATE","Productivity",6,50,"Starting 6-minute Backup Check.","Wrench"],
  ["DL-0781",4,"Update Emergency Contacts Card",["update ice contacts","save blood group card","save doctor numbers"],"TASK_CREATE","Productivity",8,50,"Starting 8-minute Safety Card.","Car"],
  ["DL-0782",4,"Check Fog Lights & Wiper Blades",["replace wiper blades","check car headlights","clean fog lamps","winter car prep"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Visibility.","Wrench"],
  ["DL-0783",4,"Check Car Jumper Cables & Kit",["check tire inflator","check jumper cables","check tow rope","inspect car jack"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Trunk Kit.","Car"],
  ["DL-0784",4,"Air Quality & Mask Readiness",["check aqi level","replace purifier hepa filter","pack n95 mask"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute AQI Check.","BookOpen"],
  ["DL-0785",4,"Backup Solar / Battery Maintenance",["clean solar panels","check charge controller","check backup battery"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Solar Check.","Wrench"],
  ["DL-0786",4,"Check Garden Shade Net / Mulch",["setup green shade net","protect plants from heat","move pots to shade"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Heat Shield.","Sprout"],
  ["DL-0787",5,"Mock Technical Coding Interview",["mock coding interview","whiteboard coding","timed leetcode interview","technical round prep"],"TASK_CREATE","Productivity",45,50,"Starting 45-minute Mock Interview.","Laptop"],
  ["DL-0788",5,"System Design Interview Drill",["high level design prep","design scalable system","lld interview prep","system design mock"],"TASK_CREATE","Productivity",40,50,"Starting 40-minute System Design.","Laptop"],
  ["DL-0789",5,"Behavioral STAR Story Prep",["hr interview prep","star method answers","tell me about yourself","leadership stories"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute STAR Prep.","Laptop"],
  ["DL-0790",5,"Tailor Resume & Cover Letter",["tailor resume","ats resume check","update cv skills","write custom cover letter"],"TASK_CREATE","Productivity",25,50,"Starting 25-minute Resume Edit.","Laptop"],
  ["DL-0791",5,"Send Cold Networking Messages",["cold email founders","linkedin connection notes","ask for referral","follow up recruiter"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute Networking.","Laptop"],
  ["DL-0792",5,"Salary & Rate Negotiation Prep",["research market salary","set consulting hourly rate","negotiation script"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute Rate Prep.","Laptop"],
  ["DL-0793",5,"Learn New Tech Framework / Docs",["read official docs","learn rust","learn webgpu","try new sdk","sandbox experiment"],"TASK_CREATE","Productivity",35,50,"Starting 35-minute Docs Study.","Laptop"],
  ["DL-0794",5,"Cloud Certification Practice Exam",["gcp certification quiz","aws practice test","cloud skills boost lab"],"TASK_CREATE","Productivity",45,50,"Starting 45-minute Cert Mock.","BookOpen"],
  ["DL-0795",5,"Write Daily Wins & Lessons Log",["log daily wins","what went well today","lessons learned today","brag document update"],"TASK_CREATE","Creativity",8,30,"Starting 8-minute Wins Log.","Laptop"],
  ["DL-0796",5,"Review Mentor / Peer Feedback",["review code feedback","reflect on review","action items from mentor"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Feedback.","Laptop"],
  ["DL-0797",12,"Listen to Founder / Tech Podcast",["listen to startup podcast","ai podcast","biography audiobook","huberman podcast"],"TASK_CREATE","Creativity",30,30,"Starting 30-minute Podcast.","Palette"],
  ["DL-0798",12,"Read Non-Fiction / Biography",["read business book","read biography","read psychology book","atomic habits read"],"TASK_CREATE","Creativity",25,30,"Starting 25-minute Non-Fiction.","BookOpen"],
  ["DL-0799",12,"Export Kindle / Readwise Highlights",["sync kindle notes","review book highlights","write book summary"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Highlights.","BookOpen"],
  ["DL-0800",12,"Practice Speed Reading & Recall",["speed reading","active reading session","annotate book chapter"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Reading Drill.","BookOpen"],
  ["DL-0801",12,"Prepare Hackathon Pitch & Demo",["hackathon demo prep","devpost submission","record 2 minute pitch","polish demo flow"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute Hack Demo.","Palette"],
  ["DL-0802",14,"Polish Kids School Shoes",["polish school shoes","clean kids sneakers","check socks and tie"],"TASK_CREATE","Hygiene",8,15,"Starting 8-minute Shoe Polish.","Heart"],
  ["DL-0803",14,"Iron School Uniform",["iron school uniform","prep kids clothes","check id card lanyard"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Uniform Press.","Heart"],
  ["DL-0804",14,"Practice Math Tables / Phonics",["practice multiplication","spelling quiz with kids","phonics reading","handwriting practice"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Kids Drill.","Heart"],
  ["DL-0805",14,"Kids Art & Craft Activity",["drawing with kids","clay modeling","school science model","puzzle with kids"],"TASK_CREATE","Creativity",25,30,"Starting 25-minute Kids Craft.","Heart"],
  ["DL-0806",14,"Drop / Pick Up Music or Sports Class",["drop to tuition","pickup from swimming class","cricket coaching drop"],"TASK_CREATE","Productivity",25,50,"Starting 25-minute Class Run.","Music"],
  ["DL-0807",14,"Wash & Sanitize Kids Toys",["sanitize baby toys","pick up lego bricks","organize toy basket"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Toy Clean.","Heart"],
  ["DL-0808",14,"Baby Feeding & Burping",["feed baby","prep baby puree","bottle feeding","baby tummy time"],"TASK_CREATE","Hygiene",20,15,"Starting 20-minute Feeding.","Heart"],
  ["DL-0809",14,"Pediatrician / Vaccination Prep",["check vaccination chart","pack diaper bag","write questions for doctor"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Clinic Prep.","Heart"],
  ["DL-0810",14,"Plan Kids Birthday Return Gifts",["pack return gifts","order birthday cake","blow balloons"],"TASK_CREATE","Creativity",20,30,"Starting 20-minute Party Prep.","Heart"],
  ["DL-0811",14,"Screen-Free Family Dinner Talk",["no phone dinner","ask kids about school","family gratitude circle"],"TASK_CREATE","Creativity",25,30,"Starting 25-minute Dinner Chat.","CookingPot"],
  ["DL-0812",16,"Pump Bicycle Tires & Check Brakes",["pump cycle tires","check bicycle brakes","oil cycle chain","adjust bike seat"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Bike Check.","Car"],
  ["DL-0813",16,"Pack Hiking / Cycling Daypack",["pack hiking bag","fill hydration bladder","pack trail snacks","check trek shoes"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Gear Pack.","Trophy"],
  ["DL-0814",16,"Clean Hiking Boots & Outdoor Gear",["brush hiking boots","air out tent","wash trekking poles"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Gear Clean.","Trophy"],
  ["DL-0815",16,"Golden Hour Photography Walk",["golden hour shoot","street photography","sunset photography","macro nature shots"],"TASK_CREATE","Creativity",35,30,"Starting 35-minute Photo Walk.","Footprints"],
  ["DL-0816",16,"Clean Camera Lens & Format SD",["clean camera sensor","wipe camera lens","format sd cards","charge camera batteries"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Camera Prep.","Trophy"],
  ["DL-0817",16,"Bird Watching & Nature Log",["bird watching","morning park birds","nature sketching"],"TASK_CREATE","Meditation",25,30,"Starting 25-minute Bird Watch.","Trophy"],
  ["DL-0818",16,"Beach / Lakeside Sunset Walk",["lake walk","riverfront walk","beach stroll","fresh air walk"],"TASK_CREATE","Meditation",30,30,"Starting 30-minute Sunset Walk.","Footprints"],
  ["DL-0819",16,"Picnic Basket Prep",["pack picnic mat","pack sandwiches for park","outdoor brunch prep"],"TASK_CREATE","Creativity",20,30,"Starting 20-minute Picnic Prep.","Trophy"],
  ["DL-0820",16,"Archery / Shooting / Precision Drill",["archery practice","darts practice","snooker pool practice"],"TASK_CREATE","Fitness",30,40,"Starting 30-minute Precision.","Trophy"],
  ["DL-0821",16,"Kite Flying / Terrace Play",["fly kite","terrace walk","rooftop frisbee"],"TASK_CREATE","Creativity",30,30,"Starting 30-minute Terrace Fun.","Trophy"],
  ["DL-0822",3,"Organize Junk / Utility Drawer",["sort utility drawer","organize tape and scissors","clear kitchen junk drawer"],"TASK_CREATE","Hygiene",12,15,"Starting 12-minute Drawer Tidy.","WashingMachine"],
  ["DL-0823",3,"Organize Stationery & Pens",["throw dry pens","organize notebooks","refill stapler","tidy pen holder"],"TASK_CREATE","Hygiene",6,15,"Starting 6-minute Stationery.","WashingMachine"],
  ["DL-0824",3,"Sort Physical Mail & Shred Papers",["open snail mail","shred old bank letters","file warranty cards","clear paper pile"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Mail Sort.","Mail"],
  ["DL-0825",3,"Label Pantry & Spice Jars",["label spice containers","organize dry goods","group baking supplies"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Jar Labels.","WashingMachine"],
  ["DL-0826",3,"Organize Fridge Door & Condiments",["check sauce expiry","wipe fridge shelves","group veggie drawers"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Fridge Door.","WashingMachine"],
  ["DL-0827",3,"Under-Bed Storage Declutter",["vacuum under bed","sort under bed boxes","store guest bedding"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Under-Bed.","Bed"],
  ["DL-0828",3,"Desk Setup & Bias Lighting Polish",["adjust rgb bias light","align dual monitors","tidy desk accessories","mount headphone stand"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Desk Style.","WashingMachine"],
  ["DL-0829",3,"Refresh Room Diffuser / Incense",["refill reed diffuser","light scented candle","essential oil diffuser","spray room freshener"],"TASK_LOG_QUICK","Hygiene",0,15,"Room scent refreshed!","WashingMachine",{"actionType":"LOG_QUICK"}],
  ["DL-0830",3,"Organize Wallet & Purse",["clear old receipts from wallet","organize cards","tidy backpack pockets"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Wallet Tidy.","WashingMachine"],
  ["DL-0831",3,"Clean & Polish Mirrors & Glass",["windex mirrors","clean glass coffee table","wipe wardrobe mirror"],"TASK_CREATE","Hygiene",8,15,"Starting 8-minute Glass Polish.","WashingMachine"],
  ["DL-0832",3,"Clean Washing Area / Utility Balcony",["wash utility area","clean mop bucket","organize detergent bottles"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Utility Clean.","WashingMachine"],
  ["DL-0833",3,"Organize Keys & Keychain Hooks",["sort spare keys","label house keys","hang keys on rack"],"TASK_LOG_QUICK","Hygiene",0,15,"Keys organized!","Coffee",{"actionType":"LOG_QUICK"}],
  ["DL-0834",12,"Curate Deep Focus Playlist",["make lofi playlist","update coding playlist","find ambient focus music"],"TASK_CREATE","Creativity",10,30,"Starting 10-minute Playlist.","Palette"],
  ["DL-0835",12,"Curate Workout / Run Playlist",["gym playlist","running beats playlist","high energy songs"],"TASK_CREATE","Creativity",10,30,"Starting 10-minute Gym Playlist.","Footprints"],
  ["DL-0836",12,"Active Album Listening (Hi-Fi)",["listen to full album","marshall speaker chill","classical music break","instrumental music"],"TASK_CREATE","Meditation",30,30,"Starting 30-minute Listening.","Palette"],
  ["DL-0837",12,"Watch Tech Keynote / Conference",["watch google io","watch apple keynote","nvidia keynote","conference talk"],"TASK_CREATE","Creativity",40,30,"Starting 40-minute Keynote.","Palette"],
  ["DL-0838",12,"Book Club Discussion Notes",["book club prep","write goodreads review","pick next book to read"],"TASK_CREATE","Creativity",20,30,"Starting 20-minute Book Notes.","BookOpen"],
  ["DL-0839",12,"Timed TV Show / Episode Break",["watch one episode","timed tv break","watch reality show","dinner episode"],"TASK_CREATE","Creativity",45,15,"Starting 45-minute Show Break.","Pill"],
  ["DL-0840",12,"Stand-Up Comedy / Laugh Break",["watch comedy clip","standup special","mood boost break"],"TASK_CREATE","Meditation",15,30,"Starting 15-minute Laugh Break.","Pill"],
  ["DL-0841",12,"Practice Chess Openings & Tactics",["chess puzzles","lichess tactics","study chess opening","rapid chess game"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Chess Drill.","Palette"],
  ["DL-0842",12,"Solve Daily Word & Logic Puzzles",["nyt crossword","connections puzzle","daily wordle","nonogram puzzle"],"TASK_CREATE","Creativity",10,30,"Starting 10-minute Puzzle Break.","Palette"],
  ["DL-0843",12,"Organize Steam / Game Library",["update steam games","install driving mod","clear old game captures"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Game Tidy.","Coffee"],
  ["DL-0844",6,"Organize Study Desk & Books",["clear study table","stack textbooks","prep highlighters and pens"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Study Desk.","BookOpen"],
  ["DL-0845",6,"Review Yesterday's Class Notes",["review yesterday notes","recap lecture","before class review"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Recap.","BookOpen"],
  ["DL-0846",6,"Print Notes & Bind Assignment",["print assignment","photocopy notes","spiral bind project report"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Print Run.","BookOpen"],
  ["DL-0847",6,"Library Quiet Study Block",["library study","quiet reading room","borrow library book","return library book"],"TASK_CREATE","Productivity",50,50,"Starting 50-minute Library Block.","BookOpen"],
  ["DL-0848",6,"Check Attendance & Timetable",["check college attendance","check class timetable","check exam seating plan"],"TASK_CREATE","Productivity",5,50,"Starting 5-minute Attendance.","BookOpen"],
  ["DL-0849",6,"Draft Internship / Training Report",["summer training report","internship logbook","project synopsis draft"],"TASK_CREATE","Productivity",40,50,"Starting 40-minute Report Draft.","BookOpen"],
  ["DL-0850",6,"Build College Capstone Project",["major project coding","minor project build","capstone demo prep"],"TASK_CREATE","Productivity",50,50,"Starting 50-minute Capstone.","BookOpen"],
  ["DL-0851",6,"Practice Viva & Q&A Defense",["viva questions practice","project defense prep","oral exam practice"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute Viva Drill.","BookOpen"],
  ["DL-0852",6,"Hostel / PG Room Quick Sweep",["tidy hostel room","clean pg desk","organize hostel locker"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Hostel Tidy.","BookOpen"],
  ["DL-0853",6,"Split Roommate Bills & Groceries",["split electricity bill","roommate expense sheet","order shared water can"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Roommate Sync.","BookOpen"],
  ["DL-0854",6,"Pack College Backpack",["pack college bag","pack lab coat","pack calculator and id","pack laptop charger"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Bag Check.","BookOpen"],
  ["DL-0855",6,"Email Professor / Faculty Advisor",["email professor","ask doubt to teacher","request lor","schedule advisor meeting"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Faculty Mail.","Mail"],
  ["DL-0856",6,"Prepare College Club / Society Event",["club meeting","student chapter prep","event poster approval","campus fest planning"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute Club Ops.","BookOpen"],
  ["DL-0857",6,"Solve Gate / GRE / CAT Quant Set",["cat quant practice","gre vocab drill","gate cs practice","upsc current affairs"],"TASK_CREATE","Productivity",45,50,"Starting 45-minute Exam Set.","PawPrint"],
  ["DL-0858",6,"Read Scientific Journal Article",["read ieee paper","arxiv paper study","annotate pdf paper"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute Paper Read.","BookOpen"],
  ["DL-0859",6,"Write Bibliography & Citations",["zotero references","bibtex citations","check plagiarism score"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Citations.","BookOpen"],
  ["DL-0860",6,"Practice SQL & Database Queries",["sql practice","dbms normalization","er diagram practice"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute SQL Drill.","Code"],
  ["DL-0861",6,"Practice Operating Systems Concepts",["study deadlocks","cpu scheduling practice","virtual memory notes"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute OS Study.","BookOpen"],
  ["DL-0862",6,"Practice Python / Data Science Lab",["jupyter notebook lab","scikit learn practice","matplotlib plots"],"TASK_CREATE","Productivity",40,50,"Starting 40-minute Python Lab.","BookOpen"],
  ["DL-0863",6,"Evening Exam Formula Revision",["revise formulas before bed","quick cheat sheet scan","memory recall check"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute Formula Recap.","BookOpen"],
  ["DL-0864",5,"Morning Workspace Boot-Up",["boot up work pc","open work apps","check calendar for calls","morning desk setup"],"TASK_CREATE","Productivity",5,50,"Starting 5-minute Boot-Up.","Laptop"],
  ["DL-0865",5,"Time-Block Today's Calendar",["time block calendar","block focus hours","protect deep work slots"],"TASK_CREATE","Productivity",8,50,"Starting 8-minute Time Blocking.","Laptop"],
  ["DL-0866",5,"Eat the Frog (Hardest Task First)",["eat the frog","do hardest task first","number one priority","morning frog sprint"],"TASK_CREATE","Productivity",45,50,"Starting 45-minute Priority One.","Laptop"],
  ["DL-0867",5,"Async Loom / Status Update",["post daily standup","write slack update","send eod status","update project tracker"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Async Update.","Laptop"],
  ["DL-0868",5,"No-Meeting Deep Builder Window",["90 minute deep work","ultradian sprint","builder mode","deep maker session"],"TASK_CREATE","Productivity",90,50,"Starting 90-minute Builder Block.","Laptop"],
  ["DL-0869",5,"Quick 15-Minute Admin Sweep",["clear small tasks","2 minute tasks batch","quick admin batch"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Admin Sweep.","Laptop"],
  ["DL-0870",5,"Pre-Call Tech & Background Check",["check zoom background","mute notifications before call","connect airpods for call"],"TASK_CREATE","Hygiene",3,15,"Starting 3-minute Call Check.","Phone"],
  ["DL-0871",5,"Post-Meeting Action Items Log",["summarize meeting notes","assign action items","send meeting recap email"],"TASK_CREATE","Productivity",8,50,"Starting 8-minute Meeting Notes.","Laptop"],
  ["DL-0872",5,"Midday Standing Desk Sprint",["work standing up","standing focus block","active desk session"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute Stand Sprint.","Laptop"],
  ["DL-0873",5,"Quarterly Career & Skill Roadmap",["career planning","skill gap analysis","learning roadmap update"],"TASK_CREATE","Productivity",25,50,"Starting 25-minute Skill Plan.","Car"],
  ["DL-0874",5,"Clean Slack & Email Drafts",["finish email drafts","archive old emails","star important threads"],"TASK_CREATE","Productivity",8,50,"Starting 8-minute Draft Clear.","Mail"],
  ["DL-0875",5,"Weekly Timesheet & Hours Log",["fill timesheet","log billable hours","review weekly focus hours"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Timesheet.","Laptop"],
  ["DL-0876",5,"Prepare Demo Environment & Seed Data",["seed demo database","reset staging env","check live demo link"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute Demo Prep.","Sprout"],
  ["DL-0877",5,"Client Feedback Revisions",["apply client edits","design revisions","implement stakeholder feedback"],"TASK_CREATE","Productivity",35,50,"Starting 35-minute Revisions.","Laptop"],
  ["DL-0878",5,"Research New AI Tools & Workflows",["test new ai tool","explore automation workflow","benchmark llm model"],"TASK_CREATE","Creativity",20,30,"Starting 20-minute AI Explore.","Laptop"],
  ["DL-0879",0,"Drink First Glass on Waking",["first glass of water","woke up and hydrated","morning hydration done"],"TASK_LOG_QUICK","Hydration",0,15,"Morning water logged!","Sparkles",{"actionType":"LOG_QUICK"}],
  ["DL-0880",0,"Step Into Natural Morning Light",["morning light exposure","circadian sunlight","balcony fresh air"],"TASK_CREATE","Fitness",5,40,"Starting 5-minute Morning Light.","Footprints"],
  ["DL-0881",0,"Splash Cold Water on Eyes",["splash cold water","washed eyes","woke up eyes"],"TASK_LOG_QUICK","Hygiene",0,15,"Eye refresh logged!","Droplets",{"actionType":"LOG_QUICK"}],
  ["DL-0882",9,"1-Minute Standing Calf Raises",["desk calf stretch","quick leg pump"],"TASK_CREATE","Fitness",1,40,"Starting 1-minute Calf Raises.","Dumbbell"],
  ["DL-0883",9,"2-Minute Shoulder Rolls",["roll shoulders","loosen traps","upper back release"],"TASK_CREATE","Fitness",2,40,"Starting 2-minute Shoulder Rolls.","Dumbbell"],
  ["DL-0884",9,"2-Minute Squat Hold Mobility",["deep squat hold","asian squat","hip opener hold"],"TASK_CREATE","Fitness",2,40,"Starting 2-minute Squat Hold.","Dumbbell"],
  ["DL-0885",9,"3-Minute Stair Sprints",["run up stairs","quick cardio burst","3 minute energy boost"],"TASK_CREATE","Fitness",3,40,"Starting 3-minute Stairs.","Dumbbell"],
  ["DL-0886",9,"5-Minute Jump Jacks & Mobility",["afternoon slump workout","5 minute movement","wake up body"],"TASK_CREATE","Fitness",5,40,"Starting 5-minute Energy Boost.","Dumbbell"],
  ["DL-0887",9,"Log 5,000 Steps Milestone",["hit 5000 steps","5k steps done","halfway step goal"],"TASK_LOG_QUICK","Fitness",0,40,"5k steps logged. Keep moving!","Footprints",{"actionType":"LOG_QUICK"}],
  ["DL-0888",9,"Log 10,000 Steps Milestone",["hit 10000 steps","10k steps done","daily step goal complete"],"TASK_LOG_QUICK","Fitness",0,40,"10k steps crushed. Plus 40!","Footprints",{"actionType":"LOG_QUICK"}],
  ["DL-0889",10,"1-Minute Mindful Breath",["one minute breathing","60 second calm","quick inhale exhale"],"TASK_CREATE","Meditation",1,30,"Starting 1-minute Breath.","BrainCircuit"],
  ["DL-0890",10,"3-Minute Transition Pause",["pause between tasks","mindful transition","reset before next task"],"TASK_CREATE","Meditation",3,30,"Starting 3-minute Transition.","Wind"],
  ["DL-0891",10,"Smile & Relax Jaw Check",["unclench jaw","drop shoulders","relaxed face muscles"],"TASK_LOG_QUICK","Meditation",0,15,"Tension release logged!","Wind",{"actionType":"LOG_QUICK"}],
  ["DL-0892",10,"Look 20 Feet Away (Eye Rest)",["looked out window","rested eyes 20 seconds","screen eye break done"],"TASK_LOG_QUICK","Hygiene",0,15,"20-20-20 eye rest logged!","Wind",{"actionType":"LOG_QUICK"}],
  ["DL-0893",0,"Wash Hands Thoroughly",["washed hands","sanitized hands","clean hands before meal"],"TASK_LOG_QUICK","Hygiene",0,15,"Handwash logged!","Sparkles",{"actionType":"LOG_QUICK"}],
  ["DL-0894",3,"2-Minute Put-Away Rule",["put things back","2 minute tidy","clear stray mugs"],"TASK_CREATE","Hygiene",2,15,"Starting 2-minute Quick Tidy.","WashingMachine"],
  ["DL-0895",3,"Wipe Spill / Quick Spot Clean",["wiped spill","cleaned mess","quick surface wipe"],"TASK_LOG_QUICK","Hygiene",0,15,"Spot clean logged!","Pill",{"actionType":"LOG_QUICK"}],
  ["DL-0896",3,"Clear Empty Cups to Kitchen",["took mugs to sink","cleared coffee cups","cleared water glasses"],"TASK_LOG_QUICK","Hygiene",0,15,"Desk mugs cleared!","WashingMachine",{"actionType":"LOG_QUICK"}],
  ["DL-0897",2,"Ate a Serving of Vegetables",["ate veggies","had salad with meal","green vegetables done"],"TASK_LOG_QUICK","Hygiene",0,15,"Healthy greens logged!","Utensils",{"actionType":"LOG_QUICK"}],
  ["DL-0898",2,"Ate Fresh Fruit Serving",["ate a fruit","had apple","had banana","fruit serving done"],"TASK_LOG_QUICK","Hygiene",0,15,"Fruit serving logged!","Utensils",{"actionType":"LOG_QUICK"}],
  ["DL-0899",2,"Zero Sugar / Clean Eating Check",["skipped junk food","no sugar today","ate home cooked food"],"TASK_LOG_QUICK","Hygiene",0,15,"Clean eating logged!","Utensils",{"actionType":"LOG_QUICK"}],
  ["DL-0900",11,"Give a Genuine Compliment",["complimented someone","appreciated colleague","shared kind words"],"TASK_LOG_QUICK","Creativity",0,15,"Kindness moment logged!","Users",{"actionType":"LOG_QUICK"}],
  ["DL-0901",11,"Hug Loved One / Family",["hugged family","spent quiet moment together","expressed love"],"TASK_LOG_QUICK","Creativity",0,15,"Connection logged!","Users",{"actionType":"LOG_QUICK"}],
  ["DL-0902",5,"Single-Task Commitment (No Multi)",["closed distractions","phone on silent","single task focus"],"TASK_LOG_QUICK","Productivity",0,15,"Single-task mode logged!","Music",{"actionType":"LOG_QUICK"}],
  ["DL-0903",5,"Celebrated Small Win",["celebrated milestone","finished tough task","checked off big goal"],"TASK_LOG_QUICK","Creativity",0,15,"Small win logged. Nice!","Laptop",{"actionType":"LOG_QUICK"}],
  ["DL-0904",11,"Plan Weekend Outing / Brunch",["plan saturday outing","book brunch table","choose weekend spot"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Weekend Plan.","Footprints"],
  ["DL-0905",11,"Host Barbecue / Rooftop Dinner",["rooftop dinner prep","grill snacks for friends","setup terrace lights"],"TASK_CREATE","Creativity",45,30,"Starting 45-minute Hosting.","CookingPot"],
  ["DL-0906",11,"Attend Live Concert / Theater",["music concert","theater play","comedy club show","live gig"],"TASK_CREATE","Creativity",90,30,"Starting 90-minute Live Event.","Users"],
  ["DL-0907",11,"Visit Museum / Art Exhibition",["art gallery visit","museum walk","science exhibition","book fair visit"],"TASK_CREATE","Creativity",60,30,"Starting 60-minute Exhibition.","Users"],
  ["DL-0908",11,"Attend Workshop / Seminar",["hands on workshop","industry seminar","panel discussion"],"TASK_CREATE","Productivity",60,50,"Starting 60-minute Workshop.","Users"],
  ["DL-0909",8,"Hotel Check-In & Room Setup",["unpack at hotel","connect hotel wifi","hang formal clothes at hotel"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Room Setup.","Car"],
  ["DL-0910",8,"Hotel Check-Out & Final Sweep",["check hotel chargers","pack before checkout","settle hotel bill"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Check-Out.","Car"],
  ["DL-0911",8,"Airport Security & Gate Walk",["airport check in","clear security check","walk to boarding gate"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute Airport Transit.","Footprints"],
  ["DL-0912",8,"Train Boarding & Berth Setup",["board train","lock luggage chain","set up train berth"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Train Setup.","Car"],
  ["DL-0913",8,"Highway Rest Stop & Stretch",["highway dhaba stop","road trip stretch","driver fatigue break"],"TASK_CREATE","Fitness",15,40,"Starting 15-minute Pit Stop.","Car"],
  ["DL-0914",8,"Log Travel Receipts & Expenses",["log trip spend","save flight invoices","reimburse travel bills"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Trip Audit.","Car"],
  ["DL-0915",12,"Build DIY Home Decor Item",["diy shelf","paint plant pots","macrame wall hanging","craft decor"],"TASK_CREATE","Creativity",35,30,"Starting 35-minute DIY Craft.","Palette"],
  ["DL-0916",12,"Learn Magic Trick / Cardistry",["card flourishes","practice coin trick","juggling practice"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Cardistry.","Car"],
  ["DL-0917",12,"Organize Collectibles & Models",["arrange scale cars","dust figurines","catalog book collection"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Display Tidy.","Palette"],
  ["DL-0918",12,"Journal About Trip Memories",["write travel diary","caption trip photos","create travel reel"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Travel Log.","Palette"],
  ["DL-0919",3,"Clean Kitchen Chimney Oil Tray",["empty chimney oil cup","soak chimney baffles","wipe hood exterior"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Tray Clean.","WashingMachine"],
  ["DL-0920",3,"Descale Coffee Machine / Kettle",["vinegar descale kettle","clean espresso machine","clean coffee grinder"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Descaling.","Coffee"],
  ["DL-0921",3,"Clean Refrigerator Door Seals",["wipe fridge gasket","replace baking soda in fridge","clean ice tray"],"TASK_CREATE","Hygiene",8,15,"Starting 8-minute Seal Clean.","WashingMachine"],
  ["DL-0922",3,"Wash Reusable Grocery Tote Bags",["wash cloth bags","fold shopping bags","put tote bags in car"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Bag Wash.","WashingMachine"],
  ["DL-0923",3,"Clean Shoe Insoles & Laces",["scrub white sneakers","wash shoelaces","deodorize gym shoes"],"TASK_CREATE","Hygiene",12,15,"Starting 12-minute Sneaker Wash.","WashingMachine"],
  ["DL-0924",3,"Wipe Dining Chairs & Table Legs",["wipe dining chairs","polish wood table","clean bar stools"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Furniture Wipe.","Coffee"],
  ["DL-0925",3,"Clean Staircase & Banister",["sweep staircase","wipe stair railing","mop landing"],"TASK_CREATE","Hygiene",12,15,"Starting 12-minute Stairs Clean.","WashingMachine"],
  ["DL-0926",3,"Wash Water Jugs & Pitchers",["scrub water pitcher","clean copper jug","wash glass carafe"],"TASK_CREATE","Hygiene",6,15,"Starting 6-minute Pitcher Wash.","Droplets"],
  ["DL-0927",3,"Organize Cleaning Caddy & Sprays",["refill glass cleaner","check floor cleaner stock","wash microfiber cloths"],"TASK_CREATE","Hygiene",8,15,"Starting 8-minute Supply Tidy.","WashingMachine"],
  ["DL-0928",3,"Clean Gaming Chair & Armrests",["wipe office chair","clean chair wheels","vacuum seat cushion"],"TASK_CREATE","Hygiene",8,15,"Starting 8-minute Chair Clean.","Coffee"],
  ["DL-0929",3,"De-Pill Sweaters & Hoodies",["lint shave sweater","brush wool coat","waterproof jacket spray"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Fabric Care.","Pill"],
  ["DL-0930",3,"Clean Ceiling Cobwebs & Corners",["clear cobwebs","dust curtain rods","wipe top of wardrobe"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute High Dust.","WashingMachine"],
  ["DL-0931",3,"Sanitize Doorbell & Intercom",["wipe video doorbell","clean gate handle","clean car keys"],"TASK_LOG_QUICK","Hygiene",0,15,"Entry hygiene logged!","WashingMachine",{"actionType":"LOG_QUICK"}],
  ["DL-0932",9,"Morning Skipping Rope (500 Jumps)",["500 jump ropes","morning skipping","double unders practice"],"TASK_CREATE","Fitness",8,40,"Starting 8-minute Skipping.","Dumbbell"],
  ["DL-0933",9,"Kettlebell Goblet Squats",["kettlebell squats","single leg rdl","kettlebell lunges"],"TASK_CREATE","Fitness",12,40,"Starting 12-minute Kettlebell Legs.","Dumbbell"],
  ["DL-0934",9,"Resistance Band Shoulder Prehab",["rotator cuff bands","face pulls band","shoulder stability"],"TASK_CREATE","Fitness",8,40,"Starting 8-minute Rotator Care.","Dumbbell"],
  ["DL-0935",9,"Balance & Single-Leg Stability",["single leg balance","bosu ball drill","tree pose balance"],"TASK_CREATE","Fitness",6,40,"Starting 6-minute Balance Drill.","Music"],
  ["DL-0936",9,"Lower Back Decompression Routine",["mcgill big 3","bird dog exercise","dead bug core","lumbar stretch"],"TASK_CREATE","Fitness",10,40,"Starting 10-minute Back Relief.","Dumbbell"],
  ["DL-0937",9,"Foot Arch & Toe Mobility",["roll tennis ball under foot","toe curls","plantar stretch"],"TASK_CREATE","Fitness",5,40,"Starting 5-minute Foot Mobility.","Dumbbell"],
  ["DL-0938",9,"Outdoor Park Bench Workout",["bench dips","box jumps","incline park pushups","outdoor circuit"],"TASK_CREATE","Fitness",20,40,"Starting 20-minute Park Workout.","Dumbbell"],
  ["DL-0939",9,"5K Run Training Session",["run 5k","couch to 5k","easy pace jog","cadence run"],"TASK_CREATE","Fitness",30,40,"Starting 30-minute 5K Run.","Footprints"],
  ["DL-0940",9,"10K Endurance Run",["run 10k","sunday long run","half marathon prep"],"TASK_CREATE","Fitness",60,40,"Starting 60-minute Long Run.","Footprints"],
  ["DL-0941",9,"Swimming Freestyle Technique",["freestyle laps","breaststroke swim","kickboard drills"],"TASK_CREATE","Fitness",30,40,"Starting 30-minute Swim Drills.","Dumbbell"],
  ["DL-0942",15,"Prepare Pre-Workout Meal / Coffee",["black coffee pre workout","banana before gym","mix creatine water"],"TASK_CREATE","Hydration",5,15,"Starting 5-minute Pre-Workout.","Coffee"],
  ["DL-0943",15,"Post-Workout Protein & Refuel",["post workout meal","whey isolate shake","paneer after gym"],"TASK_CREATE","Hydration",8,15,"Starting 8-minute Post-Workout.","Car"],
  ["DL-0944",15,"Track Body Measurements & Progress",["measure waist","weekly progress photo","log gym prs"],"TASK_CREATE","Fitness",8,40,"Starting 8-minute Progress Check.","Stethoscope"],
  ["DL-0945",15,"Dental Floss Pick After Meal",["rinse mouth after lunch","used floss pick","chewed sugar free gum"],"TASK_LOG_QUICK","Hygiene",0,15,"Post-meal dental care logged!","CookingPot",{"actionType":"LOG_QUICK"}],
  ["DL-0946",15,"Eye Palming Warmth Relaxation",["eye palming","rub palms over eyes","darkness eye rest"],"TASK_CREATE","Meditation",3,30,"Starting 3-minute Eye Palming.","Stethoscope"],
  ["DL-0947",21,"Quick 1-Minute Timer",["set 1 minute timer","one minute timer","timer for 1 minute"],"TASK_CREATE","Productivity",1,15,"Starting 1-minute timer.","SlidersHorizontal"],
  ["DL-0948",21,"Quick 2-Minute Timer",["set 2 minute timer","two minute timer","timer for 2 minutes"],"TASK_CREATE","Productivity",2,15,"Starting 2-minute timer.","SlidersHorizontal"],
  ["DL-0949",21,"Quick 3-Minute Timer",["set 3 minute timer","three minute timer","timer for 3 minutes"],"TASK_CREATE","Productivity",3,15,"Starting 3-minute timer.","SlidersHorizontal"],
  ["DL-0950",21,"Quick 5-Minute Timer",["set 5 minute timer","five minute timer","timer for 5 minutes"],"TASK_CREATE","Productivity",5,15,"Starting 5-minute timer.","SlidersHorizontal"],
  ["DL-0951",21,"Quick 7-Minute Timer",["set 7 minute timer","seven minute timer","timer for 7 minutes"],"TASK_CREATE","Productivity",7,15,"Starting 7-minute timer.","SlidersHorizontal"],
  ["DL-0952",21,"Quick 10-Minute Timer",["set 10 minute timer","ten minute timer","timer for 10 minutes"],"TASK_CREATE","Productivity",10,30,"Starting 10-minute timer.","SlidersHorizontal"],
  ["DL-0953",21,"Quick 12-Minute Timer",["set 12 minute timer","twelve minute timer","timer for 12 minutes"],"TASK_CREATE","Productivity",12,30,"Starting 12-minute timer.","SlidersHorizontal"],
  ["DL-0954",21,"Quick 15-Minute Timer",["set 15 minute timer","fifteen minute timer","timer for 15 minutes"],"TASK_CREATE","Productivity",15,30,"Starting 15-minute timer.","SlidersHorizontal"],
  ["DL-0955",21,"Quick 20-Minute Timer",["set 20 minute timer","twenty minute timer","timer for 20 minutes"],"TASK_CREATE","Productivity",20,40,"Starting 20-minute timer.","SlidersHorizontal"],
  ["DL-0956",21,"Quick 25-Minute Timer",["set 25 minute timer","twenty five minute timer","timer for 25 minutes"],"TASK_CREATE","Productivity",25,50,"Starting 25-minute timer.","SlidersHorizontal"],
  ["DL-0957",21,"Quick 30-Minute Timer",["set 30 minute timer","half hour timer","timer for 30 minutes"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute timer.","SlidersHorizontal"],
  ["DL-0958",21,"Quick 40-Minute Timer",["set 40 minute timer","forty minute timer","timer for 40 minutes"],"TASK_CREATE","Productivity",40,50,"Starting 40-minute timer.","SlidersHorizontal"],
  ["DL-0959",21,"Quick 45-Minute Timer",["set 45 minute timer","forty five minute timer","timer for 45 minutes"],"TASK_CREATE","Productivity",45,50,"Starting 45-minute timer.","SlidersHorizontal"],
  ["DL-0960",21,"Quick 50-Minute Timer",["set 50 minute timer","fifty minute timer","timer for 50 minutes"],"TASK_CREATE","Productivity",50,50,"Starting 50-minute timer.","SlidersHorizontal"],
  ["DL-0961",21,"Quick 60-Minute Timer",["set 60 minute timer","one hour timer","timer for 1 hour"],"TASK_CREATE","Productivity",60,50,"Starting 60-minute timer.","SlidersHorizontal"],
  ["DL-0962",21,"Quick 90-Minute Timer",["set 90 minute timer","hour and a half timer","timer for 90 minutes"],"TASK_CREATE","Productivity",90,50,"Starting 90-minute timer.","SlidersHorizontal"],
  ["DL-0963",21,"Extend +1 Minute",["add 1 minute","one more minute","extend by 1"],"TIMER_EXTEND","Productivity",1,0,"Added 1 minute.","Plus",{"actionType":"EXTEND"}],
  ["DL-0964",21,"Extend +2 Minutes",["add 2 minutes","two more minutes","extend by 2"],"TIMER_EXTEND","Productivity",2,0,"Added 2 minutes.","Plus",{"actionType":"EXTEND"}],
  ["DL-0965",21,"Extend +3 Minutes",["add 3 minutes","three more minutes","extend by 3"],"TIMER_EXTEND","Productivity",3,0,"Added 3 minutes.","Plus",{"actionType":"EXTEND"}],
  ["DL-0966",21,"Extend +20 Minutes",["add 20 minutes","twenty more minutes","extend by 20"],"TIMER_EXTEND","Productivity",20,0,"Added 20 minutes.","Plus",{"actionType":"EXTEND"}],
  ["DL-0967",21,"Extend +30 Minutes",["add 30 minutes","half hour more","extend by 30"],"TIMER_EXTEND","Productivity",30,0,"Added 30 minutes.","Plus",{"actionType":"EXTEND"}],
  ["DL-0968",21,"Reduce -1 Minute",["subtract 1 minute","cut 1 minute","remove 1 minute"],"TIMER_REDUCE","Productivity",1,0,"Reduced by 1 minute.","SlidersHorizontal"],
  ["DL-0969",21,"Reduce -5 Minutes",["subtract 5 minutes","cut 5 minutes","reduce timer by 5"],"TIMER_REDUCE","Productivity",5,0,"Reduced by 5 minutes.","SlidersHorizontal"],
  ["DL-0970",21,"Reduce -10 Minutes",["subtract 10 minutes","cut 10 minutes","reduce timer by 10"],"TIMER_REDUCE","Productivity",10,0,"Reduced by 10 minutes.","SlidersHorizontal"],
  ["DL-0971",21,"Double Active Timer",["double the time","double timer","make timer twice as long"],"TIMER_MULTIPLY","Productivity",0,0,"Timer duration doubled.","SlidersHorizontal"],
  ["DL-0972",21,"Restart Current Timer",["restart timer","start task over","reset from beginning"],"TIMER_RESTART","Productivity",0,0,"Restarting current timer.","SlidersHorizontal"],
  ["DL-0973",21,"Skip to Next Routine Task",["skip to next task","skip this task","move to next block"],"TIMER_SKIP","Productivity",0,0,"Skipping to next task.","SlidersHorizontal"],
  ["DL-0974",21,"Set 2m Interval Chime",["remind me every 2 minutes","set interval 2 minutes","2 minute chimes"],"TIMER_SET_INTERVAL","Productivity",2,0,"Interval set to 2 minutes.","AlarmClock",{"actionType":"SET_INTERVAL"}],
  ["DL-0975",21,"Set 15m Interval Chime",["remind me every 15 minutes","set interval 15 minutes","15 minute chimes"],"TIMER_SET_INTERVAL","Productivity",15,0,"Interval set to 15 minutes.","AlarmClock",{"actionType":"SET_INTERVAL"}],
  ["DL-0976",21,"Set 20m Interval Chime",["remind me every 20 minutes","set interval 20 minutes","20 minute chimes"],"TIMER_SET_INTERVAL","Productivity",20,0,"Interval set to 20 minutes.","AlarmClock",{"actionType":"SET_INTERVAL"}],
  ["DL-0977",21,"Disable Interval Chimes",["turn off interval alerts","disable interval chimes","clear interval"],"TIMER_SET_INTERVAL","Productivity",0,0,"Interval reminders disabled.","AlarmClock",{"actionType":"SET_INTERVAL"}],
  ["DL-0978",21,"Open Presets Catalog",["open presets","view routine templates","show task presets"],"NAVIGATE","Productivity",0,0,"Opening preset catalog.","PawPrint"],
  ["DL-0979",21,"Open Active Timer Screen",["open timer screen","fullscreen timer","go to active timer"],"NAVIGATE","Productivity",0,0,"Opening active timer.","SlidersHorizontal"],
  ["DL-0980",21,"Open Privacy Policy",["open privacy","show privacy policy","data privacy settings"],"NAVIGATE","Productivity",0,0,"Opening privacy policy.","SlidersHorizontal"],
  ["DL-0981",21,"Navigate Back",["go back","previous screen","back page"],"NAVIGATE","Productivity",0,0,"Going back.","SlidersHorizontal"],
  ["DL-0982",21,"Apply Software Engineer Template",["apply software engineer routine","load developer schedule","engineer template"],"ROUTINE_CONTROL","Productivity",0,0,"Engineer routine applied.","SlidersHorizontal"],
  ["DL-0983",21,"Apply Entrepreneur Template",["apply entrepreneur routine","load founder schedule","founder template"],"ROUTINE_CONTROL","Productivity",0,0,"Entrepreneur routine applied.","SlidersHorizontal"],
  ["DL-0984",21,"Apply Student Template",["apply student routine","load study schedule","college template"],"ROUTINE_CONTROL","Productivity",0,0,"Student routine applied.","SlidersHorizontal"],
  ["DL-0985",21,"Apply Designer Template",["apply designer routine","load creative schedule","ui ux template"],"ROUTINE_CONTROL","Creativity",0,0,"Designer routine applied.","SlidersHorizontal"],
  ["DL-0986",21,"Apply Healthcare Template",["apply healthcare routine","load medical schedule","doctor template"],"ROUTINE_CONTROL","Productivity",0,0,"Healthcare routine applied.","Car"],
  ["DL-0987",21,"Resume Workday Routine",["resume workday routine","disable day off","back to work schedule"],"ROUTINE_CONTROL","Productivity",0,0,"Workday routine restored.","SlidersHorizontal"],
  ["DL-0988",21,"AI Reorder Daily Routine",["reorder routine","optimize my schedule","auto arrange tasks"],"ROUTINE_CONTROL","Productivity",0,0,"Optimizing routine order.","SlidersHorizontal"],
  ["DL-0989",21,"Clear Completed Routine Checks",["clear completed tasks","reset routine checks","start day fresh"],"ROUTINE_CONTROL","Productivity",0,0,"Daily routine reset.","SlidersHorizontal"],
  ["DL-0990",21,"Invite Co-Reformer Partner",["invite co reformer","start partner session","invite duet partner"],"COOP_ACTION","Productivity",0,0,"Partner invite sent.","SlidersHorizontal"],
  ["DL-0991",21,"Accept Co-Op Invite",["accept co op invite","join partner session","connect with reformer"],"COOP_ACTION","Productivity",0,0,"Connected to co-op session.","SlidersHorizontal"],
  ["DL-0992",21,"Leave Co-Op Session",["leave co op session","exit group timer","disconnect partner"],"COOP_ACTION","Productivity",0,0,"Left co-op session.","SlidersHorizontal"],
  ["DL-0993",21,"Coach Stop Group Sprint",["coach stop group timer","end class sprint","finish group session"],"COOP_ACTION","Productivity",0,0,"Group session finished.","SlidersHorizontal"],
  ["DL-0994",21,"Coach Set 10m Group Sprint",["coach set group time 10 minutes","set class sprint 10 minutes"],"COOP_ACTION","Productivity",10,0,"Group timer set: 10 mins.","SlidersHorizontal"],
  ["DL-0995",21,"Coach Set 20m Group Sprint",["coach set group time 20 minutes","set class sprint 20 minutes"],"COOP_ACTION","Productivity",20,0,"Group timer set: 20 mins.","SlidersHorizontal"],
  ["DL-0996",21,"Sync Routine with Partner",["sync routine with partner","clone partner routine","match partner schedule"],"COOP_ACTION","Productivity",0,0,"Syncing partner routine.","SlidersHorizontal"],
  ["DL-0997",21,"Calibrate Gaze Sensor",["calibrate eye tracking","recalibrate gaze","reset eye sensor"],"SENSOR_TOGGLE","Hygiene",0,0,"Calibrating gaze sensor.","SlidersHorizontal"],
  ["DL-0998",21,"Turn On Water Soundscape",["play pouring audio","water soundscape on","enable water sounds"],"SENSOR_TOGGLE","Hydration",0,0,"Water soundscape on.","Droplets"],
  ["DL-0999",21,"Turn Off Water Soundscape",["turn off water sounds","stop water audio","mute hydration audio"],"SENSOR_TOGGLE","Hydration",0,0,"Water soundscape off.","Droplets"],
  ["DL-1000",21,"Turn Off Breathing Chimes",["turn off breathing chimes","mute breathing sound","stop meditation chimes"],"SENSOR_TOGGLE","Meditation",0,0,"Breathing audio muted.","BrainCircuit"],
  ["DL-1001",21,"Unmute All App Audio",["unmute audio","sound on","enable app sounds"],"SENSOR_TOGGLE","Productivity",0,0,"App audio unmuted.","SlidersHorizontal"],
  ["DL-1002",21,"Toggle Tactile Haptics",["turn on haptics","turn off haptics","enable vibration","disable vibration"],"SENSOR_TOGGLE","Productivity",0,0,"Updating haptic feedback.","SlidersHorizontal"],
  ["DL-1003",21,"Pin Certificate to Profile",["pin certificate","feature my certificate","pin achievement to profile"],"REWARDS_ACTION","Productivity",0,0,"Certificate pinned.","PawPrint"],
  ["DL-1004",21,"Unpin Certificate",["unpin certificate","remove pinned certificate","hide certificate"],"REWARDS_ACTION","Productivity",0,0,"Certificate unpinned.","PawPrint"],
  ["DL-1005",21,"Show Reformers Leaderboard",["show leaderboard","who is on top","check reformer rankings"],"REWARDS_ACTION","Productivity",0,0,"Showing top reformers.","SlidersHorizontal"],
  ["DL-1006",21,"Show Earned Certificates",["show certificates","my badges","view earned awards"],"REWARDS_ACTION","Productivity",0,0,"Displaying certificates.","PawPrint"],
  ["DL-1007",21,"Evaluate Routine Balance",["evaluate my routine","is my routine balanced","check routine health"],"ANALYTICS_ACTION","Productivity",0,0,"Evaluating routine balance.","SlidersHorizontal"],
  ["DL-1008",21,"Check Reformer Readiness",["check reformer readiness","am i ready for league","reformer evaluation"],"ANALYTICS_ACTION","Productivity",0,0,"Evaluating league readiness.","BookOpen"],
  ["DL-1009",21,"Filter Logs: Productivity",["show productivity logs","filter by productivity","deep work records"],"ANALYTICS_ACTION","Productivity",0,0,"Showing productivity logs.","SlidersHorizontal"],
  ["DL-1010",21,"Filter Logs: Hydration",["show hydration records","filter by water","hydration history"],"ANALYTICS_ACTION","Hydration",0,0,"Showing hydration logs.","Droplets"],
  ["DL-1011",21,"Filter Logs: Fitness",["show fitness logs","filter by workouts","exercise history"],"ANALYTICS_ACTION","Fitness",0,0,"Showing fitness logs.","SlidersHorizontal"],
  ["DL-1012",21,"Filter Logs: Meditation",["show meditation records","filter by mindfulness","breathing records"],"ANALYTICS_ACTION","Meditation",0,0,"Showing meditation logs.","BrainCircuit"],
  ["DL-1013",21,"Filter Logs: Hygiene",["show hygiene logs","filter by chores","cleaning history"],"ANALYTICS_ACTION","Hygiene",0,0,"Showing hygiene logs.","SlidersHorizontal"],
  ["DL-1014",21,"Filter Logs: Creativity",["show creativity logs","filter by reading","scribing history"],"ANALYTICS_ACTION","Creativity",0,0,"Showing creativity logs.","SlidersHorizontal"],
  ["DL-1015",21,"Toggle Dark / Light Theme",["toggle dark mode","switch to light mode","change app theme"],"SYSTEM_CONTROL","Productivity",0,0,"Theme updated.","SlidersHorizontal"],
  ["DL-1016",21,"Scroll Page Down / Up",["scroll down","scroll up","scroll to top","page down"],"SYSTEM_CONTROL","Productivity",0,0,"Scrolling page.","SlidersHorizontal"],
  ["DL-1017",21,"Silence Agent DM",["stop talking","silence assistant","be quiet agent","mute voice"],"SYSTEM_CONTROL","Productivity",0,0,"Silenced.","SlidersHorizontal"],
  ["DL-1018",21,"Check Current Weather (Interceptor)",["how is the weather","what is the temperature","weather today"],"INTERCEPT_STATUS","Productivity",0,0,"Checking header weather.","SlidersHorizontal"],
  ["DL-1019",21,"Check Current Time (Interceptor)",["what time is it","current time","tell me the time"],"INTERCEPT_STATUS","Productivity",0,0,"Checking current time.","SlidersHorizontal"],
  ["DL-1020",21,"Ask Agent DM Identity (Interceptor)",["who are you","what can you do","what is your name"],"INTERCEPT_STATUS","Productivity",0,0,"I am Agent DM.","SlidersHorizontal"],
  ["DL-1021",2,"Make Filter Coffee Decoction",["brew coffee decoction","brass coffee filter","prep morning decoction"],"TASK_CREATE","Hydration",10,15,"Starting 10-minute Decoction.","Coffee"],
  ["DL-1022",2,"Steam Vegetables for Dinner",["steam carrots and peas","steam cauliflower","steamer basket timer"],"TASK_CREATE","Hygiene",12,15,"Starting 12-minute Veggie Steam.","Coffee"],
  ["DL-1023",2,"Make Garlic Herb Butter",["garlic butter prep","compound butter","toast garlic baguette"],"TASK_CREATE","Creativity",8,30,"Starting 8-minute Herb Butter.","Utensils"],
  ["DL-1024",2,"Make Cold Pasta / Macaroni Salad",["macaroni salad","cold pasta bowl","toss mediterranean salad"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Pasta Salad.","Car"],
  ["DL-1025",2,"Make Stuffed Mushroom Caps",["saute mushrooms","garlic butter mushrooms","mushroom pepper fry"],"TASK_CREATE","Creativity",20,30,"Starting 20-minute Mushrooms.","Utensils"],
  ["DL-1026",2,"Roast Paneer & Bell Pepper Skewers",["veggie skewers","tandoori skewers","oven grill veggies"],"TASK_CREATE","Creativity",20,30,"Starting 20-minute Skewers.","Utensils"],
  ["DL-1027",2,"Make Masala Corn Cup",["butter sweet corn","spicy masala corn","boil corn kernels"],"TASK_CREATE","Hygiene",8,15,"Starting 8-minute Corn Cup.","Utensils"],
  ["DL-1028",2,"Make Fresh Tomato Salsa",["chop pico de gallo","nachos and salsa","fresh salsa bowl"],"TASK_CREATE","Creativity",10,30,"Starting 10-minute Salsa Prep.","Utensils"],
  ["DL-1029",2,"Make Banana Walnut Smoothie",["banana walnut shake","oats banana smoothie","date milk shake"],"TASK_CREATE","Hydration",5,15,"Starting 5-minute Smoothie.","Utensils"],
  ["DL-1030",2,"Make Roasted Tomato Basil Soup",["roast tomatoes for soup","creamy basil soup","blend hot soup"],"TASK_CREATE","Creativity",25,30,"Starting 25-minute Soup Roast.","Utensils"],
  ["DL-1031",3,"Clean Washing Machine Detergent Tray",["wash detergent drawer","scrub softener tray","clean washer door"],"TASK_CREATE","Hygiene",8,15,"Starting 8-minute Tray Wash.","WashingMachine"],
  ["DL-1032",3,"Wipe Kitchen Oil & Spice Bottles",["wipe sticky oil jars","clean condiment bottles","wipe salt pepper shakers"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Bottle Wipe.","WashingMachine"],
  ["DL-1033",3,"Sanitize Kitchen Towel & Apron",["soak kitchen napkins","wash cooking apron","swap dish towel"],"TASK_CREATE","Hygiene",8,15,"Starting 8-minute Linen Wash.","WashingMachine"],
  ["DL-1034",3,"Vacuum Curtain Pleats & Rods",["vacuum drapes","wipe window sill","clean curtain rings"],"TASK_CREATE","Hygiene",12,15,"Starting 12-minute Curtain Dust.","WashingMachine"],
  ["DL-1035",3,"Wipe Bedroom Side Tables",["clear nightstand","wipe bedside lamp","tidy bedside drawer"],"TASK_CREATE","Hygiene",6,15,"Starting 6-minute Nightstand.","Bed"],
  ["DL-1036",3,"Polish Brass & Silverware",["polish silverware","clean copper bottles","shine brass decor"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Metal Polish.","WashingMachine"],
  ["DL-1037",3,"Clean Air Cooler / AC Remote & Vents",["wipe ac louvers","dust air vents","clean exhaust grill"],"TASK_CREATE","Hygiene",10,15,"Starting 10-minute Vent Clean.","WashingMachine"],
  ["DL-1038",3,"Declutter Coat Rack & Hooks",["clear door hooks","put away hoodies","hang scarves and caps"],"TASK_CREATE","Hygiene",6,15,"Starting 6-minute Hook Tidy.","Trash2"],
  ["DL-1039",3,"Wash & Dry Reusable Water Straws",["clean metal straws","scrub sipper lid","wash coffee travel mug"],"TASK_CREATE","Hygiene",5,15,"Starting 5-minute Straw Clean.","Droplets"],
  ["DL-1040",3,"Sweep & Hose Balcony Railings",["wipe balcony railing","clean outdoor chairs","sweep patio leaves"],"TASK_CREATE","Hygiene",12,15,"Starting 12-minute Railing Wash.","WashingMachine"],
  ["DL-1041",0,"Apply Hair Leave-In / Heat Protectant",["hair serum applied","heat protectant done","anti frizz serum"],"TASK_LOG_QUICK","Hygiene",0,15,"Hair protectant logged!","Sparkles",{"actionType":"LOG_QUICK"}],
  ["DL-1042",0,"Clean Razor & Replace Blade",["change razor blade","clean electric trimmer","oil trimmer blades"],"TASK_CREATE","Hygiene",4,15,"Starting 4-minute Razor Care.","Sparkles"],
  ["DL-1043",0,"Steam Face for Pore Cleansing",["facial steam","pore cleanse steam","rose water toner"],"TASK_CREATE","Hygiene",8,15,"Starting 8-minute Facial Steam.","Coffee"],
  ["DL-1044",0,"Clean Jewelry / Watch Strap",["clean smartwatch band","wipe watch dial","clean silver ring"],"TASK_CREATE","Hygiene",6,15,"Starting 6-minute Watch Clean.","Sparkles"],
  ["DL-1045",0,"Check Travel Toiletries Stock",["refill mini shampoo","check travel toothbrush","pack wet wipes"],"TASK_CREATE","Hygiene",6,15,"Starting 6-minute Travel Kit.","Sparkles"],
  ["DL-1046",9,"Morning Arm Swings & Torso Twists",["torso twists","arm swings warmup","wake up spine"],"TASK_CREATE","Fitness",4,40,"Starting 4-minute Morning Move.","Dumbbell"],
  ["DL-1047",9,"Isometric Neck Strengthening",["neck isometrics","gentle neck turns","cervical relief"],"TASK_CREATE","Fitness",5,40,"Starting 5-minute Neck Prep.","Dumbbell"],
  ["DL-1048",9,"Glute Activation & Clamshells",["banded clamshells","glute kickbacks","hip thrust warmup"],"TASK_CREATE","Fitness",8,40,"Starting 8-minute Glute Prep.","Dumbbell"],
  ["DL-1049",9,"Jump Squats & Plyometrics",["plyo jump squats","lateral skaters","explosive power drill"],"TASK_CREATE","Fitness",10,40,"Starting 10-minute Plyo Drill.","Dumbbell"],
  ["DL-1050",9,"Shadow Tennis / Footwork Ladder",["agility ladder","cone footwork","quick feet drill"],"TASK_CREATE","Fitness",12,40,"Starting 12-minute Agility.","Dumbbell"],
  ["DL-1051",10,"Ujjayi Ocean Breath Practice",["ujjayi breath","ocean breath","yoga breathing"],"TASK_CREATE","Meditation",6,30,"Starting 6-minute Ujjayi.","BrainCircuit"],
  ["DL-1052",10,"Coherent Breathing (5.5s Pace)",["coherent breathing","hrv resonance breathing","slow paced breath"],"TASK_CREATE","Meditation",8,30,"Starting 8-minute Coherent.","BrainCircuit"],
  ["DL-1053",10,"Mindful Eating Meal Timer",["mindful eating","chew slowly","eat without screens"],"TASK_CREATE","Meditation",20,30,"Starting 20-minute Mindful Meal.","CookingPot"],
  ["DL-1054",10,"Forgiveness & Letting Go Journal",["forgiveness reflection","let go of stress","emotional release"],"TASK_CREATE","Meditation",10,30,"Starting 10-minute Release.","Wind"],
  ["DL-1055",10,"Future-Self Letter Writing",["letter to future self","5 year vision write","dream life script"],"TASK_CREATE","Creativity",15,30,"Starting 15-minute Future Letter.","Wind"],
  ["DL-1056",15,"Stretch Psoas After Long Sitting",["psoas stretch","couch stretch","undo desk sitting"],"TASK_CREATE","Fitness",6,40,"Starting 6-minute Hip Release.","Stethoscope"],
  ["DL-1057",15,"Blue Light Glasses & Screen Dim",["put on blue light glasses","dimmed monitor brightness","night light on"],"TASK_LOG_QUICK","Hygiene",0,15,"Eye protection logged!","Stethoscope",{"actionType":"LOG_QUICK"}],
  ["DL-1058",15,"Track Water & Caffeine Cutoff",["no caffeine after 2pm","last coffee done","switched to decaf"],"TASK_LOG_QUICK","Hydration",0,15,"Caffeine cutoff logged!","Droplets",{"actionType":"LOG_QUICK"}],
  ["DL-1059",15,"Check First-Aid Bandages & Antiseptic",["check dettol stock","check bandaids","check burn cream"],"TASK_CREATE","Hygiene",6,15,"Starting 6-minute First-Aid.","Stethoscope"],
  ["DL-1060",15,"Log Allergy / Symptom Trigger",["log headache trigger","track pollen allergy","symptom diary"],"TASK_LOG_QUICK","Hygiene",0,15,"Health symptom logged!","Stethoscope",{"actionType":"LOG_QUICK"}],
  ["DL-1061",7,"Compare Broadband / Mobile Plans",["check fiber plan","compare mobile recharge","downgrade unused plan"],"TASK_CREATE","Productivity",12,50,"Starting 12-minute Plan Check.","Wallet"],
  ["DL-1062",7,"Verify Nominee on Mutual Funds",["mf central check","demat nominee check","update epfo nominee"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Nominee Check.","Wallet"],
  ["DL-1063",7,"Track Gold / Fixed Deposit Maturity",["check fd maturity","renew fixed deposit","review sgb bonds"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute FD Check.","Wallet"],
  ["DL-1064",7,"Print / Notarize Legal Affidavit",["get document notarized","buy stamp paper","print rent agreement"],"TASK_CREATE","Productivity",25,50,"Starting 25-minute Notary Run.","Wallet"],
  ["DL-1065",7,"Check Property Tax / Municipal Bill",["pay property tax","pay water bill","municipal portal check"],"TASK_CREATE","Productivity",12,50,"Starting 12-minute Civic Bill.","Wallet"],
  ["DL-1066",7,"Book Plumber / Electrician Visit",["book urban company","call electrician","schedule ac servicing"],"TASK_CREATE","Productivity",8,50,"Starting 8-minute Home Service.","BookOpen"],
  ["DL-1067",7,"Compare Flight & Hotel Deals",["check skyscanner","compare indigo flights","check hotel reviews"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute Travel Search.","Wallet"],
  ["DL-1068",7,"Check Loyalty & Credit Card Points",["redeem card points","check airline miles","check cashback expiry"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Points Check.","Car"],
  ["DL-1069",5,"Configure ESLint & Prettier Rules",["setup prettier","configure husky hooks","format codebase"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Linter Setup.","Laptop"],
  ["DL-1070",5,"Write Technical Blog Post / Tutorial",["write dev.to post","hashnode tutorial","write technical guide"],"TASK_CREATE","Creativity",40,30,"Starting 40-minute Tech Article.","Laptop"],
  ["DL-1071",5,"Contribute to Open Source Issue",["open source pr","fix oss bug","review community repo"],"TASK_CREATE","Productivity",45,50,"Starting 45-minute OSS Sprint.","Laptop"],
  ["DL-1072",5,"Set Up Analytics & Funnel Events",["add posthog events","ga4 conversion setup","verify event firing"],"TASK_CREATE","Productivity",25,50,"Starting 25-minute Tracking.","Laptop"],
  ["DL-1073",5,"Design Email Templates (HTML/React)",["react email template","test transactional mail","resend setup"],"TASK_CREATE","Creativity",30,30,"Starting 30-minute Email Design.","Code"],
  ["DL-1074",5,"Check SSL Certificate & DNS Records",["cloudflare dns check","verify spf dkim","check domain renewal"],"TASK_CREATE","Productivity",12,50,"Starting 12-minute DNS Check.","PawPrint"],
  ["DL-1075",5,"Prepare Sprint Demo & Video Walkthrough",["sprint demo prep","record feature changelog","demo to stakeholders"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute Sprint Demo.","Footprints"],
  ["DL-1076",17,"Negotiate Annual SaaS Renewal",["audit saas bills","request startup credits","apply cloud credits"],"TASK_CREATE","Productivity",15,50,"Starting 15-minute Vendor Deal.","Briefcase"],
  ["DL-1077",17,"Audit Website Broken Links & Speed",["check 404 errors","check sitemap xml","test contact forms"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute Site Health.","Briefcase"],
  ["DL-1078",17,"Record Customer Onboarding Video",["film tutorial video","help center guide","faq video clip"],"TASK_CREATE","Creativity",25,30,"Starting 25-minute Help Video.","Briefcase"],
  ["DL-1079",17,"Prepare Monthly Investor / Board Update",["write investor update","monthly metrics memo","share founder update"],"TASK_CREATE","Productivity",30,50,"Starting 30-minute Board Update.","Briefcase"],
  ["DL-1080",17,"Follow Up on Warm Sales Leads",["call warm leads","send pricing sheet","schedule discovery call"],"TASK_CREATE","Productivity",20,50,"Starting 20-minute Lead Followup.","Briefcase"],
  ["DL-1081",12,"Tune Guitar / Ukulele Strings",["change guitar strings","tune ukulele","clean fretboard"],"TASK_CREATE","Creativity",5,30,"Starting 5-minute Tuning.","Music"],
  ["DL-1082",12,"Build Electronic Breadboard Prototype",["wire relay module","test dht22 sensor","test oled screen"],"TASK_CREATE","Creativity",35,30,"Starting 35-minute Circuit Test.","BookOpen"],
  ["DL-1083",12,"Organize Hardware Components Bin",["sort resistors capacitors","organize jumper wires","label sensor box"],"TASK_CREATE","Hygiene",15,15,"Starting 15-minute Parts Sort.","Palette"],
  ["DL-1084",12,"Practice Touch Typing Punctuation",["coding typing speed","keybr practice","symbol typing drill"],"TASK_CREATE","Productivity",10,50,"Starting 10-minute Code Typing.","Palette"],
  ["DL-1085",12,"Watch Design / Architecture Breakdown",["ui ux breakdown","home design video","industrial design study"],"TASK_CREATE","Creativity",20,30,"Starting 20-minute Inspiration.","Palette"],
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
