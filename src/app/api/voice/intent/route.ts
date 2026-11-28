import { NextResponse } from 'next/server';
import { VoiceIntentPayloadSchema, VoiceIntentPayload, VoiceCategory, VoiceRoute, JEV_VOICE_DATASET } from '@/types/voice';
import { callTypeSafeSystemOne, TypeSafeQuestion, extractJevText } from '@/lib/jevClient';
import {
  VOICE_COMMAND_DICTIONARY,
  sanitizeSpeechTranscript,
  normalizeVoiceSpeech,
  scoreTaskMatch,
  extractTaskQueryFromSpeech,
} from '@/config/voiceCommandDictionary';
import {
  DAILY_LIFE_TASKS,
  DailyLifeTaskSpec,
  findCatalogTaskById,
  findBestCatalogMatches,
  matchDailyLifeCatalogFuzzy,
  searchDailyLifeCatalog,
} from '@/config/dailyLifeCatalog';

/**
 * Normalizes speech input: sanitizes ASR progressive stutters, converts spoken numbers, handles ASR typos, lowercases
 */
function normalizeSpeech(text: string): string {
  let lower = sanitizeSpeechTranscript(text).toLowerCase().trim();

  // Spoken number normalization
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

  // ASR speech recognition phonetic typo fixes
  lower = lower.replace(/\bbreating\b/gi, 'breathing');
  lower = lower.replace(/\bbreth\b/gi, 'breath');
  lower = lower.replace(/\bbrething\b/gi, 'breathing');
  lower = lower.replace(/\boxigen\b/gi, 'oxygen');

  return lower;
}

/**
 * Extracts duration in seconds and minutes from spoken text
 */
function extractDuration(text: string): { durationMinutes?: number; durationSeconds?: number } {
  const norm = normalizeSpeech(text);

  // 1. Seconds extraction: (\d+(?:\.\d+)?)\s*(?:sec|second|seconds|s\b)
  const secMatch = norm.match(/(\d+(?:\.\d+)?)\s*(?:sec|second|seconds|s\b)/i);
  if (secMatch) {
    const sec = parseFloat(secMatch[1]);
    return {
      durationSeconds: sec,
      durationMinutes: Math.round((sec / 60) * 100) / 100,
    };
  }

  // 2. Minutes extraction: (\d+(?:\.\d+)?)\s*(?:min|minute|minutes|m\b)
  const minMatch = norm.match(/(\d+(?:\.\d+)?)\s*(?:min|minute|minutes|m\b)/i);
  if (minMatch) {
    const min = parseFloat(minMatch[1]);
    return {
      durationMinutes: min,
      durationSeconds: Math.round(min * 60),
    };
  }

  // 3. Hours extraction: (\d+(?:\.\d+)?)\s*(?:hour|hours|hr|hrs|h\b)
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

/**
 * Helper to convert a string to title case while keeping minor English words lowercase
 */
function toTitleCase(str: string): string {
  const minor = new Set(['a', 'an', 'the', 'and', 'but', 'or', 'for', 'nor', 'on', 'at', 'to', 'from', 'by', 'of', 'in']);
  const words = str.split(/\s+/).filter(Boolean);
  return words.map((w, idx) => {
    const lower = w.toLowerCase();
    if (idx !== 0 && minor.has(lower)) {
      return lower;
    }
    return lower.charAt(0).toUpperCase() + lower.slice(1);
  }).join(' ');
}

function buildIntentFromCatalog(
  spec: DailyLifeTaskSpec,
  extracted: { durationMinutes?: number; durationSeconds?: number },
  confidence: number
): VoiceIntentPayload {
  const hasDuration = extracted.durationSeconds !== undefined || extracted.durationMinutes !== undefined;
  const finalMinutes =
    extracted.durationMinutes !== undefined ? extracted.durationMinutes : spec.durationMinutes;
  const finalSeconds =
    extracted.durationSeconds !== undefined
      ? extracted.durationSeconds
      : finalMinutes !== undefined
      ? Math.round(finalMinutes * 60)
      : undefined;

  let speechFeedback = spec.speechFeedback;
  if (hasDuration && (spec.intent === 'TASK_CREATE' || spec.intent === 'TIMER_START')) {
    const durLabel =
      finalSeconds && finalSeconds < 60
        ? `${finalSeconds}s`
        : finalMinutes === 1
        ? '1m'
        : `${finalMinutes}m`;
    speechFeedback = `Starting ${durLabel} ${spec.taskTitle}.`;
  }

  return {
    taskId: spec.taskId,
    domainGroup: spec.domainGroup,
    action: spec.intent as any,
    actionType: spec.actionType,
    taskName:
      spec.intent === 'TASK_CREATE' || spec.intent === 'TASK_LOG_QUICK'
        ? spec.taskTitle
        : undefined,
    category: spec.category as any,
    durationMinutes: finalMinutes,
    durationSeconds: finalSeconds,
    coinsAwarded: spec.coinsAwarded,
    earnedCoins: spec.coinsAwarded,
    extendMinutes: spec.actionType === 'EXTEND' ? finalMinutes : undefined,
    intervalMinutes: spec.actionType === 'SET_INTERVAL' ? finalMinutes : undefined,
    speechFeedback,
    confidence: Number(Math.min(0.99, confidence).toFixed(2)),
  };
}

/**
 * Parses transcripts against JEV Voice Dataset, canonical dictionary, user routine, and 155-item Daily Life Catalog.
 * Never invents non-existent tasks from raw STT text.
 */
function parseVoiceCommand(
  transcript: string,
  currentRoute: string = '/',
  existingTasks: Array<{ name: string; duration?: number; category?: string }> = []
): VoiceIntentPayload {
  const norm = normalizeVoiceSpeech(transcript);
  const extracted = extractDuration(norm);
  const hasDuration = extracted.durationSeconds !== undefined || extracted.durationMinutes !== undefined;
  const isImperativeStart = /^(?:drink|make|do|start|begin|take|perform|set|have|get|let'?s)\b/i.test(norm);

  // 1. Direct utterance match against JEV_VOICE_DATASET
  for (const record of JEV_VOICE_DATASET) {
    const matchedUtterance = record.utterances.some(u => {
      const nu = normalizeSpeech(u);
      return norm === nu || norm.startsWith(nu) || norm.endsWith(nu);
    });

    // If the command is a quick-log, ensure the user didn't specify a duration or use an imperative verb
    if (record.intent === 'TASK_LOG_QUICK') {
      if (hasDuration) continue;
      const isExact = record.utterances.some(u => normalizeSpeech(u) === norm);
      if (!isExact && /^(?:drink|make|do|start|begin|take|perform|set)\b/i.test(norm)) continue;
    }

    if (matchedUtterance) {
      const finalMinutes = extracted.durationMinutes !== undefined ? extracted.durationMinutes : record.durationMinutes;
      const finalSeconds = extracted.durationSeconds !== undefined
        ? extracted.durationSeconds
        : (finalMinutes !== undefined ? finalMinutes * 60 : undefined);

      let taskName: string | undefined = record.taskName;
      if (!taskName && (record.intent === 'TASK_CREATE' || record.intent === 'TIMER_START')) {
        const first = record.utterances[0] || '';
        taskName = first
          .replace(/^(?:start|begin|do|run)\s+/i, '')
          .replace(/\s+(?:timer|session|break|exercise|sprint|block|review)$/i, '')
          .trim();
        taskName = toTitleCase(taskName);
      } else if (!taskName && record.intent === 'TASK_LOG_QUICK') {
        taskName = toTitleCase(record.utterances[0]);
      }

      let speechFeedback = record.speechFeedback;
      if (hasDuration && (record.intent === 'TASK_CREATE' || record.intent === 'TIMER_START')) {
        const durLabel = (finalSeconds && finalSeconds < 60)
          ? `${finalSeconds} seconds`
          : finalMinutes === 1 ? '1 minute' : `${finalMinutes} minutes`;
        speechFeedback = `Starting ${durLabel} ${taskName || 'timer'}.`;
      }

      return {
        taskId: record.taskId,
        domainGroup: record.domainGroup,
        action: record.intent as any,
        actionType: record.actionType,
        targetRoute: record.targetRoute as any,
        taskName,
        category: record.category as any,
        durationMinutes: finalMinutes,
        durationSeconds: finalSeconds,
        coinsAwarded: record.coinsAwarded,
        earnedCoins: record.coinsAwarded,
        extendMinutes: record.actionType === 'EXTEND' ? record.durationMinutes : undefined,
        intervalMinutes: record.actionType === 'SET_INTERVAL' ? record.durationMinutes : undefined,
        sensorType: record.sensorType,
        sensorState: record.sensorState,
        speechFeedback,
        confidence: 0.99,
      };
    }
  }

  // 2. Direct match against canonical voice command dictionary (with regex patterns)
  for (const cmd of VOICE_COMMAND_DICTIONARY) {
    const isPhraseMatch = cmd.phrases.some(p => {
      const np = normalizeSpeech(p);
      return norm === np || norm.startsWith(np) || norm.endsWith(np);
    });

    if (cmd.action === 'TASK_LOG_QUICK') {
      if (hasDuration) continue;
      const isExact = cmd.phrases.some(p => normalizeSpeech(p) === norm);
      if (!isExact && /^(?:drink|make|do|start|begin|take|perform|set)\b/i.test(norm)) continue;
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

    if (isPhraseMatch || isPatternMatch) {
      let durationMinutes = extracted.durationMinutes !== undefined ? extracted.durationMinutes : cmd.durationMinutes;
      let durationSeconds = extracted.durationSeconds !== undefined ? extracted.durationSeconds : cmd.durationSeconds;

      if (durationMinutes === undefined && matchedGroup) {
        const val = parseFloat(matchedGroup);
        if (!isNaN(val)) {
          durationMinutes = val;
          durationSeconds = val * 60;
        }
      }

      let feedback = cmd.speechFeedback;
      if (cmd.taskName && (cmd.action === 'TIMER_START' || cmd.action === 'TASK_CREATE') && hasDuration) {
        const durLabel = (durationSeconds && durationSeconds < 60)
          ? `${durationSeconds} seconds`
          : durationMinutes === 1 ? '1 minute' : `${durationMinutes} minutes`;
        feedback = `Starting ${durLabel} ${cmd.taskName}.`;
      }

      return {
        taskId: cmd.taskId,
        domainGroup: cmd.domainGroup,
        action: cmd.action,
        actionType: cmd.actionType,
        taskName: cmd.taskName,
        category: cmd.category,
        targetRoute: cmd.targetRoute,
        durationMinutes,
        durationSeconds,
        extendMinutes: cmd.extendMinutes,
        intervalMinutes: cmd.intervalMinutes,
        earnedCoins: cmd.earnedCoins ?? cmd.coinsAwarded,
        coinsAwarded: cmd.coinsAwarded ?? cmd.earnedCoins,
        coopAction: cmd.coopAction,
        rewardsAction: cmd.rewardsAction,
        sensorType: cmd.sensorType,
        sensorState: cmd.sensorState,
        speechFeedback: feedback,
        confidence: 0.95,
      };
    }
  }

  // 2.5 Compare user's existing routine tasks AND the 155-item Daily Life Catalog (fuzzy/phonetic)
  let bestUserTask: { name: string; duration?: number; category?: string } | null = null;
  let bestUserScore = 0;
  let runnerUpUserScore = 0;

  if (existingTasks && existingTasks.length > 0) {
    for (const t of existingTasks) {
      if (!t?.name) continue;
      const s = scoreTaskMatch(norm, t.name);
      if (s > bestUserScore) {
        runnerUpUserScore = bestUserScore;
        bestUserTask = t;
        bestUserScore = s;
      } else if (s > runnerUpUserScore) {
        runnerUpUserScore = s;
      }
    }
  }

  const catalogFuzzy = matchDailyLifeCatalogFuzzy(norm, {
    tasksOnly: false,
    hasDuration,
    isImperativeStart,
    minScore: 0.54,
  });

  const userQualified =
    bestUserTask !== null &&
    bestUserScore >= 0.52 &&
    (bestUserScore >= 0.65 || bestUserScore - runnerUpUserScore >= 0.10);

  if (catalogFuzzy && (!userQualified || catalogFuzzy.score >= bestUserScore)) {
    return buildIntentFromCatalog(
      catalogFuzzy.item,
      extracted,
      Math.max(0.84, Math.min(0.94, catalogFuzzy.score))
    );
  }

  if (userQualified && bestUserTask) {
    const finalMinutes = extracted.durationMinutes !== undefined ? extracted.durationMinutes : (bestUserTask.duration || 15);
    const finalSeconds = extracted.durationSeconds !== undefined ? extracted.durationSeconds : (finalMinutes * 60);
    const durLabel = finalSeconds < 60 ? `${finalSeconds}s` : finalMinutes === 1 ? '1-minute' : `${finalMinutes}-minute`;
    const cat = (bestUserTask.category as any) || 'Productivity';

    return {
      action: 'TIMER_START',
      actionType: 'START',
      taskName: bestUserTask.name,
      durationMinutes: finalMinutes,
      durationSeconds: finalSeconds,
      category: cat,
      coinsAwarded: 50,
      earnedCoins: 50,
      speechFeedback: `Starting ${durLabel} ${bestUserTask.name}.`,
      confidence: Number(Math.min(0.94, Math.max(0.84, bestUserScore)).toFixed(2)),
    };
  }

  // 3. Unresolved locally -> Defer to JEV SystemOne catalog selection (never invent non-existent tasks)
  return {
    action: 'SYSTEM_CONTROL',
    actionType: 'NO_TASK_MATCH',
    speechFeedback: "Couldn't match that to a task in your catalog.",
    confidence: 0.25,
  };
}

export async function POST(req: Request) {
  try {
    const body = await req.json().catch(() => ({}));
    const rawTranscript = (body?.transcript || '').trim();
    const transcript = sanitizeSpeechTranscript(rawTranscript);
    const matchedDomain = body?.matchedDomain as string | undefined;
    const currentRoute = body?.currentRoute || '/';
    const activeTimerState = body?.activeTimerState;

    if (!transcript) {
      return NextResponse.json({ error: 'Transcript is required' }, { status: 400 });
    }

    const existingTasks = (body?.existingTasks || []) as Array<{ name: string; duration?: number; category?: string }>;
    const semanticCandidates = (body?.semanticCandidates || []) as Array<{
      taskId: string;
      taskTitle: string;
      category: string;
      domainGroup: string;
      similarity: number;
    }>;

    const norm = normalizeVoiceSpeech(transcript);
    const extracted = extractDuration(norm);
    const hasDuration = extracted.durationSeconds !== undefined || extracted.durationMinutes !== undefined;
    const isImperativeStart = /^(?:drink|make|do|start|begin|take|perform|set|have|get|let'?s)\b/i.test(norm);

    // 1. Check local canonical dictionary, existing tasks, and fuzzy 155-item catalog matcher
    let localResult = parseVoiceCommand(transcript, currentRoute, existingTasks);

    // 2. Tier 3: JEV TypeSafe Selection across shortlisted Catalog Tasks & User Routine
    try {
      if ((localResult.confidence ?? 0) < 0.90) {
        // Build compact shortlist of top ~15 existing tasks from EmbeddingGemma + fuzzy + keyword search
        const candidateSpecs = new Map<string, DailyLifeTaskSpec>();

        for (const sc of semanticCandidates) {
          const spec = findCatalogTaskById(sc.taskId);
          if (spec && !candidateSpecs.has(spec.taskId)) {
            candidateSpecs.set(spec.taskId, spec);
          }
        }
        for (const f of findBestCatalogMatches(norm, { hasDuration, isImperativeStart, limit: 10 })) {
          if (!candidateSpecs.has(f.item.taskId)) {
            candidateSpecs.set(f.item.taskId, f.item);
          }
        }
        const strippedQuery = extractTaskQueryFromSpeech(norm);
        for (const s of searchDailyLifeCatalog(strippedQuery || norm, { limit: 6 })) {
          if (!candidateSpecs.has(s.taskId)) {
            candidateSpecs.set(s.taskId, s);
          }
        }

        const shortlist = Array.from(candidateSpecs.values()).slice(0, 14);
        const taskCriteria: Record<string, string> = {};
        for (const spec of shortlist) {
          taskCriteria[spec.taskId] = `${spec.taskTitle} [${spec.domainGroup}, ${spec.durationMinutes}m] — phrases: ${spec.utterances.slice(0, 3).join(', ')}`;
        }

        // Include top matching user routine tasks too
        const userTaskCriteriaList: Array<{ key: string; task: { name: string; duration?: number; category?: string } }> = [];
        const scoredUserTasks = existingTasks
          .map((t, idx) => ({ t, idx, s: scoreTaskMatch(norm, t.name || '') }))
          .sort((a, b) => b.s - a.s)
          .slice(0, 4);
        for (const ut of scoredUserTasks) {
          if (ut.t?.name) {
            const key = `USER_TASK:${ut.idx}`;
            userTaskCriteriaList.push({ key, task: ut.t });
            taskCriteria[key] = `Routine task: ${ut.t.name} (${ut.t.category || 'Productivity'}, ${ut.t.duration || 15}m)`;
          }
        }

        taskCriteria['NO_MATCH'] =
          'Transcript is unrelated to any listed task/control or is unintelligible speech-to-text noise.';

        const state = {
          transcript,
          normalizedTranscript: norm,
          matchedDomain: matchedDomain || 'GENERAL',
          currentRoute,
          activeTimer: activeTimerState,
          embeddingGemmaTopCandidates: semanticCandidates.slice(0, 5),
        };

        const questions: Record<string, TypeSafeQuestion> = {
          catalogTaskSelection: {
            type: 'choice',
            instructions:
              'Pick the single best existing task or command from the dictionary/routine that matches what the user meant (tolerate speech-to-text errors like "class of water" for "glass of water" or "ute" for "minute"). Never invent a new task. Pick NO_MATCH only if none fit.',
            criteria: taskCriteria,
          },
          targetRouteSlot: {
            type: 'choice',
            instructions: 'Select the target route only if this command asks to open or navigate to a screen.',
            criteria: {
              NONE: 'Not a navigation command',
              '/': 'Home dashboard',
              '/routine': 'Daily routine planner',
              '/reformers': 'Reformers League & Co-Op hub',
              '/rewards': 'Achievement Center & Slake Coins',
              '/logbook': 'Task Log Book & Analytics',
              '/presets': 'Preset routine templates',
              '/settings': 'Application settings',
              '/timer': 'Active fullscreen timer',
            },
          },
        };

        const jevResponse = await callTypeSafeSystemOne({ state, questions });
        const chosenTaskKey = (
          extractJevText(jevResponse.answers?.catalogTaskSelection, '') ||
          (jevResponse.answers?.catalogTaskSelection as any)?.choice ||
          ''
        ).trim();
        const chosenRoute = (
          extractJevText(jevResponse.answers?.targetRouteSlot, '') ||
          (jevResponse.answers?.targetRouteSlot as any)?.choice ||
          ''
        ).trim() as VoiceRoute | 'NONE';

        if (chosenTaskKey && chosenTaskKey !== 'NO_MATCH') {
          const catalogSpec = findCatalogTaskById(chosenTaskKey);
          if (catalogSpec) {
            localResult = buildIntentFromCatalog(catalogSpec, extracted, 0.91);
          } else if (chosenTaskKey.startsWith('USER_TASK:')) {
            const matchedUser = userTaskCriteriaList.find((u) => u.key === chosenTaskKey)?.task;
            if (matchedUser) {
              const finalMinutes =
                extracted.durationMinutes !== undefined ? extracted.durationMinutes : (matchedUser.duration || 15);
              const finalSeconds =
                extracted.durationSeconds !== undefined ? extracted.durationSeconds : finalMinutes * 60;
              const durLabel =
                finalSeconds < 60 ? `${finalSeconds}s` : finalMinutes === 1 ? '1m' : `${finalMinutes}m`;
              localResult = {
                action: 'TIMER_START',
                actionType: 'START',
                taskName: matchedUser.name,
                durationMinutes: finalMinutes,
                durationSeconds: finalSeconds,
                category: (matchedUser.category as any) || 'Productivity',
                coinsAwarded: 50,
                earnedCoins: 50,
                speechFeedback: `Starting ${durLabel} ${matchedUser.name}.`,
                confidence: 0.90,
              };
            }
          }
        } else if (chosenRoute && chosenRoute !== 'NONE' && (localResult.confidence ?? 0) < 0.5) {
          localResult = {
            action: 'NAVIGATE',
            targetRoute: chosenRoute,
            speechFeedback: `Opening ${chosenRoute.replace('/', '') || 'home'}.`,
            confidence: 0.88,
          };
        } else if (chosenTaskKey === 'NO_MATCH' && (localResult.confidence ?? 0) < 0.80) {
          localResult = {
            action: 'SYSTEM_CONTROL',
            actionType: 'NO_TASK_MATCH',
            speechFeedback: "Couldn't match that to a task. Pick one from Agent DM.",
            confidence: 0.15,
          };
        }
      }
    } catch (jevErr) {
      console.warn('[JEV Voice Intent] Upstream JEV TypeSafe fallback:', jevErr);
      // If JEV is unavailable, fall back to top EmbeddingGemma / fuzzy catalog candidate if clearly relevant
      if ((localResult.confidence ?? 0) < 0.80) {
        const bestSem = semanticCandidates[0];
        const bestSpec = bestSem && bestSem.similarity >= 0.52 ? findCatalogTaskById(bestSem.taskId) : undefined;
        if (bestSpec) {
          localResult = buildIntentFromCatalog(bestSpec, extracted, bestSem.similarity);
        } else {
          const bestFuzzy = findBestCatalogMatches(norm, { hasDuration, isImperativeStart, limit: 2 });
          if (bestFuzzy[0] && bestFuzzy[0].score >= 0.48 && bestFuzzy[0].matchedContentTokens >= 1) {
            localResult = buildIntentFromCatalog(bestFuzzy[0].item, extracted, Math.max(0.80, bestFuzzy[0].score));
          }
        }
      }
    }

    // Ensure speechFeedback is concise (< 6 words) when generated dynamically
    const words = (localResult.speechFeedback || '').trim().split(/\s+/);
    if (words.length > 6) {
      localResult.speechFeedback = words.slice(0, 6).join(' ').replace(/[,.!?;:]*$/, '.');
    }

    return NextResponse.json(VoiceIntentPayloadSchema.parse(localResult));
  } catch (error: any) {
    console.error('Voice Intent API Error:', error);
    return NextResponse.json({ error: error.message || 'Internal voice parser error' }, { status: 500 });
  }
}
