"use client";

import {
  wasmBatchCosineSimilarity,
  wasmComputeDeterministicVector,
  wasmCosineSimilarity,
  wasmNormalizeVector,
} from './wasmCore';

export type EmbeddingVector = number[];

export type ModelLoadingStatus = 'idle' | 'loading' | 'ready' | 'fallback' | 'error';

const PRIMARY_WEBGPU_MODEL = 'google/embeddinggemma-300m';
const FALLBACK_WASM_MODEL = 'Xenova/all-MiniLM-L6-v2';

class ClientEmbedderSingleton {
  private static instance: ClientEmbedderSingleton | null = null;
  private extractorPromise: Promise<any> | null = null;
  private activeBackend: 'webgpu' | 'wasm' | 'lexical-hybrid' = 'lexical-hybrid';
  private vectorCache = new Map<string, EmbeddingVector>();
  private status: ModelLoadingStatus = 'idle';
  private statusListeners: Set<(status: ModelLoadingStatus) => void> = new Set();
  private worker: Worker | null = null;
  private workerFailed = false;
  private workerReqId = 0;
  private pendingWorkerRequests = new Map<
    number,
    { resolve: (val: any) => void; reject: (err: any) => void }
  >();
  private workerPreloadPromise: Promise<any> | null = null;

  private constructor() {}

  public static getInstance(): ClientEmbedderSingleton {
    if (!ClientEmbedderSingleton.instance) {
      ClientEmbedderSingleton.instance = new ClientEmbedderSingleton();
    }
    return ClientEmbedderSingleton.instance;
  }

  public getBackend(): string {
    return this.activeBackend;
  }

  public getStatus(): ModelLoadingStatus {
    return this.status;
  }

  public isModelReady(): boolean {
    return this.status === 'ready' || this.status === 'fallback';
  }

  public isWarming(): boolean {
    return this.status === 'loading';
  }

  public onStatusChange(listener: (status: ModelLoadingStatus) => void): () => void {
    this.statusListeners.add(listener);
    return () => {
      this.statusListeners.delete(listener);
    };
  }

  private setStatus(newStatus: ModelLoadingStatus) {
    if (this.status !== newStatus) {
      this.status = newStatus;
      for (const listener of this.statusListeners) {
        try {
          listener(newStatus);
        } catch (e) {
          console.error('[ClientEmbedder] Listener error:', e);
        }
      }
    }
  }

  private getOrCreateWorker(): Worker | null {
    if (this.workerFailed || typeof window === 'undefined' || typeof Worker === 'undefined') {
      return null;
    }
    if (this.worker) return this.worker;

    try {
      const worker = new Worker(
        new URL('../workers/embedder.worker.ts', import.meta.url),
        { type: 'module' }
      );

      worker.addEventListener('message', (event: MessageEvent) => {
        const msg = event.data;
        if (!msg || typeof msg !== 'object') return;

        if (msg.type === 'STATUS') {
          if (msg.backend) this.activeBackend = msg.backend;
          if (msg.status) this.setStatus(msg.status);
          return;
        }

        if (msg.type === 'PRELOAD_DONE' || msg.type === 'EMBED_RESULT') {
          if (msg.backend) this.activeBackend = msg.backend;
          const pending = this.pendingWorkerRequests.get(msg.id);
          if (pending) {
            this.pendingWorkerRequests.delete(msg.id);
            pending.resolve(msg);
          }
        }
      });

      worker.addEventListener('error', (err) => {
        console.warn('[ClientEmbedder] Web Worker error, falling back to main-thread embedder:', err);
        this.workerFailed = true;
        this.worker = null;
        for (const [, pending] of this.pendingWorkerRequests) {
          pending.resolve({ vector: null });
        }
        this.pendingWorkerRequests.clear();
      });

      this.worker = worker;
      return worker;
    } catch {
      this.workerFailed = true;
      return null;
    }
  }

  private callWorker(type: 'PRELOAD' | 'EMBED', payload: Record<string, any> = {}): Promise<any> {
    const worker = this.getOrCreateWorker();
    if (!worker) return Promise.resolve(null);

    const id = ++this.workerReqId;
    return new Promise((resolve, reject) => {
      this.pendingWorkerRequests.set(id, { resolve, reject });
      worker.postMessage({ id, type, ...payload });
    });
  }

  private async hasWebGPU(): Promise<boolean> {
    if (typeof navigator === 'undefined' || !('gpu' in navigator)) {
      return false;
    }
    try {
      const adapter = await (navigator as any).gpu.requestAdapter();
      return Boolean(adapter);
    } catch {
      return false;
    }
  }

  /**
   * Proactively warms up the Rust/WASM semantic engine and neural Web Worker
   * in background during browser idle time or immediately.
   */
  public preload(priority: 'low' | 'high' = 'low'): Promise<any> {
    if (typeof window === 'undefined') return Promise.resolve(null);

    if (this.status === 'ready' || this.status === 'fallback') {
      return Promise.resolve(this.workerPreloadPromise || this.extractorPromise);
    }
    if (this.workerPreloadPromise) return this.workerPreloadPromise;
    if (this.extractorPromise) return this.extractorPromise;

    const run = () => {
      if (this.status === 'idle') {
        this.setStatus('loading');
      }
      const worker = this.getOrCreateWorker();
      if (worker) {
        this.workerPreloadPromise = this.callWorker('PRELOAD');
        return this.workerPreloadPromise;
      }
      return this.getExtractor();
    };

    if (priority === 'low' && 'requestIdleCallback' in window) {
      return new Promise((resolve) => {
        (window as any).requestIdleCallback(() => {
          resolve(run());
        }, { timeout: 2500 });
      });
    }

    return run();
  }

  /**
   * Lazy-loads google/embeddinggemma-300m on WebGPU (q8) with automatic fallback to WASM (Xenova/all-MiniLM-L6-v2).
   */
  public async getExtractor(): Promise<any> {
    if (this.extractorPromise) {
      return this.extractorPromise;
    }

    this.setStatus('loading');

    this.extractorPromise = (async () => {
      try {
        // Dynamically import @huggingface/transformers so ONNX/WASM runtime is never in initial bundle
        const { pipeline, env } = await import('@huggingface/transformers');
        if (typeof window !== 'undefined') {
          env.useBrowserCache = true;
          env.allowLocalModels = false;
        }

        const webgpuSupported = await this.hasWebGPU();

        if (webgpuSupported) {
          try {
            const extractor = await pipeline('feature-extraction', PRIMARY_WEBGPU_MODEL, {
              device: 'webgpu',
              dtype: 'q8',
            });
            this.activeBackend = 'webgpu';
            this.setStatus('ready');
            return extractor;
          } catch (webgpuErr) {
            console.warn(
              `[ClientEmbedder] WebGPU load for ${PRIMARY_WEBGPU_MODEL} fell back to WASM (${FALLBACK_WASM_MODEL}):`,
              webgpuErr
            );
          }
        }

        try {
          const wasmExtractor = await pipeline('feature-extraction', FALLBACK_WASM_MODEL, {
            device: 'wasm',
            dtype: 'q8',
          });
          this.activeBackend = 'wasm';
          this.setStatus('ready');
          return wasmExtractor;
        } catch (wasmErr) {
          console.warn('[ClientEmbedder] WASM model load failed, using deterministic semantic projection:', wasmErr);
          this.activeBackend = 'lexical-hybrid';
          this.setStatus('fallback');
          return null;
        }
      } catch (err) {
        console.warn('[ClientEmbedder] Transformer initialization error, using deterministic projection:', err);
        this.activeBackend = 'lexical-hybrid';
        this.setStatus('fallback');
        return null;
      }
    })();

    return this.extractorPromise;
  }

  /**
   * Computes a mean-pooled and L2-normalized vector from a raw @huggingface/transformers Tensor output.
   */
  public meanPoolAndNormalize(tensorOutput: any): EmbeddingVector {
    if (!tensorOutput || !tensorOutput.data) {
      return [];
    }

    const data = Array.from(tensorOutput.data as Float32Array | number[]);
    const dims: number[] = tensorOutput.dims || [];

    // Shape [1, seq_len, hidden_dim] -> mean pool across seq_len
    if (dims.length === 3) {
      const seqLen = dims[1] || 1;
      const hiddenDim = dims[2] || data.length;
      const pooled = new Array<number>(hiddenDim).fill(0);

      for (let s = 0; s < seqLen; s++) {
        const offset = s * hiddenDim;
        for (let d = 0; d < hiddenDim; d++) {
          pooled[d] += data[offset + d] || 0;
        }
      }

      for (let d = 0; d < hiddenDim; d++) {
        pooled[d] /= seqLen;
      }

      return normalizeVector(pooled);
    }

    // Shape [1, hidden_dim] or [hidden_dim] -> already pooled, just L2 normalize
    return normalizeVector(data);
  }

  /**
   * Generates a normalized embedding vector for input text, caching results in memory.
   * If allowFastFallback is true and the neural model is still warming up, immediately
   * returns the deterministic semantic concept vector (<0.1ms) without blocking.
   */
  public async embed(
    text: string,
    options: { allowFastFallback?: boolean } = {}
  ): Promise<EmbeddingVector> {
    const clean = text.toLowerCase().trim();
    if (!clean) return new Array(128).fill(0);

    const cacheKey = `${this.activeBackend}:${clean}`;
    const cached = this.vectorCache.get(cacheKey);
    if (cached) return cached;

    // Fast-path: if model is still loading and caller allows fast fallback (e.g. typing, quick click),
    // return deterministic vector immediately (<0.1ms) to eliminate any UI freeze
    if (options.allowFastFallback && !this.isModelReady()) {
      const fastVec = computeDeterministicSemanticVector(clean);
      return fastVec;
    }

    try {
      const worker = this.getOrCreateWorker();
      if (worker) {
        const res = await this.callWorker('EMBED', { text: clean });
        if (res && res.vector && res.vector.length > 0) {
          const vec = Array.from(res.vector as Float32Array);
          this.vectorCache.set(`${this.activeBackend}:${clean}`, vec);
          return vec;
        }
      }

      const extractor = await this.getExtractor();
      if (extractor) {
        const output = await extractor(clean, { pooling: 'mean', normalize: true });
        const vec = this.meanPoolAndNormalize(output);
        if (vec.length > 0) {
          this.vectorCache.set(`${this.activeBackend}:${clean}`, vec);
          return vec;
        }
      }
    } catch (err) {
      console.warn('[ClientEmbedder] Neural extraction error, falling back to deterministic vector:', err);
    }

    const fallbackVec = computeDeterministicSemanticVector(clean);
    this.vectorCache.set(cacheKey, fallbackVec);
    return fallbackVec;
  }
}

/**
 * L2-normalizes a numeric vector so dot product equals cosine similarity.
 */
export function normalizeVector(vec: number[]): EmbeddingVector {
  const wasmOut = wasmNormalizeVector(vec);
  if (wasmOut) return wasmOut;

  let sumSq = 0;
  for (let i = 0; i < vec.length; i++) {
    sumSq += vec[i] * vec[i];
  }
  const norm = Math.sqrt(sumSq);
  if (norm === 0) return vec;
  const out = new Array<number>(vec.length);
  for (let i = 0; i < vec.length; i++) {
    out[i] = vec[i] / norm;
  }
  return out;
}

/**
 * Computes cosine similarity between two vectors in [-1, 1].
 */
export function cosineSimilarity(vecA: ArrayLike<number>, vecB: ArrayLike<number>): number {
  const wasmSim = wasmCosineSimilarity(vecA, vecB);
  if (wasmSim !== null) return wasmSim;

  const len = Math.min(vecA.length, vecB.length);
  if (len === 0) return 0;

  let dot = 0;
  let normA = 0;
  let normB = 0;

  for (let i = 0; i < len; i++) {
    const a = vecA[i];
    const b = vecB[i];
    dot += a * b;
    normA += a * a;
    normB += b * b;
  }

  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom === 0) return 0;
  return dot / denom;
}

/**
 * Batch-scores a query vector against a flattened row-major Float32Array matrix (N x dim).
 * Uses the Rust/WASM `dm-core-wasm` engine when loaded, falling back to a tight Float32Array loop.
 */
export function batchCosineSimilarity(
  query: ArrayLike<number>,
  matrixFlat: Float32Array,
  dim: number
): Float32Array {
  if (dim <= 0 || query.length < dim || matrixFlat.length < dim) {
    return new Float32Array(0);
  }

  const wasmScores = wasmBatchCosineSimilarity(query, matrixFlat, dim);
  if (wasmScores) return wasmScores;

  const queryF32 = query instanceof Float32Array ? query : Float32Array.from(query);

  const count = Math.floor(matrixFlat.length / dim);
  const scores = new Float32Array(count);

  let qNormSq = 0;
  for (let i = 0; i < dim; i++) {
    qNormSq += queryF32[i] * queryF32[i];
  }
  const qNorm = Math.sqrt(qNormSq);
  if (qNorm === 0) return scores;

  for (let r = 0; r < count; r++) {
    const offset = r * dim;
    let dot = 0;
    let rNormSq = 0;
    for (let i = 0; i < dim; i++) {
      const val = matrixFlat[offset + i];
      dot += queryF32[i] * val;
      rNormSq += val * val;
    }
    const denom = qNorm * Math.sqrt(rNormSq);
    scores[r] = denom === 0 ? 0 : dot / denom;
  }

  return scores;
}

/**
 * Deterministic semantic concept & character n-gram projection used as zero-latency fallback
 * if WebGPU/WASM weights are unavailable or restricted by offline environment.
 */
const DOMAIN_CONCEPT_CLUSTERS: string[][] = [
  ['start', 'begin', 'launch', 'run', 'timer', 'clock', 'countdown', 'session', 'minutes', 'seconds', 'hour'],
  ['pause', 'hold', 'freeze', 'wait', 'resume', 'continue', 'unpause', 'stop', 'end', 'finish', 'cancel', 'abort', 'reset', 'restart', 'skip', 'next'],
  ['add', 'extend', 'more', 'extra', 'reduce', 'subtract', 'remove', 'interval', 'alert', 'chime', 'every'],
  ['go', 'open', 'show', 'view', 'navigate', 'home', 'dashboard', 'routine', 'schedule', 'reformers', 'league', 'rewards', 'coins', 'wallet', 'achievements', 'log', 'book', 'analytics', 'history', 'presets', 'templates', 'settings', 'privacy', 'back'],
  ['meditation', 'meditate', 'mindfulness', 'zen', 'breath', 'breathing', 'oxygenation', 'pranayama', 'inhale', 'exhale', 'visualization', 'visualize', 'nsdr', 'nidra', 'prayer', 'gratitude', 'decompress'],
  ['workout', 'exercise', 'fitness', 'gym', 'stretch', 'pushups', 'squats', 'pullups', 'plank', 'cardio', 'movement', 'walk', 'run', 'jogging', 'cycling', 'yoga', 'mobility', 'posture', 'sunlight'],
  ['read', 'reading', 'book', 'scribe', 'scribing', 'journal', 'journaling', 'write', 'writing', 'sketch', 'brainstorm', 'guitar', 'piano', 'music', 'gaming', 'duolingo', 'language', 'figma', 'podcast'],
  ['deep', 'work', 'sprint', 'coding', 'code', 'debug', 'focus', 'pomodoro', 'study', 'exam', 'revision', 'flashcards', 'anki', 'leetcode', 'research', 'lecture', 'assignment', 'email', 'inbox', 'slack', 'meeting', 'standup'],
  ['water', 'drink', 'hydrate', 'hydration', 'glass', 'bottle', 'refill', 'coffee', 'tea', 'chai', 'matcha', 'smoothie', 'shake', 'electrolytes', 'lemon'],
  ['cook', 'cooking', 'meal', 'breakfast', 'lunch', 'dinner', 'snack', 'fruit', 'boil', 'bake', 'oven', 'groceries', 'tiffin', 'poha', 'oats', 'kitchen'],
  ['bed', 'made', 'clean', 'desk', 'workspace', 'tidy', 'dishes', 'dishwasher', 'laundry', 'clothes', 'fold', 'iron', 'trash', 'dust', 'sweep', 'mop', 'vacuum', 'bathroom', 'declutter'],
  ['brush', 'teeth', 'floss', 'mouthwash', 'wash', 'face', 'skincare', 'sunscreen', 'shower', 'bath', 'hair', 'shave', 'beard', 'nails', 'vitamins', 'medicine', 'pills', 'weigh', 'eye', 'strain'],
  ['plants', 'garden', 'prune', 'repot', 'pet', 'dog', 'cage', 'litter', 'repair', 'diy', 'fix', 'wifi', 'devices'],
  ['expenses', 'budget', 'bank', 'bills', 'invoice', 'tickets', 'flight', 'train', 'appointment', 'insurance', 'errands', 'parcel', 'delivery', 'commute', 'drive', 'car', 'bike', 'tire', 'fuel'],
  ['call', 'mom', 'dad', 'family', 'friends', 'mentor', 'community', 'primer', 'morning', 'restorer', 'evening', 'sunset', 'unplug', 'bedtime', 'sleep', 'alarm', 'nap'],
  ['coop', 'co-op', 'partner', 'peer', 'reformer', 'invite', 'coach', 'group', 'cluster', 'join', 'sync', 'nudge', 'sensor', 'eye', 'tracking', 'gaze', 'hands', 'free', 'audio', 'sounds', 'mute', 'silence', 'haptics'],
  ['balance', 'redeem', 'payout', 'cash', 'upi', 'certificate', 'pin', 'download', 'export', 'leaderboard', 'analyze', 'week', 'insights', 'movers', 'score', 'streak', 'report'],
];

export function computeDeterministicSemanticVector(text: string): EmbeddingVector {
  const wasmVec = wasmComputeDeterministicVector(text);
  if (wasmVec) return wasmVec;

  const dim = 128;
  const vec = new Array<number>(dim).fill(0);
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  // 1. Project onto semantic concept dimensions (0..DOMAIN_CONCEPT_CLUSTERS.length - 1)
  for (let c = 0; c < DOMAIN_CONCEPT_CLUSTERS.length; c++) {
    const cluster = DOMAIN_CONCEPT_CLUSTERS[c];
    for (const token of tokens) {
      if (cluster.includes(token)) {
        vec[c] += 2.5;
      } else if (cluster.some((w) => w.length >= 4 && (token.startsWith(w.slice(0, 4)) || w.startsWith(token.slice(0, 4))))) {
        vec[c] += 1.4;
      }
    }
  }

  // 2. Project token & character trigram hashes into remaining dimensions (32..127)
  for (const token of tokens) {
    let h = 2166136261;
    for (let i = 0; i < token.length; i++) {
      h ^= token.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    const idx = 32 + (Math.abs(h) % (dim - 32));
    vec[idx] += 1.0;

    // Project character trigrams for robust subword/fuzzy spelling resilience
    if (token.length >= 3) {
      for (let i = 0; i <= token.length - 3; i++) {
        const tri = token.slice(i, i + 3);
        let th = 2166136261;
        for (let j = 0; j < 3; j++) {
          th ^= tri.charCodeAt(j);
          th = Math.imul(th, 16777619);
        }
        const tidx = 32 + (Math.abs(th) % (dim - 32));
        vec[tidx] += 0.45;
      }
    }
  }

  return normalizeVector(vec);
}

export const clientEmbedder = ClientEmbedderSingleton.getInstance();

export async function embedText(
  text: string,
  options?: { allowFastFallback?: boolean }
): Promise<EmbeddingVector> {
  return clientEmbedder.embed(text, options);
}

export const computeClientEmbedding = embedText;

export function isEmbedderReady(): boolean {
  return clientEmbedder.isModelReady();
}

export function getEmbedderStatus(): ModelLoadingStatus {
  return clientEmbedder.getStatus();
}

export function preloadEmbedder(priority: 'low' | 'high' = 'low'): Promise<any> {
  return clientEmbedder.preload(priority);
}

export function onEmbedderStatusChange(
  listener: (status: ModelLoadingStatus) => void
): () => void {
  return clientEmbedder.onStatusChange(listener);
}

/**
 * Builds a structured semantic descriptor for a tuned routine schedule to compute
 * its WebGPU embeddinggemma-300m vector fingerprint for instant Co-Op matching.
 */
export function buildRoutineSemanticDescriptor(
  tuning: {
    profileName: string;
    wakeUpTime: string;
    sleepTime: string;
    workOrCollegeStart: string;
    workOrCollegeEnd: string;
    studyOrResearchPreference: string;
    studyDurationMinutes: number;
    moversWrapperMode: string;
    eveningCustomization: string[];
  },
  taskTitles: string[] = []
): string {
  const tasksSample = taskTitles.slice(0, 15).join(', ');
  return `Schedule Profile: ${tuning.profileName}. Wake: ${tuning.wakeUpTime}, Sleep: ${tuning.sleepTime}. Work Window: ${tuning.workOrCollegeStart} to ${tuning.workOrCollegeEnd}. Study Deep Work: ${tuning.studyOrResearchPreference} (${tuning.studyDurationMinutes}m). MOVERS Protocol Wrapper: ${tuning.moversWrapperMode}. Evening Habits: ${tuning.eveningCustomization.join(', ') || 'relaxation'}. Task Routine Pillars: ${tasksSample || 'Meditation, Deep Work, Hydration, Recovery'}.`;
}

/**
 * Computes a normalized vector embedding for a tuned routine.
 */
export async function computeRoutineVector(
  tuning: {
    profileName: string;
    wakeUpTime: string;
    sleepTime: string;
    workOrCollegeStart: string;
    workOrCollegeEnd: string;
    studyOrResearchPreference: string;
    studyDurationMinutes: number;
    moversWrapperMode: string;
    eveningCustomization: string[];
  },
  taskTitles: string[] = []
): Promise<EmbeddingVector> {
  const descriptor = buildRoutineSemanticDescriptor(tuning, taskTitles);
  return computeClientEmbedding(descriptor);
}

