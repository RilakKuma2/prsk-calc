import { decodeStateData } from './stateCodec.js';

// A single lazy Worker, at most four retained jobs, no account-data cache.
// Both apps use this module only at the network boundary, never during polling.
let worker;
let active;
let sequence = 0;
let idleTimer;
let disabled = false;
const queue = [];

function stop() {
  clearTimeout(idleTimer);
  worker?.terminate();
  worker = undefined;
}

function fail() {
  disabled = true;
  stop();
  if (active) { clearTimeout(active.timer); active.reject(new Error('Account codec unavailable')); }
  active = undefined;
  for (const job of queue.splice(0)) job.reject(new Error('Account codec unavailable'));
}

function pump() {
  if (active || !queue.length) return;
  clearTimeout(idleTimer);
  try {
    if (!worker) {
      worker = new Worker(new URL('./stateCodec.worker.js', import.meta.url), { type: 'module' });
      worker.onerror = fail;
      worker.onmessageerror = fail;
      worker.onmessage = ({ data }) => {
        if (!active || data.id !== active.id) return;
        const job = active;
        clearTimeout(job.timer);
        active = undefined;
        if (data.failed) job.reject(new Error('Account codec failed'));
        else job.resolve(data.value);
        if (queue.length) pump();
        else idleTimer = setTimeout(stop, 30_000);
      };
    }
    active = queue.shift();
    active.timer = setTimeout(fail, 15_000);
    worker.postMessage(active.payload);
  } catch { fail(); }
}

function run(payload) {
  if (disabled || typeof Worker !== 'function' || queue.length + Number(Boolean(active)) >= 4) {
    return Promise.reject(new Error('Account codec unavailable'));
  }
  return new Promise((resolve, reject) => {
    const id = ++sequence;
    queue.push({ id, payload: { ...payload, id }, resolve, reject });
    pump();
  });
}

export async function prepareStateRequest(data, expectedRevision) {
  try { return await run({ operation: 'encode', data, expectedRevision }); }
  catch { return JSON.stringify({ data, expectedRevision }); }
}

export async function unpackRemoteState(state) {
  if (!state?.dataEncoding) return state;
  let data;
  try { data = await run({ operation: 'decode', state }); }
  catch { data = await decodeStateData(state); }
  const { dataEncoding, dataBytes, ...plain } = state;
  return { ...plain, data };
}
