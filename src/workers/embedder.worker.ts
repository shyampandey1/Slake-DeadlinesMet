/// Dedicated Web Worker for non-blocking client-side neural embeddings
/// (google/embeddinggemma-300m on WebGPU q8 with WASM all-MiniLM-L6-v2 fallback).

type WorkerStatus = 'idle' | 'loading' | 'ready' | 'fallback' | 'error';
type ActiveBackend = 'webgpu' | 'wasm' | 'lexical-hybrid';

const PRIMARY_WEBGPU_MODEL = 'google/embeddinggemma-300m';
const FALLBACK_WASM_MODEL = 'Xenova/all-MiniLM-L6-v2';

let extractorPromise: Promise<any> | null = null;
let activeBackend: ActiveBackend = 'lexical-hybrid';
let currentStatus: WorkerStatus = 'idle';

function emitStatus(status: WorkerStatus, backend: ActiveBackend) {
  currentStatus = status;
  activeBackend = backend;
  self.postMessage({ type: 'STATUS', status, backend });
}

async function hasWebGPU(): Promise<boolean> {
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

function meanPoolAndNormalize(tensorOutput: any): Float32Array {
  if (!tensorOutput || !tensorOutput.data) {
    return new Float32Array(0);
  }

  const raw = tensorOutput.data as Float32Array | number[];
  const dims: number[] = tensorOutput.dims || [];

  let pooled: Float32Array;
  if (dims.length === 3) {
    const seqLen = dims[1] || 1;
    const hiddenDim = dims[2] || raw.length;
    pooled = new Float32Array(hiddenDim);
    for (let s = 0; s < seqLen; s++) {
      const offset = s * hiddenDim;
      for (let d = 0; d < hiddenDim; d++) {
        pooled[d] += raw[offset + d] || 0;
      }
    }
    for (let d = 0; d < hiddenDim; d++) {
      pooled[d] /= seqLen;
    }
  } else {
    pooled = raw instanceof Float32Array ? new Float32Array(raw) : Float32Array.from(raw);
  }

  let sumSq = 0;
  for (let i = 0; i < pooled.length; i++) {
    sumSq += pooled[i] * pooled[i];
  }
  const norm = Math.sqrt(sumSq);
  if (norm > 0) {
    for (let i = 0; i < pooled.length; i++) {
      pooled[i] /= norm;
    }
  }
  return pooled;
}

async function getExtractor(): Promise<any> {
  if (extractorPromise) {
    return extractorPromise;
  }

  emitStatus('loading', activeBackend);

  extractorPromise = (async () => {
    try {
      const { pipeline, env } = await import('@huggingface/transformers');
      env.useBrowserCache = true;
      env.allowLocalModels = false;

      if (await hasWebGPU()) {
        try {
          const extractor = await pipeline('feature-extraction', PRIMARY_WEBGPU_MODEL, {
            device: 'webgpu',
            dtype: 'q8',
          });
          emitStatus('ready', 'webgpu');
          return extractor;
        } catch (webgpuErr) {
          console.warn(
            `[EmbedderWorker] WebGPU load for ${PRIMARY_WEBGPU_MODEL} fell back to WASM (${FALLBACK_WASM_MODEL}):`,
            webgpuErr
          );
        }
      }

      try {
        const wasmExtractor = await pipeline('feature-extraction', FALLBACK_WASM_MODEL, {
          device: 'wasm',
          dtype: 'q8',
        });
        emitStatus('ready', 'wasm');
        return wasmExtractor;
      } catch (wasmErr) {
        console.warn('[EmbedderWorker] WASM model load failed, using deterministic projection:', wasmErr);
        emitStatus('fallback', 'lexical-hybrid');
        return null;
      }
    } catch (err) {
      console.warn('[EmbedderWorker] Initialization error, using deterministic projection:', err);
      emitStatus('fallback', 'lexical-hybrid');
      return null;
    }
  })();

  return extractorPromise;
}

self.addEventListener('message', async (event: MessageEvent) => {
  const msg = event.data;
  if (!msg || typeof msg !== 'object') return;

  if (msg.type === 'PRELOAD') {
    await getExtractor();
    if (msg.id !== undefined) {
      self.postMessage({
        type: 'PRELOAD_DONE',
        id: msg.id,
        status: currentStatus,
        backend: activeBackend,
      });
    }
    return;
  }

  if (msg.type === 'EMBED') {
    const { id, text } = msg;
    try {
      const extractor = await getExtractor();
      if (extractor && typeof text === 'string' && text.trim()) {
        const output = await extractor(text, { pooling: 'mean', normalize: true });
        const vec = meanPoolAndNormalize(output);
        if (vec.length > 0) {
          (self as any).postMessage(
            { type: 'EMBED_RESULT', id, vector: vec, backend: activeBackend },
            [vec.buffer]
          );
          return;
        }
      }
      self.postMessage({ type: 'EMBED_RESULT', id, vector: null, backend: activeBackend });
    } catch {
      self.postMessage({ type: 'EMBED_RESULT', id, vector: null, backend: activeBackend });
    }
  }
});
