import { z } from 'zod';
import { DAILY_LIFE_CATALOG } from '@/config/dailyLifeCatalog';

export type VoiceCategory =
  | 'Productivity'
  | 'Hydration'
  | 'Fitness'
  | 'Meditation'
  | 'Hygiene'
  | 'Creativity';

export type VoiceRoute =
  | '/'
  | '/routine'
  | '/reformers'
  | '/settings'
  | '/logbook'
  | '/history'
  | '/analytics'
  | '/timer'
  | '/rewards'
  | '/presets'
  | '/privacy'
  | 'WINDOW_BACK';

export type VoiceIntentAction =
  | 'TASK_CREATE'
  | 'TASK_LOG_QUICK'
  | 'TASK_QUICK_LOG'
  | 'TIMER_START'
  | 'TIMER_PAUSE'
  | 'TIMER_RESUME'
  | 'TIMER_STOP'
  | 'TIMER_RESTART'
  | 'TIMER_EXTEND'
  | 'TIMER_REDUCE'
  | 'TIMER_MULTIPLY'
  | 'TIMER_SET_INTERVAL'
  | 'TIMER_SKIP'
  | 'NAVIGATE'
  | 'ROUTINE_CONTROL'
  | 'COOP_ACTION'
  | 'SENSOR_TOGGLE'
  | 'SENSOR_ENVIRONMENT_TOGGLE'
  | 'REWARDS_ACTION'
  | 'REDEEM_TRIGGER'
  | 'ANALYTICS_ACTION'
  | 'SYSTEM_CONTROL'
  | 'MODAL_DISMISS'
  | 'ROUTINE_COMPLETE_TASK';

export type VoiceAgentState = 'IDLE' | 'LISTENING' | 'THINKING' | 'EXECUTING' | 'SPEAKING';

export interface JevVoiceRecord {
  taskId?: string;
  domainGroup?: string;
  utterances: string[];
  intent: string;
  taskName?: string;
  category?: 'Productivity' | 'Hydration' | 'Fitness' | 'Meditation' | 'Hygiene' | 'Creativity';
  durationMinutes?: number;
  targetRoute?: string;
  actionType?: string;
  sensorType?: 'eye_tracking' | 'water_sounds' | 'ambient_noise' | 'breathing_chimes' | 'haptics';
  sensorState?: 'on' | 'off' | 'toggle' | 'calibrate';
  coinsAwarded?: number;
  factor?: number;
  additionalMinutes?: number;
  hudMinMatch?: number;
  autoExecMinMatch?: number;
  speechFeedback: string;
}

function buildDailyLifeVoiceRecords(): JevVoiceRecord[] {
  const records: JevVoiceRecord[] = [];

  for (const item of DAILY_LIFE_CATALOG) {
    if (item.utteranceActionOverrides) {
      const grouped = new Map<
        string,
        {
          actionType: string;
          sensorType?: JevVoiceRecord['sensorType'];
          sensorState?: JevVoiceRecord['sensorState'];
          utterances: string[];
        }
      >();

      for (const utt of item.utterances) {
        const override = item.utteranceActionOverrides[utt.toLowerCase()];
        const actionType = override?.actionType || item.actionType || 'TOGGLE';
        const key = `${actionType}:${override?.sensorType || ''}:${override?.sensorState || ''}`;
        const existing = grouped.get(key);
        if (existing) {
          existing.utterances.push(utt);
        } else {
          grouped.set(key, {
            actionType,
            sensorType: override?.sensorType,
            sensorState: override?.sensorState,
            utterances: [utt],
          });
        }
      }

      for (const entry of grouped.values()) {
        records.push({
          taskId: item.taskId,
          domainGroup: item.domainGroup,
          intent: item.intent,
          actionType: entry.actionType,
          sensorType: entry.sensorType,
          sensorState: entry.sensorState,
          taskName: item.taskTitle,
          category: item.category,
          durationMinutes: item.durationMinutes,
          coinsAwarded: item.coinsAwarded,
          hudMinMatch: item.hudMinMatch,
          autoExecMinMatch: item.autoExecMinMatch,
          speechFeedback: item.speechFeedback,
          utterances: entry.utterances,
        });
      }
      continue;
    }

    records.push({
      taskId: item.taskId,
      domainGroup: item.domainGroup,
      intent: item.intent,
      actionType: item.actionType,
      taskName:
        item.intent === 'TASK_CREATE' || item.intent === 'TASK_LOG_QUICK'
          ? item.taskTitle
          : undefined,
      category: item.category,
      durationMinutes: item.durationMinutes,
      coinsAwarded: item.coinsAwarded,
      hudMinMatch: item.hudMinMatch,
      autoExecMinMatch: item.autoExecMinMatch,
      speechFeedback: item.speechFeedback,
      utterances: item.utterances,
    });
  }

  return records;
}


type RawVoiceRow = readonly [
  intent: string,
  utterances: string[],
  speechFeedback: string,
  opts?: Partial<Omit<JevVoiceRecord, "intent" | "utterances" | "speechFeedback">>
];

const LEGACY_VOICE_ROWS: RawVoiceRow[] = [
  ["NAVIGATE",["go home","take me home","dashboard","back to dashboard","main screen","head home"],"Opening home dashboard.",{"targetRoute":"/","actionType":"NAVIGATE","coinsAwarded":0}],
  ["NAVIGATE",["open routine","show my routine","today's schedule","check daily tasks","view routine"],"Opening your routine.",{"targetRoute":"/routine","actionType":"NAVIGATE","coinsAwarded":0}],
  ["NAVIGATE",["go to reformers","open reformer league","show reformers","the league","community page"],"Opening Reformers League.",{"targetRoute":"/reformers","actionType":"NAVIGATE","coinsAwarded":0}],
  ["NAVIGATE",["open rewards","show achievement center","view my coins","check wallet","open achievements"],"Opening Achievement Center.",{"targetRoute":"/rewards","actionType":"NAVIGATE","coinsAwarded":0}],
  ["NAVIGATE",["open log book","show task log","task analytics","view history","productivity records"],"Opening Task Log Book.",{"targetRoute":"/analytics","actionType":"NAVIGATE","coinsAwarded":0}],
  ["NAVIGATE",["open presets","view routine templates","task presets","show preset catalog"],"Opening preset catalog.",{"targetRoute":"/presets","actionType":"NAVIGATE","coinsAwarded":0}],
  ["NAVIGATE",["open settings","preferences","system settings","app configuration"],"Opening settings.",{"targetRoute":"/settings","actionType":"NAVIGATE","coinsAwarded":0}],
  ["NAVIGATE",["show privacy policy","open privacy"],"Opening privacy policy.",{"targetRoute":"/privacy","actionType":"NAVIGATE","coinsAwarded":0}],
  ["NAVIGATE",["go to active timer","open timer screen","view current clock","fullscreen timer"],"Opening active timer.",{"targetRoute":"/timer","actionType":"NAVIGATE","coinsAwarded":0}],
  ["NAVIGATE",["go back","previous screen"],"Going back.",{"targetRoute":"WINDOW_BACK","actionType":"NAVIGATE","coinsAwarded":0}],
  ["TIMER_START",["start timer","begin task","start the clock","let's go","run timer","start focus"],"Timer started.",{"actionType":"START","coinsAwarded":0}],
  ["TIMER_PAUSE",["pause timer","pause the clock","hold on","wait a second","take a pause","freeze clock"],"Timer paused.",{"actionType":"PAUSE","coinsAwarded":0}],
  ["TIMER_RESUME",["resume timer","unpause","keep going","continue session","back to work"],"Resuming timer.",{"actionType":"RESUME","coinsAwarded":0}],
  ["TIMER_STOP",["stop timer","end task","finish task","mark complete","wrap it up","task done"],"Task complete. Great work!",{"actionType":"COMPLETE","coinsAwarded":0}],
  ["TIMER_STOP",["cancel timer","abort task","reset timer","discard clock","stop without saving"],"Timer reset.",{"actionType":"ABORT","coinsAwarded":0}],
  ["TIMER_RESTART",["restart timer","start task over"],"Restarting current timer.",{"actionType":"RESTART","coinsAwarded":0}],
  ["TIMER_EXTEND",["add 1 minute"],"Added 1 minute.",{"actionType":"EXTEND","durationMinutes":1,"coinsAwarded":0}],
  ["TIMER_EXTEND",["add 5 minutes","give me 5 more minutes","extend by 5"],"Added 5 minutes.",{"actionType":"EXTEND","durationMinutes":5,"coinsAwarded":0}],
  ["TIMER_EXTEND",["add 10 minutes","give me 10 more minutes","extend timer by 10"],"Added 10 minutes.",{"actionType":"EXTEND","durationMinutes":10,"coinsAwarded":0}],
  ["TIMER_EXTEND",["add 15 minutes"],"Added 15 minutes.",{"actionType":"EXTEND","durationMinutes":15,"coinsAwarded":0}],
  ["TIMER_REDUCE",["subtract 5 minutes"],"Reduced by 5 minutes.",{"actionType":"REDUCE","durationMinutes":5,"coinsAwarded":0}],
  ["TIMER_SET_INTERVAL",["set interval 5 minutes","remind me every 5 minutes"],"Interval set: 5 minutes.",{"actionType":"SET_INTERVAL","durationMinutes":5,"coinsAwarded":0}],
  ["TIMER_SET_INTERVAL",["set interval 10 minutes","remind me every 10 minutes"],"Interval set: 10 minutes.",{"actionType":"SET_INTERVAL","durationMinutes":10,"coinsAwarded":0}],
  ["TIMER_SET_INTERVAL",["set interval 15 minutes"],"Interval set: 15 minutes.",{"actionType":"SET_INTERVAL","durationMinutes":15,"coinsAwarded":0}],
  ["TIMER_SET_INTERVAL",["turn off interval alerts"],"Interval reminders disabled.",{"actionType":"SET_INTERVAL","durationMinutes":0,"coinsAwarded":0}],
  ["TIMER_SKIP",["skip to next task","next task in routine"],"Skipping to next task.",{"actionType":"SKIP","coinsAwarded":0}],
  ["TASK_CREATE",["start meditation","meditate 10 minutes","begin mindfulness","10 minute meditation","calm my mind","mindfulness meditation"],"Starting 10-minute meditation.",{"taskName":"Meditation","category":"Meditation","durationMinutes":10,"coinsAwarded":30}],
  ["TASK_CREATE",["start 5 minute meditation","quick mental reset","5 minute mindfulness"],"Starting 5-minute meditation.",{"taskName":"Meditation","category":"Meditation","durationMinutes":5,"coinsAwarded":30}],
  ["TASK_CREATE",["start deep breathing","deep breathing","oxygenation session","box breathing 4 minutes","pranayama flow","breathing exercise"],"Starting 4-minute oxygenation.",{"taskName":"Deep Breathing","category":"Meditation","durationMinutes":4,"coinsAwarded":30}],
  ["TASK_CREATE",["start 2 minute breathing","quick breathing exercise"],"Starting 2-minute breathing.",{"taskName":"Deep Breathing","category":"Meditation","durationMinutes":2,"coinsAwarded":30}],
  ["TASK_CREATE",["start visualization","10 minute vision review","mental rehearsal","visualize goals"],"Starting visualization session.",{"taskName":"Visualization","category":"Productivity","durationMinutes":10,"coinsAwarded":30}],
  ["TASK_CREATE",["start workout","exercise for 20 minutes","morning workout","morning warm-up workout"],"Starting 20-minute workout.",{"taskName":"Morning Workout","category":"Fitness","durationMinutes":20,"coinsAwarded":40}],
  ["TASK_CREATE",["start 30 minute workout"],"Starting 30-minute workout.",{"taskName":"Workout Session","category":"Fitness","durationMinutes":30,"coinsAwarded":40}],
  ["TASK_CREATE",["start 10 minute stretch","mobility routine","stretch break"],"Starting 10-minute stretch.",{"taskName":"Mobility & Stretch","category":"Fitness","durationMinutes":10,"coinsAwarded":40}],
  ["TASK_CREATE",["start reading","read a book","read positive 15 minutes","wisdom reading"],"Starting 15-minute reading.",{"taskName":"Reading a Book","category":"Creativity","durationMinutes":15,"coinsAwarded":30}],
  ["TASK_CREATE",["start 20 minute reading"],"Starting 20-minute reading.",{"taskName":"Reading a Book","category":"Creativity","durationMinutes":20,"coinsAwarded":30}],
  ["TASK_CREATE",["start scribing","journal for 10 minutes","evening intention journaling","write in journal"],"Starting scribing session.",{"taskName":"Scribing & Journaling","category":"Creativity","durationMinutes":10,"coinsAwarded":30}],
  ["TASK_CREATE",["start 5 minute journaling"],"Starting 5-minute scribing.",{"taskName":"Scribing & Journaling","category":"Creativity","durationMinutes":5,"coinsAwarded":30}],
  ["TASK_CREATE",["start deep work","code for 45 minutes","focus block 45 minutes","deep work sprint"],"Starting deep work sprint.",{"taskName":"Deep Work Sprint","category":"Productivity","durationMinutes":45,"coinsAwarded":50}],
  ["TASK_CREATE",["start 30 minute focus"],"Starting 30-minute focus.",{"taskName":"Focus Session","category":"Productivity","durationMinutes":30,"coinsAwarded":50}],
  ["TASK_CREATE",["start 60 minute sprint"],"Starting 60-minute sprint.",{"taskName":"Deep Work Sprint","category":"Productivity","durationMinutes":60,"coinsAwarded":50}],
  ["TASK_CREATE",["drink a glass of water","drink glass of water","drink water","drink water timer","drink some water","have a glass of water","get a glass of water","hydrate","water break","hydration break","time to drink water"],"Starting 1-minute water break.",{"taskName":"Drink a Glass of Water","category":"Hydration","durationMinutes":1,"coinsAwarded":30}],
  ["TASK_CREATE",["clean workspace","make my bed","set the bed","set work table"],"Starting workspace hygiene.",{"taskName":"Clean Workspace","category":"Hygiene","durationMinutes":5,"coinsAwarded":25}],
  ["TASK_CREATE",["take eye strain break","eye strain exercise","20-20-20 eye rest","rest my eyes","eye exercise"],"Starting 2-minute eye exercise.",{"taskName":"Eye Strain Exercise","category":"Hygiene","durationMinutes":2,"coinsAwarded":35}],
  ["TASK_LOG_QUICK",["log water","drank a glass of water","finished my water","water logged"],"Water logged. Plus 25 coins!",{"taskName":"Drink a Glass of Water","actionType":"LOG_QUICK","category":"Hydration","coinsAwarded":25}],
  ["TASK_LOG_QUICK",["bed made","made my bed"],"Bed logged. Plus 25 coins!",{"taskName":"Set the Bed","actionType":"LOG_QUICK","category":"Hygiene","coinsAwarded":25}],
  ["TASK_LOG_QUICK",["desk cleaned","table organized"],"Workspace logged. Plus 25!",{"taskName":"Clean Workspace","actionType":"LOG_QUICK","category":"Hygiene","coinsAwarded":25}],
  ["TASK_LOG_QUICK",["eye exercise done"],"Eye rest logged. Plus 35!",{"taskName":"Eye Strain Exercise","actionType":"LOG_QUICK","category":"Hygiene","coinsAwarded":35}],
  ["TASK_LOG_QUICK",["quick stretch done","completed 10 pushups","completed 10 squats"],"Fitness logged. Plus 40!",{"taskName":"Quick Stretch","actionType":"LOG_QUICK","category":"Fitness","coinsAwarded":40}],
  ["TASK_LOG_QUICK",["quick meditation done"],"Meditation logged. Plus 30!",{"taskName":"Meditation","actionType":"LOG_QUICK","category":"Meditation","coinsAwarded":30}],
  ["TASK_LOG_QUICK",["read 5 pages"],"Reading logged. Plus 30!",{"taskName":"Reading a Book","actionType":"LOG_QUICK","category":"Creativity","coinsAwarded":30}],
  ["TASK_LOG_QUICK",["quick scribing done"],"Scribing logged. Plus 30!",{"taskName":"Scribing & Journaling","actionType":"LOG_QUICK","category":"Creativity","coinsAwarded":30}],
  ["ROUTINE_CONTROL",["switch to morning primer","enable morning primer"],"Morning Primer active.",{"actionType":"WRAPPER_CHANGE","coinsAwarded":0}],
  ["ROUTINE_CONTROL",["switch to evening restorer","enable evening restorer"],"Evening Restorer active.",{"actionType":"WRAPPER_CHANGE","coinsAwarded":0}],
  ["ROUTINE_CONTROL",["apply software engineer routine"],"Software Engineer routine applied.",{"actionType":"TEMPLATE_CHANGE","coinsAwarded":0}],
  ["ROUTINE_CONTROL",["apply entrepreneur routine"],"Entrepreneur routine applied.",{"actionType":"TEMPLATE_CHANGE","coinsAwarded":0}],
  ["ROUTINE_CONTROL",["apply student routine"],"Student routine applied.",{"actionType":"TEMPLATE_CHANGE","coinsAwarded":0}],
  ["ROUTINE_CONTROL",["apply designer routine"],"Designer routine applied.",{"actionType":"TEMPLATE_CHANGE","coinsAwarded":0}],
  ["ROUTINE_CONTROL",["apply healthcare routine"],"Healthcare routine applied.",{"actionType":"TEMPLATE_CHANGE","coinsAwarded":0}],
  ["ROUTINE_CONTROL",["set today as day off"],"Rest day routine applied.",{"actionType":"REST_MODE_TOGGLE","coinsAwarded":0}],
  ["ROUTINE_CONTROL",["resume workday routine"],"Workday routine restored.",{"actionType":"REST_MODE_TOGGLE","coinsAwarded":0}],
  ["ROUTINE_CONTROL",["reorder routine"],"Optimizing routine order.",{"actionType":"AI_REORGANIZE","coinsAwarded":0}],
  ["ROUTINE_CONTROL",["clear completed tasks"],"Daily routine reset.",{"actionType":"RESET_DAILY","coinsAwarded":0}],
  ["COOP_ACTION",["invite co reformer"],"Partner invite sent.",{"actionType":"INVITE_PARTNER","coinsAwarded":0}],
  ["COOP_ACTION",["start partner session"],"Partner invite sent.",{"actionType":"START_DUET","coinsAwarded":0}],
  ["COOP_ACTION",["accept co op invite"],"Connected to co-op session.",{"actionType":"ACCEPT_INVITE","coinsAwarded":0}],
  ["COOP_ACTION",["leave co op session"],"Left co-op session.",{"actionType":"LEAVE_SESSION","coinsAwarded":0}],
  ["COOP_ACTION",["coach start group sprint","start class timer"],"Group sprint started.",{"actionType":"BROADCAST_START","coinsAwarded":0}],
  ["COOP_ACTION",["coach pause group timer"],"Group timer paused.",{"actionType":"BROADCAST_PAUSE","coinsAwarded":0}],
  ["COOP_ACTION",["coach stop group timer"],"Group session finished.",{"actionType":"BROADCAST_STOP","coinsAwarded":0}],
  ["COOP_ACTION",["coach set group time 10 minutes"],"Group timer set: 10 mins.",{"actionType":"BROADCAST_DURATION","durationMinutes":10,"coinsAwarded":0}],
  ["COOP_ACTION",["coach set group time 20 minutes"],"Group timer set: 20 mins.",{"actionType":"BROADCAST_DURATION","durationMinutes":20,"coinsAwarded":0}],
  ["SENSOR_TOGGLE",["turn on eye tracking","enable gaze control"],"Gaze tracking enabled.",{"actionType":"TOGGLE_EYE_TRACKING_ON","coinsAwarded":0}],
  ["SENSOR_TOGGLE",["turn off eye tracking","disable gaze control"],"Gaze tracking disabled.",{"actionType":"TOGGLE_EYE_TRACKING_OFF","coinsAwarded":0}],
  ["SENSOR_TOGGLE",["calibrate eye tracking"],"Calibrating gaze sensor.",{"actionType":"GAZE_CALIBRATE","coinsAwarded":0}],
  ["SENSOR_TOGGLE",["turn on water sounds"],"Water soundscape on.",{"actionType":"AUDIO_WATER_ON","coinsAwarded":0}],
  ["SENSOR_TOGGLE",["turn off water sounds"],"Water soundscape off.",{"actionType":"AUDIO_WATER_OFF","coinsAwarded":0}],
  ["SENSOR_TOGGLE",["turn on breathing chimes"],"Breathing chimes active.",{"actionType":"AUDIO_BREATHE_ON","coinsAwarded":0}],
  ["SENSOR_TOGGLE",["turn off breathing chimes"],"Breathing audio muted.",{"actionType":"AUDIO_BREATHE_OFF","coinsAwarded":0}],
  ["SENSOR_TOGGLE",["mute all audio"],"App audio muted.",{"actionType":"MUTE_ALL","coinsAwarded":0}],
  ["SENSOR_TOGGLE",["unmute audio"],"App audio unmuted.",{"actionType":"UNMUTE_ALL","coinsAwarded":0}],
  ["SENSOR_TOGGLE",["turn on haptics"],"Haptics enabled.",{"actionType":"HAPTICS_ON","coinsAwarded":0}],
  ["SENSOR_TOGGLE",["turn off haptics"],"Haptics disabled.",{"actionType":"HAPTICS_OFF","coinsAwarded":0}],
  ["REWARDS_ACTION",["check coin balance","how many coins do I have"],"Checking your coin balance.",{"actionType":"CHECK_BALANCE","coinsAwarded":0}],
  ["REWARDS_ACTION",["redeem payout","withdraw cash","claim direct payout"],"Opening payout window.",{"actionType":"REDEEM_UPI","coinsAwarded":0}],
  ["REWARDS_ACTION",["pin certificate to profile"],"Certificate pinned to profile.",{"actionType":"PIN_CERTIFICATE","coinsAwarded":0}],
  ["REWARDS_ACTION",["unpin certificate"],"Certificate unpinned.",{"actionType":"UNPIN_CERTIFICATE","coinsAwarded":0}],
  ["REWARDS_ACTION",["show leaderboard"],"Showing top reformers.",{"actionType":"SHOW_LEADERBOARD","coinsAwarded":0}],
  ["REWARDS_ACTION",["show certificates"],"Displaying your certificates.",{"actionType":"SHOW_CERTIFICATES","coinsAwarded":0}],
  ["ANALYTICS_ACTION",["generate AI insights","analyze my productivity"],"Analyzing your productivity.",{"actionType":"GENERATE_INSIGHTS","coinsAwarded":0}],
  ["ANALYTICS_ACTION",["evaluate my routine"],"Evaluating routine balance.",{"actionType":"EVALUATE_ROUTINE","coinsAwarded":0}],
  ["ANALYTICS_ACTION",["check reformer readiness"],"Evaluating league readiness.",{"actionType":"EVALUATE_READINESS","coinsAwarded":0}],
  ["ANALYTICS_ACTION",["show productivity category"],"Showing productivity logs.",{"actionType":"FILTER_CATEGORY","category":"Productivity","coinsAwarded":0}],
  ["ANALYTICS_ACTION",["show hydration records"],"Showing hydration records.",{"actionType":"FILTER_CATEGORY","category":"Hydration","coinsAwarded":0}],
  ["ANALYTICS_ACTION",["show fitness logs"],"Showing fitness logs.",{"actionType":"FILTER_CATEGORY","category":"Fitness","coinsAwarded":0}],
  ["ANALYTICS_ACTION",["show meditation records"],"Showing meditation logs.",{"actionType":"FILTER_CATEGORY","category":"Meditation","coinsAwarded":0}],
  ["SYSTEM_CONTROL",["close this","dismiss popup","cancel"],"Dismissed.",{"actionType":"DISMISS","coinsAwarded":0}],
  ["SYSTEM_CONTROL",["switch to female voice"],"Switched to female voice.",{"actionType":"VOICE_FEMALE","coinsAwarded":0}],
  ["SYSTEM_CONTROL",["switch to male voice"],"Switched to male voice.",{"actionType":"VOICE_MALE","coinsAwarded":0}],
  ["SYSTEM_CONTROL",["talk faster"],"Speaking faster now.",{"actionType":"VOICE_SPEED_FAST","coinsAwarded":0}],
  ["SYSTEM_CONTROL",["normal voice speed"],"Speech speed reset.",{"actionType":"VOICE_SPEED_NORMAL","coinsAwarded":0}],
  ["SYSTEM_CONTROL",["stop talking"],"",{"actionType":"VOICE_ABORT","coinsAwarded":0}],
  ["SYSTEM_CONTROL",["toggle dark mode"],"Theme updated.",{"actionType":"THEME_TOGGLE","coinsAwarded":0}],
  ["SYSTEM_CONTROL",["scroll down"],"Scrolling down.",{"actionType":"SCROLL_DOWN","coinsAwarded":0}],
  ["SYSTEM_CONTROL",["scroll up"],"Scrolling to top.",{"actionType":"SCROLL_UP","coinsAwarded":0}],
  ["TASK_CREATE",["start pomodoro","25 minute pomodoro","pomodoro sprint","begin pomodoro","do a pomodoro","25 minute focus block"],"Starting 25-minute Pomodoro.",{"taskName":"Pomodoro","category":"Productivity","durationMinutes":25,"coinsAwarded":50}],
  ["TASK_CREATE",["start 50 10 sprint","50 minute flow block","extended pomodoro","50 minute sprint","start flow block","50 minute focus session"],"Starting 50-minute focus block.",{"taskName":"50/10 Flow Block","category":"Productivity","durationMinutes":50,"coinsAwarded":50}],
  ["TASK_CREATE",["take a 5 minute break","short break","5 minute rest","quick break","5 minute break","take a short break"],"Starting 5-minute break.",{"taskName":"Short Break","category":"Meditation","durationMinutes":5,"coinsAwarded":15}],
  ["TASK_CREATE",["take a 15 minute break","long break","recharge 15 minutes","15 minute rest","take a long break"],"Starting 15-minute break.",{"taskName":"Long Break","category":"Meditation","durationMinutes":15,"coinsAwarded":15}],
  ["TIMER_MULTIPLY",["double the time","double timer","double duration","multiply timer by two","double the timer"],"Timer duration doubled.",{"actionType":"DOUBLE","coinsAwarded":0,"factor":2}],
  ["TIMER_EXTEND",["add 2 minutes","two more minutes","extend by 2 minutes","give me 2 minutes","2 more minutes"],"Added 2 minutes.",{"actionType":"EXTEND","durationMinutes":2,"coinsAwarded":0,"additionalMinutes":2}],
  ["TIMER_EXTEND",["add 30 minutes","half hour more","extend by half hour","give me 30 minutes","30 more minutes"],"Added 30 minutes.",{"actionType":"EXTEND","durationMinutes":30,"coinsAwarded":0,"additionalMinutes":30}],
  ["TASK_CREATE",["start coding session","debug code 45 minutes","software sprint","programming session","code review session","start coding sprint"],"Starting 45-minute coding sprint.",{"taskName":"Coding Session","category":"Productivity","durationMinutes":45,"coinsAwarded":50}],
  ["TASK_CREATE",["start research block","deep research 30 minutes","literature review","reading paper 30 minutes","academic research","start deep research"],"Starting 30-minute research block.",{"taskName":"Deep Research","category":"Productivity","durationMinutes":30,"coinsAwarded":50}],
  ["TASK_CREATE",["start exam prep","revision session 40 minutes","study for test","exam revision","test prep 40 minutes","start studying"],"Starting 40-minute study session.",{"taskName":"Exam Prep","category":"Productivity","durationMinutes":40,"coinsAwarded":50}],
  ["TASK_CREATE",["brainstorming session","ideation 15 minutes","mind mapping","start brainstorming","creative ideation","start ideation session"],"Starting 15-minute brainstorm.",{"taskName":"Brainstorming","category":"Creativity","durationMinutes":15,"coinsAwarded":30}],
  ["TASK_LOG_QUICK",["posture check","fix my posture","ergonomic reset","straighten back","align posture"],"Posture check logged. Sit tall!",{"taskName":"Posture Check","category":"Fitness","durationMinutes":1,"coinsAwarded":15}],
  ["TASK_LOG_QUICK",["standing desk mode","stand up and work","standing mode on","switch to standing desk"],"Standing mode logged!",{"taskName":"Standing Desk","category":"Fitness","durationMinutes":1,"coinsAwarded":15}],
  ["TASK_CREATE",["power nap 20 minutes","start 20 minute nap","quick nap","take a power nap","nap for 20 minutes"],"Starting 20-minute power nap.",{"taskName":"Power Nap","category":"Meditation","durationMinutes":20,"coinsAwarded":30}],
  ["TASK_CREATE",["neck and shoulder stretch","5 minute desk stretch","desk stretch","shoulder stretch","office stretch"],"Starting 5-minute desk stretch.",{"taskName":"Desk Stretch","category":"Fitness","durationMinutes":5,"coinsAwarded":40}],
  ["TASK_CREATE",["evening walk 20 minutes","go for a walk","morning walk","walk 20 minutes","take a walk"],"Starting 20-minute walk.",{"taskName":"Brisk Walk","category":"Fitness","durationMinutes":20,"coinsAwarded":40}],
  ["TASK_LOG_QUICK",["logged healthy meal","ate clean lunch","nutrition check","log healthy meal","clean breakfast logged"],"Healthy meal logged!",{"taskName":"Healthy Meal","category":"Hygiene","durationMinutes":1,"coinsAwarded":15}],
  ["ROUTINE_CONTROL",["tune my routine","open routine tuner","customize my schedule","launch schedule wizard","tune schedule"],"Opening Routine Tuner.",{"actionType":"OPEN_TUNER_WIZARD","coinsAwarded":0}],
  ["ROUTINE_CONTROL",["export my routine","download dm file","save routine to device","export dm file","download routine"],"Exporting your .dm routine.",{"actionType":"EXPORT_DM_FILE","coinsAwarded":0}],
  ["ROUTINE_CONTROL",["import routine file","load dm file","import dm file","open routine file","upload dm file"],"Opening routine file importer.",{"actionType":"IMPORT_DM_FILE","coinsAwarded":0}],
  ["ROUTINE_CONTROL",["share my routine","publish routine to reformers","share routine with reformers","publish schedule"],"Sharing routine with Reformers.",{"actionType":"SHARE_ROUTINE_COMMUNITY","coinsAwarded":0}],
  ["ROUTINE_CONTROL",["switch to smart weave","enable jev smart weave","activate smart weave","smart weave schedule"],"Smart Weave schedule active.",{"actionType":"WRAPPER_SMART_WEAVE","coinsAwarded":0}],
  ["COOP_ACTION",["find focus partner","match me with a reformer","smart partner match","match focus partner","find co op partner"],"Finding your focus partner.",{"actionType":"FIND_MATCH","coinsAwarded":0}],
  ["COOP_ACTION",["sync routine with partner","clone partner routine","sync with partner","import partner schedule"],"Syncing partner routine.",{"actionType":"SYNC_PARTNER_ROUTINE","coinsAwarded":0}],
  ["COOP_ACTION",["mute co op alerts","silence group","mute partner alerts","silence reformers"],"Co-op alerts muted.",{"actionType":"MUTE_COOP","coinsAwarded":0}],
  ["SYSTEM_CONTROL",["enter fullscreen","go fullscreen","enable fullscreen","maximize window"],"Fullscreen enabled.",{"actionType":"FULLSCREEN_ENTER","coinsAwarded":0}],
  ["SYSTEM_CONTROL",["exit fullscreen","leave fullscreen","disable fullscreen","unmaximize window"],"Fullscreen disabled.",{"actionType":"FULLSCREEN_EXIT","coinsAwarded":0}],
  ["SYSTEM_CONTROL",["zen mode","toggle zen mode","distraction free mode","enable zen mode","turn on zen mode"],"Zen mode toggled.",{"actionType":"TOGGLE_ZEN_MODE","coinsAwarded":0}],
  ["ANALYTICS_ACTION",["read my insights summary","how did i do this week","weekly insights summary","read my summary","summarize my week"],"Reading your weekly insights.",{"actionType":"SPEAK_INSIGHTS_SUMMARY","coinsAwarded":0}],
];

const LEGACY_JEV_VOICE_DATASET: JevVoiceRecord[] = LEGACY_VOICE_ROWS.map(
  ([intent, utterances, speechFeedback, opts]) => ({
    intent,
    ...opts,
    speechFeedback,
    utterances,
  })
);

export const JEV_VOICE_DATASET: JevVoiceRecord[] = [
  ...buildDailyLifeVoiceRecords(),
  ...LEGACY_JEV_VOICE_DATASET,
];

export const VoiceIntentPayloadSchema = z.object({
  taskId: z.string().optional(),
  domainGroup: z.string().optional(),
  action: z.enum([
    'TASK_CREATE',
    'TASK_LOG_QUICK',
    'TASK_QUICK_LOG',
    'TIMER_START',
    'TIMER_PAUSE',
    'TIMER_RESUME',
    'TIMER_STOP',
    'TIMER_RESTART',
    'TIMER_EXTEND',
    'TIMER_REDUCE',
    'TIMER_MULTIPLY',
    'TIMER_SET_INTERVAL',
    'TIMER_SKIP',
    'NAVIGATE',
    'ROUTINE_CONTROL',
    'COOP_ACTION',
    'SENSOR_TOGGLE',
    'SENSOR_ENVIRONMENT_TOGGLE',
    'REWARDS_ACTION',
    'REDEEM_TRIGGER',
    'ANALYTICS_ACTION',
    'SYSTEM_CONTROL',
    'MODAL_DISMISS',
    'ROUTINE_COMPLETE_TASK',
  ]),
  actionType: z.string().optional(),
  taskName: z.string().optional(),
  durationMinutes: z.number().optional(),
  durationSeconds: z.number().optional(),
  category: z
    .enum(['Productivity', 'Hydration', 'Fitness', 'Meditation', 'Hygiene', 'Creativity'])
    .optional(),
  targetRoute: z
    .enum([
      '/',
      '/routine',
      '/reformers',
      '/settings',
      '/logbook',
      '/history',
      '/analytics',
      '/timer',
      '/rewards',
      '/presets',
      '/privacy',
      'WINDOW_BACK',
    ])
    .optional(),
  extendMinutes: z.number().optional(),
  additionalMinutes: z.number().optional(),
  factor: z.number().optional(),
  intervalMinutes: z.number().optional(),
  earnedCoins: z.number().optional(),
  coinsAwarded: z.number().optional(),
  coopAction: z.enum(['invite', 'start_sprint', 'pause_group']).optional(),
  rewardsAction: z.enum(['redeem', 'withdraw', 'pin_certificate', 'check_balance']).optional(),
  sensorType: z.enum(['eye_tracking', 'water_sounds', 'ambient_noise', 'breathing_chimes', 'haptics']).optional(),
  sensorState: z.enum(['on', 'off', 'toggle', 'calibrate']).optional(),
  speechFeedback: z.string(),
  confidence: z.number().min(0).max(1).optional(),
});

export type VoiceIntentPayload = z.infer<typeof VoiceIntentPayloadSchema>;

export interface VoiceCommandRequest {
  transcript: string;
  matchedDomain?: string;
  currentRoute?: string;
  activeTimerState?: {
    isRunning: boolean;
    isPaused: boolean;
    taskName?: string;
    remainingSeconds?: number;
  };
  existingTasks?: Array<{
    name: string;
    duration?: number;
    category?: string;
  }>;
  semanticCandidates?: Array<{
    taskId: string;
    taskTitle: string;
    category: string;
    domainGroup: string;
    similarity: number;
  }>;
}
