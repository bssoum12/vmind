import { pipeline, env } from '@huggingface/transformers';
import { WHISPER_MODEL } from './whisperConfig.mjs';

// Strict self-hosted configuration: never fetch models or WASM binaries from external CDNs
env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = '/models/';
env.useBrowserCache = true;

const ORT_MJS_PATH = '/ort/ort-wasm-simd-threaded.asyncify.mjs';
const ORT_WASM_PATH = '/ort/ort-wasm-simd-threaded.asyncify.wasm';
const MODEL_CHECK_PATH = `/models/${WHISPER_MODEL}/config.json`;

if (env.backends?.onnx?.wasm) {
  // Single-threaded WASM so no COOP/COEP headers are required
  env.backends.onnx.wasm.numThreads = 1;
  env.backends.onnx.wasm.wasmPaths = {
    mjs: ORT_MJS_PATH,
    wasm: ORT_WASM_PATH,
  };
}

type AsrPipeline = (
  audio: Float32Array,
  options?: Record<string, unknown>
) => Promise<{ text?: string } | Array<{ text?: string }>>;

let transcriberPromise: Promise<AsrPipeline> | null = null;

interface ProgressItem {
  status?: string;
  file?: string;
  loaded?: number;
  total?: number;
  progress?: number;
}

const fileProgress = new Map<string, { loaded: number; total: number }>();

function emitAggregatedProgress(item: ProgressItem) {
  if (!item) return;
  const key = item.file || 'model';
  if (typeof item.loaded === 'number' && typeof item.total === 'number' && item.total > 0) {
    fileProgress.set(key, { loaded: item.loaded, total: item.total });
  } else if (item.status === 'done') {
    const existing = fileProgress.get(key);
    if (existing) {
      fileProgress.set(key, { loaded: existing.total, total: existing.total });
    }
  } else if (typeof item.progress === 'number') {
    fileProgress.set(key, { loaded: item.progress, total: 100 });
  }

  let totalLoaded = 0;
  let totalBytes = 0;
  fileProgress.forEach((v) => {
    totalLoaded += v.loaded;
    totalBytes += v.total;
  });

  if (totalBytes > 0) {
    const percent = Math.min(99, Math.max(0, Math.round((totalLoaded / totalBytes) * 100)));
    self.postMessage({ type: 'progress', percent, file: key });
  }
}

async function verifyLocalAssetsAvailable(): Promise<void> {
  // Verify both self-hosted model config and ONNX WASM binary exist (reject HTML 404 fallbacks)
  const [modelRes, wasmRes, mjsRes] = await Promise.all([
    fetch(MODEL_CHECK_PATH, { method: 'GET' }),
    fetch(ORT_WASM_PATH, { method: 'HEAD' }),
    fetch(ORT_MJS_PATH, { method: 'HEAD' }),
  ]);

  const modelCt = (modelRes.headers.get('content-type') || '').toLowerCase();
  if (!modelRes.ok || modelCt.includes('text/html')) {
    throw new Error('LOCAL_MODEL_MISSING');
  }
  const wasmCt = (wasmRes.headers.get('content-type') || '').toLowerCase();
  if (!wasmRes.ok || wasmCt.includes('text/html')) {
    throw new Error('LOCAL_ORT_WASM_MISSING');
  }
  const mjsCt = (mjsRes.headers.get('content-type') || '').toLowerCase();
  if (!mjsRes.ok || mjsCt.includes('text/html')) {
    throw new Error('LOCAL_ORT_MJS_MISSING');
  }
}

function getTranscriber(): Promise<AsrPipeline> {
  if (!transcriberPromise) {
    fileProgress.clear();
    transcriberPromise = (async () => {
      await verifyLocalAssetsAvailable();
      const pipe = await pipeline('automatic-speech-recognition', WHISPER_MODEL, {
        dtype: 'q8',
        device: 'wasm',
        progress_callback: (item: ProgressItem) => {
          emitAggregatedProgress(item);
        },
      });
      self.postMessage({ type: 'progress', percent: 100 });
      return pipe as unknown as AsrPipeline;
    })().catch((err) => {
      // Clear cached failed promise so a later retry can recover if assets become available
      transcriberPromise = null;
      throw err;
    });
  }
  return transcriberPromise;
}

function cleanWhisperTranscript(raw: string): string {
  const cleaned = raw
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\((?:silence|musique|bruit|inaudible|rires|applaudissements)[^)]*\)/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  // Filter pure punctuation or single-char noise
  if (!cleaned || /^[\s.,!?;:…'"«»\-–—]+$/.test(cleaned)) {
    return '';
  }
  return cleaned;
}

self.addEventListener('message', async (event: MessageEvent) => {
  const msg = event.data || {};

  if (msg.type === 'load') {
    try {
      await getTranscriber();
      self.postMessage({ type: 'ready' });
    } catch (err: unknown) {
      const detail = err instanceof Error ? err.message : String(err);
      self.postMessage({
        type: 'error',
        message: `Reconnaissance vocale indisponible (${detail}).`,
      });
    }
    return;
  }

  if (msg.type === 'transcribe') {
    const reqId = msg.id;
    try {
      const audio = msg.audio instanceof Float32Array ? msg.audio : new Float32Array(msg.audio || []);
      if (audio.length === 0) {
        self.postMessage({ type: 'result', id: reqId, text: '', durationMs: 0 });
        return;
      }

      const transcriber = await getTranscriber();
      const t0 = performance.now();
      const output = await transcriber(audio, {
        language: 'french',
        task: 'transcribe',
        chunk_length_s: 30,
        stride_length_s: 5,
      });
      const durationMs = Math.round(performance.now() - t0);

      const rawText = Array.isArray(output)
        ? output.map((o) => o?.text || '').join(' ')
        : output?.text || '';
      const text = cleanWhisperTranscript(rawText);

      self.postMessage({ type: 'result', id: reqId, text, durationMs });
    } catch (err: unknown) {
      const detail = err instanceof Error ? err.message : String(err);
      self.postMessage({
        type: 'error',
        id: reqId,
        message: `Reconnaissance vocale indisponible (${detail}).`,
      });
    }
  }
});
