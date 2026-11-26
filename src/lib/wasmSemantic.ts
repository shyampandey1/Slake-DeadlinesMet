"use client";

/**
 * Runtime loader and typed bridge for the Rust-compiled `dm-semantic-wasm` module.
 * Loads `/wasm/dm_semantic_wasm.js` when built via `npm run build:wasm`, and
 * transparently returns `null` when unavailable so callers fall back to JS.
 */

interface WasmSemanticExports {
  default: (moduleOrPath?: unknown) => Promise<unknown>;
  compute_deterministic_vector: (text: string) => Float32Array;
  cosine_similarity: (vecA: Float32Array, vecB: Float32Array) => number;
  batch_cosine_similarity: (query: Float32Array, matrixFlat: Float32Array, dim: number) => Float32Array;
  levenshtein_distance: (a: string, b: string) => number;
  dice_coefficient: (str1: string, str2: string) => number;
}

let wasmModule: WasmSemanticExports | null = null;
let wasmInitPromise: Promise<WasmSemanticExports | null> | null = null;

export function isWasmEngineActive(): boolean {
  return wasmModule !== null;
}

export async function initWasmSemanticEngine(): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  if (wasmModule) return true;
  if (wasmInitPromise) {
    const mod = await wasmInitPromise;
    return mod !== null;
  }

  wasmInitPromise = (async () => {
    try {
      const wasmEntryUrl = '/wasm/dm_semantic_wasm.js';
      const mod = (await import(
        /* webpackIgnore: true */ wasmEntryUrl
      )) as WasmSemanticExports;
      if (typeof mod?.default === 'function') {
        await mod.default('/wasm/dm_semantic_wasm_bg.wasm');
      }
      if (typeof mod?.compute_deterministic_vector === 'function') {
        wasmModule = mod;
        return mod;
      }
      return null;
    } catch {
      // WASM artifact not built yet; TypeScript fallback remains active
      return null;
    }
  })();

  const resolved = await wasmInitPromise;
  return resolved !== null;
}

export function wasmComputeDeterministicVector(text: string): number[] | null {
  if (!wasmModule) return null;
  try {
    const vec = wasmModule.compute_deterministic_vector(text);
    return Array.from(vec);
  } catch {
    return null;
  }
}

export function wasmBatchCosineSimilarity(
  query: Float32Array,
  matrixFlat: Float32Array,
  dim: number
): Float32Array | null {
  if (!wasmModule) return null;
  try {
    return wasmModule.batch_cosine_similarity(query, matrixFlat, dim);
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
