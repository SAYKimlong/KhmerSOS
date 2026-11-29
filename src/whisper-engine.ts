/**
 * KhmerSOS model engine: sends spoken phrases to our fine-tuned Whisper model (server/asr_server.py).
 *
 * How it works:
 * 1. Listens to the microphone through the app's existing AudioContext.
 * 2. Voice activity detection: a phrase starts when the sound is clearly louder than the background
 *    noise, and ends after 0.7 s of quiet (or after 8 s, whichever comes first).
 * 3. The phrase is resampled to 16 kHz and POSTed to the server as raw float32 samples.
 * 4. The Khmer text that comes back is handed to the app (onText), which runs the SOS matcher on it.
 */

export const MODEL_SERVER = '/asr'; // proxied to http://127.0.0.1:8765 by vite.config.ts

export type ModelEngineState = 'waiting' | 'hearing' | 'transcribing';

export interface ModelServerInfo {
  ok: boolean;
  device?: string;
  model?: string;
}

export async function checkModelServer(timeoutMs = 1500): Promise<ModelServerInfo> {
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    const res = await fetch(`${MODEL_SERVER}/health`, { signal: ctrl.signal });
    clearTimeout(timer);
    if (!res.ok) return { ok: false };
    const info = await res.json();
    return { ok: !!info.ok, device: info.device, model: info.model };
  } catch {
    return { ok: false };
  }
}

const TARGET_RATE = 16000;
const FRAME = 4096;             // samples per audio callback (~85 ms at 48 kHz)
const END_SILENCE_MS = 700;     // quiet time that ends a phrase
const MAX_PHRASE_MS = 8000;     // send long speech in pieces of at most 8 s
const MIN_PHRASE_MS = 350;      // ignore clicks and very short noises
const PRE_ROLL_FRAMES = 3;      // keep ~0.25 s before speech starts so the first syllable is not cut

/** Resample to 16 kHz with linear interpolation. */
function resample(input: Float32Array, fromRate: number): Float32Array {
  if (fromRate === TARGET_RATE) return input;
  const ratio = fromRate / TARGET_RATE;
  const out = new Float32Array(Math.floor(input.length / ratio));
  for (let i = 0; i < out.length; i++) {
    const pos = i * ratio;
    const i0 = Math.floor(pos);
    const i1 = Math.min(i0 + 1, input.length - 1);
    const t = pos - i0;
    out[i] = input[i0] * (1 - t) + input[i1] * t;
  }
  return out;
}

function concat(chunks: Float32Array[]): Float32Array {
  const out = new Float32Array(chunks.reduce((n, c) => n + c.length, 0));
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}

export class WhisperStream {
  private processor: ScriptProcessorNode | null = null;
  private mute: GainNode | null = null;
  private preRoll: Float32Array[] = [];
  private phrase: Float32Array[] = [];
  private speaking = false;
  private speechFrames = 0;
  private silentMs = 0;
  private phraseMs = 0;
  private noiseFloor = 0.01;
  private queue: Promise<void> = Promise.resolve();
  private running = false;

  constructor(
    private ctx: AudioContext,
    private source: MediaStreamAudioSourceNode,
    private onText: (text: string, ms: number) => void,
    private onState: (state: ModelEngineState) => void = () => {},
    private onError: (message: string) => void = () => {},
  ) {}

  start() {
    if (this.running) return;
    this.running = true;
    // ScriptProcessorNode is deprecated but works in every browser without extra files.
    this.processor = this.ctx.createScriptProcessor(FRAME, 1, 1);
    this.mute = this.ctx.createGain();
    this.mute.gain.value = 0; // the node must reach the speakers to run, so connect it silently
    this.source.connect(this.processor);
    this.processor.connect(this.mute);
    this.mute.connect(this.ctx.destination);
    this.processor.onaudioprocess = e => this.onFrame(e.inputBuffer.getChannelData(0));
    this.onState('waiting');
  }

  stop() {
    this.running = false;
    try { this.source.disconnect(this.processor!); } catch { /* already disconnected */ }
    this.processor?.disconnect();
    this.mute?.disconnect();
    if (this.processor) this.processor.onaudioprocess = null;
    this.processor = null;
    this.mute = null;
    this.phrase = [];
    this.preRoll = [];
    this.speaking = false;
  }

  private onFrame(data: Float32Array) {
    if (!this.running) return;
    const frame = new Float32Array(data); // copy: the browser reuses the buffer
    let sum = 0;
    for (let i = 0; i < frame.length; i++) sum += frame[i] * frame[i];
    const rms = Math.sqrt(sum / frame.length);
    const frameMs = (frame.length / this.ctx.sampleRate) * 1000;
    const loud = rms > Math.max(0.012, this.noiseFloor * 3);

    if (!this.speaking) {
      // Track the background noise level while nobody is speaking
      this.noiseFloor = 0.95 * this.noiseFloor + 0.05 * rms;
      this.preRoll.push(frame);
      if (this.preRoll.length > PRE_ROLL_FRAMES) this.preRoll.shift();
      this.speechFrames = loud ? this.speechFrames + 1 : 0;
      if (this.speechFrames >= 2) {           // two loud frames in a row = speech started
        this.speaking = true;
        this.phrase = [...this.preRoll];
        this.phraseMs = this.phrase.length * frameMs;
        this.silentMs = 0;
        this.onState('hearing');
      }
      return;
    }

    this.phrase.push(frame);
    this.phraseMs += frameMs;
    this.silentMs = loud ? 0 : this.silentMs + frameMs;
    if (this.silentMs >= END_SILENCE_MS || this.phraseMs >= MAX_PHRASE_MS) {
      const audio = concat(this.phrase);
      const spokenMs = this.phraseMs - this.silentMs;
      this.speaking = false;
      this.phrase = [];
      this.speechFrames = 0;
      if (spokenMs >= MIN_PHRASE_MS) this.send(resample(audio, this.ctx.sampleRate));
      else this.onState('waiting');
    }
  }

  private send(audio: Float32Array) {
    // Send phrases one after another so their text arrives in the order they were spoken
    this.queue = this.queue.then(async () => {
      if (!this.running) return;
      this.onState('transcribing');
      try {
        const res = await fetch(`${MODEL_SERVER}/transcribe`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/octet-stream' },
          body: audio.buffer as ArrayBuffer,
        });
        if (!res.ok) throw new Error(`server answered ${res.status}`);
        const { text, ms } = await res.json();
        if (this.running && text) this.onText(text, ms);
      } catch (err) {
        this.onError(`Model server not reachable (${(err as Error).message}). Is server/asr_server.py running?`);
      } finally {
        if (this.running) this.onState(this.speaking ? 'hearing' : 'waiting');
      }
    });
  }
}
