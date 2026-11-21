/* eslint-disable no-restricted-globals */
// Decodes standalone .hca talk clips to planar float PCM. The decoded start is posted
// early, once the rest is expected to finish in half the time the start takes to play
// (right after ~0.37 s with WASM, later with the slower JS build), then the whole clip.

// v128.const probe: use the SIMD build only where it validates.
const SIMD_PROBE = new Uint8Array([0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 22, 1, 20, 0, 253, 12,
  ...new Array(16).fill(0), 11]);
const ABI = ['audio_input', 'audio_mount', 'audio_output', 'audio_output_len', 'audio_open', 'audio_read', 'audio_pcm', 'audio_close'];
const validApi = (api, memory) => memory && ABI.every((name) => typeof api[name] === 'function');

let api;
let ready;

function loadDecoder({ wasmUrl, simdUrl, jsUrl }, priority = 'auto') {
  ready ??= (async () => {
    let failure = Error('WebAssembly is unavailable');
    if (typeof WebAssembly === 'object' && typeof WebAssembly.instantiate === 'function') {
      const urls = typeof WebAssembly.validate === 'function' && WebAssembly.validate(SIMD_PROBE) ? [simdUrl, wasmUrl] : [wasmUrl];
      for (const url of urls) {
        try {
          const response = await fetch(url, { priority });
          if (!response.ok) throw Error(`HCA decoder HTTP ${response.status}`);
          let source;
          try { source = await WebAssembly.instantiateStreaming(response.clone(), {}); }
          catch { source = await WebAssembly.instantiate(await response.arrayBuffer(), {}); }
          const exports = source.instance.exports;
          if (!validApi(exports, exports.memory instanceof WebAssembly.Memory)) throw Error('Invalid HCA decoder ABI');
          return exports;
        } catch (error) { failure = error; }
      }
    }
    try {
      const module = await import(/* @vite-ignore */ jsUrl);
      if (!validApi(module, module?.memory?.buffer instanceof ArrayBuffer)) throw Error('Invalid HCA decoder ABI');
      return module;
    } catch (error) { throw failure || error; }
  })().then((loaded) => (api = loaded), (error) => { ready = undefined; throw error; });
  return ready;
}

const text = () => new TextDecoder().decode(new Uint8Array(api.memory.buffer, api.audio_output(), api.audio_output_len()));

function decodeClip(id, bytes) {
  const pointer = api.audio_input(bytes.byteLength);
  if (!pointer) throw Error('Voice exceeds memory limit');
  new Uint8Array(api.memory.buffer, pointer, bytes.byteLength).set(new Uint8Array(bytes));
  if (!api.audio_mount()) throw Error(text());
  const cue = JSON.parse(text())[0];
  if (!cue) throw Error('Empty HCA clip');
  const { channels, frames } = cue;
  if (!Number.isSafeInteger(frames) || frames < 1 || frames * channels * 4 > 64 * 1024 * 1024) throw Error('Voice exceeds PCM limit');
  const planar = Array.from({ length: channels }, () => new Float32Array(frames));
  const stream = api.audio_open(cue.index);
  if (!stream) throw Error(text());
  const started = performance.now();
  let frame = 0;
  let headSent = false;
  try {
    for (;;) {
      const count = api.audio_read(stream, 16);
      if (count < 0) throw Error(text());
      if (!count) break;
      if (frame + count > frames) throw Error('Decoded voice is too long');
      const pcm = new Float32Array(api.memory.buffer, api.audio_pcm(), count * channels);
      if (channels === 1) planar[0].set(pcm, frame);
      else for (let i = 0; i < count; i++) for (let c = 0; c < channels; c++) planar[c][frame + i] = pcm[i * channels + c];
      frame += count;
      if (!headSent && frame < frames) {
        const remainingMs = (performance.now() - started) / frame * (frames - frame);
        if (remainingMs * 2 <= frame / cue.sampleRate * 1000) {
          headSent = true;
          const head = planar.map((channel) => channel.slice(0, frame));
          self.postMessage({ id, part: { cue, channels: head } }, head.map((channel) => channel.buffer));
        }
      }
    }
  } finally { api.audio_close(stream); }
  if (frame !== frames) throw Error('Decoded voice is incomplete');
  return { cue, channels: planar };
}

self.onmessage = async ({ data }) => {
  const { id, op } = data;
  try {
    await loadDecoder(data.urls, op === 'warm' ? 'low' : 'auto');
    if (op === 'warm') { self.postMessage({ id, result: true }); return; }
    if (op !== 'clip') throw Error(`Invalid voice operation: ${op}`);
    const result = decodeClip(id, data.bytes);
    self.postMessage({ id, result }, result.channels.map((channel) => channel.buffer));
  } catch (error) {
    self.postMessage({ id, error: error instanceof Error ? error.message : String(error) });
  }
};
