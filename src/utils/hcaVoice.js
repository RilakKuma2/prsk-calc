// MySekai talk voices played from standalone .hca clips (the stored waveform, no AAC
// re-encoding) published next to the old .m4a on asset2. Screens keep building the
// .m4a URL; createVoiceAudio swaps the extension, fetches the clip when it is played,
// decodes it in a worker and plays it with WebAudio, starting as soon as the decoded
// start arrives. A clip that is missing plays the AAC URL instead.
import { HCA_DECODER_JS, HCA_DECODER_WASM, HCA_DECODER_WASM_SIMD } from './hcaVoiceAssets';

const ASSET2 = 'https://asset2.rilaksekai.com/';
const ROOTS = ['mysekai/talk/voice/', 'mysekai/talk/birthday/voice/'];
const AudioContextClass = typeof window !== 'undefined' ? window.AudioContext || window.webkitAudioContext : undefined;
const enabled = typeof Worker === 'function' && typeof AudioBuffer === 'function' && !!AudioContextClass;

function query() {
  try { return new URLSearchParams(window.location.search); } catch { return new URLSearchParams(); }
}

/** The .hca clip behind a talk voice .m4a URL, or null for sounds that stay AAC. */
export function hcaVoiceUrl(url) {
  if (!enabled || typeof url !== 'string' || !url.startsWith(ASSET2) || !/\.m4a$/i.test(url)) return null;
  const path = url.slice(ASSET2.length);
  if (!ROOTS.some((root) => path.startsWith(root))) return null;
  // `hcaVoiceHost` serves the same paths elsewhere (tests).
  const host = (query().get('hcaVoiceHost') || ASSET2).replace(/\/*$/, '/');
  return `${host}${path.replace(/\.m4a$/i, '.hca')}`;
}

const decoderUrls = () => {
  const base = new URL(import.meta.env.BASE_URL || '/', window.location.href);
  return { wasmUrl: new URL(HCA_DECODER_WASM, base).href, simdUrl: new URL(HCA_DECODER_WASM_SIMD, base).href, jsUrl: new URL(HCA_DECODER_JS, base).href };
};

// One long-lived worker; requests are answered in order.
let worker;
let sequence = 0;
const pending = new Map();
function request(message, transfer = [], onPart) {
  if (!worker) {
    worker = new Worker(new URL('./hcaVoice.worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      const item = pending.get(data.id);
      if (!item) return;
      if (data.part) { item.onPart?.(data.part); return; }
      pending.delete(data.id);
      if (data.error) item.reject(Error(data.error)); else item.resolve(data.result);
    };
    worker.onerror = (event) => {
      const error = Error(event.message || 'Voice worker failed');
      pending.forEach((item) => item.reject(error));
      pending.clear();
      worker.terminate();
      worker = undefined;
    };
  }
  const id = ++sequence;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject, onPart });
    worker.postMessage({ id, urls: decoderUrls(), ...message }, transfer);
  });
}

let context;
let warmed = false;
/** Called once a dialogue with voices is shown: when the page is idle, the decoder is
 * fetched at low priority and the worker started, so the first line does not wait for
 * it and the dialogue's own loading is not slowed. A line pressed earlier starts it. */
export function warmVoiceDecoder() {
  if (warmed || !enabled) return;
  warmed = true;
  const start = () => {
    // After a click on the page the audio device can start now (~0.1 s) instead of on
    // the first line; elsewhere (iOS) the context stays suspended until play() resumes it.
    if (navigator.userActivation?.hasBeenActive) { try { context ??= new AudioContextClass(); } catch { /* play() retries */ } }
    request({ op: 'warm' }).catch(() => { warmed = false; });
  };
  if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(start, { timeout: 2000 });
  else setTimeout(start, 300);
}

class ClipMissingError extends Error {}

// A clip (25-130 KB) is fetched when its line is played; recent ones are kept for replays.
const clips = new Map();
function clipBytes(url) {
  let entry = clips.get(url);
  if (entry) { clips.delete(url); clips.set(url, entry); return entry; }
  entry = (async () => {
    let response;
    try { response = await fetch(url); } catch (error) { throw new ClipMissingError(String(error)); }
    if (!response.ok) throw new ClipMissingError(`HTTP ${response.status}`);
    return response.arrayBuffer();
  })();
  entry.catch(() => { if (clips.get(url) === entry) clips.delete(url); });
  clips.set(url, entry);
  while (clips.size > 16) clips.delete(clips.keys().next().value);
  return entry;
}

// Created (if not yet) and resumed inside the play gesture (required on iOS). The playback audio
// session keeps voices audible with the silent switch on, as the <audio> element was.
function audioContext() {
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* unsupported */ }
  context ??= new AudioContextClass();
  if (context.state !== 'running') context.resume?.().catch(() => {});
  return context;
}

function toBuffer({ cue, channels }) {
  const buffer = new AudioBuffer({ numberOfChannels: channels.length, length: channels[0].length, sampleRate: cue.sampleRate });
  channels.forEach((data, channel) => buffer.copyToChannel(data, channel));
  return buffer;
}

const gcd = (a, b) => (b ? gcd(b, a % b) : a);
// Where the rest takes over from the head: whole clip samples that are also whole
// output frames, so both sources are resampled in phase and the join is seamless.
function splitPoint(head, rate) {
  const step = head.sampleRate / gcd(head.sampleRate, rate);
  return (Math.floor(head.length / step) * step || head.length) / head.sampleRate;
}

/** The part of HTMLAudioElement the talk screens use (play, pause, onended, onerror,
 * onplaying, paused), backed by an .hca clip. */
class HcaVoiceAudio {
  constructor(src, clip) {
    this.src = src;
    this.error = null;
    this.onended = null;
    this.onerror = null;
    this.onplaying = null;
    this.nodes = [];
    this.origin = 0; // context time of position 0 while playing
    this.position = 0; // seconds, while not playing
    this.running = false;
    this.onHeadOnly = false;
    this.run = 0;
    this.wanted = false;
    this.released = false;
    this.failedPlay = false; // failed while a play() was waiting: that play() rejects
    this.playable = new Promise((resolve) => { this.markReady = resolve; });
    clipBytes(clip).then((bytes) => {
      const copy = bytes.slice(0); // the worker takes it; the cached copy stays for replays
      return request({ op: 'clip', bytes: copy }, [copy], (head) => {
        if (this.released || this.error) return;
        try { this.head = toBuffer(head); } catch { return; } // the whole clip decides
        this.markReady();
      });
    }).then((pcm) => {
      if (this.released || this.error) return;
      // An unplayable buffer (e.g. unsupported sample rate) must fail, not leave play() pending.
      try { this.full = toBuffer(pcm); } catch (error) { this.unplayable(error); return; }
      if (this.onHeadOnly) this.scheduleRest();
      this.head = undefined; // the playing node keeps its own reference; replays use the whole clip
      this.markReady();
    }, (error) => {
      if (this.released) return;
      if (error instanceof ClipMissingError) this.useFallback(); else this.unplayable(error);
    });
  }

  // The clip cannot be played from HCA (decoder not loaded, worker failure, a buffer this
  // browser rejects): like a missing clip, the AAC plays instead, unless the line has
  // already been heard in part, which must not start over.
  unplayable(error) {
    const message = error instanceof Error ? error.message : String(error);
    if (this.running || this.position > 0) { this.fail(message); return; }
    console.warn(`HCA voice unavailable, playing AAC: ${this.src}: ${message}`);
    this.head = undefined;
    this.useFallback();
  }

  useFallback() {
    const audio = this.fallback = new Audio(this.src);
    audio.onended = () => { this.wanted = false; this.onended?.(); };
    audio.onplaying = () => this.onplaying?.();
    audio.onerror = (event) => { this.error = audio.error; this.wanted = false; this.onerror?.(event); };
    this.markReady();
  }

  fail(message) {
    this.stopNodes();
    this.error = { code: 4, message };
    this.failedPlay = this.wanted;
    this.wanted = false;
    console.warn(`HCA voice failed: ${this.src}: ${message}`);
    this.markReady();
    this.onerror?.();
  }

  schedule(buffer, at, offset, last) {
    const node = context.createBufferSource();
    const run = this.run;
    node.buffer = buffer;
    node.connect(this.gain);
    node.onended = () => {
      if (!last || run !== this.run) return;
      this.stopNodes(); this.position = 0; this.wanted = false; this.onended?.();
    };
    node.start(at, offset);
    this.nodes.push(node);
  }

  start() {
    // The AAC took over while this start was waiting for the audio context.
    if (this.fallback) { this.fallback.play().catch(() => {}); return; }
    if (context.state !== 'running') {
      context.resume().then(() => { if (this.wanted && !this.running && !this.released) this.start(); },
        (error) => this.fail(String(error)));
      return;
    }
    if (!this.gain) { this.gain = context.createGain(); this.gain.connect(context.destination); }
    // One render quantum ahead, so the head and the rest share an exact start time.
    const at = context.currentTime + 128 / context.sampleRate;
    this.origin = at - this.position;
    this.running = true;
    if (this.full) this.schedule(this.full, at, this.position, true);
    else { this.onHeadOnly = true; this.schedule(this.head, at, this.position, false); }
    this.onplaying?.();
  }

  // The rest arrived while the head plays: the head stops at the split point and the rest starts there.
  scheduleRest() {
    const earliest = context.currentTime + 128 / context.sampleRate;
    let split = splitPoint(this.head, context.sampleRate);
    if (this.origin + split < earliest) split = this.head.duration; // missed: let the head finish
    let at = this.origin + split;
    if (at < earliest) { at = earliest; this.origin = at - split; } // decoding fell behind: resume there
    this.onHeadOnly = false;
    this.nodes[0]?.stop(at);
    this.schedule(this.full, at, split, true);
  }

  stopNodes() {
    this.run += 1; this.running = false; this.onHeadOnly = false;
    this.nodes.forEach((node) => { node.onended = null; try { node.stop(); } catch { /* not started */ } node.disconnect(); });
    this.nodes = [];
    // Screens drop a voice after pause() without releasing it: leave nothing in the audio graph.
    this.gain?.disconnect(); this.gain = undefined;
  }

  get paused() { return this.fallback ? this.fallback.paused : !this.wanted; }

  play() {
    if (this.released) return Promise.reject(new DOMException('Voice released', 'AbortError'));
    // Inside the user's gesture, before any await. A context that cannot be created must
    // reject like HTMLAudioElement.play(), not throw past the caller's .catch().
    try { audioContext(); } catch (error) { if (!this.fallback) return Promise.reject(error); }
    this.wanted = true;
    return this.playable.then(() => {
      if (this.released) return undefined;
      // Like HTMLAudioElement, a failed clip rejects the play() that was waiting for it
      // (the talk screen resets its playing state there); a paused one does not.
      if (this.error && !this.fallback && (this.wanted || this.failedPlay)) {
        this.failedPlay = false; this.wanted = false;
        throw new DOMException(this.error.message, 'NotSupportedError');
      }
      if (!this.wanted) return undefined;
      if (this.fallback) return this.fallback.play();
      if (!this.running) this.start();
      return undefined;
    });
  }

  pause() {
    this.wanted = false;
    this.fallback?.pause();
    if (!this.running) return;
    const length = (this.full || this.head).duration;
    this.position = Math.min(Math.max(0, context.currentTime - this.origin), length);
    this.stopNodes();
  }

  removeAttribute(name) {
    if (name !== 'src' || this.released) return;
    this.released = true; this.wanted = false;
    this.stopNodes(); this.gain?.disconnect(); this.gain = undefined;
    this.head = undefined; this.full = undefined;
    if (this.fallback) { this.fallback.pause(); this.fallback.removeAttribute('src'); this.fallback.load(); }
  }

  load() {}
}

/** `new Audio(url)` for every sound; MySekai talk voices play their .hca clip. */
export function createVoiceAudio(url) {
  const clip = hcaVoiceUrl(url);
  return clip ? new HcaVoiceAudio(url, clip) : new Audio(url);
}
