import { useCallback, useEffect, useRef, useState } from 'react';
import { API, wsUrl } from '@/config/api';
import type { SourceSwitches, SourceUsed } from '@/components/ChatSources';

const VOICE_WS_URL = wsUrl(API.voiceWs);
const VAD_FRAME_SAMPLES = 480; // 30ms @ 16kHz mono, must match server's VAD_FRAME_SAMPLES

// 'ready': agent has finished speaking but the mic is still muted — the user
// must click the mic button to start listening again (no auto-resume). This
// is deliberate: continuously-open mic during playback was picking up echo
// and background noise as false input (including Whisper hallucinating text
// from silence), so listening is now fully push-to-talk-per-turn instead of
// always-on with automatic barge-in detection.
export type CallStatus = 'idle' | 'connecting' | 'listening' | 'thinking' | 'speaking' | 'ready' | 'error';

interface VoiceCallCallbacks {
  onTranscript: (text: string) => void;
  onReplyStart: () => void;
  onReplyChunk: (text: string) => void;
  onReplyDone: (sourcesUsed?: SourceUsed[]) => void;
  onInterrupted: () => void;
  onError: (message: string) => void;
}

interface VoiceCallHook {
  isCallActive: boolean;
  status: CallStatus;
  isSupported: boolean;
  startCall: () => Promise<void>;
  endCall: () => void;
  /** Cuts off the current response (if any) and starts listening again.
   * Call this from the mic button while status is 'thinking' | 'speaking' | 'ready'. */
  interrupt: () => void;
}

function floatTo16BitPCM(input: Float32Array): Int16Array {
  const out = new Int16Array(input.length);
  for (let i = 0; i < input.length; i++) {
    const s = Math.max(-1, Math.min(1, input[i]));
    out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return out;
}

function concatInt16(a: Int16Array, b: Int16Array): Int16Array {
  const out = new Int16Array(a.length + b.length);
  out.set(a, 0);
  out.set(b, a.length);
  return out;
}

// `new AudioContext({sampleRate: 16000})` is only a hint — some browser/OS/hardware
// combinations silently keep the device's native rate (commonly 44100/48000)
// instead, which would corrupt every frame sent to the server's 16kHz VAD. Resample
// defensively rather than trusting the requested rate actually took effect.
function resampleTo16k(input: Float32Array, inputSampleRate: number): Float32Array {
  if (inputSampleRate === 16000) return input;
  const ratio = inputSampleRate / 16000;
  const outputLength = Math.floor(input.length / ratio);
  const output = new Float32Array(outputLength);
  for (let i = 0; i < outputLength; i++) {
    const srcIndex = i * ratio;
    const srcIndexFloor = Math.floor(srcIndex);
    const srcIndexCeil = Math.min(srcIndexFloor + 1, input.length - 1);
    const frac = srcIndex - srcIndexFloor;
    output[i] = input[srcIndexFloor] * (1 - frac) + input[srcIndexCeil] * frac;
  }
  return output;
}

export const useVoiceCall = (callbacks: VoiceCallCallbacks, sources: SourceSwitches): VoiceCallHook => {
  const [isCallActive, setIsCallActive] = useState(false);
  const [status, setStatus] = useState<CallStatus>('idle');

  const wsRef = useRef<WebSocket | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const residualRef = useRef<Int16Array>(new Int16Array(0));
  // True from the moment an utterance is sent off for transcription through
  // the whole thinking+speaking phase — onaudioprocess still fires (the
  // capture graph stays connected) but frames are dropped rather than sent
  // while this is set, so the server never sees mic audio during playback.
  const isMicMutedRef = useRef(false);

  // Playback: scheduled through the SAME AudioContext used for mic capture (which
  // is already confirmed unlocked/running, since it's actively processing input)
  // rather than a separate `new Audio()` element. HTMLMediaElement.play() and
  // AudioContext are gated by independent autoplay-policy checks in some browsers —
  // routing through the already-running context sidesteps that gate entirely, and
  // also gives sample-accurate back-to-back scheduling instead of `onended`
  // round-trip gaps.
  const pendingBuffersRef = useRef<ArrayBuffer[]>([]);
  // Text for a sentence arrives (and would otherwise render) well before that
  // sentence's audio is even synthesized, let alone played — the server sends
  // reply_text_chunk immediately, then spends ~1-2s on TTS. For a long reply,
  // the full transcript can appear in a few seconds while the audio queue is
  // still minutes from catching up, which reads as "it stopped speaking early"
  // when a later turn/interrupt cuts off the backlog. Queue text alongside its
  // audio and reveal each sentence only when that sentence actually starts
  // playing, so what's on screen never gets ahead of what's been said.
  const pendingTextRef = useRef<string[]>([]);
  const isProcessingRef = useRef(false);
  const nextPlayTimeRef = useRef(0);
  const activeSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  // Set when the server says generation is done but playback is still catching
  // up on queued sentences — processQueue fires onReplyDone once it drains.
  const replyDonePendingRef = useRef(false);
  // Bumped on every clearAudioQueue() (barge-in / turn change). decodeAudioData
  // is async, so an item already shifted out of the queue and mid-decode when
  // an interrupt fires isn't actually stoppable — without this it would still
  // finish, play its audio, and reveal its text once decode resolves, despite
  // having been "cancelled." Each item captures the generation it belongs to
  // and is discarded entirely (no audio, no text) if that generation is stale
  // by the time decode completes.
  const audioGenerationRef = useRef(0);
  const intentionalCloseRef = useRef(false);
  const callbacksRef = useRef(callbacks);
  callbacksRef.current = callbacks;
  const sourcesRef = useRef(sources);
  sourcesRef.current = sources;
  const replySourcesRef = useRef<SourceUsed[] | undefined>(undefined);

  // A switch flipped during a call applies from the next question.
  useEffect(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({ type: 'sources', sources }));
    }
  }, [sources]);

  const isSupported =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof AudioContext !== 'undefined' &&
    typeof WebSocket !== 'undefined';

  const clearAudioQueue = useCallback(() => {
    audioGenerationRef.current += 1;
    pendingBuffersRef.current = [];
    pendingTextRef.current = [];
    replyDonePendingRef.current = false;
    activeSourcesRef.current.forEach(s => {
      try { s.stop(); } catch { /* already stopped/ended */ }
    });
    activeSourcesRef.current = [];
    nextPlayTimeRef.current = 0;
  }, []);

  const processQueue = useCallback(async () => {
    if (isProcessingRef.current) return;
    isProcessingRef.current = true;
    try {
      const audioContext = audioContextRef.current;
      while (audioContext && pendingBuffersRef.current.length > 0) {
        const myGeneration = audioGenerationRef.current;
        const raw = pendingBuffersRef.current.shift()!;
        const text = pendingTextRef.current.shift();
        let audioBuffer: AudioBuffer;
        try {
          audioBuffer = await audioContext.decodeAudioData(raw);
        } catch (err) {
          console.error('[VoiceCall] Failed to decode audio chunk:', err);
          if (audioGenerationRef.current === myGeneration && text !== undefined) {
            // Still reveal the text — the sentence just can't be spoken, but
            // it shouldn't vanish from the transcript either (unless this
            // turn was itself superseded in the meantime).
            callbacksRef.current.onReplyChunk(text);
          }
          continue;
        }
        if (audioGenerationRef.current !== myGeneration) {
          // Superseded (barge-in / new turn) while this chunk was decoding —
          // drop it entirely rather than playing stale audio with no text.
          continue;
        }
        const source = audioContext.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(audioContext.destination);
        const startAt = Math.max(audioContext.currentTime, nextPlayTimeRef.current);
        source.start(startAt);
        nextPlayTimeRef.current = startAt + audioBuffer.duration;
        activeSourcesRef.current.push(source);
        setStatus('speaking');
        if (text !== undefined) callbacksRef.current.onReplyChunk(text);
        source.onended = () => {
          activeSourcesRef.current = activeSourcesRef.current.filter(s => s !== source);
          // Only transition once reply_done has actually arrived — the queue
          // can transiently empty out between sentences while more are still
          // being generated, and that's not "ready for the next question" (the
          // mic must stay muted through it).
          if (
            activeSourcesRef.current.length === 0 &&
            pendingBuffersRef.current.length === 0 &&
            replyDonePendingRef.current
          ) {
            replyDonePendingRef.current = false;
            setStatus('ready');
            callbacksRef.current.onReplyDone(replySourcesRef.current);
          }
        };
      }
    } finally {
      isProcessingRef.current = false;
    }
  }, []);

  const enqueueAudio = useCallback((text: string, arrayBuffer: ArrayBuffer) => {
    pendingTextRef.current.push(text);
    pendingBuffersRef.current.push(arrayBuffer);
    processQueue();
  }, [processQueue]);

  const teardownAudioPipeline = () => {
    processorRef.current?.disconnect();
    sourceRef.current?.disconnect();
    processorRef.current = null;
    sourceRef.current = null;
    streamRef.current?.getTracks().forEach(t => t.stop());
    streamRef.current = null;
    if (audioContextRef.current && audioContextRef.current.state !== 'closed') {
      audioContextRef.current.close().catch(() => {});
    }
    audioContextRef.current = null;
    residualRef.current = new Int16Array(0);
  };

  const endCall = useCallback(() => {
    intentionalCloseRef.current = true;
    try {
      wsRef.current?.send(JSON.stringify({ type: 'end_call' }));
    } catch {
      // ignore
    }
    wsRef.current?.close();
    wsRef.current = null;
    clearAudioQueue();
    teardownAudioPipeline();
    setIsCallActive(false);
    setStatus('idle');
  }, [clearAudioQueue]);

  const interrupt = useCallback(() => {
    if (!isCallActive) return;
    try {
      wsRef.current?.send(JSON.stringify({ type: 'interrupt' }));
    } catch {
      // ignore
    }
    clearAudioQueue();
    isMicMutedRef.current = false;
    setStatus('listening');
  }, [isCallActive, clearAudioQueue]);

  const startCall = useCallback(async () => {
    if (!isSupported || isCallActive) return;
    setStatus('connecting');
    isMicMutedRef.current = false;

    try {
      // The mic is explicitly muted while the assistant is thinking/speaking
      // (see the 'transcript' handler below) so echo/noise picked up during
      // playback can no longer trigger a false response. These constraints
      // are still worth keeping on for general capture quality and STT
      // accuracy — noiseSuppression/autoGainControl help Whisper regardless.
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      streamRef.current = stream;

      const audioContext = new AudioContext({ sampleRate: 16000 });
      audioContextRef.current = audioContext;
      // A context built after an `await` (not synchronously inside the click handler)
      // can start 'suspended' on some browsers, in which case onaudioprocess never
      // fires at all and no audio is ever captured — resume explicitly rather than
      // assuming it's already running. This also unlocks it for the buffer-source
      // playback used below.
      if (audioContext.state !== 'running') {
        await audioContext.resume();
      }
      console.log('[VoiceCall] AudioContext sampleRate:', audioContext.sampleRate, 'state:', audioContext.state);

      intentionalCloseRef.current = false;
      const ws = new WebSocket(`${VOICE_WS_URL}?session_id=default`);
      ws.binaryType = 'arraybuffer';
      wsRef.current = ws;

      let didOpen = false;

      ws.onopen = () => {
        didOpen = true;
        ws.send(JSON.stringify({ type: 'sources', sources: sourcesRef.current }));
        const source = audioContext.createMediaStreamSource(stream);
        const processor = audioContext.createScriptProcessor(4096, 1, 1);
        sourceRef.current = source;
        processorRef.current = processor;

        processor.onaudioprocess = (e) => {
          if (ws.readyState !== WebSocket.OPEN) return;
          if (isMicMutedRef.current) {
            residualRef.current = new Int16Array(0); // drop any stale partial frame
            return;
          }
          const raw = e.inputBuffer.getChannelData(0);
          const input = resampleTo16k(raw, audioContext.sampleRate);
          const int16 = floatTo16BitPCM(input);
          const combined = concatInt16(residualRef.current, int16);
          const usableFrames = Math.floor(combined.length / VAD_FRAME_SAMPLES);
          const usableSamples = usableFrames * VAD_FRAME_SAMPLES;
          if (usableSamples > 0) {
            const toSend = combined.subarray(0, usableSamples);
            ws.send(toSend.buffer.slice(toSend.byteOffset, toSend.byteOffset + toSend.byteLength));
          }
          residualRef.current = combined.slice(usableSamples);
        };

        source.connect(processor);
        processor.connect(audioContext.destination);

        setIsCallActive(true);
        setStatus('listening');
      };

      let lastText: string | undefined;

      ws.onmessage = (event) => {
        if (typeof event.data === 'string') {
          let msg: any;
          try {
            msg = JSON.parse(event.data);
          } catch {
            return;
          }
          switch (msg.type) {
            case 'connected':
              break;
            case 'transcript':
              // Your utterance has been sent off for processing — mute until
              // you explicitly click to interrupt or ask the next question.
              isMicMutedRef.current = true;
              setStatus('thinking');
              callbacksRef.current.onTranscript(msg.text);
              break;
            case 'reply_start':
              replyDonePendingRef.current = false;
              callbacksRef.current.onReplyStart();
              break;
            case 'reply_text_chunk':
              // Held until its paired BINARY audio chunk arrives, then revealed
              // together in processQueue() — see the note on pendingTextRef.
              lastText = msg.text;
              break;
            case 'reply_done':
              replySourcesRef.current = msg.sources_used;
              // Don't mark the turn "done" until everything queued has actually
              // played — otherwise the transcript can look finished (cursor
              // gone) seconds or minutes before the agent stops talking.
              if (activeSourcesRef.current.length === 0 && pendingBuffersRef.current.length === 0) {
                callbacksRef.current.onReplyDone(replySourcesRef.current);
                setStatus('ready'); // mic stays muted — click to ask the next question
              } else {
                replyDonePendingRef.current = true;
              }
              break;
            case 'interrupted':
              clearAudioQueue();
              isMicMutedRef.current = false;
              callbacksRef.current.onInterrupted();
              setStatus('listening');
              break;
            case 'listening':
              setStatus('listening');
              break;
            case 'error':
              callbacksRef.current.onError(msg.message || 'Voice agent error');
              break;
          }
        } else {
          enqueueAudio(lastText ?? '', event.data as ArrayBuffer);
        }
      };

      ws.onerror = (event) => {
        // The WebSocket spec deliberately withholds detail here for security —
        // onclose (which fires right after) carries the actual code/reason.
        console.error('[VoiceCall] WebSocket error event:', event);
      };

      ws.onclose = (event) => {
        console.error('[VoiceCall] WebSocket closed:', event.code, event.reason, 'intentional:', intentionalCloseRef.current);
        if (!intentionalCloseRef.current) {
          const message = didOpen
            ? `Voice call disconnected unexpectedly (code ${event.code}). Please try again.`
            : `Could not reach the voice server at ${VOICE_WS_URL} (code ${event.code}). Is the backend running (./start.sh)?`;
          callbacksRef.current.onError(message);
        }
        setIsCallActive(false);
        setStatus('idle');
        clearAudioQueue();
        teardownAudioPipeline();
      };
    } catch (error) {
      console.error('Failed to start voice call:', error);
      callbacksRef.current.onError('Could not access the microphone.');
      setStatus('error');
      teardownAudioPipeline();
    }
  }, [isSupported, isCallActive, clearAudioQueue, enqueueAudio]);

  return { isCallActive, status, isSupported, startCall, endCall, interrupt };
};
