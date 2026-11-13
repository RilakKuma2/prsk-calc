/* global globalThis */
import { decodeStateData, encodeStateRequest } from './stateCodec.js';

globalThis.onmessage = async ({ data: job }) => {
  try {
    const value = job.operation === 'encode'
      ? await encodeStateRequest(job.data, job.expectedRevision)
      : await decodeStateData(job.state);
    globalThis.postMessage({ id: job.id, value });
  } catch {
    // Never send account contents or exception details to logs/the main thread.
    globalThis.postMessage({ id: job.id, failed: true });
  }
};
