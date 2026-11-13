// Wire/storage format only. Local adapters and application state stay plain JSON.
export const STATE_ENCODING = 'gzip-base64-v1';
export const MAX_STATE_BYTES = 1536 * 1024;
export const MIN_COMPRESSION_BYTES = 8 * 1024;
export const STORED_STATE_PREFIX = 'sekai-state:gzip-base64-v1:';

function invalid(message = 'Invalid compressed account data', status = 400) {
  return Object.assign(new Error(message), { status });
}

export function validateEncodedState(state) {
  if (state?.dataEncoding !== STATE_ENCODING
    || !Number.isInteger(state.dataBytes) || state.dataBytes < 1
    || typeof state.data !== 'string') throw invalid();
  if (state.dataBytes > MAX_STATE_BYTES || state.data.length > MAX_STATE_BYTES) {
    throw invalid('Account data exceeds the size limit', 413);
  }
  if (!state.data.length || state.data.length % 4
    || !/^[A-Za-z0-9+/]*={0,2}$/.test(state.data)) throw invalid();
}

function toBase64(bytes) {
  const chunks = [];
  for (let i = 0; i < bytes.length; i += 8192) {
    chunks.push(String.fromCharCode(...bytes.subarray(i, i + 8192)));
  }
  return btoa(chunks.join(''));
}

async function readBounded(stream, limit) {
  const reader = stream.getReader();
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > limit) throw invalid('Account data exceeds the size limit', 413);
      chunks.push(value);
    }
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
  return bytes;
}

export async function encodeStateRequest(data, expectedRevision) {
  // Runs in the browser Worker, including JSON serialization and base64 work.
  const serialized = JSON.stringify(data);
  const plain = () => JSON.stringify({ data, expectedRevision });
  if (serialized === undefined || serialized.length < MIN_COMPRESSION_BYTES / 3
    || typeof CompressionStream !== 'function') return plain();
  const bytes = new TextEncoder().encode(serialized);
  if (bytes.length < MIN_COMPRESSION_BYTES || bytes.length > MAX_STATE_BYTES) return plain();
  const zipped = await readBounded(
    new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip')), MAX_STATE_BYTES,
  );
  const encoded = JSON.stringify({
    dataEncoding: STATE_ENCODING, dataBytes: bytes.length, data: toBase64(zipped), expectedRevision,
  });
  // Do not expand incompressible data just to store it in another format.
  return encoded.length < bytes.length * 0.9 ? encoded : plain();
}

export async function decodeStateData(state) {
  if (state?.dataEncoding === undefined) return state.data;
  validateEncodedState(state);
  const binary = atob(state.data);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  // Feed small chunks with backpressure so a forged gzip cannot expand a large
  // input chunk before the output limit is checked (also on older clients).
  let offset = 0;
  const input = new ReadableStream({ pull(controller) {
    if (offset === bytes.length) { controller.close(); return; }
    const end = Math.min(offset + 4096, bytes.length);
    controller.enqueue(bytes.subarray(offset, end));
    offset = end;
  } });
  const unpacked = await readBounded(input.pipeThrough(new DecompressionStream('gzip')), state.dataBytes);
  if (unpacked.byteLength !== state.dataBytes) throw invalid();
  return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(unpacked));
}

export function packStoredState(state) {
  validateEncodedState(state);
  return STORED_STATE_PREFIX + JSON.stringify({ data: state.data, dataBytes: state.dataBytes });
}

export function readStoredState(serialized) {
  if (!serialized.startsWith(STORED_STATE_PREFIX)) return { data: JSON.parse(serialized) };
  const state = { ...JSON.parse(serialized.slice(STORED_STATE_PREFIX.length)), dataEncoding: STATE_ENCODING };
  validateEncodedState(state);
  return state;
}
