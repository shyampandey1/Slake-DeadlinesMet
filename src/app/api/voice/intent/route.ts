import { NextResponse } from 'next/server';
import { VoiceIntentPayloadSchema, VoiceIntentPayload, VoiceRoute } from '@/types/voice';
import { callTypeSafeSystemOne, TypeSafeQuestion, extractJevText } from '@/lib/jevClient';
import {
  sanitizeSpeechTranscript,
  normalizeVoiceSpeech,
  extractVoiceDuration,
  matchLocalVoiceCommand,
  scoreTaskMatch,
  extractTaskQueryFromSpeech,
  buildUserTaskTimerIntent,
} from '@/config/voiceCommandDictionary';
import {
  DailyLifeTaskSpec,
  findCatalogTaskById,
  findBestCatalogMatches,
  matchDailyLifeCatalogFuzzy,
  searchDailyLifeCatalog,
  buildCatalogIntentPayload,
} from '@/config/dailyLifeCatalog';

function parseVoiceCommand(
  transcript: string,
  existingTasks: Array<{ name: string; duration?: number; category?: string }> = []
): VoiceIntentPayload {
  const localMatch = matchLocalVoiceCommand(transcript, { matchPrefixSuffix: true });
  if (localMatch) return localMatch;

  const norm = normalizeVoiceSpeech(transcript);
  const extracted = extractVoiceDuration(norm);
  const hasDuration = extracted.durationSeconds !== undefined || extracted.durationMinutes !== undefined;
  const isImperativeStart = /^(?:drink|make|do|start|begin|take|perform|set|have|get|let'?s)\b/i.test(norm);

  let bestUserTask: { name: string; duration?: number; category?: string } | null = null;
  let bestUserScore = 0;
  let runnerUpUserScore = 0;
  for (const t of existingTasks || []) {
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
    return buildCatalogIntentPayload(catalogFuzzy.item, extracted, {
      confidence: Math.max(0.84, Math.min(0.94, catalogFuzzy.score)),
      formatSpeechWithUnits: true,
    });
  }
  if (userQualified && bestUserTask) {
    return buildUserTaskTimerIntent(bestUserTask, extracted, Math.max(0.84, Math.min(0.94, bestUserScore)));
  }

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
    const transcript = sanitizeSpeechTranscript((body?.transcript || '').trim());
    if (!transcript) {
      return NextResponse.json({ error: 'Transcript is required' }, { status: 400 });
    }

    const matchedDomain = body?.matchedDomain as string | undefined;
    const currentRoute = body?.currentRoute || '/';
    const existingTasks = (body?.existingTasks || []) as Array<{ name: string; duration?: number; category?: string }>;
    const semanticCandidates = (body?.semanticCandidates || []) as Array<{
      taskId: string;
      taskTitle: string;
      category: string;
      domainGroup: string;
      similarity: number;
    }>;

    const norm = normalizeVoiceSpeech(transcript);
    const extracted = extractVoiceDuration(norm);
    const hasDuration = extracted.durationSeconds !== undefined || extracted.durationMinutes !== undefined;
    const isImperativeStart = /^(?:drink|make|do|start|begin|take|perform|set|have|get|let'?s)\b/i.test(norm);

    let localResult = parseVoiceCommand(transcript, existingTasks);

    if ((localResult.confidence ?? 0) < 0.90) {
      try {
        const candidateSpecs = new Map<string, DailyLifeTaskSpec>();
        const addSpec = (spec?: DailyLifeTaskSpec) => {
          if (spec && !candidateSpecs.has(spec.taskId)) candidateSpecs.set(spec.taskId, spec);
        };
        semanticCandidates.forEach((sc) => addSpec(findCatalogTaskById(sc.taskId)));
        findBestCatalogMatches(norm, { hasDuration, isImperativeStart, limit: 10 }).forEach((f) => addSpec(f.item));
        searchDailyLifeCatalog(extractTaskQueryFromSpeech(norm) || norm, { limit: 6 }).forEach(addSpec);

        const taskCriteria: Record<string, string> = {};
        for (const spec of Array.from(candidateSpecs.values()).slice(0, 14)) {
          taskCriteria[spec.taskId] = `${spec.taskTitle} [${spec.domainGroup}, ${spec.durationMinutes}m] — phrases: ${spec.utterances.slice(0, 3).join(', ')}`;
        }

        const userTaskCriteriaList: Array<{ key: string; task: { name: string; duration?: number; category?: string } }> = [];
        existingTasks
          .map((t, idx) => ({ t, idx, s: scoreTaskMatch(norm, t.name || '') }))
          .sort((a, b) => b.s - a.s)
          .slice(0, 4)
          .forEach(({ t, idx }) => {
            if (!t?.name) return;
            const key = `USER_TASK:${idx}`;
            userTaskCriteriaList.push({ key, task: t });
            taskCriteria[key] = `Routine task: ${t.name} (${t.category || 'Productivity'}, ${t.duration || 15}m)`;
          });
        taskCriteria['NO_MATCH'] = 'Transcript is unrelated to any listed task/control or is unintelligible speech-to-text noise.';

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

        const jevResponse = await callTypeSafeSystemOne({
          state: {
            transcript,
            normalizedTranscript: norm,
            matchedDomain: matchedDomain || 'GENERAL',
            currentRoute,
            activeTimer: body?.activeTimerState,
            embeddingGemmaTopCandidates: semanticCandidates.slice(0, 5),
          },
          questions,
        });

        const chosenTaskKey = extractJevText(jevResponse.answers?.catalogTaskSelection, '').trim();
        const chosenRoute = extractJevText(jevResponse.answers?.targetRouteSlot, '').trim() as VoiceRoute | 'NONE';

        if (chosenTaskKey && chosenTaskKey !== 'NO_MATCH') {
          const catalogSpec = findCatalogTaskById(chosenTaskKey);
          if (catalogSpec) {
            localResult = buildCatalogIntentPayload(catalogSpec, extracted, { confidence: 0.91 });
          } else if (chosenTaskKey.startsWith('USER_TASK:')) {
            const matchedUser = userTaskCriteriaList.find((u) => u.key === chosenTaskKey)?.task;
            if (matchedUser) localResult = buildUserTaskTimerIntent(matchedUser, extracted, 0.90);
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
      } catch (jevErr) {
        console.warn('[JEV Voice Intent] Upstream JEV TypeSafe fallback:', jevErr);
        if ((localResult.confidence ?? 0) < 0.80) {
          const bestSem = semanticCandidates[0];
          const bestSpec = bestSem && bestSem.similarity >= 0.52 ? findCatalogTaskById(bestSem.taskId) : undefined;
          if (bestSpec) {
            localResult = buildCatalogIntentPayload(bestSpec, extracted, { confidence: bestSem.similarity });
          } else {
            const bestFuzzy = findBestCatalogMatches(norm, { hasDuration, isImperativeStart, limit: 2 });
            if (bestFuzzy[0] && bestFuzzy[0].score >= 0.48 && bestFuzzy[0].matchedContentTokens >= 1) {
              localResult = buildCatalogIntentPayload(bestFuzzy[0].item, extracted, {
                confidence: Math.max(0.80, bestFuzzy[0].score),
              });
            }
          }
        }
      }
    }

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
