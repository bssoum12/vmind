"use client";

import { useCallback, useEffect, useRef, useState } from 'react';

export type SpeechStatus = 'idle' | 'listening' | 'transcribing' | 'loading-model' | 'error';
export type SpeechEngine = 'native' | 'local';

interface UseSpeechToTextOptions {
  onResult?: (text: string) => void;
}

export interface UseSpeechToTextReturn {
  status: SpeechStatus;
  transcript: string;
  error: string | null;
  engine: SpeechEngine;
  modelProgress: number;
  start: () => Promise<void>;
  stop: () => void;
  cancel: () => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence?: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives?: number;
  onstart?: (() => void) | null;
  onaudiostart?: (() => void) | null;
  onsoundstart?: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

const SESSION_FORCE_LOCAL_KEY = 'vmind_stt_force_local';
const FALLBACK_NATIVE_ERRORS = new Set([
  'network',
  'service-not-allowed',
  'language-not-supported',
]);

const NATIVE_WATCHDOG_MS = 4000;
const TARGET_SAMPLE_RATE = 16000;
const SILENCE_RMS_THRESHOLD = 0.012;
const POST_SPEECH_SILENCE_MS = 1500;
const INITIAL_SILENCE_TIMEOUT_MS = 8000;
const MAX_RECORDING_MS = 60000;
const SILENCE_POLL_MS = 80;

// Shared lazy worker singleton across hook mounts so the model stays warm in memory during the session
let sharedWorker: Worker | null = null;
let sharedModelReady = false;

function getNativeSpeechCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function isForcedLocalInSession(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return sessionStorage.getItem(SESSION_FORCE_LOCAL_KEY) === '1';
  } catch {
    return false;
  }
}

function rememberForceLocalInSession(): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(SESSION_FORCE_LOCAL_KEY, '1');
  } catch {
    // ignore storage errors
  }
}

function resolveInitialEngine(): SpeechEngine {
  if (typeof window === 'undefined') return 'native';
  if (!getNativeSpeechCtor() || isForcedLocalInSession()) {
    return 'local';
  }
  return 'native';
}

function mapMediaErrorToFrench(err: unknown): string {
  const name = (err as { name?: string })?.name || '';
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return 'Accès au microphone refusé. Autorisez le microphone dans votre navigateur.';
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError' || name === 'OverconstrainedError') {
    return 'Aucun microphone détecté sur cet appareil.';
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Le microphone est indisponible ou déjà utilisé par une autre application.';
  }
  return 'Reconnaissance vocale indisponible.';
}

async function decodeBlobTo16kMonoFloat32(blob: Blob): Promise<Float32Array> {
  const arrayBuffer = await blob.arrayBuffer();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    throw new Error('AUDIO_CONTEXT_UNSUPPORTED');
  }

  const audioCtx = new AudioCtx();
  try {
    const decoded = await audioCtx.decodeAudioData(arrayBuffer.slice(0));
    const numChannels = decoded.numberOfChannels;
    const length = decoded.length;

    // Mix down to mono
    const monoBuffer = audioCtx.createBuffer(1, length, decoded.sampleRate);
    const monoData = monoBuffer.getChannelData(0);
    if (numChannels === 1) {
      monoData.set(decoded.getChannelData(0));
    } else {
      for (let ch = 0; ch < numChannels; ch++) {
        const chData = decoded.getChannelData(ch);
        for (let i = 0; i < length; i++) {
          monoData[i] += chData[i] / numChannels;
        }
      }
    }

    if (decoded.sampleRate === TARGET_SAMPLE_RATE) {
      return new Float32Array(monoData);
    }

    const targetLength = Math.max(1, Math.ceil(decoded.duration * TARGET_SAMPLE_RATE));
    const offlineCtx = new OfflineAudioContext(1, targetLength, TARGET_SAMPLE_RATE);
    const source = offlineCtx.createBufferSource();
    source.buffer = monoBuffer;
    source.connect(offlineCtx.destination);
    source.start(0);
    const resampled = await offlineCtx.startRendering();
    return new Float32Array(resampled.getChannelData(0));
  } finally {
    await audioCtx.close().catch(() => {});
  }
}

export function useSpeechToText(options: UseSpeechToTextOptions = {}): UseSpeechToTextReturn {
  const onResultRef = useRef(options.onResult);
  onResultRef.current = options.onResult;

  const [status, setStatus] = useState<SpeechStatus>('idle');
  const [transcript, setTranscript] = useState<string>('');
  const [error, setError] = useState<string | null>(null);
  const [engine, setEngine] = useState<SpeechEngine>('native');
  const [modelProgress, setModelProgress] = useState<number>(0);

  // Lifecycle guards
  const sessionSeqRef = useRef<number>(0);
  const cancelledRef = useRef<boolean>(false);

  // Native Web Speech refs
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const nativeWatchdogTimerRef = useRef<number | null>(null);
  const finalTextRef = useRef<string>('');
  const interimTextRef = useRef<string>('');
  const switchingToLocalRef = useRef<boolean>(false);
  const nativeErrorHandledRef = useRef<boolean>(false);

  // Local MediaRecorder + AudioContext refs
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const monitorCtxRef = useRef<AudioContext | null>(null);
  const silenceTimerRef = useRef<number | null>(null);
  const maxDurationTimerRef = useRef<number | null>(null);
  const hasSpokenRef = useRef<boolean>(false);

  useEffect(() => {
    setEngine(resolveInitialEngine());
  }, []);

  const clearNativeWatchdog = useCallback(() => {
    if (nativeWatchdogTimerRef.current !== null) {
      window.clearTimeout(nativeWatchdogTimerRef.current);
      nativeWatchdogTimerRef.current = null;
    }
  }, []);

  const cleanupNative = useCallback(() => {
    clearNativeWatchdog();
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      rec.onstart = null;
      rec.onaudiostart = null;
      rec.onsoundstart = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.abort();
      } catch {
        // ignore
      }
    }
  }, [clearNativeWatchdog]);

  const cleanupLocalMedia = useCallback(() => {
    if (silenceTimerRef.current !== null) {
      window.clearInterval(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    if (maxDurationTimerRef.current !== null) {
      window.clearTimeout(maxDurationTimerRef.current);
      maxDurationTimerRef.current = null;
    }
    const recorder = mediaRecorderRef.current;
    mediaRecorderRef.current = null;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.ondataavailable = null;
        recorder.onstop = null;
        recorder.onerror = null;
        recorder.stop();
      } catch {
        // ignore
      }
    }
    const stream = mediaStreamRef.current;
    mediaStreamRef.current = null;
    if (stream) {
      stream.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
    }
    const ctx = monitorCtxRef.current;
    monitorCtxRef.current = null;
    if (ctx) {
      ctx.close().catch(() => {});
    }
    audioChunksRef.current = [];
  }, []);

  const ensureLocalWorkerReady = useCallback(async (seq: number): Promise<Worker> => {
    // Lazy worker instantiation — Chrome native users never execute this path
    if (!sharedWorker) {
      sharedWorker = new Worker(new URL('./whisper.worker.ts', import.meta.url), {
        type: 'module',
      });
    }
    const worker = sharedWorker;

    if (sharedModelReady) {
      return worker;
    }

    setStatus('loading-model');
    setModelProgress(0);

    await new Promise<void>((resolve, reject) => {
      const handleMessage = (ev: MessageEvent) => {
        const msg = ev.data || {};
        if (msg.type === 'progress') {
          if (sessionSeqRef.current === seq && typeof msg.percent === 'number') {
            setModelProgress(Math.max(0, Math.min(100, Math.round(msg.percent))));
          }
          return;
        }
        if (msg.type === 'ready') {
          worker.removeEventListener('message', handleMessage);
          worker.removeEventListener('error', handleError);
          sharedModelReady = true;
          resolve();
          return;
        }
        if (msg.type === 'error') {
          worker.removeEventListener('message', handleMessage);
          worker.removeEventListener('error', handleError);
          reject(new Error(msg.message || 'MODEL_UNAVAILABLE'));
        }
      };

      const handleError = (ev: ErrorEvent) => {
        worker.removeEventListener('message', handleMessage);
        worker.removeEventListener('error', handleError);
        // Reset broken worker singleton so subsequent retries can try cleanly
        try {
          worker.terminate();
        } catch {
          // ignore
        }
        if (sharedWorker === worker) {
          sharedWorker = null;
          sharedModelReady = false;
        }
        reject(new Error(ev.message || 'WORKER_INIT_ERROR'));
      };

      worker.addEventListener('message', handleMessage);
      worker.addEventListener('error', handleError);
      worker.postMessage({ type: 'load' });
    });

    return worker;
  }, []);

  const transcribeWithWorker = useCallback(
    async (worker: Worker, audio: Float32Array, seq: number): Promise<string> => {
      return new Promise<string>((resolve, reject) => {
        const reqId = `stt_${seq}_${Date.now()}`;
        const handleMessage = (ev: MessageEvent) => {
          const msg = ev.data || {};
          if (msg.id !== reqId) return;
          if (msg.type === 'result') {
            worker.removeEventListener('message', handleMessage);
            worker.removeEventListener('error', handleError);
            resolve(typeof msg.text === 'string' ? msg.text : '');
          } else if (msg.type === 'error') {
            worker.removeEventListener('message', handleMessage);
            worker.removeEventListener('error', handleError);
            reject(new Error(msg.message || 'TRANSCRIBE_FAILED'));
          }
        };
        const handleError = (ev: ErrorEvent) => {
          worker.removeEventListener('message', handleMessage);
          worker.removeEventListener('error', handleError);
          reject(new Error(ev.message || 'WORKER_RUNTIME_ERROR'));
        };
        worker.addEventListener('message', handleMessage);
        worker.addEventListener('error', handleError);
        worker.postMessage({ type: 'transcribe', id: reqId, audio }, [audio.buffer]);
      });
    },
    []
  );

  const startLocalRecording = useCallback(
    async (seq: number) => {
      setEngine('local');
      setError(null);
      setTranscript('');
      hasSpokenRef.current = false;

      if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
        setStatus('error');
        setError('Reconnaissance vocale indisponible.');
        return;
      }

      // 1. Request microphone access immediately inside the user gesture
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (err) {
        if (sessionSeqRef.current !== seq || cancelledRef.current) return;
        setStatus('error');
        setError(mapMediaErrorToFrench(err));
        return;
      }

      if (sessionSeqRef.current !== seq || cancelledRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      mediaStreamRef.current = stream;

      // 2. Lazily load the Whisper Web Worker + local model/WASM assets
      let worker: Worker;
      try {
        worker = await ensureLocalWorkerReady(seq);
      } catch (err) {
        console.warn('[STT] Local Whisper unavailable:', err);
        cleanupLocalMedia();
        if (sessionSeqRef.current !== seq || cancelledRef.current) return;
        setStatus('error');
        setError('Reconnaissance vocale indisponible.');
        return;
      }

      if (sessionSeqRef.current !== seq || cancelledRef.current) {
        cleanupLocalMedia();
        return;
      }

      if (typeof MediaRecorder === 'undefined') {
        cleanupLocalMedia();
        setStatus('error');
        setError('Reconnaissance vocale indisponible.');
        return;
      }

      // 3. Start recording + silence monitoring
      audioChunksRef.current = [];
      const preferredMimeTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/ogg;codecs=opus',
        'audio/mp4',
      ];
      const mimeType = preferredMimeTypes.find(
        (m) => typeof MediaRecorder.isTypeSupported === 'function' && MediaRecorder.isTypeSupported(m)
      );

      let recorder: MediaRecorder;
      try {
        recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      } catch {
        cleanupLocalMedia();
        setStatus('error');
        setError('Reconnaissance vocale indisponible.');
        return;
      }

      mediaRecorderRef.current = recorder;
      setStatus('listening');

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          audioChunksRef.current.push(ev.data);
        }
      };

      recorder.onerror = () => {
        cleanupLocalMedia();
        if (sessionSeqRef.current !== seq || cancelledRef.current) return;
        setStatus('error');
        setError('Reconnaissance vocale indisponible.');
      };

      recorder.onstop = async () => {
        const chunks = [...audioChunksRef.current];
        const spoken = hasSpokenRef.current;
        const blobType = recorder.mimeType || 'audio/webm';
        cleanupLocalMedia();

        if (sessionSeqRef.current !== seq || cancelledRef.current) return;

        if (!spoken || chunks.length === 0) {
          setStatus('error');
          setError("Je n'ai rien entendu.");
          return;
        }

        const audioBlob = new Blob(chunks, { type: blobType });
        if (audioBlob.size < 200) {
          setStatus('error');
          setError("Je n'ai rien entendu.");
          return;
        }

        setStatus('transcribing');
        try {
          const pcm16k = await decodeBlobTo16kMonoFloat32(audioBlob);
          if (sessionSeqRef.current !== seq || cancelledRef.current) return;

          const text = (await transcribeWithWorker(worker, pcm16k, seq)).trim();
          if (sessionSeqRef.current !== seq || cancelledRef.current) return;

          if (!text) {
            setStatus('error');
            setError("Je n'ai rien entendu.");
            return;
          }

          setTranscript(text);
          setStatus('idle');
          onResultRef.current?.(text);
        } catch (err) {
          console.warn('[STT] Local transcription failed:', err);
          if (sessionSeqRef.current !== seq || cancelledRef.current) return;
          setStatus('error');
          setError('Reconnaissance vocale indisponible.');
        }
      };

      // Silence detector using Web Audio AnalyserNode
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const monitorCtx = new AudioCtx();
          monitorCtxRef.current = monitorCtx;
          const source = monitorCtx.createMediaStreamSource(stream);
          const analyser = monitorCtx.createAnalyser();
          analyser.fftSize = 2048;
          source.connect(analyser);

          const data = new Float32Array(analyser.fftSize);
          const startedAt = Date.now();
          let silenceStartedAt: number | null = null;

          silenceTimerRef.current = window.setInterval(() => {
            if (sessionSeqRef.current !== seq || recorder.state !== 'recording') return;
            analyser.getFloatTimeDomainData(data);
            let sumSquares = 0;
            for (let i = 0; i < data.length; i++) {
              sumSquares += data[i] * data[i];
            }
            const rms = Math.sqrt(sumSquares / data.length);
            const now = Date.now();

            if (rms >= SILENCE_RMS_THRESHOLD) {
              hasSpokenRef.current = true;
              silenceStartedAt = null;
            } else if (hasSpokenRef.current) {
              if (silenceStartedAt === null) {
                silenceStartedAt = now;
              } else if (now - silenceStartedAt >= POST_SPEECH_SILENCE_MS) {
                if (recorder.state === 'recording') {
                  recorder.stop();
                }
              }
            } else if (now - startedAt >= INITIAL_SILENCE_TIMEOUT_MS) {
              if (recorder.state === 'recording') {
                recorder.stop();
              }
            }
          }, SILENCE_POLL_MS);
        } else {
          // If AudioContext is unavailable, allow manual stop to pass audio through
          hasSpokenRef.current = true;
        }
      } catch {
        hasSpokenRef.current = true;
      }

      // Hard limit: 60 seconds max recording
      maxDurationTimerRef.current = window.setTimeout(() => {
        if (sessionSeqRef.current === seq && recorder.state === 'recording') {
          recorder.stop();
        }
      }, MAX_RECORDING_MS);

      recorder.start(250);
    },
    [cleanupLocalMedia, ensureLocalWorkerReady, transcribeWithWorker]
  );

  const startNativeRecognition = useCallback(
    async (seq: number) => {
      const Ctor = getNativeSpeechCtor();
      if (!Ctor) {
        void startLocalRecording(seq);
        return;
      }

      setEngine('native');
      setError(null);
      setTranscript('');
      finalTextRef.current = '';
      interimTextRef.current = '';
      switchingToLocalRef.current = false;
      nativeErrorHandledRef.current = false;

      // Ensure microphone permission is resolved BEFORE starting the 4s native
      // watchdog, so the timer never expires while the user is reading the
      // browser's "Allow microphone" prompt.
      if (typeof navigator !== 'undefined' && navigator.permissions?.query) {
        let permState: PermissionState | null = null;
        try {
          const perm = await navigator.permissions.query({
            name: 'microphone' as PermissionName,
          });
          permState = perm.state;
        } catch {
          // Permissions API for 'microphone' unsupported (e.g. Safari) — proceed directly
        }

        if (sessionSeqRef.current !== seq || cancelledRef.current) return;

        if (permState === 'denied') {
          setStatus('error');
          setError('Accès au microphone refusé. Autorisez le microphone dans votre navigateur.');
          return;
        }

        if (permState === 'prompt' && navigator.mediaDevices?.getUserMedia) {
          setStatus('listening');
          try {
            const probeStream = await navigator.mediaDevices.getUserMedia({ audio: true });
            probeStream.getTracks().forEach((t) => t.stop());
          } catch (err) {
            if (sessionSeqRef.current !== seq || cancelledRef.current) return;
            setStatus('error');
            setError(mapMediaErrorToFrench(err));
            return;
          }
          if (sessionSeqRef.current !== seq || cancelledRef.current) return;
        }
      }

      let recognition: SpeechRecognitionLike;
      try {
        recognition = new Ctor();
      } catch {
        rememberForceLocalInSession();
        void startLocalRecording(seq);
        return;
      }

      recognition.lang = 'fr-FR';
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;
      recognitionRef.current = recognition;

      const isActiveNative = () =>
        sessionSeqRef.current === seq &&
        !cancelledRef.current &&
        !switchingToLocalRef.current &&
        recognitionRef.current === recognition;

      const markSignOfLife = () => {
        if (!isActiveNative()) return;
        clearNativeWatchdog();
      };

      recognition.onstart = markSignOfLife;
      recognition.onaudiostart = markSignOfLife;
      recognition.onsoundstart = markSignOfLife;

      recognition.onresult = (event) => {
        if (!isActiveNative()) return;
        clearNativeWatchdog();
        let finalPart = '';
        let interimPart = '';
        for (let i = 0; i < event.results.length; i++) {
          const res = event.results[i];
          const text = res?.[0]?.transcript || '';
          if (res.isFinal) {
            finalPart += text;
          } else {
            interimPart += text;
          }
        }
        finalTextRef.current = finalPart.trim();
        interimTextRef.current = interimPart.trim();
        const combined = [finalTextRef.current, interimTextRef.current].filter(Boolean).join(' ').trim();
        setTranscript(combined);
      };

      recognition.onerror = (event) => {
        if (!isActiveNative()) return;
        clearNativeWatchdog();
        const code = String(event?.error || '').toLowerCase();

        if (FALLBACK_NATIVE_ERRORS.has(code)) {
          switchingToLocalRef.current = true;
          rememberForceLocalInSession();
          cleanupNative();
          void startLocalRecording(seq);
          return;
        }

        nativeErrorHandledRef.current = true;
        cleanupNative();

        if (code === 'not-allowed') {
          setStatus('error');
          setError('Accès au microphone refusé. Autorisez le microphone dans votre navigateur.');
        } else if (code === 'audio-capture') {
          setStatus('error');
          setError('Aucun microphone détecté sur cet appareil.');
        } else if (code === 'no-speech') {
          setStatus('error');
          setError("Je n'ai rien entendu.");
        } else if (code === 'aborted') {
          setStatus('idle');
        } else {
          setStatus('error');
          setError('Reconnaissance vocale indisponible.');
        }
      };

      recognition.onend = () => {
        if (!isActiveNative()) return;
        clearNativeWatchdog();
        if (nativeErrorHandledRef.current) return;
        recognitionRef.current = null;

        const combined = [finalTextRef.current, interimTextRef.current]
          .filter(Boolean)
          .join(' ')
          .trim();

        if (combined) {
          setTranscript(combined);
          setStatus('idle');
          onResultRef.current?.(combined);
        } else {
          setStatus('error');
          setError("Je n'ai rien entendu.");
        }
      };

      try {
        setStatus('listening');
        // Watchdog: if the browser's native recognition shows no sign of life within 4s,
        // abort it, fall back to local Whisper for this attempt, and remember for this session.
        nativeWatchdogTimerRef.current = window.setTimeout(() => {
          nativeWatchdogTimerRef.current = null;
          if (!isActiveNative()) return;
          switchingToLocalRef.current = true;
          rememberForceLocalInSession();
          cleanupNative();
          void startLocalRecording(seq);
        }, NATIVE_WATCHDOG_MS);
        recognition.start();
      } catch {
        switchingToLocalRef.current = true;
        rememberForceLocalInSession();
        cleanupNative();
        void startLocalRecording(seq);
      }
    },
    [cleanupNative, clearNativeWatchdog, startLocalRecording]
  );

  const start = useCallback(async () => {
    cleanupNative();
    cleanupLocalMedia();
    cancelledRef.current = false;
    const seq = ++sessionSeqRef.current;

    if (typeof window !== 'undefined' && !window.isSecureContext) {
      setStatus('error');
      setError('Micro indisponible : connexion non sécurisée');
      return;
    }

    const chosenEngine = resolveInitialEngine();
    setEngine(chosenEngine);
    setError(null);
    setTranscript('');

    if (chosenEngine === 'local') {
      await startLocalRecording(seq);
    } else {
      await startNativeRecognition(seq);
    }
  }, [cleanupLocalMedia, cleanupNative, startLocalRecording, startNativeRecognition]);

  const stop = useCallback(() => {
    // Native path: stop() keeps finalized + interim text via onend
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      return;
    }

    // Local path: stop MediaRecorder so onstop runs transcription on what was recorded
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state === 'recording') {
      try {
        recorder.stop();
      } catch {
        // ignore
      }
      return;
    }

    // If currently loading model or transcribing, stop acts as cancel
    cancelledRef.current = true;
    sessionSeqRef.current += 1;
    cleanupNative();
    cleanupLocalMedia();
    setStatus('idle');
  }, [cleanupLocalMedia, cleanupNative]);

  const cancel = useCallback(() => {
    cancelledRef.current = true;
    sessionSeqRef.current += 1;
    cleanupNative();
    cleanupLocalMedia();
    setStatus('idle');
    setTranscript('');
    setError(null);
  }, [cleanupLocalMedia, cleanupNative]);

  useEffect(() => {
    return () => {
      cancelledRef.current = true;
      sessionSeqRef.current += 1;
      cleanupNative();
      cleanupLocalMedia();
    };
  }, [cleanupLocalMedia, cleanupNative]);

  return {
    status,
    transcript,
    error,
    engine,
    modelProgress,
    start,
    stop,
    cancel,
  };
}
