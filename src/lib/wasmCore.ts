export interface WasmWordAlignment {
  bidirectionalScore: number;
  targetRecall: number;
  matchedContentTokens: number;
}

interface DmCoreWasmModule {
  default: (moduleOrPath?: string | URL | Request | Response | BufferSource | WebAssembly.Module) => Promise<any>;
  compute_deterministic_vector: (text: string) => Float32Array;
  normalize_vector: (vec: Float32Array) => Float32Array;
  cosine_similarity: (vecA: Float32Array, vecB: Float32Array) => number;
  batch_cosine_similarity: (query: Float32Array, matrixFlat: Float32Array, dim: number) => Float32Array;
  top_k_cosine: (query: Float32Array, matrixFlat: Float32Array, dim: number, k: number) => Float32Array;
  levenshtein_distance: (a: string, b: string) => number;
  dice_coefficient: (str1: string, str2: string) => number;
  compute_word_similarity: (t1: string, t2: string) => number;
  compute_word_alignment: (
    queryTokens: string[],
    targetTokens: string[]
  ) => {
    bidirectional_score: number;
    target_recall: number;
    matched_content_tokens: number;
    free?: () => void;
  };
}

let wasmModule: DmCoreWasmModule | null = null;
let initPromise: Promise<DmCoreWasmModule | null> | null = null;
let initFailed = false;

/**
 * Lazily initializes `/wasm/dm_core_wasm.js` in browser and Web Worker contexts.
 * Safe to call repeatedly; returns null on SSR or if WASM is unavailable.
 */
export async function initWasmCore(): Promise<DmCoreWasmModule | null> {
  if (wasmModule) return wasmModule;
  if (initFailed) return null;
  if (typeof window === 'undefined' && typeof self === 'undefined') {
    return null;
  }
  if (initPromise) return initPromise;

  initPromise = (async () => {
    try {
      const jsUrl =
        typeof self !== 'undefined' && typeof (self as any).location !== 'undefined'
          ? new URL('/wasm/dm_core_wasm.js', (self as any).location.origin).toString()
          : '/wasm/dm_core_wasm.js';
      const wasmUrl =
        typeof self !== 'undefined' && typeof (self as any).location !== 'undefined'
          ? new URL('/wasm/dm_core_wasm_bg.wasm', (self as any).location.origin).toString()
          : '/wasm/dm_core_wasm_bg.wasm';

      const mod = (await import(/* webpackIgnore: true */ jsUrl)) as DmCoreWasmModule;
      await mod.default(wasmUrl);
      wasmModule = mod;
      return mod;
    } catch (err) {
      initFailed = true;
      console.warn('[wasmCore] Falling back to TypeScript compute:', err);
      return null;
    }
  })();

  return initPromise;
}

export function isWasmCoreReady(): boolean {
  return wasmModule !== null;
}

// Kick off non-blocking warmup in client/worker environments
if (typeof window !== 'undefined' || (typeof self !== 'undefined' && typeof (self as any).importScripts === 'function')) {
  void initWasmCore();
}

export function wasmComputeDeterministicVector(text: string): number[] | null {
  if (!wasmModule) return null;
  try {
    return Array.from(wasmModule.compute_deterministic_vector(text));
  } catch {
    return null;
  }
}

export function wasmNormalizeVector(vec: number[]): number[] | null {
  if (!wasmModule) return null;
  try {
    return Array.from(wasmModule.normalize_vector(Float32Array.from(vec)));
  } catch {
    return null;
  }
}

export function wasmCosineSimilarity(vecA: ArrayLike<number>, vecB: ArrayLike<number>): number | null {
  if (!wasmModule) return null;
  try {
    const a = vecA instanceof Float32Array ? vecA : Float32Array.from(vecA);
    const b = vecB instanceof Float32Array ? vecB : Float32Array.from(vecB);
    return wasmModule.cosine_similarity(a, b);
  } catch {
    return null;
  }
}

export function wasmBatchCosineSimilarity(
  query: ArrayLike<number>,
  matrixFlat: Float32Array,
  dim: number
): Float32Array | null {
  if (!wasmModule) return null;
  try {
    const q = query instanceof Float32Array ? query : Float32Array.from(query);
    return wasmModule.batch_cosine_similarity(q, matrixFlat, dim);
  } catch {
    return null;
  }
}

export function wasmTopKCosine(
  query: ArrayLike<number>,
  matrixFlat: Float32Array,
  dim: number,
  k: number
): Array<{ index: number; score: number }> | null {
  if (!wasmModule) return null;
  try {
    const q = query instanceof Float32Array ? query : Float32Array.from(query);
    const raw = wasmModule.top_k_cosine(q, matrixFlat, dim, k);
    const out: Array<{ index: number; score: number }> = [];
    for (let i = 0; i + 1 < raw.length; i += 2) {
      out.push({ index: Math.round(raw[i]), score: raw[i + 1] });
    }
    return out;
  } catch {
    return null;
  }
}

export function wasmLevenshteinDistance(a: string, b: string): number | null {
  if (!wasmModule) return null;
  try {
    return wasmModule.levenshtein_distance(a, b);
  } catch {
    return null;
  }
}

export function wasmDiceCoefficient(a: string, b: string): number | null {
  if (!wasmModule) return null;
  try {
    return wasmModule.dice_coefficient(a, b);
  } catch {
    return null;
  }
}

export function wasmComputeWordSimilarity(t1: string, t2: string): number | null {
  if (!wasmModule) return null;
  try {
    return wasmModule.compute_word_similarity(t1, t2);
  } catch {
    return null;
  }
}

export function wasmComputeWordAlignment(
  queryTokens: string[],
  targetTokens: string[]
): WasmWordAlignment | null {
  if (!wasmModule) return null;
  try {
    const res = wasmModule.compute_word_alignment(queryTokens, targetTokens);
    const out: WasmWordAlignment = {
      bidirectionalScore: res.bidirectional_score,
      targetRecall: res.target_recall,
      matchedContentTokens: res.matched_content_tokens,
    };
    res.free?.();
    return out;
  } catch {
    return null;
  }
}
