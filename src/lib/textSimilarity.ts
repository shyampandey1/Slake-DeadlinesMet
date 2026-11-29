import {
  wasmComputeWordAlignment,
  wasmComputeWordSimilarity,
  wasmDiceCoefficient,
  wasmLevenshteinDistance,
} from './wasmCore';

export const SHARED_TASK_STOP_WORDS = new Set([
  'start', 'begin', 'do', 'run', 'launch', 'timer', 'session', 'task',
  'take', 'make', 'get', 'have', 'give',
  'a', 'an', 'the', 'and', 'or', 'to', 'for', 'of', 'in', 'on', 'with',
  'my', 'your', 'please', 'can', 'you', 'i', 'want', 'need', 'lets', 'let',
  'some', 'uh', 'um', 'just', 'now', 'today', '&',
]);

export function levenshteinDistance(a: string, b: string): number {
  const wasmDist = wasmLevenshteinDistance(a, b);
  if (wasmDist !== null) return wasmDist;

  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  let prev = new Array<number>(n + 1);
  let curr = new Array<number>(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;

  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }

  return prev[n];
}

export function diceCoefficient(str1: string, str2: string): number {
  const wasmDice = wasmDiceCoefficient(str1, str2);
  if (wasmDice !== null) return wasmDice;

  const clean1 = str1.toLowerCase().replace(/[^a-z0-9]/g, '');
  const clean2 = str2.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (!clean1 || !clean2) return 0;
  if (clean1 === clean2) return 1.0;
  if (clean1.length < 2 || clean2.length < 2) return 0;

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

export function computeWordSimilarity(t1: string, t2: string): number {
  const wasmSim = wasmComputeWordSimilarity(t1, t2);
  if (wasmSim !== null) return wasmSim;

  if (!t1 || !t2) return 0;
  if (t1 === t2) return 1.0;
  if (t1.startsWith(t2) || t2.startsWith(t1)) {
    const minL = Math.min(t1.length, t2.length);
    if (minL >= 3) return 0.88;
  }
  const maxL = Math.max(t1.length, t2.length);
  const dist = levenshteinDistance(t1, t2);
  if (dist <= 2 && maxL >= 4) {
    return Math.max(0, 1 - dist / maxL);
  }
  return 0;
}

export function computeWordAlignment(
  queryTokens: string[],
  targetTokens: string[],
  stopWords: Set<string> = SHARED_TASK_STOP_WORDS
): {
  bidirectionalScore: number;
  targetRecall: number;
  matchedContentTokens: number;
} {
  if (stopWords === SHARED_TASK_STOP_WORDS) {
    const wasmAlign = wasmComputeWordAlignment(queryTokens, targetTokens);
    if (wasmAlign) return wasmAlign;
  }

  const qFiltered = queryTokens.filter((t) => !stopWords.has(t) && t.length >= 2);
  const tFiltered = targetTokens.filter((t) => !stopWords.has(t) && t.length >= 2);
  const qSet = qFiltered.length > 0 ? qFiltered : queryTokens;
  const tSet = tFiltered.length > 0 ? tFiltered : targetTokens;

  if (qSet.length === 0 || tSet.length === 0) {
    return { bidirectionalScore: 0, targetRecall: 0, matchedContentTokens: 0 };
  }

  let qMatchedSum = 0;
  for (const qt of qSet) {
    let best = 0;
    for (const tt of tSet) {
      const s = computeWordSimilarity(qt, tt);
      if (s > best) best = s;
    }
    qMatchedSum += best;
  }

  let tMatchedSum = 0;
  let matchedContentTokens = 0;
  for (const tt of tSet) {
    let best = 0;
    for (const qt of qSet) {
      const s = computeWordSimilarity(qt, tt);
      if (s > best) best = s;
    }
    tMatchedSum += best;
    if (best >= 0.72) {
      matchedContentTokens++;
    }
  }

  const bidirectionalScore = qMatchedSum / Math.max(qSet.length, tSet.length);
  const targetRecall = tMatchedSum / tSet.length;

  return { bidirectionalScore, targetRecall, matchedContentTokens };
}
