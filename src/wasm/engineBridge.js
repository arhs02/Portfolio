import init, {
  initSync,
  PortfolioSearchEngine,
  compute_rms_envelope,
  encode_viseme_timeline,
  render_uyuni_ascii_frame,
  engine_version,
} from "./pkg/portfolio_engine.js";

let ready = false;
let initPromise = null;

/**
 * Asynchronously instantiates the Rust/WASM engine once in browser contexts.
 * Safe to call repeatedly; resolves to true when Rust/WASM is active.
 */
export function initWasmEngine() {
  if (ready) return Promise.resolve(true);
  if (typeof WebAssembly === "undefined") return Promise.resolve(false);
  if (initPromise) return initPromise;

  initPromise = Promise.resolve()
    .then(() => init())
    .then(() => {
      ready = true;
      return true;
    })
    .catch(() => {
      initPromise = null;
      return false;
    });

  return initPromise;
}

/**
 * Synchronously instantiates the Rust/WASM engine from raw `.wasm` bytes
 * (useful in Node/Vitest tests).
 */
export function initWasmEngineSync(wasmBytes) {
  if (ready) return true;
  initSync({ module: wasmBytes });
  ready = true;
  return true;
}

export function isWasmEngineReady() {
  return ready;
}

export function getWasmEngineBackend() {
  return ready ? "rust-wasm" : "js-fallback";
}

export function getWasmEngineExports() {
  if (!ready) return null;
  return {
    PortfolioSearchEngine,
    compute_rms_envelope,
    encode_viseme_timeline,
    render_uyuni_ascii_frame,
    engine_version,
  };
}

export function resetWasmEngineForTests() {
  ready = false;
  initPromise = null;
}

// Kick off non-blocking WASM load in real browser sessions only (not Vitest/jsdom)
const isVitest = typeof import.meta !== "undefined" && Boolean(import.meta.env?.VITEST);
if (typeof window !== "undefined" && !isVitest) {
  initWasmEngine();
}
