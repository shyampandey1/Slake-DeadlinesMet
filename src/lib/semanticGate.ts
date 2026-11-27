"use client";

import {
  embedText,
  cosineSimilarity,
  batchCosineSimilarity,
  computeDeterministicSemanticVector,
  EmbeddingVector,
  clientEmbedder,
} from './clientEmbedder';
import { JEV_VOICE_DATASET, VoiceIntentPayload, VoiceCategory } from '@/types/voice';
import { LifestyleCategory } from '@/types';
import {
  sanitizeSpeechTranscript,
  normalizeVoiceSpeech,
  extractVoiceDuration,
  toTitleCaseLocal,
  computeLevenshteinDistance,
  computeDiceCoefficient,
  extractTaskQueryFromSpeech,
  computeTokenSimilarity,
  computeFuzzyTokenAlignment,
  TASK_STOP_WORDS,
} from '@/config/voiceCommandDictionary';

export type SemanticDomain =
  | 'TIMER'
  | 'NAVIGATION'
  | 'ROUTINE'
  | 'COOP'
  | 'SENSORS'
  | 'REWARDS'
  | 'ANALYTICS'
  | 'OUT_OF_DOMAIN';

export const DOMAIN_ANCHOR_PHRASES: Record<Exclude<SemanticDomain, 'OUT_OF_DOMAIN'>, string[]> = {
  TIMER: [
    'start timer',
    'pause the clock',
    'resume',
    'stop timer',
    'finish task',
    'add 5 minutes',
    'set interval 10 minutes',
    'cancel timer',
    'skip task',
    'start pomodoro',
    'pomodoro sprint',
    'start 50 10 sprint',
    '50 minute flow block',
    'take a 5 minute break',
    'take a 15 minute break',
    'double the time',
    'double timer',
    'add 2 minutes',
    'add 15 minutes',
    'add 30 minutes',
  ],
  NAVIGATION: [
    'go home',
    'open routine',
    'show reformers league',
    'open rewards',
    'show task log book',
    'open settings',
    'go back',
    'open presets',
    'enter fullscreen',
    'exit fullscreen',
    'zen mode',
    'toggle zen mode',
    'distraction free mode',
  ],
  ROUTINE: [
    'start meditation',
    'oxygenation deep breathing',
    'start visualization',
    'start workout',
    'start reading',
    'start scribing',
    'deep work sprint',
    'drink a glass of water',
    'drink water timer',
    'hydrate with water',
    'eye strain exercise',
    'rest my eyes',
    'clean workspace',
    'log water',
    'bed made',
    'switch to morning primer',
    'switch to evening restorer',
    'day off',
    'start coding session',
    'debug code 45 minutes',
    'start research block',
    'literature review',
    'start exam prep',
    'study for test',
    'brainstorming session',
    'posture check',
    'standing desk mode',
    'power nap 20 minutes',
    'neck and shoulder stretch',
    '5 minute desk stretch',
    'evening walk 20 minutes',
    'logged healthy meal',
    'tune my routine',
    'open routine tuner',
    'export my routine',
    'download dm file',
    'import routine file',
    'load dm file',
    'share my routine',
    'publish routine to reformers',
    'switch to smart weave',
    'wake up stretch',
    'brush teeth',
    'morning skincare',
    'took vitamins',
    'make coffee',
    'make chai',
    'cook breakfast',
    'cook lunch',
    'cook dinner',
    'wash dishes',
    'do laundry',
    'take out trash',
    'water plants',
    'feed my pet',
    'pay bills',
    'order groceries',
    'commute to office',
    'start yoga',
    'nsdr yoga nidra',
    'call mom',
    'practice guitar',
    'digital sunset',
    'bedtime prep',
  ],
  COOP: [
    'invite co reformer',
    'start partner session',
    'coach start group sprint',
    'coach pause group timer',
    'join co op session',
    'find focus partner',
    'match me with a reformer',
    'smart partner match',
    'sync routine with partner',
    'clone partner routine',
    'mute co op alerts',
    'silence group',
  ],
  SENSORS: [
    'turn on eye tracking',
    'disable gaze control',
    'hands free mode',
    'turn on water sounds',
    'mute audio',
    'silent mode',
    'enable breathing chimes',
    'toggle haptics',
  ],
  REWARDS: [
    'check coin balance',
    'redeem payout',
    'pin certificate to profile',
    'show leaderboard',
    'download certificate',
    'view leaderboard',
  ],
  ANALYTICS: [
    'generate ai insights',
    'analyze my productivity',
    'evaluate routine',
    'check reformer readiness',
    'analyze my week',
    'check movers score',
    'show focus score',
    'view streak history',
    'read my insights summary',
    'how did i do this week',
    'weekly insights summary',
  ],
};

export const SEMANTIC_HUD_MIN_MATCH = 0.55;
export const SEMANTIC_GATE_THRESHOLD = 0.68;
export const SEMANTIC_INTENT_THRESHOLD = 0.68;

interface CachedAnchor {
  domain: Exclude<SemanticDomain, 'OUT_OF_DOMAIN'>;
  phrase: string;
  vector: EmbeddingVector;
  deterministicVector: EmbeddingVector;
}

interface IndexedIntentExemplar {
  taskId?: string;
  domainGroup?: string;
  phrase: string;
  normalizedPhrase: string;
  tokens: string[];
  intent: string;
  actionType?: string;
  taskName?: string;
  category?: VoiceCategory;
  durationMinutes?: number;
  targetRoute?: string;
  coinsAwarded?: number;
  hudMinMatch?: number;
  autoExecMinMatch?: number;
  sensorType?: 'eye_tracking' | 'water_sounds' | 'ambient_noise' | 'breathing_chimes' | 'haptics';
  sensorState?: 'on' | 'off' | 'toggle' | 'calibrate';
  speechFeedback: string;
  domain: Exclude<SemanticDomain, 'OUT_OF_DOMAIN'>;
  vector: EmbeddingVector;
  deterministicVector: EmbeddingVector;
}

let cachedAnchors: CachedAnchor[] | null = null;
let isEnrichingAnchors = false;

let cachedIntentExemplars: IndexedIntentExemplar[] | null = null;
let isEnrichingExemplars = false;

function mapIntentToDomain(intent: string): Exclude<SemanticDomain, 'OUT_OF_DOMAIN'> {
  switch (intent) {
    case 'NAVIGATE':
    case 'SYSTEM_CONTROL':
    case 'MODAL_DISMISS':
      return 'NAVIGATION';
    case 'TIMER_START':
    case 'TIMER_PAUSE':
    case 'TIMER_RESUME':
    case 'TIMER_STOP':
    case 'TIMER_RESTART':
    case 'TIMER_EXTEND':
    case 'TIMER_REDUCE':
    case 'TIMER_MULTIPLY':
    case 'TIMER_SET_INTERVAL':
    case 'TIMER_SKIP':
      return 'TIMER';
    case 'COOP_ACTION':
      return 'COOP';
    case 'SENSOR_TOGGLE':
    case 'SENSOR_ENVIRONMENT_TOGGLE':
      return 'SENSORS';
    case 'REWARDS_ACTION':
    case 'REDEEM_TRIGGER':
      return 'REWARDS';
    case 'ANALYTICS_ACTION':
      return 'ANALYTICS';
    default:
      return 'ROUTINE';
  }
}

/**
 * Computes token Jaccard + stem + fuzzy alignment score in [0, 1] to reinforce EmbeddingGemma cosine similarity.
 */
function computeLexicalOverlap(queryTokens: string[], targetTokens: string[]): number {
  return computeFuzzyTokenAlignment(queryTokens, targetTokens);
}

let cachedAnchorDetFlat: Float32Array | null = null;
let cachedExemplarDetFlat: Float32Array | null = null;

function getAnchorDetMatrix(anchors: CachedAnchor[]): Float32Array {
  if (cachedAnchorDetFlat && cachedAnchorDetFlat.length === anchors.length * 128) {
    return cachedAnchorDetFlat;
  }
  const flat = new Float32Array(anchors.length * 128);
  for (let i = 0; i < anchors.length; i++) {
    flat.set(anchors[i].deterministicVector, i * 128);
  }
  cachedAnchorDetFlat = flat;
  return flat;
}

function getExemplarDetMatrix(exemplars: IndexedIntentExemplar[]): Float32Array {
  if (cachedExemplarDetFlat && cachedExemplarDetFlat.length === exemplars.length * 128) {
    return cachedExemplarDetFlat;
  }
  const flat = new Float32Array(exemplars.length * 128);
  for (let i = 0; i < exemplars.length; i++) {
    flat.set(exemplars[i].deterministicVector, i * 128);
  }
  cachedExemplarDetFlat = flat;
  return flat;
}

/**
 * Synchronously builds deterministic concept vector anchors for instant zero-latency initialization (<1ms).
 */
export function getDeterministicAnchors(): CachedAnchor[] {
  if (cachedAnchors) return cachedAnchors;
  const entries: CachedAnchor[] = [];
  const domains = Object.keys(DOMAIN_ANCHOR_PHRASES) as Array<Exclude<SemanticDomain, 'OUT_OF_DOMAIN'>>;

  for (const domain of domains) {
    const phrases = DOMAIN_ANCHOR_PHRASES[domain];
    for (const phrase of phrases) {
      const deterministicVector = computeDeterministicSemanticVector(phrase);
      entries.push({
        domain,
        phrase,
        vector: deterministicVector, // Pre-seeded with deterministic vector until neural enrichment
        deterministicVector,
      });
    }
  }

  cachedAnchors = entries;
  return entries;
}

/**
 * Background enrichment: upgrades anchors with neural embeddings non-blockingly once the model is warm.
 */
async function enrichAnchorsWithNeuralEmbeddings(): Promise<void> {
  if (isEnrichingAnchors || !clientEmbedder.isModelReady() || !cachedAnchors) return;
  isEnrichingAnchors = true;

  try {
    const batchSize = 6;
    for (let i = 0; i < cachedAnchors.length; i += batchSize) {
      const chunk = cachedAnchors.slice(i, i + batchSize);
      await Promise.all(
        chunk.map(async (anchor) => {
          try {
            const neuralVec = await embedText(anchor.phrase);
            if (neuralVec && neuralVec.length > 0) {
              anchor.vector = neuralVec;
            }
          } catch {}
        })
      );
      // Yield to main thread between batches to guarantee silky 60fps UI
      await new Promise((resolve) => setTimeout(resolve, 15));
    }
  } finally {
    isEnrichingAnchors = false;
  }
}

/**
 * Pre-computes and caches vector embeddings for all 7 core application domains.
 * Returns instantly with deterministic vectors, enriching in background when model is warm.
 */
export async function ensureDomainAnchorsInitialized(): Promise<CachedAnchor[]> {
  const anchors = getDeterministicAnchors();
  if (clientEmbedder.isModelReady() && !isEnrichingAnchors) {
    enrichAnchorsWithNeuralEmbeddings().catch(() => {});
  }
  return anchors;
}

/**
 * Synchronously builds deterministic concept vector intent exemplars for instant zero-latency initialization (<1ms).
 */
export function getDeterministicIntentExemplars(): IndexedIntentExemplar[] {
  if (cachedIntentExemplars) return cachedIntentExemplars;
  const exemplars: IndexedIntentExemplar[] = [];

  for (const record of JEV_VOICE_DATASET) {
    const domain = mapIntentToDomain(record.intent);
    const defaultTaskName =
      record.taskName ||
      (record.intent === 'TASK_CREATE' || record.intent === 'TASK_LOG_QUICK'
        ? toTitleCaseLocal(
            (record.utterances[0] || '')
              .replace(/^(?:start|begin|do|run)\s+/i, '')
              .replace(/\s+(?:timer|session|break|exercise|sprint|block|review)$/i, '')
              .trim()
          )
        : undefined);

    for (const utterance of record.utterances) {
      const normalizedPhrase = normalizeVoiceSpeech(utterance);
      const tokens = normalizedPhrase.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
      const deterministicVector = computeDeterministicSemanticVector(normalizedPhrase);

      exemplars.push({
        taskId: record.taskId,
        domainGroup: record.domainGroup,
        phrase: utterance,
        normalizedPhrase,
        tokens,
        intent: record.intent,
        actionType: record.actionType,
        taskName: defaultTaskName,
        category: record.category as VoiceCategory | undefined,
        durationMinutes: record.durationMinutes,
        targetRoute: record.targetRoute,
        coinsAwarded: record.coinsAwarded,
        hudMinMatch: record.hudMinMatch,
        autoExecMinMatch: record.autoExecMinMatch,
        sensorType: record.sensorType,
        sensorState: record.sensorState,
        speechFeedback: record.speechFeedback,
        domain,
        vector: deterministicVector, // Pre-seeded with deterministic vector until neural enrichment
        deterministicVector,
      });
    }
  }

  cachedIntentExemplars = exemplars;
  return exemplars;
}

/**
 * Background enrichment: upgrades intent exemplars with neural embeddings non-blockingly once the model is warm.
 */
async function enrichExemplarsWithNeuralEmbeddings(): Promise<void> {
  if (isEnrichingExemplars || !clientEmbedder.isModelReady() || !cachedIntentExemplars) return;
  isEnrichingExemplars = true;

  try {
    const phraseVecCache = new Map<string, EmbeddingVector>();
    const batchSize = 14;
    for (let i = 0; i < cachedIntentExemplars.length; i += batchSize) {
      const chunk = cachedIntentExemplars.slice(i, i + batchSize);
      await Promise.all(
        chunk.map(async (ex) => {
          try {
            const cachedVec = phraseVecCache.get(ex.normalizedPhrase);
            if (cachedVec) {
              ex.vector = cachedVec;
              return;
            }
            const neuralVec = await embedText(ex.normalizedPhrase);
            if (neuralVec && neuralVec.length > 0) {
              phraseVecCache.set(ex.normalizedPhrase, neuralVec);
              ex.vector = neuralVec;
            }
          } catch {}
        })
      );
      // Yield to main thread between batches to guarantee silky 60fps UI
      await new Promise((resolve) => setTimeout(resolve, 16));
    }
  } finally {
    isEnrichingExemplars = false;
  }
}

/**
 * Pre-computes and caches EmbeddingGemma vector embeddings across the full JEV_VOICE_DATASET.
 * Returns instantly with deterministic vectors, enriching in background when model is warm.
 */
export async function ensureIntentEmbeddingsInitialized(): Promise<IndexedIntentExemplar[]> {
  const exemplars = getDeterministicIntentExemplars();
  if (clientEmbedder.isModelReady() && !isEnrichingExemplars) {
    enrichExemplarsWithNeuralEmbeddings().catch(() => {});
  }
  return exemplars;
}

export interface SemanticGateResult {
  passed: boolean;
  domain: SemanticDomain;
  maxSimilarity: number;
  matchedAnchorPhrase: string | null;
  resolvedIntent?: VoiceIntentPayload | null;
  backend?: string;
}

export interface SemanticSearchMatch {
  taskId?: string;
  domainGroup?: string;
  label: string;
  phrase: string;
  similarity: number;
  hudMinMatch?: number;
  autoExecMinMatch?: number;
  domain: SemanticDomain;
  intent: VoiceIntentPayload;
}

/**
 * Evaluates an incoming voice transcript against the 7 in-domain anchor clusters
 * AND the EmbeddingGemma Intent Exemplar Index.
 */
export async function evaluateSemanticGate(
  transcript: string,
  userTasks: Array<{ name: string; duration?: number; category?: string }> = []
): Promise<SemanticGateResult> {
  const sanitized = sanitizeSpeechTranscript(transcript);
  const clean = normalizeVoiceSpeech(sanitized);
  if (!clean) {
    return {
      passed: false,
      domain: 'OUT_OF_DOMAIN',
      maxSimilarity: 0,
      matchedAnchorPhrase: null,
      resolvedIntent: null,
      backend: clientEmbedder.getBackend(),
    };
  }

  const isNeuralReady = clientEmbedder.isModelReady();
  const [anchors, exemplars, queryVector] = await Promise.all([
    ensureDomainAnchorsInitialized(),
    ensureIntentEmbeddingsInitialized(),
    isNeuralReady ? embedText(clean) : Promise.resolve([]),
  ]);
  const queryDetVector = computeDeterministicSemanticVector(clean);
  const queryTokens = clean.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);

  let maxSimilarity = -1;
  let bestDomain: Exclude<SemanticDomain, 'OUT_OF_DOMAIN'> = 'TIMER';
  let bestPhrase: string | null = null;

  const anchorDetScores = batchCosineSimilarity(
    queryDetVector,
    getAnchorDetMatrix(anchors),
    128
  );

  for (let i = 0; i < anchors.length; i++) {
    const anchor = anchors[i];
    let sim = 0;
    if (queryVector.length > 0 && queryVector.length === anchor.vector.length) {
      sim = cosineSimilarity(queryVector, anchor.vector);
    }
    const detSim = anchorDetScores[i] ?? cosineSimilarity(queryDetVector, anchor.deterministicVector);
    const effectiveSim = Math.max(sim, detSim);

    if (effectiveSim > maxSimilarity) {
      maxSimilarity = effectiveSim;
      bestDomain = anchor.domain;
      bestPhrase = anchor.phrase;
    }
  }

  // Also evaluate against the fine-grained EmbeddingGemma Intent Exemplar Index
  let bestExemplar: IndexedIntentExemplar | null = null;
  let bestExemplarScore = -1;
  const extracted = extractVoiceDuration(clean);
  const hasExplicitDuration =
    extracted.durationSeconds !== undefined || extracted.durationMinutes !== undefined;
  const isImperativeStart = /^(?:drink|make|do|start|begin|take|perform|set|have|get|let'?s)\b/i.test(clean);

  const exemplarDetScores = batchCosineSimilarity(
    queryDetVector,
    getExemplarDetMatrix(exemplars),
    128
  );

  for (let i = 0; i < exemplars.length; i++) {
    const ex = exemplars[i];
    let neuralSim = 0;
    if (queryVector.length > 0 && queryVector.length === ex.vector.length) {
      neuralSim = cosineSimilarity(queryVector, ex.vector);
    }
    const detSim = exemplarDetScores[i] ?? cosineSimilarity(queryDetVector, ex.deterministicVector);
    const lexSim = computeLexicalOverlap(queryTokens, ex.tokens);

    // Prevent quick-log past-tense habits from hijacking imperative start commands unless closely matched
    if (
      ex.intent === 'TASK_LOG_QUICK' &&
      (hasExplicitDuration || (isImperativeStart && clean !== ex.normalizedPhrase && lexSim < 0.75))
    ) {
      continue;
    }

    // Hybrid EmbeddingGemma score combining neural cosine similarity, deterministic concept projection, and lexical overlap
    const combinedScore = Math.max(
      neuralSim * 0.72 + lexSim * 0.28,
      detSim * 0.70 + lexSim * 0.30,
      neuralSim,
      detSim * 0.92
    );

    if (combinedScore > bestExemplarScore) {
      bestExemplarScore = combinedScore;
      bestExemplar = ex;
    }
  }

  if (bestExemplar && bestExemplarScore > maxSimilarity) {
    maxSimilarity = bestExemplarScore;
    bestDomain = bestExemplar.domain;
    bestPhrase = bestExemplar.phrase;
  }

  let resolvedIntent: VoiceIntentPayload | null = null;
  const autoExecThreshold = bestExemplar?.autoExecMinMatch ?? SEMANTIC_INTENT_THRESHOLD;
  if (bestExemplar && bestExemplarScore >= autoExecThreshold) {
    const finalMinutes =
      extracted.durationMinutes !== undefined ? extracted.durationMinutes : bestExemplar.durationMinutes;
    const finalSeconds =
      extracted.durationSeconds !== undefined
        ? extracted.durationSeconds
        : finalMinutes !== undefined
        ? Math.round(finalMinutes * 60)
        : undefined;

    let speechFeedback = bestExemplar.speechFeedback;
    if (
      hasExplicitDuration &&
      bestExemplar.taskName &&
      (bestExemplar.intent === 'TASK_CREATE' || bestExemplar.intent === 'TIMER_START')
    ) {
      const durLabel =
        finalSeconds && finalSeconds < 60
          ? `${finalSeconds} seconds`
          : finalMinutes === 1
          ? '1 minute'
          : `${finalMinutes} minutes`;
      speechFeedback = `Starting ${durLabel} ${bestExemplar.taskName}.`;
    }

    resolvedIntent = {
      taskId: bestExemplar.taskId,
      domainGroup: bestExemplar.domainGroup,
      action: bestExemplar.intent as any,
      actionType: bestExemplar.actionType,
      targetRoute: bestExemplar.targetRoute as any,
      taskName: bestExemplar.taskName,
      category: bestExemplar.category,
      durationMinutes: finalMinutes,
      durationSeconds: finalSeconds,
      coinsAwarded: bestExemplar.coinsAwarded,
      earnedCoins: bestExemplar.coinsAwarded,
      extendMinutes: bestExemplar.actionType === 'EXTEND' ? finalMinutes : undefined,
      intervalMinutes: bestExemplar.actionType === 'SET_INTERVAL' ? finalMinutes : undefined,
      sensorType: bestExemplar.sensorType,
      sensorState: bestExemplar.sensorState,
      speechFeedback,
      confidence: Number(Math.min(0.99, Math.max(autoExecThreshold, bestExemplarScore)).toFixed(2)),
    };
  }

  // Also evaluate against user's personalized routine tasks via EmbeddingGemma
  if (userTasks && userTasks.length > 0) {
    const taskMatches = await searchCommandsAndTasksWithEmbeddingGemma(clean, userTasks, 2, 0.50);
    if (taskMatches.length > 0 && taskMatches[0].similarity >= 0.52) {
      const top = taskMatches[0];
      const secondSim = taskMatches[1]?.similarity || 0;
      if (top.similarity >= 0.65 || (top.similarity - secondSim) >= 0.10) {
        if (top.similarity > maxSimilarity || !resolvedIntent) {
          maxSimilarity = top.similarity;
          bestDomain = 'TIMER';
          bestPhrase = top.phrase;
          resolvedIntent = top.intent;
        }
      }
    }
  }

  if (maxSimilarity < SEMANTIC_GATE_THRESHOLD) {
    return {
      passed: false,
      domain: 'OUT_OF_DOMAIN',
      maxSimilarity,
      matchedAnchorPhrase: bestPhrase,
      resolvedIntent: null,
      backend: clientEmbedder.getBackend(),
    };
  }

  return {
    passed: true,
    domain: bestDomain,
    maxSimilarity,
    matchedAnchorPhrase: bestPhrase,
    resolvedIntent,
    backend: clientEmbedder.getBackend(),
  };
}

/**
 * Uses EmbeddingGemma (google/embeddinggemma-300m) to perform natural language semantic search
 * across both canonical voice intents AND the user's personalized routine tasks.
 */
export async function searchCommandsAndTasksWithEmbeddingGemma(
  rawQuery: string,
  userTasks: Array<{ name: string; duration?: number; category?: string }> = [],
  topK: number = 5,
  minSimilarity: number = SEMANTIC_HUD_MIN_MATCH
): Promise<SemanticSearchMatch[]> {
  const sanitized = sanitizeSpeechTranscript(rawQuery);
  const clean = normalizeVoiceSpeech(sanitized);
  if (!clean) return [];

  const isNeuralReady = clientEmbedder.isModelReady();
  const [exemplars, queryVector] = await Promise.all([
    ensureIntentEmbeddingsInitialized(),
    isNeuralReady ? embedText(clean) : Promise.resolve([]),
  ]);
  const queryDetVector = computeDeterministicSemanticVector(clean);
  const queryTokens = clean.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
  const extracted = extractVoiceDuration(clean);

  const resultsByKey = new Map<string, SemanticSearchMatch>();

  // 1. Score canonical intents (batch-scored via Rust/WASM flat Float32Array when available)
  const exemplarDetScores = batchCosineSimilarity(
    queryDetVector,
    getExemplarDetMatrix(exemplars),
    128
  );

  for (let i = 0; i < exemplars.length; i++) {
    const ex = exemplars[i];
    let neuralSim = 0;
    if (queryVector.length > 0 && queryVector.length === ex.vector.length) {
      neuralSim = cosineSimilarity(queryVector, ex.vector);
    }
    const detSim = exemplarDetScores[i] ?? cosineSimilarity(queryDetVector, ex.deterministicVector);
    const lexSim = computeLexicalOverlap(queryTokens, ex.tokens);
    const similarity = Math.max(
      neuralSim * 0.72 + lexSim * 0.28,
      detSim * 0.70 + lexSim * 0.30,
      neuralSim
    );

    const durationMinutes =
      extracted.durationMinutes !== undefined ? extracted.durationMinutes : ex.durationMinutes;
    const durationSeconds =
      extracted.durationSeconds !== undefined
        ? extracted.durationSeconds
        : durationMinutes !== undefined
        ? Math.round(durationMinutes * 60)
        : undefined;

    const key = ex.taskId
      ? `${ex.taskId}:${ex.actionType || ex.intent}`
      : `${ex.intent}:${ex.taskName || ex.targetRoute || ex.actionType || ex.phrase}`;
    const existing = resultsByKey.get(key);
    const hudFloor = Math.max(minSimilarity, ex.hudMinMatch ?? minSimilarity);
    if (similarity >= hudFloor && (!existing || similarity > existing.similarity)) {
      const label = ex.taskName
        ? `${ex.taskName}${durationMinutes ? ` (${durationMinutes}m)` : ''}`
        : toTitleCaseLocal(ex.phrase);

      resultsByKey.set(key, {
        taskId: ex.taskId,
        domainGroup: ex.domainGroup,
        label,
        phrase: ex.phrase,
        similarity,
        hudMinMatch: ex.hudMinMatch,
        autoExecMinMatch: ex.autoExecMinMatch,
        domain: ex.domain,
        intent: {
          taskId: ex.taskId,
          domainGroup: ex.domainGroup,
          action: ex.intent as any,
          actionType: ex.actionType,
          targetRoute: ex.targetRoute as any,
          taskName: ex.taskName,
          category: ex.category,
          durationMinutes,
          durationSeconds,
          coinsAwarded: ex.coinsAwarded,
          earnedCoins: ex.coinsAwarded,
          extendMinutes: ex.actionType === 'EXTEND' ? durationMinutes : undefined,
          intervalMinutes: ex.actionType === 'SET_INTERVAL' ? durationMinutes : undefined,
          sensorType: ex.sensorType,
          sensorState: ex.sensorState,
          speechFeedback: ex.speechFeedback,
          confidence: Number(Math.min(0.99, Math.max(0.68, similarity)).toFixed(2)),
        },
      });
    }
  }

  // 2. Score user's personalized routine tasks via EmbeddingGemma + Fuzzy/Phonetic alignment
  const cleanCoreTaskQuery = extractTaskQueryFromSpeech(clean);
  const coreQueryVector =
    cleanCoreTaskQuery && cleanCoreTaskQuery !== clean && isNeuralReady
      ? await embedText(cleanCoreTaskQuery)
      : queryVector;
  const coreQueryDetVector =
    cleanCoreTaskQuery && cleanCoreTaskQuery !== clean
      ? computeDeterministicSemanticVector(cleanCoreTaskQuery)
      : queryDetVector;
  const coreQueryTokens = (cleanCoreTaskQuery || clean)
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  const seenTaskNames = new Set<string>();
  for (const task of userTasks) {
    if (!task?.name) continue;
    const lowerName = task.name.toLowerCase().trim();
    if (seenTaskNames.has(lowerName)) continue;
    seenTaskNames.add(lowerName);

    const taskNorm = normalizeVoiceSpeech(task.name);
    const taskTokens = taskNorm.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);
    const [taskVec, taskDetVec] = await Promise.all([
      isNeuralReady ? embedText(taskNorm) : Promise.resolve([]),
      Promise.resolve(computeDeterministicSemanticVector(taskNorm)),
    ]);

    // Neural cosine similarity against both full query and extracted core query
    let neuralSim = 0;
    if (queryVector.length > 0 && queryVector.length === taskVec.length) {
      const fullNeural = cosineSimilarity(queryVector, taskVec);
      const coreNeural = cosineSimilarity(coreQueryVector, taskVec);
      neuralSim = Math.max(fullNeural, coreNeural);
    }
    const detSim = Math.max(
      cosineSimilarity(queryDetVector, taskDetVec),
      cosineSimilarity(coreQueryDetVector, taskDetVec)
    );

    // Fuzzy token alignment & Character n-gram Sørensen-Dice similarity
    const lexSim = Math.max(
      computeLexicalOverlap(queryTokens, taskTokens),
      computeLexicalOverlap(coreQueryTokens, taskTokens)
    );
    const diceSim = Math.max(
      computeDiceCoefficient(clean, taskNorm),
      computeDiceCoefficient(cleanCoreTaskQuery || clean, taskNorm)
    );
    const lexicalCombined = Math.max(
      lexSim * 0.65 + diceSim * 0.35,
      diceSim,
      lexSim
    );

    // Composite similarity score combining neural EmbeddingGemma and robust subword/token matching
    const similarity = Math.max(
      neuralSim * 0.40 + lexicalCombined * 0.60,
      detSim * 0.35 + lexicalCombined * 0.65,
      lexicalCombined * 0.88,
      neuralSim
    );

    const durMins =
      extracted.durationMinutes !== undefined ? extracted.durationMinutes : task.duration || 15;
    const durSecs =
      extracted.durationSeconds !== undefined ? extracted.durationSeconds : Math.round(durMins * 60);

    let mappedCat: any = task.category || 'Productivity';
    if (!task.category) {
      if (/water|hydrat/i.test(task.name)) mappedCat = 'Hydration';
      else if (/meditat|breath|oxygen/i.test(task.name)) mappedCat = 'Meditation';
      else if (/workout|warm-up|stretch|exercise|walk|gym/i.test(task.name)) mappedCat = 'Fitness';
      else if (/bed|hygiene|shower|clean|eye/i.test(task.name)) mappedCat = 'Hygiene';
      else if (/read|scrib|journal|sketch|design|write/i.test(task.name)) mappedCat = 'Creativity';
    }

    const key = `TASK_CREATE:${task.name.toLowerCase()}`;
    const existing = resultsByKey.get(key);
    if (!existing || similarity > existing.similarity) {
      if (similarity < minSimilarity) continue;
      const durLabel =
        durSecs < 60
          ? `${durSecs}s`
          : durMins === 1
          ? '1-minute'
          : `${durMins}-minute`;

      resultsByKey.set(key, {
        label: `${task.name} (${durMins}m)`,
        phrase: `start ${task.name.toLowerCase()}`,
        similarity,
        domain: 'TIMER',
        intent: {
          action: 'TIMER_START',
          actionType: 'START',
          taskName: task.name,
          category: mappedCat,
          durationMinutes: durMins,
          durationSeconds: durSecs,
          coinsAwarded: 50,
          earnedCoins: 50,
          speechFeedback: `Starting ${durLabel} ${task.name}.`,
          confidence: Number(Math.min(0.99, Math.max(0.85, similarity)).toFixed(2)),
        },
      });
    }
  }

  return Array.from(resultsByKey.values())
    .sort((a, b) => b.similarity - a.similarity)
    .slice(0, topK);
}

// -----------------------------------------------------------------------------
// Subsystem 1: Zero-Latency Task Auto-Categorization, De-Duplication & Anti-Spam
// -----------------------------------------------------------------------------

export const LIFESTYLE_PILLARS: LifestyleCategory[] = [
  'Productivity',
  'Hydration',
  'Fitness',
  'Meditation',
  'Hygiene',
  'Creativity',
];

export const LIFESTYLE_DEFAULT_DURATIONS: Record<LifestyleCategory, number> = {
  Productivity: 45,
  Hydration: 2,
  Fitness: 20,
  Meditation: 10,
  Hygiene: 5,
  Creativity: 15,
};

export const LIFESTYLE_CANONICAL_ANCHORS: Record<LifestyleCategory, string[]> = {
  Productivity: [
    'deep work focus sprint coding study work project tasks documentation research write report',
    'coding sprint backend api review emails slack messages sprint planning analytical tasks study session',
    'exam prep flashcards anki mock test leetcode online course lecture assignment homework',
    'budget expenses pay bills invoices grocery list book travel tickets appointments paperwork errands',
    'work shutdown daily planning standup client pitch outreach diy repair smart home devices commute',
  ],
  Hydration: [
    'drink water hydration h2o water bottle glass of water fluid intake drink full glass electrolytes',
    'hydration check refill water bottle drink warm lemon water coconut water buttermilk nimbu pani',
    'make coffee brew espresso cold coffee coffee break make chai masala tea herbal green tea matcha smoothie protein shake',
  ],
  Fitness: [
    'workout exercise gym strength training lifting weights bodyweight hiit circuit pushups squats pullups plank',
    'morning stretch wake up stretch warm up joint mobility desk stretch neck shoulder cool down foam rolling',
    'morning walk evening walk post meal walk brisk walk jogging running treadmill cycling yoga surya namaskar posture sunlight weigh in',
  ],
  Meditation: [
    'meditation breathing mindfulness oxygenation pranayama calm zen silence breathing exercise',
    'box breathing 4-4-4 diaphragmatic breathing quick mental reset clear head decompress',
    'short break long recharge break power nap nsdr yoga nidra prayer gratitude reflection digital sunset unplug bedtime wind down',
  ],
  Hygiene: [
    'make bed bed made brush teeth floss mouthwash face wash morning skincare sunscreen night skincare shower bath hair wash shave trim nails vitamins medicine',
    'breakfast lunch dinner snack fruit tiffin lunchbox boil simmer kitchen counter unpack groceries wash dishes unload dishwasher',
    'desk reset clean room sweep mop vacuum dust furniture laundry hang fold iron bedsheets bathroom trash declutter sanitize gadgets water plants feed pet clean cage pack bag car wash vehicle check eye exercise 20-20-20',
  ],
  Creativity: [
    'creative scribing sketch brainstorm journaling writing diary gratitude reflection mind mapping ideation',
    'read book wisdom reading fiction chapter content creation edit video thumbnail script podcast ui design figma digital art',
    'practice guitar piano music 3d printing solder hardware tinkering language duolingo gaming session bake cake prune repot garden play with pet podcast audiobook call family friends',
  ],
};

interface PillarAnchorVector {
  category: LifestyleCategory;
  vector: EmbeddingVector;
  deterministicVector: EmbeddingVector;
}

let cachedPillarVectors: PillarAnchorVector[] | null = null;
let isEnrichingPillars = false;

export function getDeterministicPillarVectors(): PillarAnchorVector[] {
  if (cachedPillarVectors) return cachedPillarVectors;
  const vectors: PillarAnchorVector[] = [];
  for (const category of LIFESTYLE_PILLARS) {
    const phrases = LIFESTYLE_CANONICAL_ANCHORS[category] || [];
    for (const phrase of phrases) {
      const detVec = computeDeterministicSemanticVector(phrase);
      vectors.push({ category, vector: detVec, deterministicVector: detVec });
    }
  }
  cachedPillarVectors = vectors;
  return vectors;
}

async function enrichPillarsWithNeuralEmbeddings(): Promise<void> {
  if (isEnrichingPillars || !clientEmbedder.isModelReady() || !cachedPillarVectors) return;
  isEnrichingPillars = true;
  try {
    for (const pillar of cachedPillarVectors) {
      const phrases = LIFESTYLE_CANONICAL_ANCHORS[pillar.category] || [];
      const phrase = phrases[0] || '';
      if (phrase) {
        try {
          const vec = await embedText(phrase);
          if (vec && vec.length > 0) {
            pillar.vector = vec;
          }
        } catch {}
      }
    }
  } finally {
    isEnrichingPillars = false;
  }
}

async function getPillarAnchorVectors(): Promise<PillarAnchorVector[]> {
  const vectors = getDeterministicPillarVectors();
  if (clientEmbedder.isModelReady() && !isEnrichingPillars) {
    enrichPillarsWithNeuralEmbeddings().catch(() => {});
  }
  return vectors;
}

/**
 * Warm up all semantic gate indices and proactively preload neural weights in the background.
 */
export function warmupSemanticGate(): void {
  getDeterministicAnchors();
  getDeterministicIntentExemplars();
  getDeterministicPillarVectors();

  if (typeof window !== 'undefined') {
    clientEmbedder.preload('low').then(() => {
      enrichAnchorsWithNeuralEmbeddings().catch(() => {});
      enrichExemplarsWithNeuralEmbeddings().catch(() => {});
      enrichPillarsWithNeuralEmbeddings().catch(() => {});
    }).catch(() => {});
  }
}

export interface TaskClassificationResult {
  suggestedCategory: LifestyleCategory;
  suggestedDuration: number;
  categoryScores: Record<LifestyleCategory, number>;
  maxCategorySimilarity: number;
  isVerifiedForCoins: boolean;
  duplicateWarning: {
    existingTaskName: string;
    existingTaskId?: string;
    existingDuration?: number;
    similarity: number;
  } | null;
}

/**
 * Live keystroke classification & de-duplication of user task titles using WebGPU embeddings
 */
export async function classifyTaskTitleWithEmbeddings(
  title: string,
  existingRoutineTasks: { name: string; duration?: number; id?: string }[] = []
): Promise<TaskClassificationResult> {
  const cleanTitle = title.trim();
  if (!cleanTitle) {
    return {
      suggestedCategory: 'Productivity',
      suggestedDuration: 45,
      categoryScores: {
        Productivity: 0,
        Hydration: 0,
        Fitness: 0,
        Meditation: 0,
        Hygiene: 0,
        Creativity: 0,
      },
      maxCategorySimilarity: 0,
      isVerifiedForCoins: false,
      duplicateWarning: null,
    };
  }

  const isNeuralReady = clientEmbedder.isModelReady();
  const [titleVector, titleDetVector, pillarVectors] = await Promise.all([
    isNeuralReady ? embedText(cleanTitle, { allowFastFallback: true }) : Promise.resolve([]),
    Promise.resolve(computeDeterministicSemanticVector(cleanTitle)),
    getPillarAnchorVectors(),
  ]);

  // 1. Calculate similarity against 6 Lifestyle pillars
  const categoryScores: Record<LifestyleCategory, number> = {
    Productivity: 0,
    Hydration: 0,
    Fitness: 0,
    Meditation: 0,
    Hygiene: 0,
    Creativity: 0,
  };

  for (const pillar of pillarVectors) {
    let sim = 0;
    if (titleVector.length === pillar.vector.length && titleVector.length > 0) {
      sim = cosineSimilarity(titleVector, pillar.vector);
    } else {
      sim = cosineSimilarity(titleDetVector, pillar.deterministicVector);
    }
    if (sim > categoryScores[pillar.category]) {
      categoryScores[pillar.category] = sim;
    }
  }

  let bestCategory: LifestyleCategory = 'Productivity';
  let maxScore = -1;
  for (const cat of LIFESTYLE_PILLARS) {
    const score = categoryScores[cat];
    if (score > maxScore) {
      maxScore = score;
      bestCategory = cat;
    }
  }

  // 2. Anti-Spam / Gibberish Coin Shield: If max similarity < 0.45, mark unverified for coins
  const isVerifiedForCoins = maxScore >= 0.45;
  const suggestedDuration = LIFESTYLE_DEFAULT_DURATIONS[bestCategory] || 25;

  // 3. Semantic Routine De-Duplication: compare with existing tasks in routine
  let duplicateWarning: TaskClassificationResult['duplicateWarning'] = null;
  let highestDupSim = 0;

  for (const task of existingRoutineTasks) {
    if (!task?.name) continue;
    const cleanExisting = task.name.trim();
    if (!cleanExisting) continue;

    const [existingVec, existingDetVec] = await Promise.all([
      isNeuralReady ? embedText(cleanExisting, { allowFastFallback: true }) : Promise.resolve([]),
      Promise.resolve(computeDeterministicSemanticVector(cleanExisting)),
    ]);

    let dupSim = 0;
    if (titleVector.length === existingVec.length && titleVector.length > 0) {
      dupSim = cosineSimilarity(titleVector, existingVec);
    } else {
      dupSim = cosineSimilarity(titleDetVector, existingDetVec);
    }

    if (dupSim >= 0.88 && dupSim > highestDupSim) {
      highestDupSim = dupSim;
      duplicateWarning = {
        existingTaskName: task.name,
        existingTaskId: task.id,
        existingDuration: task.duration,
        similarity: Number(dupSim.toFixed(3)),
      };
    }
  }

  return {
    suggestedCategory: bestCategory,
    suggestedDuration,
    categoryScores,
    maxCategorySimilarity: Number(maxScore.toFixed(3)),
    isVerifiedForCoins,
    duplicateWarning,
  };
}

