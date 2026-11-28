import { VoiceIntentAction, VoiceCategory, VoiceRoute, JEV_VOICE_DATASET, JevVoiceRecord } from '@/types/voice';
import { wasmLevenshteinDistance, wasmDiceCoefficient } from '@/lib/wasmSemantic';

export interface CommandDefinition {
  taskId?: string;
  domainGroup?: string;
  hudMinMatch?: number;
  autoExecMinMatch?: number;
  action: VoiceIntentAction;
  actionType?: string;
  phrases: string[];
  patterns: RegExp[];
  category?: VoiceCategory;
  taskName?: string;
  targetRoute?: VoiceRoute;
  durationMinutes?: number;
  durationSeconds?: number;
  extendMinutes?: number;
  intervalMinutes?: number;
  factor?: number;
  additionalMinutes?: number;
  earnedCoins?: number;
  coinsAwarded?: number;
  coopAction?: 'invite' | 'start_sprint' | 'pause_group';
  rewardsAction?: 'redeem' | 'withdraw' | 'pin_certificate' | 'check_balance';
  sensorType?: 'eye_tracking' | 'water_sounds' | 'ambient_noise' | 'breathing_chimes' | 'haptics';
  sensorState?: 'on' | 'off' | 'toggle' | 'calibrate';
  speechFeedback: string;
  description: string;
}

// Convert dataset entries from JEV_VOICE_DATASET into structured CommandDefinitions
function buildDatasetCommandDefinitions(): CommandDefinition[] {
  return JEV_VOICE_DATASET.map((item: JevVoiceRecord) => {
    let taskName: string | undefined = item.taskName;
    if (!taskName && item.intent === 'TASK_CREATE') {
      const first = item.utterances[0] || '';
      taskName = first
        .replace(/^(?:start|begin|do|run)\s+/i, '')
        .replace(/\s+(?:timer|session|break|exercise|sprint|block|review)$/i, '')
        .trim();
      taskName = taskName.charAt(0).toUpperCase() + taskName.slice(1);
    }

    let coopAction: 'invite' | 'start_sprint' | 'pause_group' | undefined;
    if (item.actionType === 'INVITE_PARTNER' || item.actionType === 'START_DUET') coopAction = 'invite';
    if (item.actionType === 'BROADCAST_START') coopAction = 'start_sprint';
    if (item.actionType === 'BROADCAST_PAUSE') coopAction = 'pause_group';

    let rewardsAction: 'redeem' | 'withdraw' | 'pin_certificate' | 'check_balance' | undefined;
    if (item.actionType === 'REDEEM_UPI') rewardsAction = 'redeem';
    if (item.actionType === 'PIN_CERTIFICATE') rewardsAction = 'pin_certificate';
    if (item.actionType === 'CHECK_BALANCE') rewardsAction = 'check_balance';

    let sensorType: 'eye_tracking' | 'water_sounds' | 'ambient_noise' | 'breathing_chimes' | 'haptics' | undefined =
      item.sensorType;
    let sensorState: 'on' | 'off' | 'toggle' | 'calibrate' | undefined = item.sensorState;
    if (!sensorType) {
      if (item.actionType === 'TOGGLE_EYE_TRACKING_TOGGLE') {
        sensorType = 'eye_tracking';
        sensorState = 'toggle';
      } else if (item.actionType?.includes('EYE_TRACKING')) {
        sensorType = 'eye_tracking';
        sensorState = item.actionType.endsWith('ON') ? 'on' : 'off';
      } else if (item.actionType === 'GAZE_CALIBRATE') {
        sensorType = 'eye_tracking';
        sensorState = 'calibrate';
      } else if (item.actionType === 'AUDIO_WATER_ON') {
        sensorType = 'water_sounds';
        sensorState = 'on';
      } else if (item.actionType === 'AUDIO_WATER_OFF') {
        sensorType = 'water_sounds';
        sensorState = 'off';
      } else if (item.actionType === 'AUDIO_BREATHE_ON') {
        sensorType = 'breathing_chimes';
        sensorState = 'on';
      } else if (item.actionType === 'AUDIO_BREATHE_OFF') {
        sensorType = 'breathing_chimes';
        sensorState = 'off';
      } else if (item.actionType === 'MUTE_ALL' || item.actionType === 'AUDIO_MUTE') {
        sensorType = 'ambient_noise';
        sensorState = 'off';
      } else if (item.actionType === 'UNMUTE_ALL') {
        sensorType = 'ambient_noise';
        sensorState = 'on';
      } else if (item.actionType === 'HAPTICS_ON') {
        sensorType = 'haptics';
        sensorState = 'on';
      } else if (item.actionType === 'HAPTICS_OFF') {
        sensorType = 'haptics';
        sensorState = 'off';
      }
    }

    const durationSeconds =
      item.durationMinutes !== undefined ? item.durationMinutes * 60 : undefined;

    return {
      taskId: item.taskId,
      domainGroup: item.domainGroup,
      hudMinMatch: item.hudMinMatch,
      autoExecMinMatch: item.autoExecMinMatch,
      action: item.intent as VoiceIntentAction,
      actionType: item.actionType,
      phrases: item.utterances,
      patterns: item.utterances.map(u => {
        const escaped = u.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return new RegExp(`^${escaped}$`, 'i');
      }),
      category: item.category as VoiceCategory | undefined,
      taskName,
      targetRoute: item.targetRoute as VoiceRoute | undefined,
      durationMinutes: item.durationMinutes,
      durationSeconds,
      extendMinutes: item.actionType === 'EXTEND' ? item.durationMinutes : undefined,
      intervalMinutes: item.actionType === 'SET_INTERVAL' ? item.durationMinutes : undefined,
      factor: item.factor,
      additionalMinutes: item.additionalMinutes,
      coinsAwarded: item.coinsAwarded,
      earnedCoins: item.coinsAwarded,
      coopAction,
      rewardsAction,
      sensorType,
      sensorState,
      speechFeedback: item.speechFeedback,
      description: item.taskId
        ? `${item.taskId} (${item.domainGroup}): ${item.taskName || item.intent}`
        : `JEV Dataset intent: ${item.intent} (${item.actionType || 'standard'})`
    };
  });
}

const DATASET_COMMANDS = buildDatasetCommandDefinitions();

// Extended regex patterns & flexible fallback commands
const FLEXIBLE_COMMANDS: CommandDefinition[] = [
  // 1. Navigation flexible patterns
  {
    action: 'NAVIGATE',
    phrases: ['home', 'go home', 'open home', 'take me home', 'dashboard', 'main screen', 'back to dashboard'],
    patterns: [
      /^(?:(?:gos+tos+|opens+|takes+mes+tos+)?(?:home|dashboard|homescreen|mains+screen)|home)$/i
    ],
    targetRoute: '/',
    speechFeedback: 'Opening dashboard.',
    description: 'Jump to the main dashboard'
  },
  {
    action: 'NAVIGATE',
    phrases: ['routine', 'open routine', 'my routine', 'show my routine', "today's schedule", 'schedule', 'check routine', 'view routine', 'planner'],
    patterns: [
      /^(?:(?:open|show|gos+to|view|check)s+)?(?:mys+)?(?:routine|schedule|today'?ss+schedule|planner)$/i
    ],
    targetRoute: '/routine',
    speechFeedback: 'Here is your routine.',
    description: 'View daily routine schedule'
  },
  {
    action: 'NAVIGATE',
    phrases: ['reformers', 'go to reformers', 'open reformers', 'open reformer league', 'show reformers', 'the league', 'community', 'community page'],
    patterns: [
      /^(?:(?:open|show|gos+to|view|check)s+)?(?:thes+)?(?:reformer(?:s)?(?:s+league)?|community(?:s+page)?|league)$/i
    ],
    targetRoute: '/reformers',
    speechFeedback: 'Opening Reformers League.',
    description: 'Enter Reformers League'
  },
  {
    action: 'NAVIGATE',
    phrases: ['rewards', 'open rewards', 'show achievement center', 'view my coins', 'check wallet', 'wallet', 'achievements', 'open achievements'],
    patterns: [
      /^(?:(?:open|show|gos+to|view|check)s+)?(?:mys+)?(?:rewards|achievement(?:s)?(?:s+center)?|wallet|coins|store)$/i
    ],
    targetRoute: '/rewards',
    speechFeedback: 'Opening Achievement Center.',
    description: 'Achievement and rewards center'
  },
  {
    action: 'NAVIGATE',
    phrases: ['logbook', 'open logbook', 'task log', 'open task log', 'log book', 'open log book', 'task logbook', 'open task logbook', 'show logbook', 'view logbook', 'history', 'task history', 'view insights', 'task analytics', 'open history', 'my logbook'],
    patterns: [
      /^(?:(?:open|show|gos+to|view|check)s+)?(?:mys+)?(?:logs*book|tasks*log(?:s*book)?|tasks*history|history|insights|analytics)$/i
    ],
    targetRoute: '/logbook',
    speechFeedback: 'Opening Task Log Book.',
    description: 'Analytics & task log book'
  },
  {
    action: 'NAVIGATE',
    phrases: ['settings', 'open settings', 'preferences', 'system settings', 'app config'],
    patterns: [
      /^(?:(?:open|show|gos+to|view|check)s+)?(?:settings|preferences|systems+settings|apps+config)$/i
    ],
    targetRoute: '/settings',
    speechFeedback: 'Opening settings.',
    description: 'App settings and preferences'
  },

  // 2. Active Timer flexible patterns
  {
    action: 'TIMER_START',
    actionType: 'START',
    phrases: ['start timer', 'begin task', 'start the clock', "let's go", 'run timer', 'start now'],
    patterns: [/^(?:start|run|begin)\s+(?:the\s+)?(?:timer|clock|now|task)$/i, /^let'?s\s+go$/i],
    speechFeedback: 'Timer started.',
    description: 'Start active countdown timer'
  },
  {
    action: 'TIMER_PAUSE',
    actionType: 'PAUSE',
    phrases: ['pause timer', 'pause the clock', 'hold on', 'wait a sec', 'take a pause', 'freeze timer'],
    patterns: [/^(?:pause|hold\s+on|wait\s+a\s+sec|take\s+a\s+pause|freeze\s+timer)/i],
    speechFeedback: 'Timer paused.',
    description: 'Pause active timer'
  },
  {
    action: 'TIMER_RESUME',
    actionType: 'RESUME',
    phrases: ['resume timer', 'unpause', 'keep going', 'continue session', 'back to work'],
    patterns: [/^(?:resume|unpause|keep\s+going|continue|back\s+to\s+work)/i],
    speechFeedback: 'Resuming timer.',
    description: 'Resume active timer'
  },
  {
    action: 'TIMER_STOP',
    actionType: 'COMPLETE',
    phrases: ['stop timer', 'end task', 'finish task', 'mark complete', 'wrap it up', 'task done'],
    patterns: [/^(?:stop\s+timer|end\s+task|finish\s+task|mark\s+complete|wrap\s+it\s+up|task\s+done)$/i],
    speechFeedback: 'Task completed. Great work!',
    description: 'Complete active task'
  },
  {
    action: 'TIMER_STOP',
    actionType: 'ABORT',
    phrases: ['cancel timer', 'abort task', 'reset timer', 'discard clock', 'stop without saving'],
    patterns: [/^(?:cancel\s+timer|abort\s+task|reset\s+timer|discard\s+clock|stop\s+without\s+saving)$/i],
    speechFeedback: 'Timer reset.',
    description: 'Abort / reset active timer'
  },
  {
    action: 'TIMER_EXTEND',
    actionType: 'EXTEND',
    phrases: ['add 5 minutes', 'give me 5 more minutes', 'extend by 5', '5 more minutes'],
    patterns: [/(?:add|give\s+me|extend(?:\s+timer)?(?:\s+by)?)\s*5(?:\s+more)?\s*min/i],
    durationMinutes: 5,
    extendMinutes: 5,
    speechFeedback: 'Added 5 minutes.',
    description: 'Extend timer by 5 minutes'
  },
  {
    action: 'TIMER_EXTEND',
    actionType: 'EXTEND',
    phrases: ['add 10 minutes', 'give me 10 more minutes', 'extend timer by 10', '10 more minutes'],
    patterns: [/(?:add|give\s+me|extend(?:\s+timer)?(?:\s+by)?)\s*10(?:\s+more)?\s*min/i],
    durationMinutes: 10,
    extendMinutes: 10,
    speechFeedback: 'Added 10 minutes.',
    description: 'Extend timer by 10 minutes'
  },
  {
    action: 'TIMER_SET_INTERVAL',
    actionType: 'SET_INTERVAL',
    phrases: ['remind me every 5 minutes', 'set interval 5 minutes', 'alert every 5 mins', '5 minute chimes'],
    patterns: [/(?:remind\s+me\s+every|set\s+interval(?:\s+to)?|alert\s+every)\s*5\s*min/i],
    durationMinutes: 5,
    intervalMinutes: 5,
    speechFeedback: 'Interval set to 5 minutes.',
    description: 'Set 5 minute interval alerts'
  },
  {
    action: 'TIMER_SET_INTERVAL',
    actionType: 'SET_INTERVAL',
    phrases: ['remind me every 10 minutes', 'set interval 10 minutes', 'alert every 10 mins', '10 minute interval'],
    patterns: [/(?:remind\s+me\s+every|set\s+interval(?:\s+to)?|alert\s+every)\s*10\s*min/i],
    durationMinutes: 10,
    intervalMinutes: 10,
    speechFeedback: 'Interval set to 10 minutes.',
    description: 'Set 10 minute interval alerts'
  },

  // Dynamic regex patterns for MOVERS Task Creation with variable durations
  {
    action: 'TASK_CREATE',
    taskName: 'Deep Breathing',
    phrases: ['start deep breathing', 'deep breathing 1 minute', 'deep breathing in 30 seconds', 'box breathing 4 minutes', 'breathe in and out'],
    patterns: [
      /(?:start|begin|do)?\s*(?:deep\s+)?breath(?:ing|e)?(?:\s+session|\s+exercise)?(?:\s+in|\s+for|\s+of)?\s*(\d+(?:\.\d+)?| half )?\s*(?:sec|second|seconds|s|min|minute|minutes|m)?/i,
      /(\d+(?:\.\d+)?)\s*(?:sec|second|seconds|s|min|minute|minutes|m)?\s*(?:of\s+)?(?:deep\s+)?breath(?:ing|e)?/i,
      /box\s+breathing\s*(\d+)?/i,
      /oxygenation\s+session/i
    ],
    category: 'Meditation',
    durationMinutes: 4,
    coinsAwarded: 30,
    speechFeedback: 'Starting 4 minutes of deep breathing oxygenation. Breathe easy.',
    description: 'Deep breathing oxygenation timer'
  },
  {
    action: 'TASK_CREATE',
    taskName: 'Meditation',
    phrases: ['start meditation', 'meditate for 10 minutes', 'begin mindfulness', '10 minute meditation'],
    patterns: [
      /(?:start|begin|do)?\s*meditat(?:ion|e)(?:\s+in|\s+for|\s+of)?\s*(\d+(?:\.\d+)?| half )?\s*(?:sec|second|seconds|s|min|minute|minutes|m)?/i,
      /(\d+(?:\.\d+)?)\s*(?:sec|second|seconds|s|min|minute|minutes|m)?\s*(?:of\s+)?meditat(?:ion|e)/i,
      /begin\s+mindfulness/i
    ],
    category: 'Meditation',
    durationMinutes: 10,
    coinsAwarded: 30,
    speechFeedback: 'Starting 10-minute meditation.',
    description: 'Mindfulness meditation session'
  },
  {
    action: 'TASK_CREATE',
    taskName: 'Visualization',
    phrases: ['start visualization', '10 minutes vision review', 'mental rehearsal', 'visualize goals'],
    patterns: [
      /(?:start|begin|do)?\s*visualiz(?:ation|e)(?:\s+in|\s+for|\s+of)?\s*(\d+(?:\.\d+)?| half )?\s*(?:sec|second|seconds|s|min|minute|minutes|m)?/i,
      /vision\s+review/i,
      /mental\s+rehearsal/i
    ],
    category: 'Productivity',
    durationMinutes: 10,
    coinsAwarded: 30,
    speechFeedback: 'Starting visualization block.',
    description: 'Mental rehearsal visualization'
  },
  {
    action: 'TASK_CREATE',
    taskName: 'Workout',
    phrases: ['start workout', 'exercise for 20 minutes', 'morning physical warmup', 'start gym session'],
    patterns: [
      /(?:start|begin|do)?\s*(?:workout|exercise|gym|physical\s+warmup)(?:\s+in|\s+for|\s+of)?\s*(\d+(?:\.\d+)?| half )?\s*(?:sec|second|seconds|s|min|minute|minutes|m)?/i,
      /(\d+(?:\.\d+)?)\s*(?:sec|second|seconds|s|min|minute|minutes|m)?\s*(?:of\s+)?(?:workout|exercise)/i
    ],
    category: 'Fitness',
    durationMinutes: 20,
    coinsAwarded: 40,
    speechFeedback: 'Starting 20-minute workout.',
    description: 'Physical workout and movement'
  },
  {
    action: 'TASK_CREATE',
    taskName: 'Reading',
    phrases: ['start reading', 'read positive 15 minutes', 'wisdom reading', 'book time'],
    patterns: [
      /(?:start|begin|do)?\s*(?:reading|read\s+book|wisdom\s+reading|read\s+positive)(?:\s+in|\s+for|\s+of)?\s*(\d+(?:\.\d+)?| half )?\s*(?:sec|second|seconds|s|min|minute|minutes|m)?/i,
      /book\s+time/i
    ],
    category: 'Creativity',
    durationMinutes: 15,
    coinsAwarded: 30,
    speechFeedback: 'Starting reading session.',
    description: 'Wisdom & positive reading'
  },
  {
    action: 'TASK_CREATE',
    taskName: 'Scribing',
    phrases: ['start scribing', 'journal for 10 minutes', 'write diary', 'evening intention journaling'],
    patterns: [
      /(?:start|begin|do)?\s*(?:scribing|journaling|journal|write\s+diary)(?:\s+in|\s+for|\s+of)?\s*(\d+(?:\.\d+)?| half )?\s*(?:sec|second|seconds|s|min|minute|minutes|m)?/i
    ],
    category: 'Creativity',
    durationMinutes: 10,
    coinsAwarded: 30,
    speechFeedback: 'Starting scribing session.',
    description: 'Daily intention scribing & journaling'
  },
  {
    action: 'TASK_CREATE',
    taskName: 'Deep Work',
    phrases: ['start deep work', 'code for 45 minutes', 'focus block 30 minutes', 'engineering sprint'],
    patterns: [
      /(?:start|begin|do)?\s*(?:deep\s+work|coding|focus\s+block|engineering\s+sprint)(?:\s+in|\s+for|\s+of)?\s*(\d+(?:\.\d+)?| half )?\s*(?:sec|second|seconds|s|min|minute|minutes|m)?/i
    ],
    category: 'Productivity',
    durationMinutes: 45,
    coinsAwarded: 50,
    speechFeedback: 'Starting deep work sprint.',
    description: 'Deep work focus sprint'
  },
  {
    action: 'TASK_CREATE',
    taskName: 'Drink a Glass of Water',
    phrases: [
      'drink a glass of water',
      'drink glass of water',
      'drink water',
      'drink water timer',
      'drink some water',
      'have a glass of water',
      'get a glass of water',
      'hydrate',
      'water break',
      'hydration break',
      'time to drink water',
    ],
    patterns: [
      /(?:start|begin|do|let'?s|i\s+want\s+to|time\s+to|need\s+to)?\s*(?:drink(?:\s+a|\s+some)?(?:\s+glass\s+of|\s+cup\s+of)?\s+water|have\s+a\s+glass\s+of\s+water|get\s+a\s+glass\s+of\s+water|glass\s+of\s+water|hydrate|water\s+break|hydration\s+break)(?:\s+timer|\s+in|\s+for|\s+of)?\s*(\d+(?:\.\d+)?| half )?\s*(?:sec|second|seconds|s|min|minute|minutes|m)?/i
    ],
    category: 'Hydration',
    durationMinutes: 1,
    coinsAwarded: 30,
    speechFeedback: 'Starting 1-minute water break.',
    description: 'Hydration break timer (1 minute)'
  },
  {
    action: 'TASK_CREATE',
    taskName: 'Clean Workspace',
    phrases: ['clean workspace', 'make my bed', 'set the bed', 'set work table', 'desk tidy 5 minutes'],
    patterns: [
      /(?:start|begin|do)?\s*(?:clean\s+workspace|tidy\s+desk|make\s+(?:my\s+)?bed|set\s+(?:the\s+)?bed|set\s+work\s+table)(?:\s+in|\s+for|\s+of)?\s*(\d+(?:\.\d+)?| half )?\s*(?:sec|second|seconds|s|min|minute|minutes|m)?/i
    ],
    category: 'Hygiene',
    durationMinutes: 5,
    coinsAwarded: 25,
    speechFeedback: 'Starting workspace hygiene.',
    description: 'Workspace hygiene & environment setup'
  },
  {
    action: 'TASK_CREATE',
    taskName: 'Eye Strain Exercise',
    phrases: ['eye strain exercise', 'take eye strain break', '20-20-20 eye rest', 'rest my eyes', 'eye exercise'],
    patterns: [
      /(?:start|begin|do|take)?\s*(?:eye\s+strain(?:\s+exercise|\s+break)?|20-20-20\s+eye\s+rest|rest\s+(?:my\s+)?eyes|eye\s+exercise)(?:\s+in|\s+for|\s+of)?\s*(\d+(?:\.\d+)?| half )?\s*(?:sec|second|seconds|s|min|minute|minutes|m)?/i
    ],
    category: 'Hygiene',
    durationMinutes: 2,
    coinsAwarded: 35,
    speechFeedback: 'Starting 2-minute eye exercise.',
    description: 'Eye strain relief & 20-20-20 exercise'
  },

  // 4. One-shot quick logging (Explicit past-tense only)
  {
    action: 'TASK_LOG_QUICK',
    phrases: ['log water', 'drank a glass of water', 'finished my water', 'water logged'],
    patterns: [
      /^(?:i\s+)?(?:already\s+)?(?:drank|logged|finished)\s+(?:a\s+)?(?:glass\s+of\s+)?(?:water|hydration)$/i,
      /^(?:water|hydration)\s+(?:logged|done|checked|finished)$/i
    ],
    category: 'Hydration',
    coinsAwarded: 15,
    earnedCoins: 15,
    speechFeedback: 'Logged. Plus 15 coins!',
    description: 'Instant water logging'
  },
  {
    action: 'TASK_LOG_QUICK',
    phrases: ['bed made', 'made my bed', 'table cleaned', 'desk organized'],
    patterns: [
      /^(?:i\s+)?(?:already\s+)?(?:made\s+(?:my\s+)?bed|table\s+cleaned|desk\s+organized)$/i,
      /^(?:bed\s+made|bed\s+done)$/i
    ],
    category: 'Hygiene',
    coinsAwarded: 15,
    earnedCoins: 15,
    speechFeedback: 'Logged. Plus 15 coins!',
    description: 'Instant domestic hygiene logging'
  },
  {
    action: 'TASK_LOG_QUICK',
    phrases: ['quick stretch done', 'finished pushups', 'completed 10 squats'],
    patterns: [
      /^(?:i\s+)?(?:already\s+)?(?:quick\s+stretch\s+done|finished\s+pushups|completed\s+10\s+squats)$/i,
      /^(?:stretch|pushups|squats)\s+(?:done|completed|logged)$/i
    ],
    category: 'Fitness',
    coinsAwarded: 40,
    earnedCoins: 40,
    speechFeedback: 'Fitness logged. Plus 40 coins!',
    description: 'Instant fitness logging'
  },

  // 5. Co-op sync
  {
    action: 'COOP_ACTION',
    actionType: 'INVITE_PARTNER',
    phrases: ['invite co reformer', 'start partner session', 'invite duet partner', 'co op with partner'],
    patterns: [/(?:invite|start)\s+(?:co\s*reformer|partner\s+session|duet\s+partner|co\s*op\s+with\s+partner)/i],
    coopAction: 'invite',
    speechFeedback: 'Invitation sent.',
    description: 'Invite co-reformer duet partner'
  },
  {
    action: 'COOP_ACTION',
    actionType: 'BROADCAST_START',
    phrases: ['coach start group sprint', 'start class timer', 'run co op timer for all', 'start group test'],
    patterns: [/(?:coach\s+)?(?:start\s+group\s+sprint|start\s+class\s+timer|run\s+co\s*op\s+timer\s+for\s+all|start\s+group\s+test)/i],
    coopAction: 'start_sprint',
    speechFeedback: 'Group sprint started.',
    description: 'Broadcast start group sprint'
  },
  {
    action: 'COOP_ACTION',
    actionType: 'BROADCAST_PAUSE',
    phrases: ['coach pause group timer', 'pause class session', 'pause group clock'],
    patterns: [/(?:coach\s+)?(?:pause\s+group\s+timer|pause\s+class\s+session|pause\s+group\s+clock)/i],
    coopAction: 'pause_group',
    speechFeedback: 'Group timer paused.',
    description: 'Broadcast pause group sprint'
  },

  // 6. Rewards, Payouts & Certificates
  {
    action: 'REWARDS_ACTION',
    actionType: 'REDEEM_UPI',
    phrases: ['redeem payout', 'withdraw cash', 'claim direct payout', 'cash out my coins', 'claim 10 rupees'],
    patterns: [/(?:redeem\s+payout|withdraw\s+cash|claim\s+direct\s+payout|cash\s+out\s+my\s+coins|claim\s+10\s+rupees)/i],
    rewardsAction: 'redeem',
    speechFeedback: 'Opening payout window.',
    description: 'Redeem direct cash payout'
  },
  {
    action: 'REWARDS_ACTION',
    actionType: 'PIN_CERTIFICATE',
    phrases: ['pin certificate', 'feature my certificate', 'pin to profile', 'pin achievement'],
    patterns: [/(?:pin\s+certificate|feature\s+my\s+certificate|pin\s+to\s+profile|pin\s+achievement)/i],
    rewardsAction: 'pin_certificate',
    speechFeedback: 'Certificate pinned to profile.',
    description: 'Pin certificate to profile'
  },
  {
    action: 'REWARDS_ACTION',
    actionType: 'CHECK_BALANCE',
    phrases: ['check coin balance', 'how many coins do I have', 'my wallet balance', 'check balance'],
    patterns: [/(?:check\s+coin\s+balance|how\s+many\s+coins\s+do\s+i\s+have|my\s+wallet\s+balance|check\s+balance)/i],
    rewardsAction: 'check_balance',
    speechFeedback: 'Checking your coin balance.',
    description: 'Check coin balance'
  },

  // 7. Sensors & Multimodal Toggles
  {
    action: 'SENSOR_ENVIRONMENT_TOGGLE',
    actionType: 'TOGGLE_EYE_TRACKING_ON',
    phrases: ['turn on eye tracking', 'enable gaze control', 'hands free mode on', 'start eye sensor'],
    patterns: [/(?:turn\s+on\s+eye\s+tracking|enable\s+gaze\s+control|hands\s+free\s+mode\s+on|start\s+eye\s+sensor)/i],
    sensorType: 'eye_tracking',
    sensorState: 'on',
    speechFeedback: 'Gaze control active.',
    description: 'Turn on eye tracking'
  },
  {
    action: 'SENSOR_ENVIRONMENT_TOGGLE',
    actionType: 'TOGGLE_EYE_TRACKING_OFF',
    phrases: ['turn off eye tracking', 'disable gaze control', 'exit hands free'],
    patterns: [/(?:turn\s+off\s+eye\s+tracking|disable\s+gaze\s+control|exit\s+hands\s+free)/i],
    sensorType: 'eye_tracking',
    sensorState: 'off',
    speechFeedback: 'Gaze control disabled.',
    description: 'Turn off eye tracking'
  },
  {
    action: 'SENSOR_ENVIRONMENT_TOGGLE',
    actionType: 'AUDIO_WATER_ON',
    phrases: ['turn on water sounds', 'play pouring audio', 'enable ambient sound'],
    patterns: [/(?:turn\s+on\s+water\s+sounds|play\s+pouring\s+audio|enable\s+ambient\s+sound)/i],
    sensorType: 'water_sounds',
    sensorState: 'on',
    speechFeedback: 'Water sounds enabled.',
    description: 'Turn on water soundscape'
  },
  {
    action: 'SENSOR_ENVIRONMENT_TOGGLE',
    actionType: 'AUDIO_MUTE',
    phrases: ['mute sounds', 'turn off audio', 'silent mode'],
    patterns: [/(?:mute\s+sounds|turn\s+off\s+audio|silent\s+mode)/i],
    sensorType: 'ambient_noise',
    sensorState: 'off',
    speechFeedback: 'Audio muted.',
    description: 'Mute sounds'
  },
  {
    action: 'SENSOR_ENVIRONMENT_TOGGLE',
    actionType: 'AUDIO_BREATHE_ON',
    phrases: ['enable breathing chimes', 'turn on breathing sounds', 'play chimes'],
    patterns: [/(?:enable\s+breathing\s+chimes|turn\s+on\s+breathing\s+sounds|play\s+chimes)/i],
    sensorType: 'ambient_noise',
    sensorState: 'on',
    speechFeedback: 'Breathing chimes active.',
    description: 'Enable breathing chimes'
  },

  // 8. New Flexible Patterns for Pomodoro, Breaks, Timer Multiply & Extend
  {
    action: 'TIMER_MULTIPLY',
    actionType: 'DOUBLE',
    factor: 2,
    phrases: ['double the time', 'double timer', 'double duration', 'multiply timer by two', 'double the timer'],
    patterns: [/^(?:double(?:\s+the)?\s+(?:timer|time|duration)|multiply\s+timer\s+by\s+(?:two|2))$/i],
    speechFeedback: 'Timer duration doubled.',
    description: 'Double the current timer duration'
  },
  {
    action: 'TIMER_EXTEND',
    actionType: 'EXTEND',
    durationMinutes: 2,
    additionalMinutes: 2,
    phrases: ['add 2 minutes', 'two more minutes', 'extend by 2 minutes', 'give me 2 minutes'],
    patterns: [/^(?:add|extend(?:\s+by)?|give\s+me)\s*2(?:\s+more)?\s*min/i, /^two\s+more\s+minutes$/i],
    speechFeedback: 'Added 2 minutes.',
    description: 'Extend timer by 2 minutes'
  },
  {
    action: 'TIMER_EXTEND',
    actionType: 'EXTEND',
    durationMinutes: 30,
    additionalMinutes: 30,
    phrases: ['add 30 minutes', 'half hour more', 'extend by half hour', 'give me 30 minutes'],
    patterns: [/^(?:add|extend(?:\s+by)?|give\s+me)\s*30(?:\s+more)?\s*min/i, /^(?:half\s+an?\s+hour\s+more|add\s+half\s+an?\s+hour)$/i],
    speechFeedback: 'Added 30 minutes.',
    description: 'Extend timer by 30 minutes'
  },
  {
    action: 'TASK_CREATE',
    taskName: 'Pomodoro',
    category: 'Productivity',
    durationMinutes: 25,
    coinsAwarded: 50,
    phrases: ['start pomodoro', '25 minute pomodoro', 'pomodoro sprint', 'begin pomodoro', 'do a pomodoro'],
    patterns: [/^(?:start|begin|do\s+a)?\s*(?:25\s*min(?:ute)?\s*)?pomodoro(?:\s+sprint|\s+session)?$/i],
    speechFeedback: 'Starting 25-minute Pomodoro.',
    description: '25-minute Pomodoro focus block'
  },
  {
    action: 'TASK_CREATE',
    taskName: '50/10 Flow Block',
    category: 'Productivity',
    durationMinutes: 50,
    coinsAwarded: 50,
    phrases: ['start 50 10 sprint', '50 minute flow block', 'extended pomodoro', '50 minute sprint', 'start flow block'],
    patterns: [/^(?:start|begin)?\s*50(?:\s*\/?\s*10)?\s*(?:min(?:ute)?\s*)?(?:sprint|flow\s+block|focus\s+block)$/i],
    speechFeedback: 'Starting 50-minute focus block.',
    description: '50-minute flow sprint'
  },
  {
    action: 'TASK_CREATE',
    taskName: 'Short Break',
    category: 'Meditation',
    durationMinutes: 5,
    coinsAwarded: 15,
    phrases: ['take a 5 minute break', 'short break', '5 minute rest', 'quick break', '5 minute break'],
    patterns: [/^(?:take\s+a\s+)?(?:5\s*min(?:ute)?\s*)?(?:short\s+break|quick\s+break|5\s*min(?:ute)?\s*rest)$/i],
    speechFeedback: 'Starting 5-minute break.',
    description: '5-minute short break'
  },
  {
    action: 'TASK_CREATE',
    taskName: 'Long Break',
    category: 'Meditation',
    durationMinutes: 15,
    coinsAwarded: 15,
    phrases: ['take a 15 minute break', 'long break', 'recharge 15 minutes', '15 minute rest'],
    patterns: [/^(?:take\s+a\s+)?(?:15\s*min(?:ute)?\s*)?(?:long\s+break|recharge|15\s*min(?:ute)?\s*rest)$/i],
    speechFeedback: 'Starting 15-minute break.',
    description: '15-minute long recharge break'
  },
  {
    action: 'TASK_CREATE',
    taskName: 'Coding Session',
    category: 'Productivity',
    durationMinutes: 45,
    coinsAwarded: 50,
    phrases: ['start coding session', 'debug code 45 minutes', 'software sprint', 'programming session'],
    patterns: [/^(?:start\s+)?(?:coding\s+session|debug\s+code(?:\s+45\s*min)?|software\s+sprint|programming\s+session)$/i],
    speechFeedback: 'Starting 45-minute coding sprint.',
    description: '45-minute software coding sprint'
  },
  {
    action: 'TASK_CREATE',
    taskName: 'Deep Research',
    category: 'Productivity',
    durationMinutes: 30,
    coinsAwarded: 50,
    phrases: ['start research block', 'deep research 30 minutes', 'literature review', 'academic research'],
    patterns: [/^(?:start\s+)?(?:deep\s+)?research(?:\s+block|\s+session)?(?:\s+30\s*min)?$/i, /^literature\s+review$/i],
    speechFeedback: 'Starting 30-minute research block.',
    description: '30-minute research block'
  },
  {
    action: 'TASK_CREATE',
    taskName: 'Exam Prep',
    category: 'Productivity',
    durationMinutes: 40,
    coinsAwarded: 50,
    phrases: ['start exam prep', 'revision session 40 minutes', 'study for test', 'exam revision'],
    patterns: [/^(?:start\s+)?(?:exam\s+prep|revision\s+session(?:\s+40\s*min)?|study\s+for\s+test|exam\s+revision)$/i],
    speechFeedback: 'Starting 40-minute study session.',
    description: '40-minute exam prep session'
  },
  {
    action: 'TASK_CREATE',
    taskName: 'Brainstorming',
    category: 'Creativity',
    durationMinutes: 15,
    coinsAwarded: 30,
    phrases: ['brainstorming session', 'ideation 15 minutes', 'mind mapping', 'start brainstorming'],
    patterns: [/^(?:start\s+)?(?:brainstorming(?:\s+session)?|ideation(?:\s+15\s*min)?|mind\s+mapping)$/i],
    speechFeedback: 'Starting 15-minute brainstorm.',
    description: '15-minute brainstorming session'
  },
  {
    action: 'TASK_LOG_QUICK',
    taskName: 'Posture Check',
    category: 'Fitness',
    durationMinutes: 1,
    coinsAwarded: 15,
    phrases: ['posture check', 'fix my posture', 'ergonomic reset', 'straighten back', 'align posture'],
    patterns: [/^(?:posture\s+check|fix\s+(?:my\s+)?posture|ergonomic\s+reset|straighten\s+back|align\s+posture)$/i],
    speechFeedback: 'Posture check logged. Sit tall!',
    description: 'Ergonomic posture check'
  },
  {
    action: 'TASK_LOG_QUICK',
    taskName: 'Standing Desk',
    category: 'Fitness',
    durationMinutes: 1,
    coinsAwarded: 15,
    phrases: ['standing desk mode', 'stand up and work', 'standing mode on', 'switch to standing desk'],
    patterns: [/^(?:standing\s+desk(?:\s+mode)?|stand\s+up\s+and\s+work|switch\s+to\s+standing\s+desk)$/i],
    speechFeedback: 'Standing mode logged!',
    description: 'Standing desk mode'
  },
  {
    action: 'TASK_CREATE',
    taskName: 'Power Nap',
    category: 'Meditation',
    durationMinutes: 20,
    coinsAwarded: 30,
    phrases: ['power nap 20 minutes', 'start 20 minute nap', 'quick nap', 'take a power nap', 'nap for 20 minutes'],
    patterns: [/^(?:take\s+a\s+|start\s+)?(?:power\s+)?nap(?:\s+for|\s+in)?\s*(\d+)?\s*min(?:utes?)?$/i, /^quick\s+nap$/i],
    speechFeedback: 'Starting 20-minute power nap.',
    description: '20-minute power nap'
  },
  {
    action: 'TASK_CREATE',
    taskName: 'Desk Stretch',
    category: 'Fitness',
    durationMinutes: 5,
    coinsAwarded: 40,
    phrases: ['neck and shoulder stretch', '5 minute desk stretch', 'desk stretch', 'shoulder stretch', 'office stretch'],
    patterns: [/^(?:start\s+|do\s+)?(?:5\s*min(?:ute)?\s*)?(?:neck\s+and\s+shoulder|desk|office)\s+stretch$/i],
    speechFeedback: 'Starting 5-minute desk stretch.',
    description: '5-minute desk stretch'
  },
  {
    action: 'TASK_CREATE',
    taskName: 'Brisk Walk',
    category: 'Fitness',
    durationMinutes: 20,
    coinsAwarded: 40,
    phrases: ['evening walk 20 minutes', 'go for a walk', 'morning walk', 'walk 20 minutes', 'take a walk'],
    patterns: [/^(?:go\s+for\s+a|take\s+a|start\s+)?(?:evening|morning|brisk)?\s*walk(?:\s+for|\s+in)?\s*(\d+)?\s*min(?:utes?)?$/i],
    speechFeedback: 'Starting 20-minute walk.',
    description: '20-minute brisk walk'
  },
  {
    action: 'TASK_LOG_QUICK',
    taskName: 'Healthy Meal',
    category: 'Hygiene',
    durationMinutes: 1,
    coinsAwarded: 15,
    phrases: ['logged healthy meal', 'ate clean lunch', 'nutrition check', 'log healthy meal', 'clean breakfast logged'],
    patterns: [/^(?:log(?:ged)?\s+healthy\s+meal|ate\s+clean(?:\s+lunch|\s+breakfast|\s+dinner)?|nutrition\s+check)$/i],
    speechFeedback: 'Healthy meal logged!',
    description: 'Log nutritious meal'
  },
  {
    action: 'ROUTINE_CONTROL',
    actionType: 'OPEN_TUNER_WIZARD',
    phrases: ['tune my routine', 'open routine tuner', 'customize my schedule', 'launch schedule wizard', 'tune schedule'],
    patterns: [/(?:tune|customize)\s+(?:my\s+)?(?:routine|schedule)|(?:open|launch)\s+(?:routine\s+tuner|schedule\s+wizard)/i],
    speechFeedback: 'Opening Routine Tuner.',
    description: 'Launch routine tuner wizard'
  },
  {
    action: 'ROUTINE_CONTROL',
    actionType: 'EXPORT_DM_FILE',
    phrases: ['export my routine', 'download dm file', 'save routine to device', 'export dm file', 'download routine'],
    patterns: [/(?:export|download|save)\s+(?:my\s+)?(?:routine|dm\s+file|schedule)(?:\s+to\s+device)?/i],
    speechFeedback: 'Exporting your .dm routine.',
    description: 'Export routine as .dm file'
  },
  {
    action: 'ROUTINE_CONTROL',
    actionType: 'IMPORT_DM_FILE',
    phrases: ['import routine file', 'load dm file', 'import dm file', 'open routine file', 'upload dm file'],
    patterns: [/(?:import|load|upload|open)\s+(?:routine\s+file|dm\s+file)/i],
    speechFeedback: 'Opening routine file importer.',
    description: 'Import routine from .dm file'
  },
  {
    action: 'ROUTINE_CONTROL',
    actionType: 'SHARE_ROUTINE_COMMUNITY',
    phrases: ['share my routine', 'publish routine to reformers', 'share routine with reformers', 'publish schedule'],
    patterns: [/(?:share|publish)\s+(?:my\s+)?(?:routine|schedule)(?:\s+(?:to|with)\s+reformers)?/i],
    speechFeedback: 'Sharing routine with Reformers.',
    description: 'Publish routine to Reformers community'
  },
  {
    action: 'ROUTINE_CONTROL',
    actionType: 'WRAPPER_SMART_WEAVE',
    phrases: ['switch to smart weave', 'enable jev smart weave', 'activate smart weave', 'smart weave schedule'],
    patterns: [/(?:switch\s+to|enable|activate)\s+(?:jev\s+)?smart\s+weave/i],
    speechFeedback: 'Smart Weave schedule active.',
    description: 'Activate smart weave schedule'
  },
  {
    action: 'COOP_ACTION',
    actionType: 'FIND_MATCH',
    phrases: ['find focus partner', 'match me with a reformer', 'smart partner match', 'match focus partner', 'find co op partner'],
    patterns: [/(?:find|match)(?:\s+me)?\s+(?:with\s+)?(?:a\s+)?(?:focus\s+partner|reformer|co\s*op\s+partner)|smart\s+partner\s+match/i],
    speechFeedback: 'Finding your focus partner.',
    description: 'Match with a co-op study partner'
  },
  {
    action: 'COOP_ACTION',
    actionType: 'SYNC_PARTNER_ROUTINE',
    phrases: ['sync routine with partner', 'clone partner routine', 'sync with partner', 'import partner schedule'],
    patterns: [/(?:sync|clone)\s+(?:routine\s+with\s+partner|partner\s+routine|partner\s+schedule)/i],
    speechFeedback: 'Syncing partner routine.',
    description: 'Sync and clone partner routine'
  },
  {
    action: 'COOP_ACTION',
    actionType: 'MUTE_COOP',
    phrases: ['mute co op alerts', 'silence group', 'mute partner alerts', 'silence reformers'],
    patterns: [/(?:mute|silence)\s+(?:co\s*op\s+alerts|group|partner\s+alerts|reformers)/i],
    speechFeedback: 'Co-op alerts muted.',
    description: 'Mute co-op group notifications'
  },
  {
    action: 'SYSTEM_CONTROL',
    actionType: 'FULLSCREEN_ENTER',
    phrases: ['enter fullscreen', 'go fullscreen', 'enable fullscreen', 'maximize window'],
    patterns: [/(?:enter|go|enable)\s+fullscreen|maximize\s+window/i],
    speechFeedback: 'Fullscreen enabled.',
    description: 'Enter browser fullscreen mode'
  },
  {
    action: 'SYSTEM_CONTROL',
    actionType: 'FULLSCREEN_EXIT',
    phrases: ['exit fullscreen', 'leave fullscreen', 'disable fullscreen', 'unmaximize window'],
    patterns: [/(?:exit|leave|disable)\s+fullscreen|unmaximize\s+window/i],
    speechFeedback: 'Fullscreen disabled.',
    description: 'Exit browser fullscreen mode'
  },
  {
    action: 'SYSTEM_CONTROL',
    actionType: 'TOGGLE_ZEN_MODE',
    phrases: ['zen mode', 'toggle zen mode', 'distraction free mode', 'enable zen mode', 'turn on zen mode'],
    patterns: [/(?:toggle\s+|enable\s+|turn\s+on\s+)?zen\s+mode|distraction\s+free\s+mode/i],
    speechFeedback: 'Zen mode toggled.',
    description: 'Toggle distraction-free zen mode'
  },
  {
    action: 'ANALYTICS_ACTION',
    actionType: 'SPEAK_INSIGHTS_SUMMARY',
    phrases: ['read my insights summary', 'how did i do this week', 'weekly insights summary', 'read my summary', 'summarize my week'],
    patterns: [/(?:read|show|tell\s+me)\s+(?:my\s+)?(?:insights\s+summary|weekly\s+summary)|how\s+did\s+i\s+do\s+this\s+week/i],
    speechFeedback: 'Reading your weekly insights.',
    description: 'Read weekly productivity summary'
  },
  // 9. Dismissal & System Controls
  {
    action: 'MODAL_DISMISS',
    actionType: 'DISMISS',
    phrases: ['close this', 'dismiss popup', 'dismiss modal', 'cancel', 'never mind', 'go back'],
    patterns: [/^(?:close\s+this|dismiss\s+popup|dismiss\s+modal|cancel|never\s+mind|go\s+back|dismiss|close)$/i],
    speechFeedback: 'Dismissed.',
    description: 'Dismiss HUD or modal'
  }
];

export const VOICE_COMMAND_DICTIONARY: CommandDefinition[] = [
  ...DATASET_COMMANDS,
  ...FLEXIBLE_COMMANDS
];

export const getFewShotExamples = () => {
  return JEV_VOICE_DATASET.map(cmd => ({
    sampleInput: cmd.utterances[0],
    action: cmd.intent,
    speechFeedback: cmd.speechFeedback
  }));
};

/**
 * Cleans up mobile/Android Web Speech API progressive prefix duplication,
 * glued word repetitions (e.g. "Drinkdrinkdrink Glassdrink Glass Ofdrink Glass of Water"),
 * and adjacent word stutters.
 */
export function sanitizeSpeechTranscript(raw: string): string {
  if (!raw) return '';
  let text = raw.replace(/\s+/g, ' ').trim();
  if (!text) return '';

  // 1. Collapse repeated glued root words (e.g. "drinkdrinkdrink" -> "drink")
  text = text.replace(/\b([a-z]{3,})\1+\b/gi, '$1');

  // 2. If the first word was glued onto the end of subsequent partial tokens (e.g. "glassdrink", "ofdrink"),
  // split those glued boundaries into separate words
  const firstWordMatch = text.match(/^([a-z]{3,})\b/i);
  if (firstWordMatch) {
    const firstWord = firstWordMatch[1].toLowerCase();
    const gluedRegex = new RegExp(`\\b([a-z]{2,})(${firstWord})\\b`, 'gi');
    text = text.replace(gluedRegex, '$1 $2');
  }

  // 3. Progressive prefix deduplication:
  // If tokens[0..k-1] is a prefix (or subset in order) of tokens[k..], drop the partial prefix tokens[0..k-1]
  let tokens = text.split(/\s+/).filter(Boolean);
  let changed = true;
  let safety = 0;
  while (changed && tokens.length > 1 && safety < 25) {
    changed = false;
    safety++;

    // Collapse immediate adjacent duplicate words ("drink drink" -> "drink")
    const deduped: string[] = [];
    for (let i = 0; i < tokens.length; i++) {
      if (i === 0 || tokens[i].toLowerCase() !== tokens[i - 1].toLowerCase()) {
        deduped.push(tokens[i]);
      } else {
        changed = true;
      }
    }
    tokens = deduped;

    // Check if the leading word repeats at index k, and tokens[0..k-1] is a progressive prefix of tokens[k..]
    const leadLower = tokens[0]?.toLowerCase();
    for (let k = 1; k < tokens.length; k++) {
      if (tokens[k].toLowerCase() === leadLower) {
        const prefixLen = k;
        const remainingLen = tokens.length - k;
        if (prefixLen <= remainingLen) {
          // Check if every word in tokens[0..k-1] appears in order at the start of tokens[k..]
          // (allowing optional filler articles like "a"/"the" in the fuller phrase)
          let pIdx = 0;
          let rIdx = k;
          while (pIdx < k && rIdx < tokens.length) {
            const pWord = tokens[pIdx].toLowerCase();
            const rWord = tokens[rIdx].toLowerCase();
            if (pWord === rWord || rWord.startsWith(pWord)) {
              pIdx++;
              rIdx++;
            } else if (['a', 'an', 'the', 'some', 'my'].includes(rWord)) {
              rIdx++;
            } else {
              break;
            }
          }
          if (pIdx === k) {
            tokens = tokens.slice(k);
            changed = true;
            break;
          }
        }
      }
    }
  }

  return tokens.join(' ').trim();
}

/**
 * Safely assembles a Web Speech API SpeechRecognitionResultList without
 * concatenating Android Chrome's cumulative progressive results.
 */
export function assembleSpeechRecognitionResults(results: ArrayLike<any>): string {
  if (!results || !results.length) return '';
  let accumulated = '';

  for (let i = 0; i < results.length; i++) {
    const res = results[i];
    const rawSeg = (res?.[0]?.transcript || '').trim();
    if (!rawSeg) continue;

    if (!accumulated) {
      accumulated = rawSeg;
      continue;
    }

    const accLower = accumulated.toLowerCase();
    const segLower = rawSeg.toLowerCase();

    // Case 1: New result is a cumulative superset of accumulated (Android Chrome behavior)
    if (segLower.startsWith(accLower)) {
      accumulated = rawSeg;
      continue;
    }

    // Case 2: New result is identical or already at the end of accumulated
    if (accLower === segLower || accLower.endsWith(segLower)) {
      continue;
    }

    // Case 3: Check if segLower is a progressive expansion of accLower with articles inserted (e.g. "drink glass" -> "drink a glass of water")
    const accTokens = accLower.split(/\s+/).filter(Boolean);
    const segTokens = segLower.split(/\s+/).filter(Boolean);
    if (accTokens.length > 0 && segTokens.length >= accTokens.length && accTokens[0] === segTokens[0]) {
      let aIdx = 0;
      for (let sIdx = 0; sIdx < segTokens.length && aIdx < accTokens.length; sIdx++) {
        if (segTokens[sIdx] === accTokens[aIdx] || segTokens[sIdx].startsWith(accTokens[aIdx])) {
          aIdx++;
        }
      }
      if (aIdx === accTokens.length) {
        accumulated = rawSeg;
        continue;
      }
    }

    // Case 4: Word-level suffix-prefix overlap between accumulated and rawSeg
    const accWords = accumulated.split(/\s+/);
    const segWords = rawSeg.split(/\s+/);
    let overlap = 0;
    const maxOverlap = Math.min(accWords.length, segWords.length);
    for (let k = maxOverlap; k >= 1; k--) {
      const accSuffix = accWords.slice(accWords.length - k).join(' ').toLowerCase();
      const segPrefix = segWords.slice(0, k).join(' ').toLowerCase();
      if (accSuffix === segPrefix) {
        overlap = k;
        break;
      }
    }

    if (overlap > 0) {
      const remainder = segWords.slice(overlap).join(' ');
      if (remainder) {
        accumulated = `${accumulated} ${remainder}`;
      }
    } else {
      accumulated = `${accumulated} ${rawSeg}`;
    }
  }

  return sanitizeSpeechTranscript(accumulated);
}

/**
 * Extracts up to `maxAlts` alternative full-transcript hypotheses from a SpeechRecognitionResultList.
 * Useful on mobile Chrome when hypothesis #0 has STT misrecognitions while #1/#2 has the clean phrase.
 */
export function extractSpeechAlternatives(results: ArrayLike<any>, maxAlts: number = 5): string[] {
  if (!results || !results.length) return [];
  const primary = assembleSpeechRecognitionResults(results);
  const out: string[] = [];
  const seen = new Set<string>();

  if (primary) {
    seen.add(primary.toLowerCase());
    out.push(primary);
  }

  // Also collect alternatives from the last cumulative segment (or single-result list)
  const lastIdx = results.length - 1;
  const lastRes = results[lastIdx];
  if (lastRes && typeof lastRes.length === 'number') {
    const limit = Math.min(lastRes.length, maxAlts);
    for (let a = 0; a < limit; a++) {
      const altText = sanitizeSpeechTranscript((lastRes[a]?.transcript || '').trim());
      if (altText && !seen.has(altText.toLowerCase())) {
        seen.add(altText.toLowerCase());
        out.push(altText);
      }
    }
  }

  return out;
}

export function normalizeVoiceSpeech(text: string): string {
  let lower = sanitizeSpeechTranscript(text).toLowerCase().trim();
  const numMap: [RegExp, string][] = [
    [/\bhalf\s+a\s+minute\b/gi, '30 seconds'],
    [/\bhalf\s+an\s+hour\b/gi, '30 minutes'],
    [/\ba\s+minute\b/gi, '1 minute'],
    [/\bone\s+minute\b/gi, '1 minute'],
    [/\btwo\s+minutes\b/gi, '2 minutes'],
    [/\bthree\s+minutes\b/gi, '3 minutes'],
    [/\bfour\s+minutes\b/gi, '4 minutes'],
    [/\bfive\s+minutes\b/gi, '5 minutes'],
    [/\bten\s+minutes\b/gi, '10 minutes'],
    [/\bfifteen\s+minutes\b/gi, '15 minutes'],
    [/\btwenty\s+minutes\b/gi, '20 minutes'],
    [/\bthirty\s+seconds\b/gi, '30 seconds'],
    [/\bthirty\s+minutes\b/gi, '30 minutes'],
    [/\bforty\s+five\s+minutes\b/gi, '45 minutes'],
    [/\bsixty\s+minutes\b/gi, '60 minutes'],
    [/\ban\s+hour\b/gi, '60 minutes'],
    [/\bone\s+hour\b/gi, '60 minutes'],
  ];
  for (const [pat, val] of numMap) {
    lower = lower.replace(pat, val);
  }
  // Common mobile ASR phonetic / homophone corrections
  lower = lower.replace(/\b(?:class|galss|glss|grass)\s+of\s+water\b/gi, 'glass of water');
  lower = lower.replace(/\b(?:class|galss)\s+water\b/gi, 'glass of water');
  lower = lower.replace(/\bleet\s+code\b/gi, 'leetcode');
  lower = lower.replace(/\b(?:medecine|medicin)\b/gi, 'medicine');
  lower = lower.replace(/\b(?:chay|chaye)\b/gi, 'chai');
  lower = lower.replace(/\bbreating\b/gi, 'breathing');
  lower = lower.replace(/\bbreth\b/gi, 'breath');
  lower = lower.replace(/\bbrething\b/gi, 'breathing');
  lower = lower.replace(/\boxigen\b/gi, 'oxygen');
  lower = lower.replace(/\btwenty\s+twenty\s+twenty\b/gi, '20 20 20');
  lower = lower.replace(/\b20-20-20\b/gi, '20 20 20');
  lower = lower.replace(/\bpomodora\b/gi, 'pomodoro');
  lower = lower.replace(/\bduolingo\b/gi, 'duolingo');
  lower = lower.replace(/\bco-op\b/gi, 'co op');
  // Strip clipped trailing "ute" fragment from truncated "minute"
  lower = lower.replace(/\s+ute$/i, '');
  lower = lower.replace(/[?.!,]+$/g, '').trim();
  return lower;
}

export function extractVoiceDuration(text: string): { durationMinutes?: number; durationSeconds?: number } {
  const norm = normalizeVoiceSpeech(text);
  const secMatch = norm.match(/(\d+(?:\.\d+)?)\s*(?:sec|second|seconds|s\b)/i);
  if (secMatch) {
    const sec = parseFloat(secMatch[1]);
    return {
      durationSeconds: sec,
      durationMinutes: Math.round((sec / 60) * 100) / 100,
    };
  }
  const minMatch = norm.match(/(\d+(?:\.\d+)?)\s*(?:min|minute|minutes|m\b)/i);
  if (minMatch) {
    const min = parseFloat(minMatch[1]);
    return {
      durationMinutes: min,
      durationSeconds: Math.round(min * 60),
    };
  }
  const hrMatch = norm.match(/(\d+(?:\.\d+)?)\s*(?:hour|hours|hr|hrs|h\b)/i);
  if (hrMatch) {
    const hr = parseFloat(hrMatch[1]);
    return {
      durationMinutes: hr * 60,
      durationSeconds: Math.round(hr * 3600),
    };
  }
  return {};
}

export function toTitleCaseLocal(str: string): string {
  const minor = new Set(['a', 'an', 'the', 'and', 'but', 'or', 'for', 'nor', 'on', 'at', 'to', 'from', 'by', 'of', 'in']);
  const words = str.split(/\s+/).filter(Boolean);
  return words.map((w, idx) => {
    const lower = w.toLowerCase();
    if (idx !== 0 && minor.has(lower)) return lower;
    return lower.charAt(0).toUpperCase() + lower.slice(1);
  }).join(' ');
}

/**
 * Tier 1 Zero-Latency Local Dictionary & Regex Matcher (0ms execution on client).
 * Returns a strongly-typed VoiceIntentPayload if an exact phrase or canonical regex matches, else null.
 */
export function matchLocalVoiceCommand(transcript: string): import('@/types/voice').VoiceIntentPayload | null {
  const norm = normalizeVoiceSpeech(transcript);
  if (!norm) return null;

  const extracted = extractVoiceDuration(norm);
  const hasDuration = extracted.durationSeconds !== undefined || extracted.durationMinutes !== undefined;

  // 1. Exact or prefix/suffix utterance match against JEV_VOICE_DATASET
  for (const record of JEV_VOICE_DATASET) {
    const matchedUtterance = record.utterances.some((u) => {
      const nu = normalizeVoiceSpeech(u);
      return norm === nu;
    });

    if (record.intent === 'TASK_LOG_QUICK') {
      if (hasDuration) continue;
      if (!matchedUtterance && /^(?:drink|make|do|start|begin|take|perform|set)\b/i.test(norm)) continue;
    }

    if (matchedUtterance) {
      const finalMinutes =
        extracted.durationMinutes !== undefined ? extracted.durationMinutes : record.durationMinutes;
      const finalSeconds =
        extracted.durationSeconds !== undefined
          ? extracted.durationSeconds
          : finalMinutes !== undefined
          ? finalMinutes * 60
          : undefined;

      let taskName: string | undefined = record.taskName;
      if (!taskName && (record.intent === 'TASK_CREATE' || record.intent === 'TIMER_START')) {
        const first = record.utterances[0] || '';
        taskName = first
          .replace(/^(?:start|begin|do|run)\s+/i, '')
          .replace(/\s+(?:timer|session|break|exercise|sprint|block|review)$/i, '')
          .trim();
        taskName = toTitleCaseLocal(taskName);
      } else if (!taskName && record.intent === 'TASK_LOG_QUICK') {
        taskName = toTitleCaseLocal(record.utterances[0]);
      }

      return {
        taskId: record.taskId,
        domainGroup: record.domainGroup,
        action: record.intent as any,
        actionType: record.actionType,
        targetRoute: (record.targetRoute === '/analytics' ? '/logbook' : record.targetRoute) as any,
        taskName,
        category: record.category as any,
        durationMinutes: finalMinutes,
        durationSeconds: finalSeconds,
        coinsAwarded: record.coinsAwarded,
        earnedCoins: record.coinsAwarded,
        extendMinutes: record.actionType === 'EXTEND' ? record.durationMinutes : undefined,
        intervalMinutes: record.actionType === 'SET_INTERVAL' ? record.durationMinutes : undefined,
        factor: record.factor,
        additionalMinutes: record.additionalMinutes,
        sensorType: record.sensorType,
        sensorState: record.sensorState,
        speechFeedback: record.speechFeedback,
        confidence: 0.99,
      };
    }
  }

  // 2. Match against VOICE_COMMAND_DICTIONARY phrases & regex patterns
  for (const cmd of VOICE_COMMAND_DICTIONARY) {
    const isExactPhrase = cmd.phrases.some((p) => normalizeVoiceSpeech(p) === norm);

    if (cmd.action === 'TASK_LOG_QUICK') {
      if (hasDuration) continue;
      if (!isExactPhrase && /^(?:drink|make|do|start|begin|take|perform|set)\b/i.test(norm)) continue;
    }

    let isPatternMatch = false;
    let matchedGroup: string | undefined;

    for (const pat of cmd.patterns) {
      const match = norm.match(pat);
      if (match) {
        isPatternMatch = true;
        matchedGroup = match[1];
        break;
      }
    }

    if (isExactPhrase || isPatternMatch) {
      let durationMinutes =
        extracted.durationMinutes !== undefined ? extracted.durationMinutes : cmd.durationMinutes;
      let durationSeconds =
        extracted.durationSeconds !== undefined ? extracted.durationSeconds : cmd.durationSeconds;

      if (durationMinutes === undefined && matchedGroup) {
        const val = parseFloat(matchedGroup);
        if (!isNaN(val)) {
          durationMinutes = val;
          durationSeconds = val * 60;
        }
      }

      let feedback = cmd.speechFeedback;
      if (cmd.taskName && (cmd.action === 'TIMER_START' || cmd.action === 'TASK_CREATE') && hasDuration) {
        const durLabel =
          durationSeconds && durationSeconds < 60
            ? `${durationSeconds}s`
            : `${durationMinutes}m`;
        feedback = `Starting ${durLabel} ${cmd.taskName}.`;
      }

      return {
        taskId: cmd.taskId,
        domainGroup: cmd.domainGroup,
        action: cmd.action,
        actionType: cmd.actionType,
        taskName: cmd.taskName,
        category: cmd.category,
        targetRoute: cmd.targetRoute === '/analytics' ? '/logbook' : cmd.targetRoute,
        durationMinutes,
        durationSeconds,
        extendMinutes: cmd.extendMinutes,
        intervalMinutes: cmd.intervalMinutes,
        factor: cmd.factor,
        additionalMinutes: cmd.additionalMinutes,
        earnedCoins: cmd.earnedCoins ?? cmd.coinsAwarded,
        coinsAwarded: cmd.coinsAwarded ?? cmd.earnedCoins,
        coopAction: cmd.coopAction,
        rewardsAction: cmd.rewardsAction,
        sensorType: cmd.sensorType,
        sensorState: cmd.sensorState,
        speechFeedback: feedback,
        confidence: 0.98,
      };
    }
  }

  return null;
}

/**
 * Computes Levenshtein edit distance between two strings.
 */
export function computeLevenshteinDistance(a: string, b: string): number {
  const wasmDist = wasmLevenshteinDistance(a, b);
  if (wasmDist !== null) return wasmDist;

  const m = a.length, n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const d = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) d[i][0] = i;
  for (let j = 0; j <= n; j++) d[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + cost);
    }
  }
  return d[m][n];
}

/**
 * Computes character bigram Sørensen-Dice coefficient in [0, 1] for spelling error resilience.
 */
export function computeDiceCoefficient(str1: string, str2: string): number {
  const wasmDice = wasmDiceCoefficient(str1, str2);
  if (wasmDice !== null) return wasmDice;

  const clean1 = str1.toLowerCase().replace(/[^a-z0-9]/g, '');
  const clean2 = str2.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!clean1 || !clean2) return 0;
  if (clean1 === clean2) return 1.0;
  const b1 = new Set<string>();
  for (let i = 0; i < clean1.length - 1; i++) {
    b1.add(clean1.slice(i, i + 2));
  }
  const b2 = new Set<string>();
  for (let i = 0; i < clean2.length - 1; i++) {
    b2.add(clean2.slice(i, i + 2));
  }
  if (b1.size === 0 || b2.size === 0) return 0;
  let intersection = 0;
  for (const b of b1) {
    if (b2.has(b)) intersection++;
  }
  return (2 * intersection) / (b1.size + b2.size);
}

/**
 * Strips voice command verbs, conversational prefixes, and duration modifiers
 * to extract the raw candidate task name from spoken audio transcripts.
 */
export function extractTaskQueryFromSpeech(text: string): string {
  let s = normalizeVoiceSpeech(text);
  // Strip leading command prefixes and articles
  s = s.replace(
    /^(?:please\s+|can\s+you\s+|i\s+(?:want|need)\s+to\s+|let'?s\s+|time\s+(?:to|for)\s+|to\s+(?:get|have|do|start)\s+(?:a\s+|the\s+)?|start\s+(?:a\s+|the\s+)?|begin\s+(?:a\s+|the\s+)?|do\s+(?:a\s+|the\s+)?|run\s+(?:a\s+|the\s+)?|launch\s+(?:a\s+|the\s+)?|timer\s+(?:for|on)\s+|focus\s+on\s+|work\s+on\s+|uh\s+|um\s+|a\s+|an\s+|the\s+)+/i,
    ''
  );
  // Strip trailing duration phrases (e.g., "for 90 minutes", "for an hour", "in 15 mins")
  s = s.replace(
    /\s+(?:for|in)\s+\d+(?:\.\d+)?\s*(?:sec|second|seconds|min|minute|minutes|hour|hours|hr|hrs).*$/i,
    ''
  );
  // Strip trailing fillers
  s = s.replace(/\s+(?:timer|session|block|countdown|task|ute)$/i, '');
  return s.trim();
}

/**
 * Stop words for task matching
 */
export const TASK_STOP_WORDS = new Set([
  'start', 'begin', 'do', 'run', 'launch', 'timer', 'session', 'task',
  'a', 'an', 'the', 'and', 'or', 'to', 'for', 'of', 'in', 'on', 'with',
  'my', 'your', 'please', 'can', 'you', 'i', 'want', 'need', 'lets', 'let',
  'some', 'uh', 'um', 'just', 'now', 'today', '&',
]);

/**
 * Computes fuzzy token similarity between two words in [0, 1].
 */
export function computeTokenSimilarity(t1: string, t2: string): number {
  if (t1 === t2) return 1.0;
  if (t1.startsWith(t2) || t2.startsWith(t1)) {
    const minL = Math.min(t1.length, t2.length);
    if (minL >= 3) return 0.88;
  }
  const maxL = Math.max(t1.length, t2.length);
  const dist = computeLevenshteinDistance(t1, t2);
  if (dist <= 2 && maxL >= 4) {
    return Math.max(0, 1 - dist / maxL);
  }
  return 0;
}

/**
 * Computes token Jaccard + stem + fuzzy alignment score in [0, 1].
 */
export function computeFuzzyTokenAlignment(queryTokens: string[], targetTokens: string[]): number {
  const qFiltered = queryTokens.filter((t) => !TASK_STOP_WORDS.has(t));
  const tFiltered = targetTokens.filter((t) => !TASK_STOP_WORDS.has(t));
  const qSet = qFiltered.length > 0 ? qFiltered : queryTokens;
  const tSet = tFiltered.length > 0 ? tFiltered : targetTokens;
  if (qSet.length === 0 || tSet.length === 0) return 0;

  let matchedScore = 0;
  for (const qt of qSet) {
    let best = 0;
    for (const tt of tSet) {
      const s = computeTokenSimilarity(qt, tt);
      if (s > best) best = s;
    }
    matchedScore += best;
  }

  return matchedScore / Math.max(qSet.length, tSet.length);
}

/**
 * Scores task candidate match using fuzzy token alignment and character Dice coefficient.
 */
export function scoreTaskMatch(query: string, targetName: string): number {
  const qClean = extractTaskQueryFromSpeech(query);
  const tNorm = normalizeVoiceSpeech(targetName);
  const qTokens = (qClean || normalizeVoiceSpeech(query))
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);
  const tTokens = tNorm
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  const tokenScore = computeFuzzyTokenAlignment(qTokens, tTokens);
  const diceScore = Math.max(
    computeDiceCoefficient(query, tNorm),
    computeDiceCoefficient(qClean, tNorm)
  );

  return Math.max(tokenScore * 0.65 + diceScore * 0.35, tokenScore, diceScore);
}
