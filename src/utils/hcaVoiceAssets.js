// HCA decoder used for MySekai talk voices. The files in public/hca-voice/ are the
// build output of sekai-statics (story-audio-runtime, `npm run build:story-audio`)
// with its THIRD_PARTY_LICENSES.txt; copy them again and update these names when it changes.
export const HCA_DECODER_WASM = 'hca-voice/hca-f44d1d58141a.wasm';
export const HCA_DECODER_WASM_SIMD = 'hca-voice/hca-simd-c4f7cf8c8464.wasm';
// wasm2js build with the same ABI, fetched only where WebAssembly cannot run.
export const HCA_DECODER_JS = 'hca-voice/hca-js-988c015ce8a7.js';
