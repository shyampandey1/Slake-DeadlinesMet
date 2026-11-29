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
import { DAILY_LIFE_CATALOG, DailyLifeTaskSpec, findBestCatalogMatches, buildCatalogIntentPayload } from '@/config/dailyLifeCatalog';
import {
  sanitizeSpeechTranscript,
  normalizeVoiceSpeech,
  extractVoiceDuration,
  toTitleCaseLocal,
  computeDiceCoefficient,
  extractTaskQueryFromSpeech,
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
  TIMER: ['start timer', 'pause the clock', 'resume', 'stop timer', 'finish task', 'add 5 minutes', 'set interval 10 minutes', 'cancel timer', 'skip task', 'start pomodoro', 'pomodoro sprint', 'start 50 10 sprint', '50 minute flow block', 'take a 5 minute break', 'take a 15 minute break', 'double the time', 'double timer', 'add 2 minutes', 'add 15 minutes', 'add 30 minutes'],
  NAVIGATION: ['go home', 'open routine', 'show reformers league', 'open rewards', 'show task log book', 'open settings', 'go back', 'open presets', 'enter fullscreen', 'exit fullscreen', 'zen mode', 'toggle zen mode', 'distraction free mode'],
  ROUTINE: ['start meditation', 'oxygenation deep breathing', 'start visualization', 'start workout', 'start reading', 'start scribing', 'deep work sprint', 'drink a glass of water', 'drink water timer', 'hydrate with water', 'eye strain exercise', 'rest my eyes', 'clean workspace', 'log water', 'bed made', 'switch to morning primer', 'switch to evening restorer', 'day off', 'start coding session', 'debug code 45 minutes', 'start research block', 'literature review', 'start exam prep', 'study for test', 'brainstorming session', 'posture check', 'standing desk mode', 'power nap 20 minutes', 'neck and shoulder stretch', '5 minute desk stretch', 'evening walk 20 minutes', 'logged healthy meal', 'tune my routine', 'open routine tuner', 'export my routine', 'download dm file', 'import routine file', 'load dm file', 'share my routine', 'publish routine to reformers', 'switch to smart weave', 'wake up stretch', 'brush teeth', 'morning skincare', 'took vitamins', 'make coffee', 'make chai', 'cook breakfast', 'cook lunch', 'cook dinner', 'wash dishes', 'do laundry', 'take out trash', 'water plants', 'feed my pet', 'pay bills', 'order groceries', 'commute to office', 'start yoga', 'nsdr yoga nidra', 'call mom', 'practice guitar', 'digital sunset', 'bedtime prep'],
  COOP: ['invite co reformer', 'start partner session', 'coach start group sprint', 'coach pause group timer', 'join co op session', 'find focus partner', 'match me with a reformer', 'smart partner match', 'sync routine with partner', 'clone partner routine', 'mute co op alerts', 'silence group'],
  SENSORS: ['turn on eye tracking', 'enable gaze control', 'turn on water audio sounds', 'mute all sound', 'enable breathing chimes', 'calibrate eye gaze tracking', 'turn off water sounds', 'hands free mode', 'turn on haptics', 'disable haptics'],
  REWARDS: ['redeem u p i payout', 'withdraw cash', 'pin certificate to profile', 'check my coin balance', 'claim reward'],
  ANALYTICS: ['show weekly insights', 'read my insights summary', 'how did i do this week', 'what is my streak', 'analyze productivity score', 'search my task log', 'recall my history', 'check movers adherence', 'read my summary'],
};

export const SEMANTIC_HUD_MIN_MATCH = 0.55;
export const SEMANTIC_GATE_THRESHOLD = 0.68;
export const SEMANTIC_INTENT_THRESHOLD = 0.68;

interface VectorEntry {
  vector: EmbeddingVector;
  deterministicVector: EmbeddingVector;
}

interface CachedAnchor extends VectorEntry {
  domain: Exclude<SemanticDomain, 'OUT_OF_DOMAIN'>;
  phrase: string;
}

interface IndexedIntentExemplar extends VectorEntry {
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
}

interface IndexedCatalogEntry extends VectorEntry {
  spec: DailyLifeTaskSpec;
  descriptor: string;
  tokens: string[];
  domain: Exclude<SemanticDomain, 'OUT_OF_DOMAIN'>;
}

export interface SemanticCatalogCandidate {
  taskId: string;
  taskTitle: string;
  category: VoiceCategory;
  domainGroup: string;
  similarity: number;
}

export interface SemanticGateResult {
  passed: boolean;
  domain: SemanticDomain;
  maxSimilarity: number;
  matchedAnchorPhrase: string | null;
  resolvedIntent?: VoiceIntentPayload | null;
  topCatalogCandidates?: SemanticCatalogCandidate[];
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

const tokenize = (s: string) => s.replace(/[^a-z0-9\s]/g, ' ').split(/\s+/).filter(Boolean);

function mapIntentToDomain(intent: string): Exclude<SemanticDomain, 'OUT_OF_DOMAIN'> {
  if (intent === 'NAVIGATE' || intent === 'SYSTEM_CONTROL' || intent === 'MODAL_DISMISS') return 'NAVIGATION';
  if (intent.startsWith('TIMER_')) return 'TIMER';
  if (intent === 'COOP_ACTION') return 'COOP';
  if (intent === 'SENSOR_TOGGLE' || intent === 'SENSOR_ENVIRONMENT_TOGGLE') return 'SENSORS';
  if (intent === 'REWARDS_ACTION' || intent === 'REDEEM_TRIGGER') return 'REWARDS';
  if (intent === 'ANALYTICS_ACTION') return 'ANALYTICS';
  return 'ROUTINE';
}

function createEmbeddingIndex<T extends VectorEntry>(
  build: () => T[],
  getText: (item: T) => string,
  batchSize: number,
  skipIfEnriched = false
) {
  let entries: T[] | null = null;
  let detFlat: Float32Array | null = null;
  let enriching = false;

  const get = (): T[] => (entries ??= build());

  const getDetMatrix = (): Float32Array => {
    const items = get();
    if (detFlat && detFlat.length === items.length * 128) return detFlat;
    const flat = new Float32Array(items.length * 128);
    for (let i = 0; i < items.length; i++) flat.set(items[i].deterministicVector, i * 128);
    return (detFlat = flat);
  };

  const enrich = async (): Promise<void> => {
    const items = get();
    if (enriching || !clientEmbedder.isModelReady()) return;
    enriching = true;
    try {
      const vecCache = new Map<string, EmbeddingVector>();
      for (let i = 0; i < items.length; i += batchSize) {
        await Promise.all(
          items.slice(i, i + batchSize).map(async (item) => {
            if (skipIfEnriched && item.vector.length > 128) return;
            const key = getText(item);
            try {
              const cached = vecCache.get(key);
              const vec = cached || (await embedText(key));
              if (vec?.length) {
                vecCache.set(key, vec);
                item.vector = vec;
              }
            } catch {}
          })
        );
        await new Promise((r) => setTimeout(r, 15));
      }
    } finally {
      enriching = false;
    }
  };

  const ensure = async (): Promise<T[]> => {
    const items = get();
    if (clientEmbedder.isModelReady() && !enriching) enrich().catch(() => {});
    return items;
  };

  return { get, getDetMatrix, enrich, ensure };
}

const anchorIndex = createEmbeddingIndex<CachedAnchor>(
  () =>
    (Object.keys(DOMAIN_ANCHOR_PHRASES) as Array<Exclude<SemanticDomain, 'OUT_OF_DOMAIN'>>).flatMap((domain) =>
      DOMAIN_ANCHOR_PHRASES[domain].map((phrase) => {
        const deterministicVector = computeDeterministicSemanticVector(phrase);
        return { domain, phrase, vector: deterministicVector, deterministicVector };
      })
    ),
  (a) => a.phrase,
  6
);

const exemplarIndex = createEmbeddingIndex<IndexedIntentExemplar>(
  () => {
    const list: IndexedIntentExemplar[] = [];
    for (const record of JEV_VOICE_DATASET) {
      const domain = mapIntentToDomain(record.intent);
      const taskName =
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
        const deterministicVector = computeDeterministicSemanticVector(normalizedPhrase);
        list.push({
          ...record,
          category: record.category as VoiceCategory | undefined,
          phrase: utterance,
          normalizedPhrase,
          tokens: tokenize(normalizedPhrase),
          taskName,
          domain,
          vector: deterministicVector,
          deterministicVector,
        });
      }
    }
    return list;
  },
  (e) => e.normalizedPhrase,
  14
);

const catalogIndex = createEmbeddingIndex<IndexedCatalogEntry>(
  () =>
    DAILY_LIFE_CATALOG.map((spec) => {
      const text = normalizeVoiceSpeech(`${spec.taskTitle} ${spec.utterances.join(' ')}`);
      const deterministicVector = computeDeterministicSemanticVector(text);
      return {
        spec,
        descriptor: `${spec.taskTitle}. ${spec.utterances.join(', ')}. ${spec.domainGroup}`,
        tokens: Array.from(new Set(tokenize(text))),
        domain: mapIntentToDomain(spec.intent),
        vector: deterministicVector,
        deterministicVector,
      };
    }),
  (c) => c.descriptor,
  10,
  true
);

export const ensureDomainAnchorsInitialized = anchorIndex.ensure;
export const ensureIntentEmbeddingsInitialized = exemplarIndex.ensure;
export const ensureCatalogEmbeddingsInitialized = catalogIndex.ensure;

export function warmupSemanticGate(): void {
  anchorIndex.get();
  exemplarIndex.get();
  catalogIndex.get();
  if (typeof window !== 'undefined') {
    clientEmbedder
      .preload('low')
      .then(() => {
        anchorIndex.enrich().catch(() => {});
        catalogIndex.enrich().catch(() => {});
        exemplarIndex.enrich().catch(() => {});
      })
      .catch(() => {});
  }
}

function resolveDurations(defaultMinutes: number | undefined, extracted: { durationMinutes?: number; durationSeconds?: number }) {
  const durationMinutes = extracted.durationMinutes !== undefined ? extracted.durationMinutes : defaultMinutes;
  const durationSeconds =
    extracted.durationSeconds !== undefined
      ? extracted.durationSeconds
      : durationMinutes !== undefined
      ? Math.round(durationMinutes * 60)
      : undefined;
  return { durationMinutes, durationSeconds };
}

function formatDurationFeedback(
  baseFeedback: string,
  hasExplicitDuration: boolean,
  intent: string,
  taskName: string | undefined,
  durationMinutes?: number,
  durationSeconds?: number
): string {
  if (!hasExplicitDuration || !taskName || (intent !== 'TASK_CREATE' && intent !== 'TIMER_START')) {
    return baseFeedback;
  }
  const durLabel =
    durationSeconds && durationSeconds < 60
      ? `${durationSeconds} seconds`
      : durationMinutes === 1
      ? '1 minute'
      : `${durationMinutes} minutes`;
  return `Starting ${durLabel} ${taskName}.`;
}

async function prepareSemanticContext(rawQuery: string, useFuzzyLimit: number) {
  const clean = normalizeVoiceSpeech(sanitizeSpeechTranscript(rawQuery));
  if (!clean) return null;
  const isNeuralReady = clientEmbedder.isModelReady();
  const [anchors, exemplars, catalogEntries, queryVector] = await Promise.all([
    ensureDomainAnchorsInitialized(),
    ensureIntentEmbeddingsInitialized(),
    ensureCatalogEmbeddingsInitialized(),
    isNeuralReady ? embedText(clean) : Promise.resolve([]),
  ]);
  const coreQuery = extractTaskQueryFromSpeech(clean) || clean;
  const queryDetVector = computeDeterministicSemanticVector(clean);
  const coreDetVector = coreQuery !== clean ? computeDeterministicSemanticVector(coreQuery) : queryDetVector;
  const extracted = extractVoiceDuration(clean);
  const hasExplicitDuration = extracted.durationSeconds !== undefined || extracted.durationMinutes !== undefined;
  const isImperativeStart = /^(?:drink|make|do|start|begin|take|perform|set|have|get|let'?s)\b/i.test(clean);
  const fuzzyHits = findBestCatalogMatches(clean, {
    tasksOnly: false,
    hasDuration: hasExplicitDuration,
    isImperativeStart,
    limit: useFuzzyLimit,
  });
  const fuzzyById = new Map(fuzzyHits.map((h) => [h.item.taskId, h.score]));
  const catalogDetScores = batchCosineSimilarity(coreDetVector, catalogIndex.getDetMatrix(), 128);

  if (isNeuralReady && queryVector.length > 0) {
    const toEmbed: IndexedCatalogEntry[] = [];
    const seen = new Set<string>();
    for (const h of fuzzyHits) {
      const c = catalogEntries.find((e) => e.spec.taskId === h.item.taskId);
      if (c && c.vector.length !== queryVector.length && !seen.has(c.spec.taskId)) {
        seen.add(c.spec.taskId);
        toEmbed.push(c);
      }
    }
    if (useFuzzyLimit > 10) {
      catalogEntries
        .map((entry, idx) => ({ entry, det: catalogDetScores[idx] ?? 0 }))
        .sort((a, b) => b.det - a.det)
        .slice(0, 8)
        .forEach(({ entry }) => {
          if (entry.vector.length !== queryVector.length && !seen.has(entry.spec.taskId)) {
            seen.add(entry.spec.taskId);
            toEmbed.push(entry);
          }
        });
    }
    if (toEmbed.length > 0) {
      await Promise.all(
        toEmbed.slice(0, useFuzzyLimit).map(async (entry) => {
          try {
            const vec = await embedText(entry.descriptor);
            if (vec?.length) entry.vector = vec;
          } catch {}
        })
      );
    }
  }

  const queryTokens = tokenize(clean);
  const coreTokens = tokenize(coreQuery);
  const scoredCatalog: Array<{ entry: IndexedCatalogEntry; score: number }> = [];

  for (let i = 0; i < catalogEntries.length; i++) {
    const entry = catalogEntries[i];
    if (
      useFuzzyLimit > 10 &&
      entry.spec.intent === 'TASK_LOG_QUICK' &&
      (hasExplicitDuration || (isImperativeStart && !entry.spec.utterances.some((u) => normalizeVoiceSpeech(u) === clean)))
    ) {
      continue;
    }
    const neuralSim = queryVector.length > 0 && queryVector.length === entry.vector.length ? cosineSimilarity(queryVector, entry.vector) : 0;
    const detSim = catalogDetScores[i] ?? cosineSimilarity(coreDetVector, entry.deterministicVector);
    const lexSim = Math.max(computeFuzzyTokenAlignment(queryTokens, entry.tokens), computeFuzzyTokenAlignment(coreTokens, entry.tokens));
    const fuzzyScore = fuzzyById.get(entry.spec.taskId) || 0;
    const score = Math.max(
      neuralSim * 0.65 + Math.max(lexSim, fuzzyScore) * 0.35,
      detSim * 0.55 + Math.max(lexSim, fuzzyScore) * 0.45,
      fuzzyScore * 0.92,
      neuralSim
    );
    scoredCatalog.push({ entry, score });
  }
  scoredCatalog.sort((a, b) => b.score - a.score);

  return {
    clean, coreQuery, isNeuralReady, anchors, exemplars, catalogEntries,
    queryVector, queryDetVector, coreDetVector, queryTokens, coreTokens,
    extracted, hasExplicitDuration, isImperativeStart, scoredCatalog,
  };
}

function buildCatalogIntent(
  spec: DailyLifeTaskSpec,
  confidence: number,
  extracted: { durationMinutes?: number; durationSeconds?: number },
  hasExplicitDuration: boolean
): VoiceIntentPayload {
  const payload = buildCatalogIntentPayload(spec, hasExplicitDuration ? extracted : {}, {
    confidence: Math.max(SEMANTIC_INTENT_THRESHOLD, confidence),
    formatSpeechWithUnits: true,
  });
  return payload;
}

function buildExemplarIntent(
  ex: IndexedIntentExemplar,
  durationMinutes: number | undefined,
  durationSeconds: number | undefined,
  speechFeedback: string,
  confidence: number,
  floor: number
): VoiceIntentPayload {
  return {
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
    speechFeedback,
    confidence: Number(Math.min(0.99, Math.max(floor, confidence)).toFixed(2)),
  };
}

export async function evaluateSemanticGate(
  transcript: string,
  userTasks: Array<{ name: string; duration?: number; category?: string }> = []
): Promise<SemanticGateResult> {
  const ctx = await prepareSemanticContext(transcript, 12);
  if (!ctx) {
    return { passed: false, domain: 'OUT_OF_DOMAIN', maxSimilarity: 0, matchedAnchorPhrase: null, resolvedIntent: null, backend: clientEmbedder.getBackend() };
  }

  const { clean, anchors, exemplars, queryVector, queryDetVector, queryTokens, coreTokens, extracted, hasExplicitDuration, isImperativeStart, scoredCatalog } = ctx;
  const anchorDetScores = batchCosineSimilarity(queryDetVector, anchorIndex.getDetMatrix(), 128);
  let maxSimilarity = -1;
  let bestDomain: Exclude<SemanticDomain, 'OUT_OF_DOMAIN'> = 'TIMER';
  let bestPhrase: string | null = null;

  for (let i = 0; i < anchors.length; i++) {
    const a = anchors[i];
    const sim = queryVector.length > 0 && queryVector.length === a.vector.length ? cosineSimilarity(queryVector, a.vector) : 0;
    const eff = Math.max(sim, anchorDetScores[i] ?? cosineSimilarity(queryDetVector, a.deterministicVector));
    if (eff > maxSimilarity) { maxSimilarity = eff; bestDomain = a.domain; bestPhrase = a.phrase; }
  }

  const exemplarDetScores = batchCosineSimilarity(queryDetVector, exemplarIndex.getDetMatrix(), 128);
  let bestExemplar: IndexedIntentExemplar | null = null;
  let bestExemplarScore = -1;
  let secondExemplarScore = -1;

  for (let i = 0; i < exemplars.length; i++) {
    const ex = exemplars[i];
    const neuralSim = queryVector.length > 0 && queryVector.length === ex.vector.length ? cosineSimilarity(queryVector, ex.vector) : 0;
    const detSim = exemplarDetScores[i] ?? cosineSimilarity(queryDetVector, ex.deterministicVector);
    const lexSim = Math.max(computeFuzzyTokenAlignment(queryTokens, ex.tokens), computeFuzzyTokenAlignment(coreTokens, ex.tokens));
    if (ex.intent === 'TASK_LOG_QUICK' && (hasExplicitDuration || (isImperativeStart && clean !== ex.normalizedPhrase && lexSim < 0.75))) continue;
    const combinedScore = Math.max(neuralSim * 0.72 + lexSim * 0.28, detSim * 0.70 + lexSim * 0.30, neuralSim, detSim * 0.92);
    if (combinedScore > bestExemplarScore) { secondExemplarScore = bestExemplarScore; bestExemplarScore = combinedScore; bestExemplar = ex; }
    else if (combinedScore > secondExemplarScore) { secondExemplarScore = combinedScore; }
  }

  const topCatalogCandidates: SemanticCatalogCandidate[] = scoredCatalog.slice(0, 12).filter((s) => s.score >= 0.30).map((s) => ({
    taskId: s.entry.spec.taskId, taskTitle: s.entry.spec.taskTitle, category: s.entry.spec.category as VoiceCategory, domainGroup: s.entry.spec.domainGroup, similarity: Number(s.score.toFixed(4)),
  }));

  const coreContentWords = coreTokens.filter((t) => !TASK_STOP_WORDS.has(t) && !/^\d+$/.test(t) && !['sec', 'second', 'seconds', 'min', 'minute', 'minutes', 'hour', 'hours', 'hr', 'hrs', 'clock', 'countdown'].includes(t));
  if (bestExemplar && bestExemplar.domainGroup === 'Timer & Agent Controls' && bestExemplar.intent === 'TIMER_START' && coreContentWords.some((w) => !['timer', 'clock', 'countdown', 'focus', 'session'].includes(w))) {
    bestExemplarScore *= 0.65;
  }
  if (bestExemplar && bestExemplarScore > maxSimilarity) { maxSimilarity = bestExemplarScore; bestDomain = bestExemplar.domain; bestPhrase = bestExemplar.phrase; }

  const topCat = scoredCatalog[0];
  const secondCatScore = scoredCatalog[1]?.score ?? 0;
  if (topCat && topCat.score > maxSimilarity) { maxSimilarity = topCat.score; bestDomain = topCat.entry.domain; bestPhrase = topCat.entry.spec.taskTitle; }

  let resolvedIntent: VoiceIntentPayload | null = null;
  const autoExecThreshold = bestExemplar?.autoExecMinMatch ?? SEMANTIC_INTENT_THRESHOLD;

  if (topCat && (topCat.score >= (topCat.entry.spec.autoExecMinMatch ?? SEMANTIC_INTENT_THRESHOLD) || (topCat.score >= 0.56 && topCat.score - secondCatScore >= 0.08)) && (!bestExemplar || topCat.score >= bestExemplarScore - 0.02)) {
    resolvedIntent = buildCatalogIntent(topCat.entry.spec, topCat.score, extracted, hasExplicitDuration);
  } else if (bestExemplar && (bestExemplarScore >= autoExecThreshold || (bestExemplarScore >= 0.58 && bestExemplarScore - secondExemplarScore >= 0.10))) {
    const { durationMinutes, durationSeconds } = resolveDurations(bestExemplar.durationMinutes, extracted);
    resolvedIntent = buildExemplarIntent(
      bestExemplar,
      durationMinutes,
      durationSeconds,
      formatDurationFeedback(bestExemplar.speechFeedback, hasExplicitDuration, bestExemplar.intent, bestExemplar.taskName, durationMinutes, durationSeconds),
      bestExemplarScore,
      autoExecThreshold
    );
  }

  if (userTasks.length > 0) {
    const taskMatches = await searchCommandsAndTasksWithEmbeddingGemma(clean, userTasks, 2, 0.50);
    if (taskMatches.length > 0 && taskMatches[0].similarity >= 0.52) {
      const top = taskMatches[0];
      const secondSim = taskMatches[1]?.similarity || 0;
      if ((top.similarity >= 0.65 || top.similarity - secondSim >= 0.10) && (top.similarity > maxSimilarity || !resolvedIntent)) {
        maxSimilarity = top.similarity; bestDomain = 'TIMER'; bestPhrase = top.phrase; resolvedIntent = top.intent;
      }
    }
  }

  const effectiveFloor = topCatalogCandidates.length > 0 ? 0.50 : SEMANTIC_GATE_THRESHOLD;
  if (maxSimilarity < effectiveFloor) {
    return { passed: false, domain: 'OUT_OF_DOMAIN', maxSimilarity, matchedAnchorPhrase: bestPhrase, resolvedIntent: null, topCatalogCandidates, backend: clientEmbedder.getBackend() };
  }
  return { passed: true, domain: bestDomain, maxSimilarity, matchedAnchorPhrase: bestPhrase, resolvedIntent, topCatalogCandidates, backend: clientEmbedder.getBackend() };
}

export async function searchCommandsAndTasksWithEmbeddingGemma(
  rawQuery: string,
  userTasks: Array<{ name: string; duration?: number; category?: string }> = [],
  topK: number = 5,
  minSimilarity: number = SEMANTIC_HUD_MIN_MATCH
): Promise<SemanticSearchMatch[]> {
  const ctx = await prepareSemanticContext(rawQuery, 10);
  if (!ctx) return [];
  const { clean, coreQuery, isNeuralReady, exemplars, queryVector, queryDetVector, queryTokens, extracted, scoredCatalog } = ctx;
  const resultsByKey = new Map<string, SemanticSearchMatch>();

  for (const { entry, score } of scoredCatalog) {
    const spec = entry.spec;
    if (score < Math.max(minSimilarity, spec.hudMinMatch ?? minSimilarity)) continue;
    const { durationMinutes } = resolveDurations(spec.durationMinutes, extracted);
    const key = `${spec.taskId}:${spec.actionType || spec.intent}`;
    const existing = resultsByKey.get(key);
    if (!existing || score > existing.similarity) {
      resultsByKey.set(key, {
        taskId: spec.taskId, domainGroup: spec.domainGroup,
        label: `${spec.taskTitle}${durationMinutes ? ` (${durationMinutes}m)` : ''}`,
        phrase: spec.utterances[0] || spec.taskTitle.toLowerCase(),
        similarity: score, hudMinMatch: spec.hudMinMatch, autoExecMinMatch: spec.autoExecMinMatch, domain: entry.domain,
        intent: buildCatalogIntent(spec, score, extracted, false),
      });
    }
  }

  const exemplarDetScores = batchCosineSimilarity(queryDetVector, exemplarIndex.getDetMatrix(), 128);
  for (let i = 0; i < exemplars.length; i++) {
    const ex = exemplars[i];
    const neuralSim = queryVector.length > 0 && queryVector.length === ex.vector.length ? cosineSimilarity(queryVector, ex.vector) : 0;
    const detSim = exemplarDetScores[i] ?? cosineSimilarity(queryDetVector, ex.deterministicVector);
    const lexSim = computeFuzzyTokenAlignment(queryTokens, ex.tokens);
    const similarity = Math.max(neuralSim * 0.72 + lexSim * 0.28, detSim * 0.70 + lexSim * 0.30, neuralSim);
    const { durationMinutes, durationSeconds } = resolveDurations(ex.durationMinutes, extracted);
    const key = ex.taskId ? `${ex.taskId}:${ex.actionType || ex.intent}` : `${ex.intent}:${ex.taskName || ex.targetRoute || ex.actionType || ex.phrase}`;
    const existing = resultsByKey.get(key);
    if (similarity >= Math.max(minSimilarity, ex.hudMinMatch ?? minSimilarity) && (!existing || similarity > existing.similarity)) {
      resultsByKey.set(key, {
        taskId: ex.taskId, domainGroup: ex.domainGroup,
        label: ex.taskName ? `${ex.taskName}${durationMinutes ? ` (${durationMinutes}m)` : ''}` : toTitleCaseLocal(ex.phrase),
        phrase: ex.phrase, similarity, hudMinMatch: ex.hudMinMatch, autoExecMinMatch: ex.autoExecMinMatch, domain: ex.domain,
        intent: buildExemplarIntent(ex, durationMinutes, durationSeconds, ex.speechFeedback, similarity, 0.68),
      });
    }
  }

  const coreQueryVector = coreQuery !== clean && isNeuralReady ? await embedText(coreQuery) : queryVector;
  const coreQueryDetVector = coreQuery !== clean ? computeDeterministicSemanticVector(coreQuery) : queryDetVector;
  const coreQueryTokens = tokenize(coreQuery || clean);
  const seenTaskNames = new Set<string>();

  for (const task of userTasks) {
    if (!task?.name) continue;
    const lowerName = task.name.toLowerCase().trim();
    if (seenTaskNames.has(lowerName)) continue;
    seenTaskNames.add(lowerName);

    const taskNorm = normalizeVoiceSpeech(task.name);
    const taskTokens = tokenize(taskNorm);
    const [taskVec, taskDetVec] = await Promise.all([isNeuralReady ? embedText(taskNorm) : Promise.resolve([]), Promise.resolve(computeDeterministicSemanticVector(taskNorm))]);
    const neuralSim = queryVector.length > 0 && queryVector.length === taskVec.length ? Math.max(cosineSimilarity(queryVector, taskVec), cosineSimilarity(coreQueryVector, taskVec)) : 0;
    const detSim = Math.max(cosineSimilarity(queryDetVector, taskDetVec), cosineSimilarity(coreQueryDetVector, taskDetVec));
    const lexSim = Math.max(computeFuzzyTokenAlignment(queryTokens, taskTokens), computeFuzzyTokenAlignment(coreQueryTokens, taskTokens));
    const diceSim = Math.max(computeDiceCoefficient(clean, taskNorm), computeDiceCoefficient(coreQuery || clean, taskNorm));
    const lexicalCombined = Math.max(lexSim * 0.65 + diceSim * 0.35, diceSim, lexSim);
    const similarity = Math.max(neuralSim * 0.40 + lexicalCombined * 0.60, detSim * 0.35 + lexicalCombined * 0.65, lexicalCombined * 0.88, neuralSim);
    if (similarity < minSimilarity) continue;

    const { durationMinutes: durMins, durationSeconds: durSecs } = resolveDurations(task.duration || 15, extracted);
    const mappedCat: any = task.category || (/water|hydrat/i.test(task.name) ? 'Hydration' : /meditat|breath|oxygen/i.test(task.name) ? 'Meditation' : /workout|warm-up|stretch|exercise|walk|gym/i.test(task.name) ? 'Fitness' : /bed|hygiene|shower|clean|eye/i.test(task.name) ? 'Hygiene' : /read|scrib|journal|sketch|design|write/i.test(task.name) ? 'Creativity' : 'Productivity');
    const key = `TASK_CREATE:${lowerName}`;
    const existing = resultsByKey.get(key);
    if (!existing || similarity > existing.similarity) {
      const durLabel = durSecs && durSecs < 60 ? `${durSecs}s` : durMins === 1 ? '1-minute' : `${durMins}-minute`;
      resultsByKey.set(key, {
        label: `${task.name} (${durMins}m)`, phrase: `start ${lowerName}`, similarity, domain: 'TIMER',
        intent: { action: 'TIMER_START', actionType: 'START', taskName: task.name, category: mappedCat, durationMinutes: durMins, durationSeconds: durSecs, coinsAwarded: 50, earnedCoins: 50, speechFeedback: `Starting ${durLabel} ${task.name}.`, confidence: Number(Math.min(0.99, Math.max(0.85, similarity)).toFixed(2)) },
      });
    }
  }

  return Array.from(resultsByKey.values()).sort((a, b) => b.similarity - a.similarity).slice(0, topK);
}
