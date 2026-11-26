/* tslint:disable */
/* eslint-disable */

/**
 * Batch-scores a single query vector against a flattened row-major matrix of N vectors (each of length `dim`).
 */
export function batch_cosine_similarity(query: Float32Array | number[], matrix_flat: Float32Array | number[], dim: number): Float32Array;

/**
 * Computes the 128-dimensional deterministic semantic concept & character trigram vector
 * matching `computeDeterministicSemanticVector` in TypeScript.
 */
export function compute_deterministic_vector(text: string): Float32Array;

/**
 * Computes cosine similarity between two equal-length vectors in [-1, 1].
 */
export function cosine_similarity(vec_a: Float32Array | number[], vec_b: Float32Array | number[]): number;

/**
 * Computes character bigram Sørensen-Dice coefficient in [0, 1].
 */
export function dice_coefficient(str1: string, str2: string): number;

/**
 * Computes Levenshtein edit distance between two strings in O(min(m, n)) space.
 */
export function levenshtein_distance(a: string, b: string): number;

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly batch_cosine_similarity: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly compute_deterministic_vector: (a: number, b: number) => [number, number];
    readonly cosine_similarity: (a: number, b: number, c: number, d: number) => number;
    readonly dice_coefficient: (a: number, b: number, c: number, d: number) => number;
    readonly levenshtein_distance: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
